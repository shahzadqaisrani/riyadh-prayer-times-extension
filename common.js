// Shared prayer-time logic (used by popup and background).
// Requires lib/adhan.umd.min.js to be loaded first (global `adhan`).

const RPT = (() => {
  const SITE = "https://riyadhsalahtimes.com/";
  const RIYADH = { lat: 24.7136, lng: 46.6753, tz: "Asia/Riyadh", label: "Riyadh" };

  const DEFAULTS = {
    locationMode: "riyadh",   // "riyadh" | "gps"
    gps: null,                // { lat, lng, tz, savedAt }
    fiqh: "standard",         // "standard" (Shafi'i, Maliki, Hanbali) | "hanafi"
    method: "UmmAlQura",
    reminders: false
  };

  const METHODS = {
    UmmAlQura: "Umm al-Qura (Saudi Arabia)",
    MuslimWorldLeague: "Muslim World League",
    Egyptian: "Egyptian General Authority",
    Karachi: "University of Islamic Sciences, Karachi",
    NorthAmerica: "ISNA (North America)",
    Dubai: "Dubai (UAE)",
    Qatar: "Qatar",
    Kuwait: "Kuwait",
    Turkey: "Diyanet (Turkey)",
    Singapore: "Singapore",
    MoonsightingCommittee: "Moonsighting Committee"
  };

  const PRAYERS = [
    { key: "fajr", en: "Fajr", ar: "الفجر" },
    { key: "sunrise", en: "Sunrise", ar: "الشروق" },
    { key: "dhuhr", en: "Dhuhr", ar: "الظهر" },
    { key: "asr", en: "Asr", ar: "العصر" },
    { key: "maghrib", en: "Maghrib", ar: "المغرب" },
    { key: "isha", en: "Isha", ar: "العشاء" }
  ];

  async function loadSettings() {
    const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
    return { ...DEFAULTS, ...s };
  }

  // Which place the times are for, based on the settings.
  function place(settings) {
    if (settings.locationMode === "gps" && settings.gps) {
      return { lat: settings.gps.lat, lng: settings.gps.lng, tz: settings.gps.tz, label: "My location" };
    }
    return RIYADH;
  }

  // Calendar date of `date` in time zone `tz`.
  function ymdIn(tz, date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const get = (t) => Number(parts.find((p) => p.type === t).value);
    return { y: get("year"), m: get("month"), d: get("day") };
  }

  function hijriMonth(tz, date) {
    return Number(new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      timeZone: tz, month: "numeric"
    }).format(date));
  }

  // Prayer times for the local day that is `offsetDays` from today at that place.
  function timesFor(settings, offsetDays = 0, now = new Date()) {
    const pl = place(settings);
    const { y, m, d } = ymdIn(pl.tz, now);
    const day = new Date(y, m - 1, d + offsetDays);

    const make = adhan.CalculationMethod[settings.method] || adhan.CalculationMethod.UmmAlQura;
    const params = make();
    params.madhab = settings.fiqh === "hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;

    // Umm al-Qura: Isha is 120 min after Maghrib during Ramadan (90 otherwise).
    if (settings.method === "UmmAlQura") {
      const midday = new Date(Date.UTC(y, m - 1, d + offsetDays, 12));
      if (hijriMonth(pl.tz, midday) === 9) params.ishaInterval = 120;
    }

    const pt = new adhan.PrayerTimes(new adhan.Coordinates(pl.lat, pl.lng), day, params);
    return PRAYERS.map((p) => ({ ...p, time: pt[p.key] }));
  }

  // Next actual prayer (sunrise is skipped), looking into tomorrow after Isha.
  function nextPrayer(settings, now = new Date()) {
    const list = [...timesFor(settings, 0, now), ...timesFor(settings, 1, now)]
      .filter((p) => p.key !== "sunrise");
    return list.find((p) => p.time > now);
  }

  function fmtTime(settings, date) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: place(settings).tz, hour: "numeric", minute: "2-digit", hour12: true
    }).format(date);
  }

  function fmtCountdown(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function gregorianLabel(settings, date = new Date()) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: place(settings).tz, weekday: "long", day: "numeric", month: "long", year: "numeric"
    }).format(date);
  }

  function hijriLabel(settings, date = new Date()) {
    return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      timeZone: place(settings).tz, day: "numeric", month: "long", year: "numeric"
    }).format(date);
  }

  function siteLink(path = "") {
    return `${SITE}${path}?utm_source=chrome_extension&utm_medium=popup&utm_campaign=rpt_extension`;
  }

  return {
    DEFAULTS, METHODS, loadSettings, place, timesFor, nextPrayer,
    fmtTime, fmtCountdown, gregorianLabel, hijriLabel, siteLink
  };
})();
