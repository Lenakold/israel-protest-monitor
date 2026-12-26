"use strict";
const TZ = "Asia/Jerusalem";
const $ = (id) => document.getElementById(id);
let events = [], markers = new Map(), selected = null, playing = null;

const map = L.map("map").setView([31.9, 34.95], 8);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const minutes = (t) => { const m = /^(\d{2}):(\d{2})$/.exec(t || ""); return m ? +m[1]*60 + +m[2] : null; };
const fmtHour = (m) => String(Math.floor(m/60)).padStart(2,"0") + ":" + String(m%60).padStart(2,"0");

// Glow curve: faint from -2h, peak at start, fade out by +4h. Returns 0..1.
function glow(startMin, atMin) {
  if (startMin === null) return 0;
  const d = atMin - startMin;
  if (d < -120 || d > 240) return 0;
  if (d < 0) return 0.15 + 0.85 * (1 + d/120);       // -2h..0 rises to peak
  return Math.max(0, 1 - d/240);                      // 0..+4h fades
}

function israelNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: TZ, year:"numeric", month:"2-digit",
    day:"2-digit", hour:"2-digit", minute:"2-digit", hour12:false}).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return {date: `${p.year}-${p.month}-${p.day}`, mins: (+p.hour % 24)*60 + +p.minute};
}

function filtered() {
  const q = $("search").value.trim(), st = $("status").value, day = $("day").value;
  return events.filter(e => e.date === day
    && (!st || e.status === st)
    && (!q || [e.location, e.city, e.organizer].join(" ").includes(q)));
}

function badges(e) {
  return (e.verification === "unverified" ? ' <span class="badge unverified">לא מאומתת</span>' : "")
       + (e.estimatedLocation ? ' <span class="badge estimated">מיקום מוערך</span>' : "");
}

function showDetail(e) {
  selected = e;
  const extra = (e.additionalSources || []).map(s =>
    `<br>מקור נוסף${s.organizer ? " (" + esc(s.organizer) + ")" : ""}: <a href="${esc(s.url)}" target="_blank" rel="noopener">קישור</a>`).join("");
  $("detail").className = "detail" + (e.verification === "unverified" ? " unverified" : "");
  $("detail").innerHTML = `<h3>${esc(e.location)}${badges(e)}</h3>
    <p>${esc(e.date)} · ${esc(e.timeLabel || "שעה לא ידועה")} (שעון ישראל)<br>
    עיר/אזור: ${esc(e.city)}<br>מארגן: ${esc(e.organizer)}<br>
    מצב: ${esc(e.status)} · ביטחון: ${esc(e.confidence)}</p>
    <p>${esc(e.note)}</p>
    <p>מקור: <a href="${esc(e.sourceUrl)}" target="_blank" rel="noopener">קישור למקור</a>${extra}</p>`;
  document.querySelectorAll("#list li").forEach(li =>
    li.classList.toggle("active", li.dataset.key === key(e)));
}
const key = (e) => `${e.date}|${e.timeLabel}|${e.location}`;

