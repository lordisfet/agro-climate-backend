import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { nextValues } from './public/generator.mjs';
import { buildPacket, createSimulator } from './server.mjs';

const EUI = '24E124000000AB01';
const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)),
  );

let backend, backendUrl, simulator, url, folder, packets, nodes, logins, zones;

async function start() {
  simulator = await createSimulator({
    backendUrl, apiKey: 'secret', username: 'admin', password: 'pass', stateFile: join(folder, 'state.json'),
  });
  url = await listen(simulator.server);
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'simulator-'));
  [packets, nodes, logins, zones] = [[], [], 0, [{ id: 7, name: 'З' }]];
  backend = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : null;
    const reply = (status, json = {}, headers = {}) => {
      response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      response.end(JSON.stringify(json));
    };
    if (request.url === '/api/v1/auth/login') {
      logins++;
      return reply(200, {}, { 'Set-Cookie': `JSESSIONID=s${logins}; Path=/; HttpOnly` });
    }
    if (request.url === '/api/v1/measurements') {
      packets.push({ key: request.headers['x-api-key'], body });
      return reply(nodes.some((node) => node.devEUI === body.devEUI) ? 200 : 400);
    }
    if (request.headers.cookie !== `JSESSIONID=s${logins}`) return reply(401);
    if (request.url === '/api/v1/buildings') {
      return reply(200, [{ factoryName: 'Ф', name: 'К', zones }]);
    }
    if (request.url === '/api/v1/nodes') return reply(200, nodes);
    const devEUI = request.url.split('/')[4];
    nodes = [...nodes.filter((node) => node.devEUI !== devEUI), { devEUI, zoneId: body.zoneId }];
    return reply(200, {});
  });
  backendUrl = await listen(backend);
  await start();
});
afterEach(async () => {
  await simulator.close();
  backend.closeAllConnections();
  await new Promise((resolve) => backend.close(resolve));
  await rm(folder, { recursive: true });
});

async function call(method, path, body = {}) {
  const response = await fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  return { status: response.status, ...(await response.json()) };
}
const state = () => call('GET', '/api/state');
const add = (gatewayId, patch) => call('POST', `/api/gateways/${gatewayId}/sensors`, sensor(patch));
const sensor = (patch = {}) => ({
  devEUI: EUI, count: 1, zoneId: 7, zoneIds: [7], temperature: 21, humidity: 60, battery: 90, interval: 1, ...patch,
});

test('новый датчик ставится в зону и шлёт пакет с ключом шлюза', async () => {
  const [gateway] = (await state()).gateways;
  assert.equal((await add(gateway.id)).status, 200);
  assert.deepEqual(nodes, [{ devEUI: EUI, zoneId: 7 }]);
  await call('POST', `/api/sensors/${EUI}/send`);
  assert.equal(packets[0].key, 'secret');
  assert.deepEqual(Object.keys(packets[0].body).sort(), ['battery', 'devEUI', 'gatewayTime', 'humidity', 'temperature']);
  const { sensors, log } = await state();
  assert.deepEqual([sensors[0].zoneId, log[0].status], [7, 200]);
});

test('неверный ключ, пустой ключ и шлюз без связи', async () => {
  const [gateway] = (await state()).gateways;
  await add(gateway.id);
  for (const patch of [{ key: 'custom', customKey: 'my-key' }, { key: 'none' }, { online: false }]) {
    await call('PUT', `/api/gateways/${gateway.id}`, { ...gateway, ...patch });
    await call('POST', `/api/sensors/${EUI}/send`);
  }
  assert.deepEqual(packets.map((packet) => packet.key), ['my-key', undefined]);
  assert.equal((await state()).log[0].status, null);
});

test('отправка по расписанию продолжается после перезапуска и останавливается', async () => {
  const [gateway] = (await state()).gateways;
  await add(gateway.id);
  await call('PUT', '/api/running', { devEUIs: [EUI], running: true });
  await simulator.close();
  await start();
  const before = packets.length;
  await new Promise((resolve) => setTimeout(resolve, 1800));
  assert.equal(packets.length - before, 2);
  await call('PUT', '/api/running', { devEUIs: [EUI], running: false });
  const stopped = packets.length;
  await new Promise((resolve) => setTimeout(resolve, 1300));
  assert.equal(packets.length, stopped);
});

test('берёт датчики из системы один раз и входит заново, когда сессия закончилась', async () => {
  nodes = [{ devEUI: EUI, zoneId: 7, batteryLevel: 55 }];
  const [gateway] = (await state()).gateways;
  logins++; // прежняя cookie больше не подходит
  await call('POST', `/api/gateways/${gateway.id}/import`);
  await call('POST', `/api/gateways/${gateway.id}/import`);
  const { sensors, importable } = await state();
  assert.deepEqual([sensors.length, sensors[0].battery, sensors[0].running, importable], [1, 55, false, 0]);
});

