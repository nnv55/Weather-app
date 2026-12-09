import { geocode, fetchWeather } from './api.js';
import {
  describeWeather, formatTemp, formatWind, formatDayLabel, formatTime,
  addRecent, parseStoredList, validateCityQuery,
} from './utils.js';

const KEYS = { last: 'wx_last_place_v1', recent: 'wx_recent_v1' };
const DEFAULT_PLACE = { id: 'bishkek', name: 'Бишкек', label: 'Бишкек, Кыргызстан', lat: 42.8746, lon: 74.5698 };

const $ = (id) => document.getElementById(id);
const el = {
  form: $('search-form'), city: $('city'), btnSearch: $('btn-search'), btnGeo: $('btn-geo'),
  fieldError: $('field-error'), status: $('status'),
  alternatives: $('alternatives'), alternativesList: $('alternatives-list'),
  recent: $('recent'), recentList: $('recent-list'),
  current: $('current'), place: $('place'), updated: $('updated'), icon: $('icon'), temp: $('temp'),
  desc: $('desc'), feels: $('feels'), humidity: $('humidity'), wind: $('wind'), pressure: $('pressure'),
  forecast: $('forecast'), forecastList: $('forecast-list'),
};

/* ---------- localStorage (с защитой от ошибок) ---------- */
function load(key) {
  try { return parseStoredList(localStorage.getItem(key)); } catch { return []; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* хранилище недоступно */ }
}

/* ---------- состояние ---------- */
const state = { loading: false, token: 0, recent: load(KEYS.recent) };

/* ---------- сообщения ---------- */
function showStatus(message, kind = 'info', onRetry = null) {
  el.status.className = `status is-${kind}`;
  el.status.textContent = '';
  const text = document.createElement('span');
  text.textContent = message;
  el.status.appendChild(text);
  if (onRetry) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Повторить';
    retry.addEventListener('click', onRetry);
    el.status.appendChild(retry);
  }
  el.status.hidden = false;
}
function clearStatus() { el.status.hidden = true; el.status.textContent = ''; }

function showFieldError(message) {
  el.fieldError.textContent = message;
  el.fieldError.hidden = !message;
  el.city.classList.toggle('is-invalid', Boolean(message));
  el.city.setAttribute('aria-invalid', String(Boolean(message)));
}

function setLoading(on) {
  state.loading = on;
  el.current.setAttribute('aria-busy', String(on));
  el.btnSearch.disabled = on;
  el.btnGeo.disabled = on;
  el.btnSearch.textContent = on ? 'Загрузка…' : 'Найти';
}

/* ---------- отрисовка ---------- */
function renderChips(container, block, places, onPick) {
  container.innerHTML = '';
  block.hidden = places.length === 0;
  places.forEach((place) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = place.label;
    chip.addEventListener('click', () => onPick(place));
    container.appendChild(chip);
  });
}

function renderRecent() {
  renderChips(el.recentList, el.recent, state.recent, (place) => loadWeather(place));
}

function renderWeather(place, data) {
  const c = data.current;
  const info = describeWeather(c.code, c.isDay);
  el.place.textContent = place.label;
  const time = formatTime(c.time);
  el.updated.textContent = time ? `Обновлено в ${time} (местное время)` : '';
  el.icon.textContent = info.icon;
  el.temp.textContent = formatTemp(c.temp);
  el.desc.textContent = info.text;
  el.feels.textContent = formatTemp(c.feels);
  el.humidity.textContent = Number.isFinite(c.humidity) ? `${Math.round(c.humidity)}%` : '—';
  el.wind.textContent = formatWind(c.wind, c.windDir);
  el.pressure.textContent = c.pressure ? `${c.pressure} мм рт. ст.` : '—';
  el.current.hidden = false;

  const today = (c.time || '').slice(0, 10);
  el.forecastList.innerHTML = '';
  data.daily.forEach((day) => {
    const d = describeWeather(day.code, 1);
    const li = document.createElement('li');
    li.className = 'day';

    const name = document.createElement('div');
    name.className = 'day-name';
    name.textContent = formatDayLabel(day.date, today);

    const icon = document.createElement('div');
    icon.className = 'day-icon';
    icon.textContent = d.icon;
    icon.title = d.text;

    const temp = document.createElement('div');
    temp.className = 'day-temp';
    temp.textContent = formatTemp(day.max);
    const min = document.createElement('span');
    min.textContent = ` / ${formatTemp(day.min)}`;
    temp.appendChild(min);

    li.append(name, icon, temp);
    if (day.precip !== null) {
      const precip = document.createElement('div');
      precip.className = 'day-precip';
      precip.textContent = `Осадки ${day.precip}%`;
      li.appendChild(precip);
    }
    el.forecastList.appendChild(li);
  });
  el.forecast.hidden = false;
}

