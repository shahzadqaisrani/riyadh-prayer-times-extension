// Service worker: keeps the toolbar badge updated and sends optional reminders.
importScripts("lib/adhan.umd.min.js", "common.js");

const REMIND_BEFORE_MIN = 10;

async function tick() {
  const settings = await RPT.loadSettings();
  const now = new Date();
  const next = RPT.nextPrayer(settings, now);
  if (!next) return;

  const where = RPT.place(settings).label;
  const mins = Math.ceil((next.time - now) / 60000);
  const badge = mins >= 60 ? `${Math.floor(mins / 60)}h` : `${mins}m`;
  await chrome.action.setBadgeText({ text: badge });
  await chrome.action.setBadgeBackgroundColor({ color: "#0F5F4A" });
  await chrome.action.setTitle({
    title: `Next: ${next.en} at ${RPT.fmtTime(settings, next.time)} (${where}) – in ${mins} min`
  });

  const { lastNotified = "" } = await chrome.storage.local.get("lastNotified");
  const id = `${next.key}-${next.time.toISOString()}`;
  if (settings.reminders && mins <= REMIND_BEFORE_MIN && mins > 0 && lastNotified !== id) {
    chrome.notifications.create(id, {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: `${next.en} in ${mins} min`,
      message: `${next.en} (${next.ar}) – ${where} – at ${RPT.fmtTime(settings, next.time)}.`,
      priority: 1
    });
    await chrome.storage.local.set({ lastNotified: id });
  }
}

function schedule() {
  chrome.alarms.create("tick", { periodInMinutes: 1 });
  tick();
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "tick") tick(); });
chrome.storage.onChanged.addListener(() => tick());
chrome.runtime.onMessage.addListener((msg) => { if (msg === "refresh") tick(); });
chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: RPT.siteLink() });
});
