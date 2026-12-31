// Travel and preparation engine. Pure functions: no page, storage or network access.
const travelEngine = (() => {
  // [CHG-20261231-301] Preparation calculator
  const defaults = Object.freeze({travelMinutes:0,preparationMinutes:15,bufferMinutes:10});
  const maxMinutes = 24 * 60;
  // A missing value gets the fallback. An invalid one gives null.
  function readMinutes(value, fallback) {
    if (value === undefined || value === null || value === '') return fallback;
    const minutes = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : NaN;
    return Number.isInteger(minutes) && minutes >= 0 && minutes <= maxMinutes ? minutes : null;
  }
  // Wall-clock values are calculated as UTC, so the device's timezone cannot shift them.
  function readStart(date, time) {
    const start = new Date(`${date}T${time}:00Z`);
    // The round trip rejects wrong formats and dates such as 30 February.
    return !Number.isNaN(start.getTime()) && start.toISOString().startsWith(`${date}T${time}:`) ? start : null;
  }
  function stamp(moment) {
    const iso = moment.toISOString();
    return {date:iso.slice(0,10),time:iso.slice(11,16)};
  }
  function departureTimes({date,time,travelMinutes,preparationMinutes,bufferMinutes} = {}) {
    const start = readStart(date,time);
    const travel = readMinutes(travelMinutes,defaults.travelMinutes);
    const preparation = readMinutes(preparationMinutes,defaults.preparationMinutes);
    const buffer = readMinutes(bufferMinutes,defaults.bufferMinutes);
    if (!start || [travel,preparation,buffer].includes(null)) return null;
    const leave = new Date(start - (travel + buffer) * 60000);
    return {leaveAt:stamp(leave),startPreparingAt:stamp(new Date(leave - preparation * 60000))};
  }
  // '17:50' becomes '5:50 PM'
  function formatTime(time) {
    const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    return parts ? `${parts[1] % 12 || 12}:${parts[2]} ${parts[1] < 12 ? 'AM' : 'PM'}` : null;
  }

  // [CHG-20261231-302] City traffic link
  function trafficUrl(city) {
    const {latitude,longitude} = city ?? {};
    const valid = (value,limit) => Number.isFinite(value) && Math.abs(value) <= limit;
    if (!valid(latitude,90) || !valid(longitude,180)) return null;
    const url = new URL('https://www.google.com/maps/@?api=1&map_action=map');
    url.searchParams.set('center',`${latitude},${longitude}`);
    url.searchParams.set('zoom','12');
    url.searchParams.set('layer','traffic');
    return url.href;
  }

  // [CHG-20261231-303] Driving route link. No origin, so Google Maps chooses the start.
  function routeUrl(destination) {
    const place = typeof destination === 'string' ? destination.trim() : '';
    if (!place) return null;
    const url = new URL('https://www.google.com/maps/dir/?api=1');
    url.searchParams.set('destination',place);
    url.searchParams.set('travelmode','driving');
    return url.href;
  }

  return Object.freeze({defaults,readMinutes,departureTimes,formatTime,trafficUrl,routeUrl});
})();
