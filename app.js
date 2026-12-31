const el = id => document.getElementById(id);
const paths = {
  pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  down:'M6 9l6 6 6-6', left:'M15 6l-6 6 6 6', right:'M9 6l6 6-6 6',
  plus:'M12 4v16M4 12h16',close:'M5 5l14 14M19 5L5 19',
  walk:'M16 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 13l1-4 5-2 4 5 4 1M12 7l-2 7 5 3 1 5M10 14l-2 5-4 3',
  umbrella:'M2 13a10 10 0 0 1 20 0q-3-3-6 0-4-3-8 0-3-3-6 0M12 12v7a2 2 0 0 0 4 0M12 2v1',
  check:'M20 12v8H4V4h12M9 11l3 3L22 4',note:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h4',
  drop:'M12 2Q5 11 5 15a7 7 0 1 0 14 0q0-4-7-13Z',wind:'M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3'
};
function icon(name) {
  return `<svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'><path d='${paths[name]}'/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(node => node.insertAdjacentHTML('afterbegin',icon(node.dataset.icon)));
document.querySelectorAll('[data-close]').forEach(button => button.onclick = () => button.closest('dialog').close());

const entryKey = 'daylight.entries';
const cityKey = 'daylight.city';
const saveFailed = 'Changes not saved. Check your browser storage and try again.';
const conflict = 'This entry was changed or deleted in another tab.';
function read(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data === null ? fallback : JSON.parse(data);
  } catch { return null; }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}
function readEntries() {
  const stored = read(entryKey,[]);
  if (!Array.isArray(stored)) return null;
  return stored.map((item,index) => ({id:`legacy-${index}`,revision:0,...item}));
}
function syncEntries() {
  const latest = readEntries();
  if (latest) entries = latest;
  el('agendaError').textContent = latest ? '' : 'Could not read your entries. Check browser storage and reload.';
}
async function changeEntry(original, replacement) {
  const commit = () => {
    const latest = readEntries();
    if (!latest) return 'failed';
    const index = original ? latest.findIndex(item => item.id === original.id) : latest.length;
    if (original && latest[index]?.revision !== original.revision) {
      entries = latest;
      return 'conflict';
    }
    if (replacement) {
      latest[index] = {...replacement, id:original?.id ?? crypto.randomUUID(), revision:(original?.revision ?? 0) + 1};
    } else {
      latest.splice(index,1);
    }
    if (!save(entryKey,latest)) return 'failed';
    entries = latest;
    return 'saved';
  };
  try {
    return navigator.locks ? await navigator.locks.request(entryKey,commit) : commit();
  } catch { return 'failed'; }
}
let city = read(cityKey) ?? {name:'Kuala Lumpur',latitude:3.139,longitude:101.687,timezone:'Asia/Kuala_Lumpur'};
let entries = [];
const forecastDays = 14;
let forecast = {};
let loading = true;
// [CHG-20261231-01] Refresh state
let refreshFailed = false;
let latestRequest = 0;
let tab = 'All';
let editing = null;
const today = () => new Date().toLocaleDateString('sv-SE',{timeZone:city.timezone});
// [CHG-20261231-02] Remember which day is "today"
let currentDay = today();
let selected = currentDay;
const asDate = key => new Date(key + 'T12:00:00Z');
const keyOf = date => date.toISOString().slice(0,10);
const format = (date,options) => date.toLocaleDateString('en-US',{...options,timeZone:'UTC'});
function select(key) {
  selected = key;
  render();
}
// [CHG-20261231-05][CHG-20261231-09] Shared year limit
const inYearRange = date => date.getUTCFullYear() >= 1000 && date.getUTCFullYear() <= 9999;
// [CHG-20261231-05] Month arrows keep the day number
function moveMonth(step) {
  const date = asDate(selected);
  const dayOfMonth = date.getUTCDate();
  // Day 0 of the following month is the last day of the target month.
  date.setUTCMonth(date.getUTCMonth()+step+1,0);
  date.setUTCDate(Math.min(dayOfMonth,date.getUTCDate()));
  if (inYearRange(date)) select(keyOf(date));
}
el('prev').onclick = () => moveMonth(-1);
el('next').onclick = () => moveMonth(1);
el('today').onclick = () => select(today());
// [CHG-20261231-04][CHG-20261231-09] The selected day button
const selectedDay = () => el('days').querySelector('[aria-pressed="true"]');
// [CHG-20261231-09] Arrow keys move between days
const arrowSteps = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7};
el('days').onkeydown = event => {
  const step = arrowSteps[event.key];
  if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const date = asDate(event.target.dataset.key);
  date.setUTCDate(date.getUTCDate()+step);
  if (!inYearRange(date)) return;
  select(keyOf(date));
  selectedDay().scrollIntoView({block:'nearest'});
};
function render() {
  const date = asDate(selected);
  const current = today();
  el('city').textContent = city.name;
  el('month').textContent = format(date,{month:'long',year:'numeric'});
  el('date').textContent = format(date,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  el('heading').textContent = format(date,{weekday:'long',month:'short',day:'numeric'});
  const month = date.getUTCMonth();
  date.setUTCDate(1);
  date.setUTCDate(1-date.getUTCDay());
  const days = el('days');
  // [CHG-20261231-04] Note focus before the days are rebuilt
  const hadFocus = days.contains(document.activeElement);
  days.replaceChildren();
  do {
    const key = keyOf(date);
    const day = document.createElement('button');
    day.className = 'day' + (month !== date.getUTCMonth() ? ' out' : '') + (key === current ? ' current' : '');
    // [CHG-20261231-09] One tab stop for the calendar
    day.dataset.key = key;
    day.tabIndex = key === selected ? 0 : -1;
    day.setAttribute('aria-pressed',key === selected);
    // [CHG-20261231-09] Mark today
    if (key === current) day.setAttribute('aria-current','date');
    day.disabled = !inYearRange(date);
    const types = ['Task','Note'].filter(type => entries.some(item => item.date === key && item.type === type));
    const info = forecast[key];
    // [CHG-20261231-09] Readable date label
    const summary = info ? `${info.label}, ${info.high === null ? 'high unavailable' : 'high ' + temperature(info.high,'C')}` : '';
    const name = format(date,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
    day.setAttribute('aria-label',[name,...types.map(type => `has ${type.toLowerCase()}s`),summary].filter(Boolean).join(', '));
    day.innerHTML = `<span>${date.getUTCDate()}</span><div class='dots'>${types.map(type => `<i class='${type}'></i>`).join('')}</div>`;
    if (info) day.innerHTML += `<small>${weatherIcon(info.code)}${temperature(info.high)}</small>`;
    day.onclick = () => select(key);
    days.append(day);
    date.setUTCDate(date.getUTCDate()+1);
  } while (date.getUTCMonth() === month || date.getUTCDay() !== 0);
  // [CHG-20261231-04] Restore focus to the calendar
  if (hadFocus) selectedDay().focus({preventScroll:true});
  showAgenda();
  showWeather();
}
// [CHG-20261231-04] Focus a task, or the next control available
function focusEntry(id) {
  (el(id) ?? el('entries').querySelector('button'))?.focus({preventScroll:true});
}
function showAgenda() {
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.classList.toggle('active',button.dataset.tab === tab);
    button.setAttribute('aria-pressed',button.dataset.tab === tab);
    button.onclick = () => { tab = button.dataset.tab; showAgenda(); };
  });
  const list = el('entries');
  // [CHG-20261231-04] Note focus before the list is rebuilt
  const hadFocus = list.contains(document.activeElement);
  const focusedId = document.activeElement?.id;
  list.replaceChildren();
  for (const item of entries) {
    if (item.date !== selected || (tab !== 'All' && tab !== item.type)) continue;
    const row = document.createElement('div');
    row.className = 'item';
    if (item.type === 'Task') {
      const check = document.createElement('input');
      check.type = 'checkbox';
      // [CHG-20261231-04] ID used to restore focus
      check.id = 'check-' + item.id;
      check.checked = item.done;
      check.setAttribute('aria-label','Complete ' + item.text);
      check.onchange = async () => {
        const done = check.checked;
        // [CHG-20261231-04] Disabling drops focus, so note it first.
        const wasFocused = document.activeElement === check;
        check.checked = item.done;
        check.disabled = true;
        const result = await changeEntry(item,{...item,done});
        el('agendaError').textContent = result === 'failed' ? saveFailed : result === 'conflict' ? conflict : '';
        render();
        // [CHG-20261231-04] Restore focus to the checkbox
        if (wasFocused && document.activeElement === document.body) focusEntry(check.id);
      };
      row.append(check);
    } else row.innerHTML = icon('note');
    const edit = document.createElement('button');
    // [CHG-20261231-04] ID used to restore focus
    edit.id = 'edit-' + item.id;
    edit.textContent = item.text;
    edit.title = 'Edit ' + item.type.toLowerCase();
    edit.onclick = () => openEditor(item);
    row.append(edit);
    list.append(row);
  }
  if (!list.children.length) {
    const noun = tab === 'All' ? 'entry' : tab.toLowerCase();
    list.innerHTML = `<div class='empty'><img src='notebook.svg' alt=''><b>${tab === 'All' ? 'Nothing planned yet' : `No ${noun}s yet`}</b><p>${tab === 'All' ? 'Add a task or note for this day.' : `Add a ${noun} for this day.`}</p><button>${icon('plus')}Add ${noun}</button></div>`;
    list.querySelector('button').onclick = () => openEditor();
  }
  // [CHG-20261231-04] Restore focus to the list
  if (hadFocus) focusEntry(focusedId);
}
el('quick').onclick = el('add').onclick = () => openEditor();
// [CHG-20261231-04] The control that opened the editor may have been re-rendered while it was open.
el('editor').onclose = () => {
  const focused = document.activeElement;
  // Focus can still be on a now-hidden dialog control when this runs.
  if (focused === document.body || el('editor').contains(focused)) selectedDay().focus({preventScroll:true});
};
function openEditor(item = null) {
  editing = item;
  el('entryError').textContent = '';
  el('saveButton').textContent = 'Save entry';
  el('formTitle').textContent = item ? 'Edit entry' : 'Add entry';
  el('remove').hidden = !item;
  el('kind').value = item?.type ?? (tab === 'Note' ? 'Note' : 'Task');
  el('when').value = selected;
  el('content').value = item?.text ?? '';
  el('editor').showModal();
  el('content').focus();
}
async function submitChange(draft) {
  const form = el('entryForm');
  if (form.inert) return;
  form.inert = true;
  const result = await changeEntry(editing,draft);
  form.inert = false;
  if (result === 'failed') {
    el('entryError').textContent = saveFailed;
    if (draft) el('saveButton').textContent = 'Retry save';
    return;
  }
  el('agendaError').textContent = '';
  if (result === 'conflict') {
    editing = null;
    el('formTitle').textContent = 'Save a copy';
    el('entryError').textContent = conflict + ' Close to see the latest entries, or save this draft separately.';
    el('saveButton').textContent = 'Save as new';
    el('remove').hidden = true;
  } else {
    el('editor').close();
    if (draft) {
      if (tab !== draft.type) tab = 'All';
      selected = draft.date;
    }
  }
  render();
}
el('entryForm').onsubmit = event => {
  event.preventDefault();
  const text = el('content').value.trim();
  if (!text) return el('content').focus();
  const type = el('kind').value;
  const date = el('when').value;
  submitChange({text,type,date,done:type === 'Task' && !!editing?.done});
};
el('remove').onclick = () => {
  if (editing && confirm('Delete this entry?')) submitChange(null);
};

function temperature(value, unit = '') {
  return value === null ? '—' : `${value}°${unit}`;
}
function condition(code) {
  if (code === null) return 'Conditions unknown';
  if (code <= 3) return ['Sunny','Mainly sunny','Partly cloudy','Overcast'][code];
  if (code < 50) return 'Foggy';
  if ([56,57,66,67].includes(code)) return 'Freezing rain';
  if (code < 60) return 'Drizzle';
  if (code < 70) return 'Rain';
  if (code < 80 || code === 85 || code === 86) return 'Snow';
  if (code < 90) return 'Rain showers';
  return 'Thunderstorms';
}
function weatherIcon(code) {
  if (code === null) return '';
  const sun = `<g fill='#ffbb32' stroke='#ffb42a' stroke-width='4' stroke-linecap='round'><circle r='16'/><path d='M0-28v5M0 23v5M-28 0h5M23 0h5M-20-20l4 4M16 16l4 4M-20 20l4-4M16-16l4-4'/></g>`;
  const cloud = `<path fill='${code < 3 ? '#fff' : '#a1bbd5'}' stroke='#86a8c9' stroke-width='1.3' d='M17 55a12 12 0 0 1 0-24 18 18 0 0 1 35 2 11 11 0 1 1 1 22Z'/>`;
  const drops = code >= 90 ? `<path fill='#ffb321' d='M34 41h12L34 54h8L24 71l5-14h-6z'/>` : condition(code) === 'Snow' ? `<path stroke='white' stroke-width='4' d='M20 46h30M35 31v30M24 35l22 22M24 57l22-22'/>` : `<path stroke='#408ae2' stroke-width='4' stroke-linecap='round' d='M21 60l-3 6M36 60l-3 6M51 60l-3 6'/>`;
  return `<svg viewBox='0 0 72 72' aria-hidden='true'><g transform='${code ? 'translate(28 28) scale(.9)' : 'translate(36 36) scale(1.15)'}'>${code <= 2 ? sun : ''}</g>${code ? cloud : ''}${code >= 50 ? drops : ''}</svg>`;
}
// [CHG-20261231-04] Keep focus on Retry when the panel is redrawn
function setWeather(html) {
  const retryFocused = document.activeElement?.id === 'retry';
  el('weather').innerHTML = html;
  if (retryFocused) (el('retry') ?? selectedDay()).focus({preventScroll:true});
}
function showWeather() {
  const info = forecast[selected];
  const activity = el('activity');
  const rain = el('rain');
  // [CHG-20261231-01] Old data is shown after a failed refresh
  const stale = refreshFailed && Object.keys(forecast).length > 0;
  const staleStatus = `<div class='status'>Couldn't refresh. <button id='retry'>${loading ? 'Retrying…' : 'Retry'}</button></div>`;
  if (!info) {
    const start = today();
    const end = asDate(start);
    end.setUTCDate(end.getUTCDate() + forecastDays);
    const inRange = selected >= start && selected < keyOf(end);
    const message = !inRange ? 'Outside forecast range' : loading ? 'Checking the forecast…'
      : Object.keys(forecast).length ? 'No forecast for this day' : 'Weather unavailable';
    // [CHG-20261231-01][CHG-20261231-04] Refresh status without losing focus
    const detail = inRange && !loading ? `<button id='retry'>Retry forecast</button>` : `Daily forecasts cover today and the next ${forecastDays-1} days.`;
    setWeather(`<div class='missing'>${message}</div>${stale && inRange ? staleStatus : `<div class='status'>${detail}</div>`}`);
    activity.textContent = 'Check local conditions before planning outdoor activities.';
    rain.textContent = 'Rain risk unknown. Keep a compact umbrella handy.';
    return;
  }
  const {high,low,code,chance,wind,label} = info;
  const precipitation = chance === null ? 'Rain risk unknown' : `${chance}% precip.`;
  const windSpeed = wind === null ? 'Wind unknown' : `${wind} km/h max`;
  // [CHG-20261231-01][CHG-20261231-04][CHG-20261231-07] "Daily high" label and refresh status
  setWeather(`<div class='reading'>${weatherIcon(code)}<div><strong>${temperature(high,'C')}</strong><small>Daily high</small></div><div><b>${label}</b><small>Low ${temperature(low)}</small></div></div><div class='stats'><span>${icon('drop')}${precipitation}</span><span>${icon('wind')}${windSpeed}</span></div>${stale ? staleStatus : ''}`);
  const icy = label === 'Snow' || label === 'Freezing rain';
  const wet = code >= 50 || chance >= 50;
  // [CHG-20261231-03] Drizzle wording, hot wet days, fog before cold
  const drizzle = label === 'Drizzle';
  const rainPossible = code >= 50 || chance === null || chance >= 20;
  activity.textContent = code >= 90 ? 'Plan indoor activities. Stay indoors if you hear thunder.'
    : wind >= 45 ? 'Strong winds expected. Choose an indoor workout.'
    : icy || (high !== null && high <= 0) ? 'Watch for icy paths. Choose a sheltered route.'
    : high >= 35 ? 'Avoid strenuous activity in the heat. Stay cool and hydrated.'
    : wet && high >= 30 ? (drizzle ? 'Hot with some drizzle. Walk early, carry water and wear a light rain layer.'
      : 'Hot with rain likely. Take it easy, stay under cover and drink plenty of water.')
    : drizzle ? 'Light drizzle. A short walk is fine with a light rain layer.'
    : wet ? 'Try a covered walking route or plan an indoor workout.'
    : [code,high,wind,chance].includes(null) ? 'Forecast incomplete. Check conditions before heading outside.'
    : high >= 30 ? 'Walk early to avoid peak heat. Bring water and sunscreen.'
    : label === 'Foggy' ? 'Visibility may be poor. Stick to familiar paths.'
    : high < 12 ? 'Bundle up for a short walk and take warm breaks.'
    : 'Good outlook for a walk or bike ride. Bring water.';
  // [CHG-20261231-03] Jacket tip only if rain is possible; drizzle wording
  rain.textContent = code >= 90 ? 'Take a rain jacket. Shelter inside a building during storms.'
    : icy ? 'Wear waterproof boots with good grip and a warm coat.'
    : wind >= 35 && rainPossible ? 'Choose a hooded jacket instead of an umbrella in strong winds.'
    : drizzle ? 'Only light drizzle expected. A small umbrella or rain jacket will do.'
    : wet ? 'Pack an umbrella and waterproof shoes for possible showers.'
    : rainPossible ? 'Carry a compact umbrella just in case.'
    : 'Low rain risk. An umbrella is optional.';
}
// [CHG-20261231-01] One handler for both Retry buttons
el('weather').onclick = event => {
  if (event.target.id === 'retry' && !loading) loadWeather();
};
async function request(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error('Weather service unavailable');
  return response.json();
}
function dailyValue(series, index) {
  const value = series?.[index];
  return Number.isFinite(value) ? Math.round(value) : null;
}
// [CHG-20261231-01] Keep old data on failure; only the newest request counts
async function loadWeather() {
  const requestId = ++latestRequest;
  loading = true;
  render();
  const params = new URLSearchParams({latitude:city.latitude,longitude:city.longitude,timezone:city.timezone,forecast_days:forecastDays,
    daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max'});
  try {
    const {daily} = await request('https://api.open-meteo.com/v1/forecast?' + params);
    const next = {};
    daily.time.forEach((key,index) => {
      const code = dailyValue(daily.weather_code,index);
      const high = dailyValue(daily.temperature_2m_max,index);
      const low = dailyValue(daily.temperature_2m_min,index);
      const wind = dailyValue(daily.wind_speed_10m_max,index);
      const chance = dailyValue(daily.precipitation_probability_max,index);
      if ([code,high,low,wind,chance].every(value => value === null)) return;
      next[key] = {code,label:condition(code),high,low,wind,chance};
    });
    if (!Object.keys(next).length) throw new Error('Forecast is empty');
    if (requestId !== latestRequest) return;
    forecast = next;
    refreshFailed = false;
  } catch {
    if (requestId !== latestRequest) return;
    refreshFailed = true;
  }
  loading = false;
  render();
}
// [CHG-20261231-02] Move to the new day after midnight
function checkDate() {
  const now = today();
  if (now === currentDay) return;
  if (selected === currentDay) selected = now;
  currentDay = now;
  loadWeather();
}
el('place').onclick = () => el('locations').showModal();
el('searchForm').onsubmit = async event => {
  event.preventDefault();
  const list = el('results');
  const submit = event.submitter;
  submit.disabled = true;
  list.textContent = 'Searching…';
  try {
    const {results} = await request('https://geocoding-api.open-meteo.com/v1/search?count=6&name=' + encodeURIComponent(el('query').value.trim()));
    list.textContent = results?.length ? '' : 'No cities found. Try another name.';
    for (const place of results ?? []) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = [...new Set([place.name,place.admin1,place.country].filter(Boolean))].join(', ');
      choice.onclick = () => {
        const followToday = selected === today();
        if (!save(cityKey,place)) {
          list.textContent = saveFailed;
          return;
        }
        city = place;
        // [CHG-20261231-01][CHG-20261231-02] Clear old city data, reset today
        forecast = {};
        refreshFailed = false;
        currentDay = today();
        if (followToday) selected = currentDay;
        el('locations').close();
        loadWeather();
      };
      list.append(choice);
    }
  } catch { list.textContent = 'City search unavailable. Check your connection and try again.'; }
  finally { submit.disabled = false; }
};
window.addEventListener('storage',event => {
  if (event.key !== entryKey && event.key !== null) return;
  syncEntries();
  render();
});
syncEntries();
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);
// [CHG-20261231-02] Check the date every minute and when the tab is shown
setInterval(checkDate, 60 * 1000);
document.addEventListener('visibilitychange',() => { if (!document.hidden) checkDate(); });
