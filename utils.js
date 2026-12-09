// Чистые функции без обращения к DOM и сети: их легко тестировать в Node.js.

// Коды погоды WMO → [описание, значок, значок для ночи]
const WEATHER_CODES = {
  0: ['Ясно', '☀️', '🌙'],
  1: ['Преимущественно ясно', '🌤️', '🌙'],
  2: ['Переменная облачность', '⛅'],
  3: ['Пасмурно', '☁️'],
  45: ['Туман', '🌫️'],
  48: ['Изморозь', '🌫️'],
  51: ['Лёгкая морось', '🌦️'],
  53: ['Морось', '🌦️'],
  55: ['Сильная морось', '🌧️'],
  56: ['Ледяная морось', '🌧️'],
  57: ['Сильная ледяная морось', '🌧️'],
  61: ['Небольшой дождь', '🌧️'],
  63: ['Дождь', '🌧️'],
  65: ['Сильный дождь', '🌧️'],
  66: ['Ледяной дождь', '🌧️'],
  67: ['Сильный ледяной дождь', '🌧️'],
  71: ['Небольшой снег', '🌨️'],
  73: ['Снег', '🌨️'],
  75: ['Сильный снег', '❄️'],
  77: ['Снежная крупа', '🌨️'],
  80: ['Небольшие ливни', '🌦️'],
  81: ['Ливни', '🌧️'],
  82: ['Сильные ливни', '⛈️'],
  85: ['Небольшой снегопад', '🌨️'],
  86: ['Сильный снегопад', '❄️'],
  95: ['Гроза', '⛈️'],
  96: ['Гроза с градом', '⛈️'],
  99: ['Сильная гроза с градом', '⛈️'],
};

export function describeWeather(code, isDay = 1) {
  const entry = WEATHER_CODES[code];
  if (!entry) return { text: 'Нет данных', icon: '❔' };
  const icon = !isDay && entry[2] ? entry[2] : entry[1];
  return { text: entry[0], icon };
}

/** +5°, −3°, 0° (настоящий минус, округление до целых). */
export function formatTemp(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  if (rounded === 0) return '0°';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}°`;
}

export function windDirection(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '';
  const names = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  const normalized = ((deg % 360) + 360) % 360;
  return names[Math.round(normalized / 45) % 8];
}

export function formatWind(speed, deg) {
  if (typeof speed !== 'number' || !Number.isFinite(speed)) return '—';
  const dir = windDirection(deg);
  return `${speed.toFixed(1).replace('.', ',')} м/с${dir ? `, ${dir}` : ''}`;
}

/** Давление: гектопаскали → миллиметры ртутного столба. */
export function hpaToMmHg(hpa) {
  if (typeof hpa !== 'number' || !Number.isFinite(hpa)) return null;
  return Math.round(hpa * 0.750062);
}

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** «Сегодня», «Завтра» или «пн, 8 дек». Даты в формате YYYY-MM-DD. */
export function formatDayLabel(dateStr, todayStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (dateStr === todayStr) return 'Сегодня';
  if (todayStr) {
    const [ty, tm, td] = todayStr.split('-').map(Number);
    if (dateStr === isoDate(Date.UTC(ty, tm - 1, td + 1))) return 'Завтра';
  }
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[weekday]}, ${d} ${MONTHS[m - 1]}`;
}

/** «2026-12-08T14:00» → «14:00». */
export function formatTime(iso) {
  const match = /T(\d{2}:\d{2})/.exec(String(iso || ''));
  return match ? match[1] : '';
}

/** Приводит ответ геокодера Open-Meteo к единому формату. */
export function normalizePlace(raw) {
  if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (!Number.isFinite(raw.latitude) || !Number.isFinite(raw.longitude)) return null;
  const parts = [raw.name, raw.admin1, raw.country].filter((p) => typeof p === 'string' && p.trim());
  const label = [...new Set(parts)].join(', ');
  return {
    id: String(raw.id ?? `${raw.latitude},${raw.longitude}`),
    name: raw.name.trim(),
    label,
    lat: raw.latitude,
    lon: raw.longitude,
  };
}

/** Приводит ответ прогноза Open-Meteo к удобной структуре. Бросает ошибку при некорректных данных. */
export function parseForecast(raw) {
  const c = raw && raw.current;
  const d = raw && raw.daily;
  if (!c || !d || !Array.isArray(d.time) || !Array.isArray(d.temperature_2m_max)) {
    throw new Error('сервер вернул некорректные данные');
  }
  const daily = d.time.map((date, i) => ({
    date,
    code: d.weather_code ? d.weather_code[i] : null,
    max: d.temperature_2m_max[i],
    min: d.temperature_2m_min ? d.temperature_2m_min[i] : null,
    precip: d.precipitation_probability_max && Number.isFinite(d.precipitation_probability_max[i])
      ? d.precipitation_probability_max[i] : null,
  }));
  return {
    current: {
      time: c.time,
      temp: c.temperature_2m,
      feels: c.apparent_temperature,
      humidity: c.relative_humidity_2m,
      wind: c.wind_speed_10m,
      windDir: c.wind_direction_10m,
      pressure: hpaToMmHg(c.pressure_msl),
      code: c.weather_code,
      isDay: c.is_day,
    },
    daily,
  };
}

/** Добавляет город в список недавних: без дублей, новые первыми, не больше max. */
export function addRecent(list, place, max = 5) {
  const entry = { id: place.id, name: place.name, label: place.label, lat: place.lat, lon: place.lon };
  return [entry, ...list.filter((p) => p.id !== place.id)].slice(0, max);
}

/** Проверка строки поиска города. */
export function validateCityQuery(raw) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value) return { ok: false, value, error: 'Введите название города.' };
  if (value.length < 2) return { ok: false, value, error: 'Название слишком короткое.' };
  if (value.length > 60) return { ok: false, value, error: 'Название не должно быть длиннее 60 символов.' };
  if (/^[\d\s.,-]+$/.test(value)) return { ok: false, value, error: 'Название города не может состоять только из цифр.' };
  return { ok: true, value, error: '' };
}

/** Безопасно разбирает JSON из localStorage; при ошибке возвращает пустой массив. */
export function parseStoredList(raw) {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
