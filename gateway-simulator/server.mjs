import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { gauss, nextValues, PATTERNS } from './public/generator.mjs';

const LOG_SIZE = 100;
const HISTORY_SIZE = 40;
const SYSTEM_CACHE_MS = 3_000;
const TIMEOUT_MS = 10_000;
const KEYS = ['correct', 'custom', 'none'];
const MAX_BULK = 200;

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/generator.mjs': ['generator.mjs', 'text/javascript; charset=utf-8'],
};
const DEFAULTS = {
  temperature: 21, temperatureSpread: 0.5, temperatureDaily: 0,
  humidity: 60, humiditySpread: 2, humidityDaily: 0,
  battery: 90, pattern: 'smooth', interval: 60,
};

class UserError extends Error {}

export async function createSimulator({ backendUrl, apiKey, username, password, stateFile }) {
  const state = await load(stateFile);
  const log = [];
  /** devEUI -> { nextAt, sending }: не сохраняется, после перезапуска отправка начнётся сразу. */
  const timers = new Map();
  /** devEUI -> { deviations, last, history }: тоже только на время работы. */
  const live = new Map();
  let system = { at: 0, online: false, error: null, zones: [], nodes: [] };
  let cookie = null;
  let saving = Promise.resolve();

  function save() {
    const json = JSON.stringify(state, null, 2);
    saving = saving
      .then(() => writeFile(`${stateFile}.tmp`, json))
      .then(() => rename(`${stateFile}.tmp`, stateFile))
      .catch((error) => console.error('State is not saved:', error.message));
    return saving;
  }

  // ---------- бекенд от имени администратора: список зон и установка датчика в зону

  async function login() {
    const response = await fetch(`${backendUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new UserError(`Бекенд не прийняв вхід адміністратора «${username}» (${response.status})`);
    }
    cookie = response.headers.getSetCookie().map((item) => item.split(';')[0]).join('; ');
  }

  async function asAdmin(path, options = {}, retry = true) {
    if (!cookie) {
      await login();
    }
    const response = await fetch(`${backendUrl}/api/v1${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401 && retry) {
      cookie = null;
      return asAdmin(path, options, false);
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new UserError(`Бекенд відповів ${response.status}: ${body?.message ?? 'без пояснення'}`);
    }
    return response.json();
  }

  async function refreshSystem(force = false) {
    if (!force && Date.now() - system.at < SYSTEM_CACHE_MS) {
      return;
    }
    system.at = Date.now();
    try {
      const [buildings, nodes] = await Promise.all([asAdmin('/buildings'), asAdmin('/nodes')]);
      const zones = buildings.flatMap((building) =>
        building.zones.map((zone) => ({
          id: zone.id, name: zone.name, position: zone.position,
          temperature: zone.temperature, humidity: zone.humidity,
          buildingId: building.id, buildingName: building.name,
          factoryId: building.factoryId, factoryName: building.factoryName,
        })),
      );
      system = { at: Date.now(), online: true, error: null, zones, nodes };
    } catch (error) {
      system.online = false;
      system.error = error instanceof UserError ? error.message : 'Бекенд не відповідає';
    }
  }

  async function assignZone(devEUI, zoneId, refresh = true) {
    try {
      await asAdmin(`/nodes/${devEUI}/zone`, { method: 'PUT', body: JSON.stringify({ zoneId }) });
    } catch (error) {
      throw error instanceof UserError
        ? error
        : new UserError('Бекенд не відповідає, зону не змінено');
    }
    if (refresh) {
      await refreshSystem(true);
    }
  }

  /** Датчик, созданный здесь, снимаем с зоны, иначе он навсегда остался бы в системе «без связи». */
  async function removeSensor(sensor, refresh = true) {
    if (sensor.own) {
      await assignZone(sensor.devEUI, null, refresh);
    }
    state.sensors.splice(state.sensors.indexOf(sensor), 1);
    timers.delete(sensor.devEUI);
    live.delete(sensor.devEUI);
  }

  function liveOf(devEUI) {
    if (!live.has(devEUI)) {
      live.set(devEUI, { deviations: {}, last: null, history: [] });
    }
    return live.get(devEUI);
  }

  // ---------- отправка пакетов

  async function send(sensor) {
    const gateway = state.gateways.find((item) => item.id === sensor.gatewayId);
    const current = liveOf(sensor.devEUI);
    const packet = buildPacket(sensor, current.deviations);
    const entry = { time: packet.gatewayTime, gateway: gateway.name, packet, status: null, note: '' };
    if (!gateway.online) {
      entry.note = 'шлюз без зв’язку, пакет втрачено';
    } else {
      const headers = { 'Content-Type': 'application/json' };
      if (gateway.key !== 'none') {
        headers['X-API-Key'] = gateway.key === 'correct' ? apiKey : gateway.customKey;
      }
      try {
        const response = await fetch(`${backendUrl}/api/v1/measurements`, {
          method: 'POST',
          headers,
          body: JSON.stringify(packet),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        await response.arrayBuffer();
        entry.status = response.status;
        entry.note = { 400: 'відхилено: датчик без зони або значення поза межами', 401: 'невірний ключ' }[response.status] ?? '';
      } catch {
        entry.note = 'бекенд не відповідає';
      }
    }
    current.last = { status: entry.status, note: entry.note };
    current.history.push([packet.temperature ?? null, packet.humidity ?? null]);
    current.history.splice(0, current.history.length - HISTORY_SIZE);
    log.unshift(entry);
    log.length = Math.min(log.length, LOG_SIZE);
    return entry;
  }

  const clock = setInterval(() => {
    for (const sensor of state.sensors) {
      const timer = timers.get(sensor.devEUI) ?? { nextAt: 0, sending: false };
      timers.set(sensor.devEUI, timer);
      if (sensor.running && !timer.sending && Date.now() >= timer.nextAt) {
        timer.sending = true;
        timer.nextAt = Date.now() + sensor.interval * 1000;
        void send(sensor).finally(() => (timer.sending = false));
      }
    }
  }, 250);

  // ---------- действия страницы

  const gatewayOf = (id) => find(state.gateways, (item) => item.id === id, 'Шлюз не знайдено');
  const sensorsOf = (devEUIs) => {
    if (!Array.isArray(devEUIs) || !devEUIs.length) {
      throw new UserError('Не вибрано жодного датчика');
    }
    return devEUIs.map(sensorOf);
  };
  const sensorOf = (devEUI) => find(state.sensors, (item) => item.devEUI === devEUI, 'Датчик не знайдено');

  const routes = {
    'GET /api/state': async () => {
      await refreshSystem();
      const known = new Set(state.sensors.map((sensor) => sensor.devEUI));
      const zoneOf = new Map(system.nodes.map((node) => [node.devEUI, node.zoneId]));
      return {
        backend: { online: system.online, error: system.error },
        zones: system.zones,
        gateways: state.gateways,
        sensors: state.sensors.map((sensor) => ({
          ...sensor,
          zoneId: zoneOf.get(sensor.devEUI) ?? null,
          last: live.get(sensor.devEUI)?.last ?? null,
          history: live.get(sensor.devEUI)?.history ?? [],
        })),
        importable: system.nodes.filter((node) => node.zoneId !== null && !known.has(node.devEUI)).length,
        log,
      };
    },
    'POST /api/gateways': async (_, body) => {
      state.gateways.push({ id: randomUUID(), ...readGateway(body) });
      await save();
    },
    'PUT /api/gateways/:id': async (id, body) => {
      Object.assign(gatewayOf(id), readGateway(body));
      await save();
    },
    'DELETE /api/gateways/:id': async (id) => {
      const gateway = gatewayOf(id);
      if (state.sensors.some((sensor) => sensor.gatewayId === id)) {
        throw new UserError('Спершу видаліть датчики цього шлюзу або перенесіть їх на інший');
      }
      state.gateways.splice(state.gateways.indexOf(gateway), 1);
      await save();
    },
    'PUT /api/running': async (_, { devEUIs, running }) => {
      sensorsOf(devEUIs).forEach((sensor) => {
        sensor.running = running === true;
        timers.delete(sensor.devEUI);
      });
      await save();
    },
    /** Датчики из системы продолжают с последних показаний своей зоны. */
    'POST /api/gateways/:id/import': async (id) => {
      gatewayOf(id);
      await refreshSystem(true);
      if (!system.online) {
        throw new UserError(system.error);
      }
      const known = new Set(state.sensors.map((sensor) => sensor.devEUI));
      for (const node of system.nodes.filter((item) => item.zoneId !== null && !known.has(item.devEUI))) {
        const zone = system.zones.find((item) => item.id === node.zoneId);
        state.sensors.push({
          ...DEFAULTS, devEUI: node.devEUI, gatewayId: id,
          temperature: zone?.temperature ?? DEFAULTS.temperature,
          humidity: zone?.humidity ?? DEFAULTS.humidity,
          battery: node.batteryLevel ?? DEFAULTS.battery,
          running: false, own: false,
        });
      }
      await save();
    },
    /** Один датчик с заданным DevEUI или несколько со случайными; раскладываются по zoneIds поровну. */
    'POST /api/gateways/:id/sensors': async (id, body) => {
      gatewayOf(id);
      const values = readSensor({ ...body, gatewayId: id });
      if (!Number.isInteger(body.count) || body.count < 1 || body.count > MAX_BULK) {
        throw new UserError(`Кількість: від 1 до ${MAX_BULK}`);
      }
      const given = body.devEUI ? readDevEUI(body.devEUI) : null;
      if (given && body.count !== 1) {
        throw new UserError('Із заданим DevEUI можна створити лише один датчик');
      }
      if (state.sensors.some((sensor) => sensor.devEUI === given)) {
        throw new UserError(`Датчик ${given} уже є в симуляторі`);
      }
      await refreshSystem(true);
      const zones = readZones(body.zoneIds).map((zoneId) => ({
        id: zoneId,
        load: system.nodes.filter((node) => node.zoneId === zoneId).length,
      }));
      try {
        for (let index = 0; index < body.count; index++) {
          const devEUI = given ?? randomDevEUI();
          const zone = zones.reduce((least, item) => (item.load < least.load ? item : least));
          zone.load++;
          if (zone.id !== null) {
            await assignZone(devEUI, zone.id, false);
          }
          state.sensors.push({ ...vary(values, body), devEUI, running: body.running === true, own: true });
        }
      } finally {
        // Что успели создать до ошибки, остаётся и видно
        await refreshSystem(true);
        await save();
      }
    },
    'PUT /api/sensors': async (_, body) => {
      const values = readSensor(body);
      for (const sensor of sensorsOf(body.devEUIs)) {
        Object.assign(sensor, vary(values, body), { gatewayId: sensor.gatewayId });
        timers.delete(sensor.devEUI);
        liveOf(sensor.devEUI).deviations = {};
      }
      await save();
    },
    'DELETE /api/sensors': async (_, { devEUIs }) => {
      try {
        for (const sensor of sensorsOf(devEUIs)) {
          await removeSensor(sensor, false);
        }
      } finally {
        await refreshSystem(true);
        await save();
      }
    },
    'PUT /api/sensors/:id': async (devEUI, body) => {
      const sensor = sensorOf(devEUI);
      const values = readSensor(body);
      gatewayOf(values.gatewayId);
      const zoneId = readZone(body.zoneId);
      const current = system.nodes.find((node) => node.devEUI === devEUI)?.zoneId ?? null;
      if (zoneId !== current) {
        await assignZone(devEUI, zoneId);
      }
      Object.assign(sensor, values);
      timers.delete(devEUI);
      liveOf(devEUI).deviations = {};
      await save();
    },
    'POST /api/sensors/:id/send': (devEUI) => send(sensorOf(devEUI)),
  };

  const files = new Map();
  for (const [path, [name, type]] of Object.entries(FILES)) {
    files.set(path, { type, content: await readFile(new URL(`./public/${name}`, import.meta.url)) });
  }
  const server = createServer(async (request, response) => {
    const reply = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body ?? {}));
    };
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      const file = request.method === 'GET' && files.get(pathname);
      if (file) {
        response.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-cache' });
        return response.end(file.content);
      }
      const [, api, group, id, action] = pathname.split('/');
      const pattern = ['', api, group, id && ':id', action].filter((part) => part !== undefined).join('/');
      const handler = routes[`${request.method} ${pattern}`];
      if (!handler) {
        return reply(404, { error: 'Немає такої адреси' });
      }
      // Чужой сайт в том же браузере не может послать JSON без разрешения, которого мы не даём
      if (request.method !== 'GET' && request.headers['content-type'] !== 'application/json') {
        return reply(415, { error: 'Очікується application/json' });
      }
      const body = request.method === 'GET' ? {} : await readJson(request);
      reply(200, await handler(id && decodeURIComponent(id), body));
    } catch (error) {
      if (!(error instanceof UserError)) {
        console.error(error);
      }
      reply(error instanceof UserError ? 400 : 500, {
        error: error instanceof UserError ? error.message : 'Помилка симулятора, дивіться його лог',
      });
    }
  });

  return {
    server,
    async close() {
      clearInterval(clock);
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await saving;
    },
  };
}

