import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  describeWeather, formatTemp, windDirection, formatWind, hpaToMmHg, formatDayLabel, formatTime,
  normalizePlace, parseForecast, addRecent, validateCityQuery, parseStoredList,
} from './utils.js';

test('describeWeather возвращает описание и значок, учитывает ночь', () => {
  assert.deepEqual(describeWeather(0, 1), { text: 'Ясно', icon: '☀️' });
  assert.equal(describeWeather(0, 0).icon, '🌙');
  assert.equal(describeWeather(95).text, 'Гроза');
  assert.equal(describeWeather(12345).text, 'Нет данных');
});

test('formatTemp округляет и ставит знак', () => {
  assert.equal(formatTemp(5.4), '+5°');
  assert.equal(formatTemp(-3.6), '−4°');
  assert.equal(formatTemp(-0.2), '0°');
  assert.equal(formatTemp(0), '0°');
  assert.equal(formatTemp(null), '—');
  assert.equal(formatTemp(NaN), '—');
});

test('windDirection определяет сторону света', () => {
  assert.equal(windDirection(0), 'С');
  assert.equal(windDirection(90), 'В');
  assert.equal(windDirection(225), 'ЮЗ');
  assert.equal(windDirection(359), 'С');
  assert.equal(windDirection(-90), 'З');
  assert.equal(windDirection(undefined), '');
});

test('formatWind форматирует скорость и направление', () => {
  assert.equal(formatWind(3.24, 45), '3,2 м/с, СВ');
  assert.equal(formatWind(0, undefined), '0,0 м/с');
  assert.equal(formatWind(undefined, 10), '—');
});

test('hpaToMmHg переводит давление', () => {
  assert.equal(hpaToMmHg(1013.25), 760);
  assert.equal(hpaToMmHg('x'), null);
});

test('formatDayLabel: сегодня, завтра и обычные дни', () => {
  assert.equal(formatDayLabel('2026-12-08', '2026-12-08'), 'Сегодня');
  assert.equal(formatDayLabel('2026-12-09', '2026-12-08'), 'Завтра');
  assert.equal(formatDayLabel('2026-12-10', '2026-12-08'), 'чт, 10 дек');
  assert.equal(formatDayLabel('2027-01-01', '2026-12-31'), 'Завтра');
});

test('formatTime достаёт время из ISO-строки', () => {
  assert.equal(formatTime('2026-12-08T14:30'), '14:30');
  assert.equal(formatTime(''), '');
  assert.equal(formatTime(undefined), '');
});

test('normalizePlace собирает подпись без дублей и отбрасывает мусор', () => {
  const p = normalizePlace({ id: 1, name: 'Бишкек', admin1: 'Бишкек', country: 'Кыргызстан', latitude: 42.8, longitude: 74.5 });
  assert.equal(p.label, 'Бишкек, Кыргызстан');
  assert.equal(p.id, '1');
  assert.equal(normalizePlace({ name: 'X', latitude: 'a', longitude: 1 }), null);
  assert.equal(normalizePlace(null), null);
});

const RAW = {
  current: { time: '2026-12-08T14:00', temperature_2m: -2.4, apparent_temperature: -6, relative_humidity_2m: 70, wind_speed_10m: 2.5, wind_direction_10m: 90, pressure_msl: 1020, weather_code: 3, is_day: 1 },
  daily: { time: ['2026-12-08', '2026-12-09'], weather_code: [3, 71], temperature_2m_max: [-1, 0], temperature_2m_min: [-5, -4], precipitation_probability_max: [10, null] },
};

test('parseForecast преобразует ответ Open-Meteo', () => {
  const f = parseForecast(RAW);
  assert.equal(f.current.temp, -2.4);
  assert.equal(f.current.pressure, 765);
  assert.equal(f.daily.length, 2);
  assert.equal(f.daily[0].precip, 10);
  assert.equal(f.daily[1].precip, null);
});

test('parseForecast бросает ошибку при некорректных данных', () => {
  assert.throws(() => parseForecast({}), /некорректные/);
  assert.throws(() => parseForecast(null), /некорректные/);
});

test('addRecent: без дублей, новые первыми, не больше лимита', () => {
  const mk = (id) => ({ id, name: id, label: id, lat: 1, lon: 1 });
  let list = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) list = addRecent(list, mk(id));
  assert.deepEqual(list.map((p) => p.id), ['f', 'e', 'd', 'c', 'b']);
  list = addRecent(list, mk('d'));
  assert.deepEqual(list.map((p) => p.id), ['d', 'f', 'e', 'c', 'b']);
});

test('validateCityQuery проверяет строку поиска', () => {
  assert.equal(validateCityQuery('').ok, false);
  assert.equal(validateCityQuery('  ').error, 'Введите название города.');
  assert.equal(validateCityQuery('a').ok, false);
  assert.equal(validateCityQuery('12345').ok, false);
  assert.equal(validateCityQuery('x'.repeat(61)).ok, false);
  assert.deepEqual(validateCityQuery('  Нью   Йорк '), { ok: true, value: 'Нью Йорк', error: '' });
});

test('parseStoredList устойчив к повреждённым данным', () => {
  assert.deepEqual(parseStoredList(null), []);
  assert.deepEqual(parseStoredList('{oops'), []);
  assert.deepEqual(parseStoredList('{"a":1}'), []);
  assert.deepEqual(parseStoredList('[1,2]'), [1, 2]);
});
