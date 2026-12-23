(() => {
  const $ = id => document.getElementById(id);
  const cities = [
    ["الرياض","Riyadh",24.7136,46.6753,"Asia/Riyadh"],
    ["مكة المكرمة","Mecca",21.4225,39.8262,"Asia/Riyadh"],
    ["المدينة المنورة","Medina",24.4672,39.6111,"Asia/Riyadh"],
    ["جدة","Jeddah",21.4858,39.1925,"Asia/Riyadh"],
    ["القاهرة","Cairo",30.0444,31.2357,"Africa/Cairo"],
    ["الرباط","Rabat",34.0209,-6.8416,"Africa/Casablanca"],
    ["الجزائر","Algiers",36.7538,3.0588,"Africa/Algiers"],
    ["تونس","Tunis",36.8065,10.1815,"Africa/Tunis"],
    ["دبي","Dubai",25.2048,55.2708,"Asia/Dubai"],
    ["أبوظبي","Abu Dhabi",24.4539,54.3773,"Asia/Dubai"],
    ["الدوحة","Doha",25.2854,51.531,"Asia/Qatar"],
    ["الكويت","Kuwait",29.3759,47.9774,"Asia/Kuwait"],
    ["المنامة","Manama",26.2235,50.5876,"Asia/Bahrain"],
    ["مسقط","Muscat",23.588,58.3829,"Asia/Muscat"],
    ["عمّان","Amman",31.9539,35.9106,"Asia/Amman"],
    ["القدس","Jerusalem",31.7683,35.2137,"Asia/Jerusalem"],
    ["بغداد","Baghdad",33.3152,44.3661,"Asia/Baghdad"],
    ["إسطنبول","Istanbul",41.0082,28.9784,"Europe/Istanbul"],
    ["لندن","London",51.5074,-0.1278,"Europe/London"],
    ["باريس","Paris",48.8566,2.3522,"Europe/Paris"],
    ["نيويورك","New York",40.7128,-74.006,"America/New_York"]
  ].map(([name,en,lat,lon,zone]) => ({name,en,lat,lon,zone}));
  const defaults = {method:"makkah", madhab:"1", format:"24", highLat:"angle"};
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const validLoc = l => {
    try {
      if (!l || typeof l.name !== "string" || !Number.isFinite(l.lat) || !Number.isFinite(l.lon)
          || Math.abs(l.lat)>90 || Math.abs(l.lon)>180 || !l.zone) return false;
      new Intl.DateTimeFormat("en", {timeZone:l.zone});
      return true;
    } catch { return false; }
  };
  const storedLoc = read("salati.location", cities[0]);
  let loc = validLoc(storedLoc) ? storedLoc : cities[0];
  let settings = {...defaults, ...read("salati.settings", {})};
  if (!PrayerCalc.methods[settings.method]) settings.method = defaults.method;
  if (!["1","2"].includes(settings.madhab)) settings.madhab = "1";
  if (!["12","24"].includes(settings.format)) settings.format = "24";
  if (!["angle","middle","seventh"].includes(settings.highLat)) settings.highLat = "angle";
  const names = {fajr:"الفجر", sunrise:"الشروق", dhuhr:"الظهر", asr:"العصر", maghrib:"المغرب", isha:"العشاء"};
  const icons = {fajr:"☾", sunrise:"☀", dhuhr:"☼", asr:"◐", maghrib:"◒", isha:"✦"};
  const keys = Object.keys(names);
  const prayers = keys.filter(k => k !== "sunrise");
  let monthOffset = 0, lastDay = "", monthRows = [], cachedTimes, cachedTomorrow;
  const sameDate = (a,b) => a.join("-") === b.join("-");
  function time(ms) {
    if (ms == null || !Number.isFinite(ms)) return "—";
    return new Intl.DateTimeFormat("en-GB", {timeZone:loc.zone, hour:"2-digit", minute:"2-digit", hourCycle:settings.format==="12"?"h12":"h23"}).format(ms);
  }
  function dateObj(date) { return new Date(Date.UTC(date[0], date[1]-1, date[2], 12)); }
  function calendarLabel(date, options) {
    return new Intl.DateTimeFormat("ar", {...options, timeZone:"UTC"}).format(dateObj(date));
  }
  function showDate(date) {
    const greg = calendarLabel(date, {weekday:"long", day:"numeric", month:"long", year:"numeric", calendar:"gregory"});
    let hijri = "";
    try { hijri = calendarLabel(date, {day:"numeric", month:"long", year:"numeric", calendar:"islamic-umalqura"}); } catch {}
    $("dateLabel").textContent = greg + (hijri ? " · " + hijri : "");
  }
  function renderDay(date) {
    cachedTimes = PrayerCalc.calculate(date, loc, settings);
    cachedTomorrow = PrayerCalc.calculate(PrayerCalc.shiftDate(date, 1), loc, settings);
    showDate(date);
    $("locationName").textContent = loc.name;
    $("methodLabel").textContent = PrayerCalc.methods[settings.method].name;
    $("prayerGrid").replaceChildren();
    for (const key of keys) {
      const card = document.createElement("article");
      card.className = "prayer-card";
      card.dataset.key = key;
      const symbol = document.createElement("span");
      symbol.className = "symbol"; symbol.textContent = icons[key]; symbol.setAttribute("aria-hidden","true");
      const name = document.createElement("span");
      name.className = "prayer-name"; name.textContent = names[key];
      const t = document.createElement("span");
      t.className = "time"; t.textContent = time(cachedTimes[key]);
      card.append(symbol, name, t);
      $("prayerGrid").append(card);
    }
    const bearing = PrayerCalc.qibla(loc.lat, loc.lon);
    $("qiblaText").textContent = "اتجاه القبلة من " + loc.name + " هو " + bearing.toFixed(1) + "°";
    $("needle").style.transform = "rotate(" + bearing + "deg)";
  }
  function tick() {
    const now = Date.now();
    const date = PrayerCalc.dateParts(now, loc.zone);
    if (date.join("-") !== lastDay) {
      lastDay = date.join("-");
      renderDay(date);
      renderMonth();
    }
    const upcoming = prayers.map(k => ({key:k, ms:cachedTimes[k]}))
      .filter(x => x.ms !== null && x.ms > now).sort((a,b) => a.ms-b.ms)[0]
      || prayers.map(k => ({key:k, ms:cachedTomorrow[k]}))
        .filter(x => x.ms !== null && x.ms > now).sort((a,b) => a.ms-b.ms)[0];
    document.querySelectorAll(".prayer-card").forEach(c => c.classList.toggle("current", !!upcoming && c.dataset.key===upcoming.key));
    $("nextName").textContent = upcoming ? names[upcoming.key] : "غير متاحة";
    if (!upcoming) { $("countdown").textContent = "--:--:--"; return; }
    const sec = Math.max(0, Math.ceil((upcoming.ms-now)/1000));
    const pad = n => String(n).padStart(2,"0");
    $("countdown").textContent = pad(Math.floor(sec/3600)) + ":" + pad(Math.floor(sec%3600/60)) + ":" + pad(sec%60);
  }
  function refresh() { lastDay = ""; tick(); }
  function renderMonth() {
    const today = PrayerCalc.dateParts(Date.now(), loc.zone);
    const start = new Date(Date.UTC(today[0], today[1]-1+monthOffset, 1));
    const year = start.getUTCFullYear(), month = start.getUTCMonth()+1;
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    $("monthLabel").textContent = calendarLabel([year,month,1], {month:"long",year:"numeric",calendar:"gregory"});
    $("monthBody").replaceChildren(); monthRows = [];
    const fragment = document.createDocumentFragment();
    for (let day=1; day<=days; day++) {
      const date = [year,month,day], times = PrayerCalc.calculate(date, loc, settings);
      const values = keys.map(k => time(times[k]));
      const iso = year + "-" + String(month).padStart(2,"0") + "-" + String(day).padStart(2,"0");
      monthRows.push([iso, ...values]);
      const tr = document.createElement("tr");
      if (sameDate(date,today)) tr.className = "today";
      for (const val of [calendarLabel(date,{day:"numeric",month:"short",calendar:"gregory"}),...values]) {
        const td = document.createElement("td"); td.textContent = val; tr.append(td);
      }
      fragment.append(tr);
    }
    $("monthBody").append(fragment);
  }
  function setLocation(value) {
    if (!validLoc(value)) return;
    loc = value; save("salati.location", loc); monthOffset = 0;
    $("locationDialog").close(); refresh();
  }
  $("locationOpen").addEventListener("click", () => {
    $("citySearch").value = ""; $("locationStatus").textContent = "";
    showResults(cities.slice(0,6)); $("locationDialog").showModal();
  });
  function showResults(list) {
    $("cityResults").replaceChildren();
    for (const city of list) {
      const b = document.createElement("button"); b.className = "result";
      b.textContent = city.name + (city.country ? " · " + city.country : "");
      b.addEventListener("click", () => setLocation(city)); $("cityResults").append(b);
    }
  }
  let searchId = 0;
  async function search() {
    const query = $("citySearch").value.trim();
    const id = ++searchId;
    if (!query) { showResults(cities.slice(0,6)); return; }
    const local = cities.filter(c => (c.name+" "+c.en).toLowerCase().includes(query.toLowerCase()));
    showResults(local);
    $("locationStatus").textContent = local.length ? "" : "جارٍ البحث عن المدينة…";
    try {
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=8&language=ar&format=json&name=" + encodeURIComponent(query));
      if (!response.ok) throw new Error("search");
      const data = await response.json();
      if (id !== searchId) return;
      const remote = (data.results || []).map(c => ({name:c.name, country:c.country, lat:c.latitude, lon:c.longitude, zone:c.timezone})).filter(validLoc);
      const combined = [...local];
      for (const c of remote) if (!combined.some(x => Math.abs(x.lat-c.lat)<0.05 && Math.abs(x.lon-c.lon)<0.05)) combined.push(c);
      showResults(combined);
      $("locationStatus").textContent = combined.length ? "" : "لم نعثر على مدينة. جرّب اسمًا آخر.";
    } catch {
      if (id === searchId) $("locationStatus").textContent = local.length ? "" : "تعذر البحث عبر الإنترنت. جرّب إحدى المدن المتاحة.";
    }
  }
  $("searchButton").addEventListener("click", search);
  $("citySearch").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); search(); } });
  $("geoButton").addEventListener("click", () => {
    if (!navigator.geolocation) { $("locationStatus").textContent = "تحديد الموقع غير متاح في هذا المتصفح."; return; }
    $("locationStatus").textContent = "جارٍ تحديد الموقع…";
    navigator.geolocation.getCurrentPosition(pos => {
      const {latitude:lat, longitude:lon} = pos.coords;
      // Browser timezone is used for GPS coordinates.
      setLocation({name:"موقعي الحالي",lat,lon,zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
    }, () => { $("locationStatus").textContent = "تعذر تحديد الموقع. اختر مدينتك من البحث."; },
    {timeout:12000, maximumAge:300000});
  });
  for (const [key, method] of Object.entries(PrayerCalc.methods)) {
    const option = document.createElement("option"); option.value = key; option.textContent = method.name; $("method").append(option);
  }
  $("settingsOpen").addEventListener("click", () => {
    for (const k of Object.keys(defaults)) $(k).value = settings[k];
    $("settingsDialog").showModal();
  });
  $("saveSettings").addEventListener("click", () => {
    for (const k of Object.keys(defaults)) settings[k] = $(k).value;
    save("salati.settings",settings); $("settingsDialog").close(); refresh();
  });
  $("prevMonth").addEventListener("click", () => { monthOffset--; renderMonth(); });
  $("nextMonth").addEventListener("click", () => { monthOffset++; renderMonth(); });
  $("exportCsv").addEventListener("click", () => {
    const rows = [["التاريخ", ...keys.map(k => names[k])], ...monthRows];
    const csv = "\ufeff" + rows.map(row => row.map(v => '"' + String(v).replaceAll('"','""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
    const a = document.createElement("a"); a.href = url; a.download = "salati4now-" + monthRows[0][0].slice(0,7) + ".csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.querySelectorAll(".navlink").forEach(link => link.addEventListener("click", () => {
    document.querySelectorAll(".navlink").forEach(l => l.classList.toggle("active",l===link));
  }));
  refresh();
  setInterval(tick, 1000);
})();
