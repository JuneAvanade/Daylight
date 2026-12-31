// [CHG-20261231-401] Hourly rain chance for timed activities
// activity: {location:{latitude,longitude,timezone}, date:'YYYY-MM-DD', time:'HH:MM', minutes (default 60)}
//   A saved task with a time and location works as it is.
// lookup(activity) reads the cache and never requests anything. It returns
//   {status:'ok'|'partial', chance, stale} or {status:'unavailable', chance:null, reason}
//   'partial': some hours are missing, so the real chance may be higher than shown.
//   reason: 'invalid' | 'not-loaded' | 'loading' | 'failed' | 'out-of-range' | 'missing'
// load(activities,{force}) requests what is needed. It resolves true if the caller should redraw.
// track(location,reply) lets the app's own city request fill the cache.
const rainForecast = (() => {
  const hour = 60 * 60 * 1000;
  // Longer than the app's 30-minute refresh, so that refresh renews the current city first.
  const maxAge = 35 * 60 * 1000;
  const retryAfter = 60 * 1000;
  const places = new Map();
  let requests = 0;

  // Rounded to about 1 km, so nearby saved places share one request.
  const keyFor = ({latitude,longitude}) => `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`;
  function placeFor(location) {
    const key = keyFor(location);
    if (!places.has(key)) places.set(key,{chances:null,first:0,order:0,fetchedAt:0,failedAt:0,pending:null});
    return places.get(key);
  }
  // Exact start and end of the activity, or null without a usable place, date and time
  function spanOf(activity) {
    const {location,date,time,minutes} = activity ?? {};
    if (!Number.isFinite(location?.latitude) || !Number.isFinite(location.longitude) || !location.timezone || !date || !time) return null;
    try {
      const start = instantOf(date,time,location.timezone);
      if (!Number.isFinite(start)) return null;
      return {location,start,end:start + (minutes > 0 ? minutes : 60) * 60 * 1000};
    } catch { return null; }
  }
  // Open-Meteo labels all hours of a reply with one offset, even across clock changes. Removing it gives true instants.
  function store(place,{hourly,utc_offset_seconds}) {
    const chances = hourly.time.map((_,index) => {
      const value = hourly.precipitation_probability[index];
      return Number.isFinite(value) ? value : null;
    });
    if (chances.every(value => value === null)) throw new Error('Forecast is empty');
    Object.assign(place,{chances,first:Date.parse(hourly.time[0] + 'Z') - utc_offset_seconds * 1000});
  }
  function track(location,reply) {
    const place = placeFor(location);
    const order = ++requests;
    const requestedAt = Date.now();
    const done = () => { if (place.pending === pending) place.pending = null; };
    // A late reply to an older request never overrides a newer one.
    const fail = () => {
      if (order > place.order) place.failedAt = Date.now();
      done();
    };
    const keep = data => {
      if (order < place.order) return done();
      try { store(place,data); } catch { return fail(); }
      Object.assign(place,{order,fetchedAt:requestedAt,failedAt:0});
      done();
    };
    const pending = place.pending = reply.then(keep,fail);
    return reply;
  }
  function lookup(activity) {
    const unavailable = reason => ({status:'unavailable',chance:null,reason});
    const span = spanOf(activity);
    if (!span) return unavailable('invalid');
    const place = places.get(keyFor(span.location));
    if (!place?.chances) return unavailable(place?.pending ? 'loading' : place?.failedAt ? 'failed' : 'not-loaded');
    // The value stamped at an hour covers the hour before it: 19:00 means 18:00 to 19:00.
    const from = Math.floor((span.start - place.first) / hour) + 1;
    const to = Math.ceil((span.end - place.first) / hour);
    if (from < 0 || from >= place.chances.length) return unavailable('out-of-range');
    const known = place.chances.slice(from,to + 1).filter(value => value !== null);
    if (!known.length) return unavailable('missing');
    return {
      status:known.length === to - from + 1 ? 'ok' : 'partial',
      chance:Math.max(...known),
      stale:!!place.failedAt || Date.now() - place.fetchedAt >= maxAge
    };
  }
  async function load(activities,{force = false} = {}) {
    const now = Date.now();
    const waits = new Set();
    for (const activity of [activities].flat()) {
      const span = spanOf(activity);
      // Finished activities and ones beyond the forecast need no request.
      if (!span || span.end <= now || span.start >= now + forecastDays * 24 * hour) continue;
      const place = placeFor(span.location);
      if (!place.pending && (force || (now - place.fetchedAt >= maxAge && now - place.failedAt >= retryAfter))) {
        const {latitude,longitude,timezone} = span.location;
        const params = new URLSearchParams({latitude,longitude,timezone,forecast_days:forecastDays,hourly:'precipitation_probability'});
        track(span.location,request('https://api.open-meteo.com/v1/forecast?' + params));
      }
      if (place.pending) waits.add(place.pending);
    }
    await Promise.all(waits);
    return waits.size > 0;
  }
  return {lookup,load,track};
})();
