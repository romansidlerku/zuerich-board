// Hubertus – Scriptable widget for iOS (no title, departures only).
// Shows all departures at Zürich, Hubertus: tram 3 → Klusplatz, bus 33 → Hegibachplatz/Tiefenbrunnen,
// bus 83 → Milchbuck. Times and countdowns already include delays; cancelled trips are red.
// Setup: paste into a new Scriptable script named "Hubertus", add a Scriptable widget
// (large shows the most), then Edit Widget → Script: "Hubertus". Tapping opens the website.

const WEB_URL = "https://romansidlerku.github.io/zuerich-board/";
const API = "https://search.ch/timetable/api/stationboard.json";
const STOP_ID = "8591203"; // Zürich, Hubertus
const keep = d =>
  (d.n === "3" && /Klusplatz/.test(d.to)) ||
  (d.n === "33" && /Hegibachplatz|Tiefenbrunnen/.test(d.to)) ||
  (d.n === "83" && /Milchbuck/.test(d.to));
const COLORS = { "3": "#3aa13c", "33": "#7a4ea3", "83": "#9a6a2a" };

const ink = Color.dynamic(new Color("#121820"), new Color("#e8edf2"));
const mut = Color.dynamic(new Color("#5b6673"), new Color("#93a0ae"));
const red = Color.dynamic(new Color("#c62828"), new Color("#ff6b5e"));
const late = Color.dynamic(new Color("#b86a00"), new Color("#ffb547"));

// "2026-12-10 14:39:00" is Zurich local time; the phone is assumed to be in the same time zone.
function parseTime(str) {
  const [d, t] = str.split(" ");
  const [Y, M, D] = d.split("-").map(Number), [h, m] = t.split(":").map(Number);
  return new Date(Y, M - 1, D, h, m);
}

async function load() {
  const req = new Request(`${API}?stop=${STOP_ID}&limit=60&show_delays=1`);
  req.timeoutInterval = 15;
  const j = await req.loadJSON();
  return (j.connections || []).map(c => {
    const sched = parseTime(c.time), dd = c.dep_delay;
    const cancelled = dd === "X";
    const delay = !cancelled && typeof dd === "string" && /^[+-]\d+$/.test(dd) ? parseInt(dd, 10) : 0;
    return { n: String(c.line || "").trim(), to: ((c.terminal && c.terminal.name) || "").replace(/^Zürich,\s*/, ""),
             sched, exp: new Date(sched.getTime() + delay * 60000), delay, cancelled };
  }).filter(keep);
}

const family = config.widgetFamily || "large";
const maxRows = { small: 6, medium: 7, large: 14, extraLarge: 14 }[family] || 14;
const showClock = family !== "small";
const compact = family === "medium" || family === "small"; // tighter rows so 7 fit in a medium widget
const FS = compact ? 11 : 13, BADGE_H = compact ? 14 : 17;
const now = Date.now();
const fmt = new DateFormatter(); fmt.dateFormat = "HH:mm";

const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#18202a"));
w.url = WEB_URL;
compact ? w.setPadding(6, 12, 4, 12) : w.setPadding(10, 12, 10, 12);

let list = null;
try { list = (await load()).filter(d => (d.cancelled ? d.sched : d.exp).getTime() >= now - 30000).slice(0, maxRows); }
catch (e) { const t = w.addText("Couldn't load departures"); t.font = Font.systemFont(12); t.textColor = red; }

if (list && !list.length) { const t = w.addText("No departures"); t.font = Font.systemFont(12); t.textColor = mut; }
if (list) list.forEach((d, i) => {
  if (i) w.addSpacer(compact ? 1 : 5);
  const r = w.addStack(); r.centerAlignContent(); r.spacing = 6;
  const c = d.cancelled ? red : null;
  if (showClock) {
    const ct = r.addText(fmt.string(d.cancelled ? d.sched : d.exp));
    ct.font = Font.boldMonospacedSystemFont(FS); ct.textColor = c || (d.delay > 0 ? late : ink);
  }
  const b = r.addStack(); b.backgroundColor = c || new Color(COLORS[d.n] || "#5a6b7d");
  b.cornerRadius = 4; b.size = new Size(compact ? 24 : 28, BADGE_H); b.centerAlignContent();
  const bt = b.addText(d.n); bt.font = Font.boldSystemFont(compact ? 10 : 11); bt.textColor = Color.white();
  const dt = r.addText(d.to); dt.font = Font.systemFont(compact ? 11 : 12); dt.lineLimit = 1; dt.minimumScaleFactor = 0.7;
  dt.textColor = c || ink;
  r.addSpacer();
  const mins = Math.max(0, Math.round((d.exp - now) / 60000));
  const label = d.cancelled ? "cancelled" : mins === 0 ? "now" : mins > 60 ? "> 60′" : `${mins}′`;
  const tt = r.addText(label);
  tt.font = d.cancelled ? Font.boldSystemFont(10) : Font.boldMonospacedSystemFont(FS);
  tt.textColor = c || (mins > 60 ? red : d.delay > 0 ? late : ink);
});
w.addSpacer();
w.refreshAfterDate = new Date(Date.now() + 60 * 1000); // a request only; iOS sets the real timing

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
