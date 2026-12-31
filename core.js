// [CHG-20261231-001] Shared helpers, storage and data rules. Every other script builds on this file.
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
let city = read(cityKey) ?? {name:'Kuala Lumpur',latitude:3.139,longitude:101.687,timezone:'Asia/Kuala_Lumpur'};
let entries = [];
// [CHG-20261231-002] Repeat rules (type 'Series'). Stored with the entries, but never listed as entries.
let series = [];

// [CHG-20261231-002] Days are 'YYYY-MM-DD' and times 'HH:MM', as a clock in the entry's time zone shows them.
const today = () => new Date().toLocaleDateString('sv-SE',{timeZone:city.timezone});
const asDate = key => new Date(key + 'T12:00:00Z');
const keyOf = date => date.toISOString().slice(0,10);
const format = (date,options) => date.toLocaleDateString('en-US',{...options,timeZone:'UTC'});
const addDays = (key,days) => keyOf(new Date(asDate(key).getTime() + days * 86400000));
const zoneOf = entry => entry.location?.timezone || city.timezone;
// The exact moment of a day and time in a time zone, allowing for daylight saving
function instantOf(date, time, timeZone) {
  const wall = Date.parse(`${date}T${time}Z`);
  const offset = at => Date.parse(new Date(at).toLocaleString('sv-SE',{timeZone}).replace(' ','T') + 'Z') - at;
  return wall - offset(wall - offset(wall));
}
const startsAt = entry => entry.time ? instantOf(entry.date,entry.time,zoneOf(entry)) : null;
// A task is overdue after its deadline, or else once its scheduled day ends.
const dueAt = entry => instantOf(entry.deadlineDate || entry.date,entry.deadlineDate && entry.deadlineTime || '24:00',zoneOf(entry));
const isOverdue = (entry,now = Date.now()) => entry.type === 'Task' && !entry.done && !entry.skipped && now >= dueAt(entry);

// [CHG-20261231-002] Gives a task every field, with the default where one is missing or invalid.
// Notes, and fields this version doesn't know, are left as they are.
const normalise = (() => {
  const day = /^\d{4}-\d\d-\d\d$/;
  const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;
  const textOf = value => typeof value === 'string' ? value : '';
  const matching = (value,pattern) => pattern.test(textOf(value)) ? value : '';
  const minutesOf = value => Number.isInteger(value) && value >= 0 && value <= 1440 ? value : null;
  const checklistOf = list => (Array.isArray(list) ? list : [])
    .map((step,index) => ({...step,id:step?.id || `step-${index}`,text:textOf(step?.text),done:!!step?.done}));
  const planBOf = plan => plan && typeof plan === 'object' ? {...plan,
    title:textOf(plan.title),
    checklist:checklistOf(plan.checklist),
    destination:textOf(plan.destination),
    preparationMinutes:minutesOf(plan.preparationMinutes),
    travelMinutes:minutesOf(plan.travelMinutes)
  } : null;
  function locationOf(place) {
    if (!Number.isFinite(place?.latitude) || !Number.isFinite(place.longitude) || !textOf(place.timezone)) return null;
    try { new Intl.DateTimeFormat('en',{timeZone:place.timezone}); return place; } catch { return null; }
  }
  return record => {
    if (record.type !== 'Task') return record;
    const planB = planBOf(record.planB);
    return {...record,
      done:!!record.done,
      time:matching(record.time,clockTime),
      deadlineDate:matching(record.deadlineDate,day),
      deadlineTime:matching(record.deadlineTime,clockTime),
      priority:['Low','High'].includes(record.priority) ? record.priority : 'Normal',
      checklist:checklistOf(record.checklist),
      preparationMinutes:minutesOf(record.preparationMinutes),
      travelMinutes:minutesOf(record.travelMinutes),
      bufferMinutes:minutesOf(record.bufferMinutes),
      destination:textOf(record.destination),
      outdoor:record.outdoor === true,
      location:locationOf(record.location),
      rainThreshold:Number.isFinite(record.rainThreshold) && record.rainThreshold >= 0 && record.rainThreshold <= 100 ? record.rainThreshold : 50,
      planB,
      activePlan:planB && record.activePlan === 'B' ? 'B' : 'A',
      rainDismissed:textOf(record.rainDismissed),
      skipped:record.skipped === true,
      seriesId:textOf(record.seriesId),
      occurrenceDate:matching(record.occurrenceDate,day)
    };
  };
})();
// [CHG-20261231-002] The plan in use: A is the task's own fields, B is task.planB. Screens and links read this.
function planOf(entry) {
  const planB = entry.activePlan === 'B' ? entry.planB : null;
  const plan = planB ?? entry;
  return {
    name:planB ? 'B' : 'A',
    title:planB?.title || entry.text,
    checklist:plan.checklist ?? [],
    destination:plan.destination ?? '',
    preparationMinutes:plan.preparationMinutes ?? null,
    travelMinutes:plan.travelMinutes ?? null,
    bufferMinutes:entry.bufferMinutes ?? null,
    outdoor:!planB && !!entry.outdoor
  };
}
// A copy of the task with a new checklist for the plan in use
const setChecklist = (entry,checklist) => planOf(entry).name === 'B'
  ? {...entry,planB:{...entry.planB,checklist}}
  : {...entry,checklist};