/** Незаданное поле в пакет не попадает. */
export function buildPacket(sensor, deviations = {}, random = Math.random) {
  const now = new Date();
  const packet = { devEUI: sensor.devEUI, gatewayTime: now.toISOString() };
  if (sensor.battery !== null) {
    packet.battery = sensor.battery;
  }
  return Object.assign(packet, nextValues(sensor, deviations, now.getHours() + now.getMinutes() / 60, random));
}

/** Свои средние у каждого датчика: иначе все зоны показывали бы одно и то же. */
function vary(values, { temperatureDifference = 0, humidityDifference = 0 }) {
  if (![temperatureDifference, humidityDifference].every(isSize)) {
    throw new UserError('Різниця між датчиками: число від 0');
  }
  const shifted = (value, by) => (value === null || !by ? value : Math.round((value + gauss() * by) * 10) / 10);
  return {
    ...values,
    temperature: shifted(values.temperature, temperatureDifference),
    humidity: shifted(values.humidity, humidityDifference),
  };
}

function isSize(value) {
  return Number.isFinite(value) && value >= 0;
}

async function load(file) {
  try {
    const state = JSON.parse(await readFile(file, 'utf8'));
    // Файл прошлой версии: части настроек не было, а неверный ключ был отдельным вариантом
    state.sensors = state.sensors.map((sensor) => ({ ...DEFAULTS, own: false, ...sensor }));
    state.gateways = state.gateways.map((gateway) =>
      gateway.key === 'wrong' ? { ...gateway, key: 'custom', customKey: 'wrong-key' } : gateway,
    );
    return state;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    return { gateways: [{ id: randomUUID(), name: 'Шлюз 1', online: true, key: 'correct' }], sensors: [] };
  }
}

