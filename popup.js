const $ = (id) => document.getElementById(id);
let settings = { ...RPT.DEFAULTS };

async function save(patch) {
  settings = { ...settings, ...patch };
  await chrome.storage.local.set(patch);
  render();
}

function render() {
  const now = new Date();
  const pl = RPT.place(settings);
  const today = RPT.timesFor(settings, 0, now);
  const next = RPT.nextPrayer(settings, now);

  $("dates").textContent = `${RPT.gregorianLabel(settings, now)} · ${RPT.hijriLabel(settings, now)}`;
  $("placeLabel").textContent = pl.label;

  if (next) {
    $("nextName").textContent = next.en;
    $("nextAr").textContent = next.ar;
    $("countdown").textContent = RPT.fmtCountdown(next.time - now);
    $("nextAt").textContent = `at ${RPT.fmtTime(settings, next.time)}`;
  }

  const list = $("list");
  list.textContent = "";
  for (const p of today) {
    const li = document.createElement("li");
    if (p.key === "sunrise") li.classList.add("muted");
    if (next && p.key === next.key && p.time.getTime() === next.time.getTime()) li.classList.add("active");

    const names = document.createElement("span");
    names.className = "names";
    const en = document.createElement("span");
    en.textContent = p.en;
    const ar = document.createElement("span");
    ar.className = "ar";
    ar.textContent = p.ar;
    names.append(en, ar);

    const t = document.createElement("time");
    t.textContent = RPT.fmtTime(settings, p.time);

    li.append(names, t);
    list.append(li);
  }

  const fiqhName = settings.fiqh === "hanafi" ? "Hanafi" : "Standard";
  $("footer").textContent =
    `${RPT.METHODS[settings.method]} · Asr: ${fiqhName} · Times in ${pl.label === "Riyadh" ? "Riyadh time (AST)" : pl.tz}`;
}

function renderSettings() {
  document.querySelectorAll('input[name="loc"]').forEach((r) => {
    r.checked = r.value === settings.locationMode;
  });
  $("gpsRow").hidden = settings.locationMode !== "gps";
  $("gpsInfo").textContent = settings.gps
    ? `${settings.gps.lat.toFixed(3)}, ${settings.gps.lng.toFixed(3)}`
    : "No location saved yet";
  $("fiqh").value = settings.fiqh;
  $("method").value = settings.method;
}

function getGps() {
  $("gpsError").hidden = true;
  $("gpsBtn").disabled = true;
  $("gpsBtn").textContent = "Locating…";
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const gps = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        savedAt: Date.now()
      };
      await save({ gps, locationMode: "gps" });
      renderSettings();
      $("gpsBtn").disabled = false;
      $("gpsBtn").textContent = "Update location";
    },
    async (err) => {
      $("gpsError").textContent = "Could not get your location. Allow location access in Chrome and try again.";
      $("gpsError").hidden = false;
      $("gpsBtn").disabled = false;
      $("gpsBtn").textContent = "Update location";
      if (!settings.gps) await save({ locationMode: "riyadh" });
      renderSettings();
    },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
  );
}

async function init() {
  settings = await RPT.loadSettings();

  // Fill the method dropdown.
  for (const [value, label] of Object.entries(RPT.METHODS)) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = label;
    $("method").append(o);
  }

  $("siteLink").href = RPT.siteLink();
  $("reminders").checked = settings.reminders;
  $("reminders").addEventListener("change", (e) => save({ reminders: e.target.checked }));

  $("gear").addEventListener("click", () => {
    const open = $("settings").hidden;
    $("settings").hidden = !open;
    $("gear").setAttribute("aria-expanded", String(open));
  });

  document.querySelectorAll('input[name="loc"]').forEach((r) => {
    r.addEventListener("change", async () => {
      if (r.value === "gps" && !settings.gps) {
        $("gpsRow").hidden = false;
        getGps();
      } else {
        await save({ locationMode: r.value });
        renderSettings();
      }
    });
  });
  $("gpsBtn").addEventListener("click", getGps);
  $("fiqh").addEventListener("change", (e) => save({ fiqh: e.target.value }));
  $("method").addEventListener("change", (e) => save({ method: e.target.value }));

  renderSettings();
  render();
  setInterval(render, 1000);
  chrome.runtime.sendMessage("refresh").catch(() => {});
}

init();