/* ---------- действия ---------- */
async function loadWeather(place, { remember = true } = {}) {
  const token = ++state.token;
  setLoading(true);
  clearStatus();
  try {
    const data = await fetchWeather(place);
    if (token !== state.token) return; // пришёл устаревший ответ
    renderWeather(place, data);
    if (remember) {
      save(KEYS.last, [place]);
      if (place.id !== 'geo') {
        state.recent = addRecent(state.recent, place);
        save(KEYS.recent, state.recent);
        renderRecent();
      }
    }
  } catch (error) {
    if (token !== state.token) return;
    showStatus(`Не удалось загрузить погоду: ${error.message}.`, 'error', () => loadWeather(place, { remember }));
  } finally {
    if (token === state.token) setLoading(false);
  }
}

async function searchCity(query) {
  const check = validateCityQuery(query);
  showFieldError(check.error);
  if (!check.ok) return;
  const token = ++state.token;
  setLoading(true);
  clearStatus();
  renderChips(el.alternativesList, el.alternatives, [], () => {});
  let places;
  try {
    places = await geocode(check.value);
  } catch (error) {
    if (token !== state.token) return;
    setLoading(false);
    showStatus(`Не удалось выполнить поиск: ${error.message}.`, 'error', () => searchCity(check.value));
    return;
  }
  if (token !== state.token) return;
  setLoading(false);
  if (!places.length) {
    showStatus(`Город «${check.value}» не найден. Проверьте написание.`, 'warn');
    return;
  }
  renderChips(el.alternativesList, el.alternatives, places.slice(1), (place) => {
    renderChips(el.alternativesList, el.alternatives, [], () => {});
    loadWeather(place);
  });
  await loadWeather(places[0]);
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(Object.assign(new Error('unsupported'), { code: 0 }));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000, maximumAge: 300000 });
  });
}

async function useMyLocation() {
  if (state.loading) return;
  showFieldError('');
  clearStatus();
  setLoading(true);
  let position;
  try {
    position = await getPosition();
  } catch (error) {
    setLoading(false);
    const messages = {
      0: 'Ваш браузер не поддерживает определение местоположения.',
      1: 'Доступ к местоположению запрещён. Разрешите его в настройках браузера или введите город вручную.',
      2: 'Не удалось определить местоположение. Введите город вручную.',
      3: 'Определение местоположения заняло слишком много времени. Попробуйте ещё раз.',
    };
    showStatus(messages[error.code] || messages[2], 'warn');
    return;
  }
  setLoading(false);
  await loadWeather({
    id: 'geo', name: 'Моё местоположение', label: 'Моё местоположение',
    lat: position.coords.latitude, lon: position.coords.longitude,
  });
}

/* ---------- события ---------- */
el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!state.loading) searchCity(el.city.value);
});
el.city.addEventListener('input', () => { if (!el.fieldError.hidden) showFieldError(''); });
el.btnGeo.addEventListener('click', useMyLocation);

/* ---------- старт ---------- */
renderRecent();
const last = load(KEYS.last)[0];
loadWeather(last && Number.isFinite(last.lat) && Number.isFinite(last.lon) ? last : DEFAULT_PLACE, { remember: false });
