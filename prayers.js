/* Solar position equations use degrees. All event instants are UTC timestamps. */
const PrayerCalc = (() => {
  const rad = Math.PI / 180;
  const sin = x => Math.sin(x * rad), cos = x => Math.cos(x * rad);
  const tan = x => Math.tan(x * rad);
  const clamp = x => Math.max(-1, Math.min(1, x));
  const norm = x => ((x % 360) + 360) % 360;
  const methods = {
    mwl: {name:"رابطة العالم الإسلامي", fajr: 18, isha: 17},
    makkah: {name:"أم القرى", fajr: 18.5, ishaMinutes: 90},
    egypt: {name:"الهيئة المصرية", fajr: 19.5, isha: 17.5},
    isna: {name:"أمريكا الشمالية", fajr: 15, isha: 15},
    karachi: {name:"جامعة كراتشي", fajr: 18, isha: 18},
    dubai: {name:"دبي", fajr: 18.2, isha: 18.2}
  };
  function solar(ms) {
    const t = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
    const l = norm(280.46646 + t * (36000.76983 + 0.0003032 * t));
    const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const c = sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t))
      + sin(2*m) * (0.019993 - 0.000101*t) + sin(3*m) * 0.000289;
    const omega = 125.04 - 1934.136*t;
    const lambda = l + c - 0.00569 - 0.00478*sin(omega);
    const eps = 23 + (26 + (21.448 - t*(46.815 + t*(0.00059-t*0.001813)))/60)/60
      + 0.00256*cos(omega);
    const decl = Math.asin(clamp(sin(eps)*sin(lambda))) / rad;
    const y = Math.pow(Math.tan(eps*rad/2), 2);
    const eq = 4/rad * (y*sin(2*l) - 2*e*sin(m) + 4*e*y*sin(m)*cos(2*l)
      - 0.5*y*y*sin(4*l) - 1.25*e*e*sin(2*m));
    return {decl, eq};
  }
  function dateParts(ms, zone) {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:zone, year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(ms);
    const get = key => Number(parts.find(p => p.type === key).value);
    return [get("year"), get("month"), get("day")];
  }
  function shiftDate(date, days) {
    const d = new Date(Date.UTC(date[0], date[1]-1, date[2]+days));
    return [d.getUTCFullYear(), d.getUTCMonth()+1, d.getUTCDate()];
  }
  function calculate(date, loc, settings) {
    const {lat, lon, zone} = loc;
    let base = Date.UTC(date[0], date[1]-1, date[2]);
    function noon(b) {
      let n = b + (720 - 4*lon)*60000;
      for (let i=0;i<3;i++) n = b + (720 - 4*lon - solar(n).eq)*60000;
      return n;
    }
    // A timezone can place local noon on a neighboring UTC date.
    for (let i=0;i<3;i++) {
      const local = dateParts(noon(base), zone);
      const delta = Date.UTC(...[date[0],date[1]-1,date[2]]) - Date.UTC(local[0],local[1]-1,local[2]);
      if (!delta) break;
      base += delta;
    }
    const midday = noon(base);
    function event(altitude, before) {
      let guess = midday;
      for (let i=0;i<4;i++) {
        const {decl} = solar(guess);
        const denom = cos(lat)*cos(decl);
        const v = (sin(altitude) - sin(lat)*sin(decl))/denom;
        if (!Number.isFinite(v) || v < -1 || v > 1 || Math.abs(denom)<1e-10) return null;
        const hour = Math.acos(clamp(v))/rad;
        guess = midday + (before ? -1 : 1)*hour*4*60000;
        // Adjust for the changing equation of time between noon and the event.
        guess += (solar(midday).eq - solar(guess).eq)*60000;
      }
      return guess;
    }
    const method = methods[settings.method] || methods.mwl;
    const sunrise = event(-0.833, true), sunset = event(-0.833, false);
    const decl = solar(midday).decl;
    const asrAlt = Math.atan(1/(Number(settings.madhab) + tan(Math.abs(lat-decl))))/rad;
    const asr = Math.abs(lat-decl) < 90 ? event(asrAlt, false) : null;
    let fajr = event(-method.fajr, true);
    let ishaDelay = method.ishaMinutes;
    if (settings.method === "makkah") {
      try {
        const month = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {month:"numeric", timeZone:"UTC"})
          .format(Date.UTC(date[0], date[1]-1, date[2], 12));
        if (Number(month) === 9) ishaDelay = 120;
      } catch {}
    }
    let isha = ishaDelay ? (sunset === null ? null : sunset + ishaDelay*60000) : event(-method.isha, false);
    // Limit twilight to a fraction of the night when the sun does not descend far enough.
    if (sunrise !== null && sunset !== null) {
      const night = 86400000 - (sunset - sunrise);
      if (night > 0) {
        const fraction = angle => settings.highLat === "middle" ? 0.5 : settings.highLat === "seventh" ? 1/7 : angle/60;
        const earliest = sunrise - night*fraction(method.fajr);
        if (fajr === null || fajr < earliest) fajr = earliest;
        if (!method.ishaMinutes) {
          const latest = sunset + night*fraction(method.isha);
          if (isha === null || isha > latest) isha = latest;
        }
      }
    }
    return {fajr, sunrise, dhuhr: midday, asr, maghrib: sunset, isha};
  }
  function qibla(lat, lon) {
    const delta = (39.8262-lon)*rad;
    const y = Math.sin(delta)*cos(21.4225);
    const x = cos(lat)*sin(21.4225)-sin(lat)*cos(21.4225)*Math.cos(delta);
    return norm(Math.atan2(y,x)/rad);
  }
  return {methods, dateParts, shiftDate, calculate, qibla};
})();