function readEntries() {
  const stored = read(entryKey,[]);
  if (!Array.isArray(stored)) return null;
  return stored.map((item,index) => ({id:`legacy-${index}`,revision:0,...item}));
}
function setRecords(records) {
  series = records.filter(item => item.type === 'Series');
  entries = records.filter(item => item.type !== 'Series').map(normalise);
}
function syncEntries() {
  const latest = readEntries();
  if (latest) setRecords(latest);
  el('agendaError').textContent = latest ? '' : 'Could not read your entries. Check browser storage and reload.';
}
// [CHG-20261231-002] One locked, all-or-nothing save. mutate() edits the stored list, or returns 'conflict' to cancel.
async function changeEntries(mutate) {
  const commit = () => {
    const latest = readEntries();
    if (!latest) return 'failed';
    if (mutate(latest) === 'conflict') {
      setRecords(readEntries());
      return 'conflict';
    }
    if (!save(entryKey,latest)) return 'failed';
    setRecords(latest);
    return 'saved';
  };
  try {
    return navigator.locks ? await navigator.locks.request(entryKey,commit) : commit();
  } catch { return 'failed'; }
}
// [CHG-20261231-002] A repeat not saved yet can be saved only while its rule still has that day free.
function repeatOpen(records,{seriesId,occurrenceDate}) {
  const rule = records.find(item => item.id === seriesId);
  return !!rule && !rule.excluded?.includes(occurrenceDate) && !(rule.until && occurrenceDate > rule.until)
    && !records.some(item => item.seriesId === seriesId && item.occurrenceDate === occurrenceDate);
}
// [CHG-20261231-008] The record to save for a new or edited entry. The recurrence engine uses it too.
function recordFor(original, replacement) {
  const {virtual,...fields} = replacement;
  const record = {...fields,id:original?.id ?? crypto.randomUUID(),revision:(original?.revision ?? 0) + 1};
  // [CHG-20261231-002] A timed task keeps the city it was planned in, so changing city never moves it.
  if (record.type === 'Task' && (record.time || record.deadlineDate || record.outdoor)) {
    record.location ??= {name:city.name,latitude:city.latitude,longitude:city.longitude,timezone:city.timezone};
  }
  return record;
}
// Adds (original is null), replaces, or deletes (replacement is null) one record.
function changeEntry(original, replacement) {
  return changeEntries(latest => {
    const index = original ? latest.findIndex(item => item.id === original.id) : -1;
    const unsaved = original?.virtual && index < 0;
    if (unsaved ? !repeatOpen(latest,original) : original && latest[index]?.revision !== original.revision) return 'conflict';
    if (!replacement) {
      if (index >= 0) latest.splice(index,1);
      return;
    }
    const record = recordFor(original,replacement);
    if (index < 0) latest.push(record);
    else latest[index] = record;
  });
}
// [CHG-20261231-002] Saved entries, plus repeats that are not saved yet
const entriesBetween = (from,to) => [
  ...entries.filter(item => item.date >= from && item.date <= to),
  ...recurrenceEngine.upcoming(from,to).map(normalise)
];
const entriesOn = date => entriesBetween(date,date);
