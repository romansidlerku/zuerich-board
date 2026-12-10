// Our Departures – Scriptable widget for iOS.
// 1. Install "Scriptable" (free) from the App Store.
// 2. In Scriptable tap +, paste this whole script, and name it "Our Departures".
// 3. Long-press the home screen → + → Scriptable → choose the LARGE (or medium) widget.
// 4. Long-press the new widget → Edit Widget → Script: "Our Departures".
// Tapping the widget opens the website. iOS decides how often the widget refreshes
// (usually every 5–15 minutes); the countdowns already include delays.

const WEB_URL = "https://romansidlerku.github.io/zuerich-board/";
const API = "https://search.ch/timetable/api/stationboard.json";

// Same stops and filters as the website (default view: buses at Hubertus and tram 2 at Stauffacher hidden).
const STOPS = [
  { name: "Siemens",     id: "8591363", limit: 40,  keep: d => d.n === "3" && /Klusplatz/.test(d.to) },
  { name: "Hubertus",    id: "8591203", limit: 50,  keep: d => d.n === "3" && /Klusplatz/.test(d.to) },
  { name: "Albisrank",   id: "8591035", limit: 30,  keep: d => d.n === "89" && /Sihlcity|Strassenverkehrsamt/.test(d.to) },
  { name: "Stauffacher", id: "8591381", limit: 120, keep: d => d.n === "3" && /Albisrieden/.test(d.to) },
];
const COLORS = { "2": "#e2001a", "3": "#3aa13c", "33": "#7a4ea3", "83": "#9a6a2a", "89": "#5a6b7d" };

const ink = Color.dynamic(new Color("#121820"), new Color("#e8edf2"));
const mut = Color.dynamic(new Color("#5b6673"), new Color("#93a0ae"));
const red = Color.dynamic(new Color("#c62828"), new Color("#ff6b5e"));
const late = Color.dynamic(new Color("#b86a00"), new Color("#ffb547"));

// "2026-12-10 14:39:00" is Zurich local time; the phone is assumed to be set to the same time zone.
function parseTime(str) {
  const [d, t] = str.split(" ");
  const [Y, M, D] = d.split("-").map(Number), [h, m] = t.split(":").map(Number);
  return new Date(Y, M - 1, D, h, m);
}

async function loadStop(s) {
  const req = new Request(`${API}?stop=${s.id}&limit=${s.limit}&show_delays=1`);
  req.timeoutInterval = 15;
  const j = await req.loadJSON();
  return (j.connections || []).map(c => {
    const sched = parseTime(c.time), dd = c.dep_delay;
    const cancelled = dd === "X";
    const delay = !cancelled && typeof dd === "string" && /^[+-]\d+$/.test(dd) ? parseInt(dd, 10) : 0;
    return { n: String(c.line || "").trim(), to: ((c.terminal && c.terminal.name) || "").replace(/^Zürich,\s*/, ""),
             sched, exp: new Date(sched.getTime() + delay * 60000), delay, cancelled };
  }).filter(s.keep);
}

const family = config.widgetFamily || "large";
const rowsPerStop = family === "large" ? 3 : 2;
const now = Date.now();

const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#18202a"));
w.url = WEB_URL;
w.setPadding(12, 12, 10, 12);

const head = w.addStack(); head.centerAlignContent();
const title = head.addText("Our Departures"); title.font = Font.boldSystemFont(14); title.textColor = new Color("#0b5cad");
head.addSpacer();
const fmt = new DateFormatter(); fmt.dateFormat = "HH:mm";
const upd = head.addText(fmt.string(new Date())); upd.font = Font.systemFont(10); upd.textColor = mut;
w.addSpacer(6);

const results = await Promise.all(STOPS.map(s => loadStop(s).then(l => ({ l }), () => ({ err: true }))));

function addStop(col, s, res) {
  const h = col.addText(s.name); h.font = Font.boldSystemFont(12); h.textColor = ink;
  col.addSpacer(2);
  if (res.err) { const t = col.addText("Couldn't load"); t.font = Font.systemFont(11); t.textColor = red; return; }
  const list = res.l.filter(d => (d.cancelled ? d.sched : d.exp).getTime() >= now - 30000).slice(0, rowsPerStop);
  if (!list.length) { const t = col.addText("No departures"); t.font = Font.systemFont(11); t.textColor = mut; return; }
  for (const d of list) {
    const r = col.addStack(); r.centerAlignContent(); r.spacing = 5;
    const b = r.addStack(); b.backgroundColor = d.cancelled ? red : new Color(COLORS[d.n] || "#5a6b7d");
    b.cornerRadius = 4; b.size = new Size(26, 16); b.centerAlignContent();
    const bt = b.addText(d.n); bt.font = Font.boldSystemFont(10); bt.textColor = Color.white();
    const dt = r.addText(d.to); dt.font = Font.systemFont(11); dt.lineLimit = 1; dt.minimumScaleFactor = 0.7;
    dt.textColor = d.cancelled ? red : ink;
    r.addSpacer();
    const mins = Math.max(0, Math.round((d.exp - now) / 60000));
    const label = d.cancelled ? "cancelled" : mins === 0 ? "now" : mins > 60 ? "> 60′" : `${mins}′`;
    const tt = r.addText(label);
    tt.font = d.cancelled ? Font.boldSystemFont(10) : Font.boldMonospacedSystemFont(12);
    tt.textColor = d.cancelled || mins > 60 ? red : d.delay > 0 ? late : ink;
    col.addSpacer(2);
  }
}

if (family === "small") {
  const t = w.addText("Please use the medium or large widget size."); t.font = Font.systemFont(12); t.textColor = mut;
} else {
  // Two columns: Siemens + Hubertus | Albisrank + Stauffacher
  const cols = w.addStack(); cols.layoutHorizontally(); cols.spacing = 12;
  for (const pair of [[0, 1], [2, 3]]) {
    const col = cols.addStack(); col.layoutVertically();
    for (const i of pair) { addStop(col, STOPS[i], results[i]); col.addSpacer(6); }
  }
}
w.addSpacer();
w.refreshAfterDate = new Date(Date.now() + 60 * 1000); // a request only; iOS sets the real timing

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
