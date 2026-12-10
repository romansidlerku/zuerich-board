// Scriptable widget: next departures at Zürich Hubertus and Siemens.
// Install Scriptable (free, App Store), paste this script in, then add a
// Scriptable widget (medium or large) to the home screen and pick this script.
// Tapping the widget opens WEB_URL (set it to wherever you host index.html).

const WEB_URL = "https://romansidlerku.github.io/zuerich-board/";
const API = "https://transport.opendata.ch/v1/stationboard";

// Each stop shows either everything within `windowMin` minutes or the next `count` departures.
const STOPS = [
  { name: "Hubertus", id: "8591203", limit: 50, windowMin: 30, keep: d =>
      (d.n === "3" && /Klusplatz/.test(d.to)) ||
      (d.n === "33" && /Hegibachplatz|Tiefenbrunnen/.test(d.to)) ||
      (d.n === "83" && /Milchbuck/.test(d.to)) },
  { name: "Albisrank", id: "8591035", limit: 30, count: 3, keep: d => d.n === "89" && /Sihlcity|Strassenverkehrsamt/.test(d.to) },
  { name: "Siemens", id: "8591363", limit: 40, count: 3, keep: d => d.n === "3" && /Klusplatz/.test(d.to) },
];
const COLORS = { "3": "#3aa13c", "33": "#7a4ea3", "83": "#9a6a2a", "89": "#5a6b7d" };

async function loadStop(s) {
  const req = new Request(`${API}?id=${s.id}&limit=${s.limit}`);
  req.timeoutInterval = 15;
  const j = await req.loadJSON();
  return (j.stationboard || []).map(e => {
    const sched = new Date(e.stop.departureTimestamp * 1000);
    const prog = e.stop.prognosis && e.stop.prognosis.departure ? new Date(e.stop.prognosis.departure) : null;
    const delay = typeof e.stop.delay === "number" ? e.stop.delay : 0;
    return { n: String(e.number || "").trim(), to: (e.to || "").replace(/^Zürich,\s*/, ""),
             exp: prog || new Date(sched.getTime() + delay * 60000), delay };
  }).filter(s.keep);
}

const fmt = new DateFormatter(); fmt.dateFormat = "HH:mm";
const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#18202a"));
w.url = WEB_URL;
w.setPadding(10, 12, 10, 12);
const ink = Color.dynamic(new Color("#121820"), new Color("#e8edf2"));
const mut = Color.dynamic(new Color("#5b6673"), new Color("#93a0ae"));

const now = Date.now();
const maxRows = config.widgetFamily === "large" ? 5 : 2;

for (const s of STOPS) {
  const h = w.addText(s.name); h.font = Font.boldSystemFont(13); h.textColor = ink;
  let list = [];
  try { list = (await loadStop(s)).filter(d => d.exp.getTime() >= now - 30000);
        list = s.count ? list.slice(0, s.count) : list.filter(d => d.exp.getTime() <= now + s.windowMin * 60000); }
  catch (e) { const t = w.addText("Couldn't load"); t.font = Font.systemFont(11); t.textColor = Color.red(); continue; }
  if (!list.length) { const t = w.addText(s.count ? "No departures found" : `Nothing in ${s.windowMin} min`); t.font = Font.systemFont(11); t.textColor = mut; }
  for (const d of list.slice(0, maxRows)) {
    const r = w.addStack(); r.centerAlignContent(); r.spacing = 6;
    const b = r.addStack(); b.backgroundColor = new Color(COLORS[d.n] || "#5a6b7d"); b.cornerRadius = 4; b.setPadding(1, 5, 1, 5);
    const bt = b.addText(d.n); bt.font = Font.boldSystemFont(11); bt.textColor = Color.white();
    const dt = r.addText(d.to); dt.font = Font.systemFont(12); dt.textColor = ink; dt.lineLimit = 1;
    r.addSpacer();
    const mins = Math.max(0, Math.round((d.exp - now) / 60000));
    const far = mins > 60;
    const tt = r.addText(mins === 0 ? "now" : far ? "> 60′" : `${mins}′`); tt.font = Font.boldMonospacedSystemFont(12);
    tt.textColor = far ? Color.red() : d.delay > 0 ? Color.orange() : ink;
  }
  w.addSpacer(4);
}
w.addSpacer();
const f = w.addText("Updated " + fmt.string(new Date())); f.font = Font.systemFont(9); f.textColor = mut;
w.refreshAfterDate = new Date(Date.now() + 60 * 1000); // ask iOS to refresh soon; iOS decides the real timing

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