async function readJson(request) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
  }
  try {
    return JSON.parse(text || '{}') ?? {};
  } catch {
    throw new UserError('Некоректний JSON');
  }
}

function find(items, matches, message) {
  const item = items.find(matches);
  if (!item) {
    throw new UserError(message);
  }
  return item;
}

function readGateway({ name, online, key, customKey }) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new UserError('Введіть назву шлюзу');
  }
  if (!KEYS.includes(key)) {
    throw new UserError('Невідомий варіант ключа');
  }
  if (key === 'custom' && !/^[\x21-\x7e]+$/.test(customKey ?? '')) {
    throw new UserError('Ключ: латинські літери, цифри та знаки без пробілів');
  }
  return { name: name.trim(), online: online === true, key, customKey: key === 'custom' ? customKey : '' };
}

/** 24E124: так начинаются номера устройств Milesight. */
function randomDevEUI() {
  return `24E124${randomBytes(5).toString('hex').toUpperCase()}`;
}

function readDevEUI(value) {
  if (!/^[0-9a-f]{16}$/i.test(value ?? '')) {
    throw new UserError('DevEUI: 16 символів 0–9, A–F');
  }
  return value.toUpperCase();
}

/** Границы значений намеренно не проверяются: пусть это сделает бекенд. */
function readSensor(body) {
  const { gatewayId, interval, pattern } = { ...DEFAULTS, ...body };
  const optional = (value) => (Number.isFinite(value) ? value : null);
  const sensor = {
    gatewayId,
    temperature: optional(body.temperature),
    humidity: optional(body.humidity),
    battery: optional(body.battery),
    pattern,
    interval,
  };
  for (const field of ['temperatureSpread', 'temperatureDaily', 'humiditySpread', 'humidityDaily']) {
    sensor[field] = body[field] ?? DEFAULTS[field];
    if (!isSize(sensor[field])) {
      throw new UserError('Розкид і добові коливання: число від 0');
    }
  }
  if (!PATTERNS.includes(pattern)) {
    throw new UserError('Невідомий розподіл');
  }
  if (!Number.isFinite(interval) || interval < 1) {
    throw new UserError('Інтервал: щонайменше 1 секунда');
  }
  if (sensor.temperature === null && sensor.humidity === null && sensor.battery === null) {
    throw new UserError('Заповніть хоча б одне значення');
  }
  return sensor;
}

function readZone(value) {
  return Number.isInteger(value) ? value : null;
}

/** Пустой список: датчики без зоны. */
function readZones(value) {
  const zones = Array.isArray(value) ? value.filter(Number.isInteger) : [];
  return zones.length ? zones : [null];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { BACKEND_URL, GATEWAY_API_KEY = '', ADMIN_USERNAME, ADMIN_PASSWORD, STATE_FILE = '/data/state.json', PORT = '4310' } = process.env;
  const simulator = await createSimulator({
    backendUrl: BACKEND_URL,
    apiKey: GATEWAY_API_KEY,
    username: ADMIN_USERNAME,
    password: ADMIN_PASSWORD,
    stateFile: STATE_FILE,
  });
  simulator.server.listen(Number(PORT), () => console.log(`Gateway simulator: port ${PORT}, backend ${BACKEND_URL}`));
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => void simulator.close().then(() => process.exit(0)));
  }
}