test('создаёт много датчиков, раскладывает по зонам, меняет и удаляет выбранные', async () => {
  zones = [{ id: 7, name: 'A' }, { id: 8, name: 'B' }, { id: 9, name: 'C' }];
  nodes = [{ devEUI: EUI, zoneId: 7 }];
  const [gateway] = (await state()).gateways;
  const path = `/api/gateways/${gateway.id}/sensors`;
  const many = { devEUI: undefined, zoneIds: [7, 8, 9], temperatureDifference: 2 };
  assert.equal((await call('POST', path, sensor({ ...many, count: 0 }))).status, 400);
  assert.equal((await call('POST', path, sensor({ ...many, count: 5 }))).status, 200);
  let { sensors } = await state();
  assert.deepEqual(sensors.map((item) => item.zoneId).sort(), [7, 8, 8, 9, 9]);
  assert.equal(new Set(sensors.map((item) => item.devEUI)).size, 5);
  assert.ok(new Set(sensors.map((item) => item.temperature)).size > 1, 'средние различаются');

  const [first, second, ...rest] = sensors.map((item) => item.devEUI);
  await call('PUT', '/api/running', { devEUIs: [first], running: true });
  await call('PUT', '/api/sensors', sensor({ devEUIs: [first, second], temperature: 30, interval: 9 }));
  ({ sensors } = await state());
  assert.deepEqual(sensors.map((item) => item.interval), [9, 9, 1, 1, 1]);
  assert.deepEqual([sensors[0].temperature, sensors[0].running, sensors[1].running], [30, true, false]);
  assert.equal(sensors[0].gatewayId, gateway.id);

  await call('POST', `/api/gateways/${gateway.id}/import`);
  assert.equal((await call('DELETE', '/api/sensors', { devEUIs: [first, second, ...rest, EUI] })).status, 200);
  assert.equal((await state()).sensors.length, 0);
  // Свои сняты с зон, взятый из системы остался на месте
  assert.deepEqual(nodes.filter((node) => node.zoneId !== null), [{ devEUI: EUI, zoneId: 7 }]);
});

test('взятый из системы датчик продолжает с последних показаний зоны', async () => {
  zones = [{ id: 7, name: 'З', temperature: 27.5, humidity: null }];
  nodes = [{ devEUI: EUI, zoneId: 7 }];
  await call('POST', `/api/gateways/${(await state()).gateways[0].id}/import`);
  const [imported] = (await state()).sensors;
  assert.deepEqual([imported.temperature, imported.humidity], [27.5, 60]);
});

test('распределения держат заданные среднее и разброс', () => {
  const base = { temperature: 20, temperatureSpread: 2, temperatureDaily: 0, humidity: 95, humiditySpread: 10, humidityDaily: 0 };
  const run = (pattern) => {
    const deviations = {};
    const list = Array.from({ length: 20_000 }, () => nextValues({ ...base, pattern }, deviations, 9));
    const values = list.map((item) => item.temperature);
    const mean = values.reduce((a, b) => a + b) / values.length;
    const sigma = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
    const step = values.slice(1).reduce((sum, value, index) => sum + Math.abs(value - values[index]), 0) / values.length;
    assert.ok(list.every(({ humidity }) => humidity >= 0 && humidity <= 100));
    return { mean, sigma, step, max: Math.max(...values) };
  };
  const near = (value, expected, by) => assert.ok(Math.abs(value - expected) < by, `${value} != ${expected}`);
  const [smooth, normal, uniform] = ['smooth', 'normal', 'uniform'].map(run);
  for (const { mean } of [smooth, normal, uniform]) near(mean, 20, 0.4);
  near(normal.sigma, 2, 0.1);
  near(smooth.sigma, 2, 0.3);
  near(uniform.sigma, 2 / Math.sqrt(3), 0.1);
  assert.ok(uniform.max <= 22 && smooth.step < normal.step / 2);
});

test('суточный ход: днём теплее и суше', () => {
  const calm = { temperature: 20, temperatureSpread: 0, temperatureDaily: 3, humidity: 60, humiditySpread: 0, humidityDaily: 10, pattern: 'smooth' };
  assert.deepEqual(nextValues(calm, {}, 15), { temperature: 23, humidity: 50 });
  assert.deepEqual(nextValues(calm, {}, 3), { temperature: 17, humidity: 70 });
});

test('ошибки ввода и чужие запросы отклоняются', async () => {
  const [gateway] = (await state()).gateways;
  for (const patch of [{ devEUI: 'xyz' }, { interval: 0 }, { temperatureSpread: -1 }, { pattern: 'x' }, { count: 2 }, { temperature: null, humidity: null, battery: null }]) {
    assert.equal((await add(gateway.id, patch)).status, 400);
  }
  assert.equal((await add('no-such-gateway')).status, 400);
  await add(gateway.id);
  assert.equal((await add(gateway.id)).status, 400);
  assert.equal((await call('DELETE', `/api/gateways/${gateway.id}`)).status, 400);
  const foreign = await fetch(`${url}/api/gateways`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(foreign.status, 415);
});

test('незаданные поля в пакет не попадают', () => {
  const packet = buildPacket({ devEUI: EUI, temperature: 21, temperatureSpread: 2, temperatureDaily: 0, humidity: null, battery: null, pattern: 'uniform' }, {}, () => 1);
  assert.deepEqual([packet.temperature, 'humidity' in packet, 'battery' in packet], [23, false, false]);
});
