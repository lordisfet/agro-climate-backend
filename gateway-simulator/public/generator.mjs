/** Генератор значений: общий для сервера и для примера графика на странице. */
export const PATTERNS = ['smooth', 'normal', 'uniform'];

/** Какая доля прошлого отклонения переходит в следующий пакет при плавном изменении. */
const INERTIA = 0.9;
const WARMEST_HOUR = 15;

export function gauss(random = Math.random) {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/** previous: отклонение в прошлом пакете того же датчика; null, если его не было. */
export function nextDeviation(pattern, spread, previous, random = Math.random) {
  if (pattern === 'uniform') {
    return (random() * 2 - 1) * spread;
  }
  if (pattern === 'normal' || previous === null) {
    return gauss(random) * spread;
  }
  return previous * INERTIA + gauss(random) * spread * Math.sqrt(1 - INERTIA ** 2);
}

/** Теплее всего в 15:00 и холоднее всего в 3:00; влажность наоборот. */
export function dailyShift(field, amplitude, hour) {
  const wave = Math.cos(((hour - WARMEST_HOUR) / 24) * 2 * Math.PI) * amplitude;
  return field === 'humidity' ? -wave : wave;
}

/** Следующие значения датчика. deviations хранит отклонения между вызовами и меняется здесь же. */
export function nextValues(sensor, deviations, hour, random = Math.random) {
  const values = {};
  for (const field of ['temperature', 'humidity']) {
    const base = sensor[field];
    if (base === null) {
      continue;
    }
    deviations[field] = nextDeviation(sensor.pattern, sensor[`${field}Spread`], deviations[field] ?? null, random);
    let value = base + dailyShift(field, sensor[`${field}Daily`], hour) + deviations[field];
    // Колебания не должны вывести влажность за 0–100 %, если только это не задано намеренно
    if (field === 'humidity' && base >= 0 && base <= 100) {
      value = Math.max(0, Math.min(100, value));
    }
    values[field] = Math.round(value * 10) / 10;
  }
  return values;
}