const DAY_MS = 86400000;
const parseDate = (d) => { const [y,m,dd] = d.split("-").map(Number); return Date.UTC(y, m-1, dd); };
const fmtDate = (ms) => new Date(ms).toISOString().slice(0,10);
const addDays = (d, n) => fmtDate(parseDate(d) + n*DAY_MS);
let weekDays = [];
function renderWeekStrip() {
  const sel = $("day").value;
  const names = ["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
  $("weekStrip").innerHTML = weekDays.map(d => {
    const dt = new Date(parseDate(d));
    const n = events.filter(e => e.date === d).length;
    return `<button type="button" data-day="${d}" class="${d===sel?"active":""}" aria-pressed="${d===sel}">` +
      `${names[dt.getUTCDay()]} ${dt.getUTCDate()}.${dt.getUTCMonth()+1}` +
      `<span class="count">${n} מוקדים</span></button>`;
  }).join("");
  document.querySelectorAll("#weekStrip button").forEach(b =>
    b.addEventListener("click", () => { $("day").value = b.dataset.day; render(); }));
}

function syncDayNav() {
  const sel = $("day"), i = sel.selectedIndex;
  $("prevDay").disabled = i <= 0;
  $("nextDay").disabled = i < 0 || i >= sel.options.length - 1;
}
function stepDay(delta) {
  const sel = $("day"), i = sel.selectedIndex + delta;
  if (i < 0 || i >= sel.options.length) return;
  sel.selectedIndex = i;
  sel.value = sel.options[i].value;
  render();
}

function render() {
  syncDayNav(); renderWeekStrip();
  const at = +$("hour").value;
  $("hourOut").textContent = fmtHour(at);
  const rows = filtered();
  markers.forEach(m => map.removeLayer(m)); markers.clear();
  for (const e of rows) {
    if (e.lat == null || e.lng == null) continue;
    const g = glow(minutes(e.time), at);
    if (g <= 0) continue;
    const size = 18 + 42 * g;
    const icon = L.divIcon({className: "", iconSize: [size, size],
      html: `<div class="glow-marker" style="width:${size}px;height:${size}px;opacity:${0.25 + 0.75*g}"></div>`});
    const m = L.marker([e.lat, e.lng], {icon}).addTo(map);
    m.on("click", () => showDetail(e));
    markers.set(key(e), m);
  }
  $("listTitle").textContent = `רשומות (${rows.length})`;
  $("list").innerHTML = rows.map(e =>
    `<li data-key="${esc(key(e))}" class="${e.verification === "unverified" ? "unverified" : ""}">
       <strong>${esc(e.timeLabel || "—")}</strong> ${esc(e.location)}${badges(e)}
       <br><span class="muted">${esc(e.city)} · ${esc(e.organizer)}</span></li>`).join("")
    || '<li class="muted">אין מוקדים מאושרים ליום זה.</li>';
  document.querySelectorAll("#list li[data-key]").forEach(li =>
    li.addEventListener("click", () => {
      const e = rows.find(x => key(x) === li.dataset.key);
      if (!e) return;
      const s = minutes(e.time); if (s !== null) $("hour").value = s;
      render(); showDetail(e);
      if (e.lat != null) map.panTo([e.lat, e.lng]);
    }));
}

function nextEvent() {
  const now = israelNow();
  const upcoming = events.filter(e => e.verification !== "unverified" && e.time
    && (e.date > now.date || (e.date === now.date && minutes(e.time) >= now.mins)))
    .sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));
  $("next").textContent = upcoming.length
    ? `האירוע הקרוב: ${upcoming[0].date} ${upcoming[0].time} · ${upcoming[0].location} (שעון ישראל)` : "";
}

$("csv").addEventListener("click", () => {
  const cols = ["date","timeLabel","location","city","organizer","status","confidence","verification","estimatedLocation","lat","lng","sourceUrl","note"];
  const cell = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = "﻿" + [cols.join(","), ...filtered().map(e => cols.map(c => cell(e[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  a.download = "protests.csv"; a.click(); URL.revokeObjectURL(a.href);
});
$("play").addEventListener("click", () => {
  if (playing) { clearInterval(playing); playing = null; $("play").textContent = "▶ נגן"; return; }
  $("play").textContent = "⏸ עצור";
  playing = setInterval(() => { $("hour").value = (+$("hour").value + 15) % 1441; render(); }, 250);
});
$("now").addEventListener("click", () => {
  const now = israelNow();
  if ([...$("day").options].some(o => o.value === now.date)) $("day").value = now.date;
  $("hour").value = now.mins; render();
});
["day","hour","search","status"].forEach(id => $(id).addEventListener("input", render));
$("prevDay").addEventListener("click", () => stepDay(-1));
$("nextDay").addEventListener("click", () => stepDay(1));

// no-store: GitHub Pages serves events.json with max-age=600, so a plain
// fetch can hide newly published future dates for up to 10 minutes.
fetch("data/events.json", {cache: "no-store"}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(doc => {
    events = doc.events;
    const today = israelNow().date;
    const dataDays = [...new Set(events.map(e => e.date))].sort();
    // Always show the full week ahead (today through next Saturday / today+7),
    // including empty days, and expand further if data has later dates.
    const end = [addDays(today, 7), dataDays[dataDays.length-1] || today].sort().pop();
    weekDays = [];
    for (let d = today; d <= end; d = addDays(d, 1)) weekDays.push(d);
    const start = [dataDays[0] || today, today].sort()[0];
    const days = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
    $("day").innerHTML = days.map(d =>
      `<option value="${d}">${d} (${events.filter(e => e.date === d).length})</option>`).join("");
    $("day").value = days.includes(today) ? today : (days.find(d => d > today) || days[days.length-1]);
    $("meta").textContent = `עודכן: ${doc.generated_at} · ${doc.counts.total} רשומות · ${doc.counts.unverified} לא מאומתת`;
    nextEvent(); render();
  })
  .catch(err => { $("meta").textContent = "שגיאה בטעינת הנתונים: " + err.message; });
