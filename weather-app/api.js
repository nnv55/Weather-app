import { normalizePlace, parseForecast } from './utils.js';

const TIMEOUT_MS = 8000;

// Геокодер Open-Meteo: название города → координаты
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
// Прогноз Open-Meteo: координаты → текущая погода и прогноз на 5 дней
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/** GET-запрос с таймаутом, проверкой статуса и разбором JSON. */
async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`ошибка сервера (HTTP ${response.status})`);
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('превышено время ожидания ответа');
    if (error instanceof TypeError) throw new Error('нет подключения к интернету');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Ищет города по названию. Возвращает до 5 вариантов (пустой массив, если ничего не найдено). */
export async function geocode(name) {
  const url = `${GEO_URL}?name=${encodeURIComponent(name)}&count=5&language=ru&format=json`;
  const data = await fetchJson(url);
  return (data.results || []).map(normalizePlace).filter(Boolean);
}

/** Загружает текущую погоду и прогноз на 5 дней для места. */
export async function fetchWeather(place) {
  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: '5',
  });
  const data = await fetchJson(`${FORECAST_URL}?${params}`);
  if (data && data.error) throw new Error(data.reason || 'ошибка Open-Meteo');
  return parseForecast(data);
}
