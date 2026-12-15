"use strict";
// Draws the Stardew Valley Dual Screen Mod's state (ws://127.0.0.1:7786, one JSON object per message).
// Its messages are listed in project-barry/stardew-dual-screen's docs/protocol.md.

const $ = (id) => document.getElementById(id);
const S = {
  status: "waiting", save: null, day: null, inv: { items: [], selected: 0, capacity: 12 }, quests: [], orders: [],
  villagers: [], crops: [], machines: [], animals: [], pet: null, bundles: [], calendar: null, sprites: {},
};
let tab = "today";
let queued = false;

droiddeck.onStatus((status) => { S.status = status; render(); });
droiddeck.onMessage((text) => {
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  switch (m.type) {
    case "game_info": S.save = m.saveName || ""; break;
    case "sdv_day": S.day = m; break;
    case "sdv_inventory": S.inv = { items: m.items || [], selected: m.selected | 0, capacity: m.capacity || 12 }; break;
    case "sdv_quests": S.quests = m.quests || []; break;
    case "sdv_orders": S.orders = m.orders || []; break;
    case "sdv_villagers": S.villagers = m.villagers || []; break;
    // Some maps (the Forest, Ginger Island) hold scenery crops with no harvest item; the mod lists them as "(O)".
    case "sdv_crops": S.crops = (m.crops || []).filter((c) => c.id && c.id !== "(O)"); break;
    case "sdv_machines": S.machines = m.machines || []; break;
    case "sdv_animals": S.animals = m.animals || []; break;
    case "sdv_pet": S.pet = m; break;
    case "sdv_bundles": S.bundles = m.bundles || []; break;
    case "sdv_calendar": S.calendar = m; break;
    case "sdv_sprite": if (m.id && m.png) S.sprites[m.id] = "data:image/png;base64," + m.png; break;
    default: return;
  }
  schedule();
});

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function send(message) {
  if (!droiddeck.send(JSON.stringify(message))) toast("The game is not connected");
  else droiddeck.haptic(15);
}

const flag = (v) => v === true || v === 1 || v === "1" || v === "true";
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
const sprite = (id) => (id && S.sprites[id]) || null;
const img = (id, cls) => { const src = sprite(id); return src ? `<img class="${cls || "sprite"}" src="${src}" alt="">` : ""; };

function clock(t) {
  const h = Math.floor(t / 100) % 24, m = t % 100;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

function render() {
  const live = S.status === "connected" && S.save;
  $("waiting").hidden = !!live;
  $("farm").hidden = !live;
  if (!live) {
    const connected = S.status === "connected";
    $("waiting-title").textContent = connected ? "Load a save" : "Waiting for Stardew Valley";
    $("waiting-hint").textContent = connected ? "Your farm shows up here once you are in the game."
      : "The dual-screen mod connects once SMAPI has loaded. The first start after turning this on takes a little longer.";
    return;
  }
  header();
  hotbar();
  ({ today, bag, quests, "farm-tab": farm, friends, bundles })[tab]();
}

function header() {
  const d = S.day;
  if (!d) return;
  $("date").textContent = `${d.weekday || ""} · ${cap(d.season)} ${d.day}, Year ${d.year}`;
  $("place").textContent = [d.location, d.weatherToday].filter(Boolean).join(" · ");
  $("clock").textContent = clock(d.timeOfDay | 0);
  $("gold").textContent = Number(d.gold || 0).toLocaleString();
  setIcon("weather-icon", "ui:time");
  setIcon("coin", "ui:coin");
  meter("energy", d.energy, d.maxEnergy);
  meter("health", d.health, d.maxHealth);
}

function setIcon(id, key) {
  const src = sprite(key), el = $(id);
  el.hidden = !src;
  if (src && el.src !== src) el.src = src;
}

function meter(id, value, max) {
  value = Math.max(0, Math.round(value || 0));
  $(id).textContent = `${value} / ${max || 0}`;
  $(id + "-fill").style.width = (max > 0 ? Math.min(100, (100 * value) / max) : 0) + "%";
}

function slotHtml(slot) {
  const item = S.inv.items.find((i) => i.slot === slot && i.id);
  const selected = slot === S.inv.selected ? " selected" : "";
  if (!item) return `<button class="slot${selected}" data-slot="${slot}"></button>`;
  const pic = sprite(item.id);
  const water = item.waterMax > 0 ? `<span class="water"><em style="width:${(100 * item.water) / item.waterMax}%"></em></span>` : "";
  return `<button class="slot${selected}" data-slot="${slot}" title="${esc(item.name)}">` +
    (pic ? `<img src="${pic}" alt="">` : `<span class="name">${esc(item.name)}</span>`) +
    (item.count > 1 ? `<span class="count">${item.count}</span>` : "") +
    (item.quality ? `<span class="q q${item.quality}"></span>` : "") + water + "</button>";
}

function hotbar() {
  let html = "";
  for (let i = 0; i < 12; i++) html += slotHtml(i);
  $("hotbar").innerHTML = html;
}

function bag() {
  let html = "";
  for (let i = 0; i < Math.max(12, S.inv.capacity); i++) html += slotHtml(i);
  $("backpack").innerHTML = html;
}

function list(rows, empty) {
  return `<div class="list">${rows.length ? rows.join("") : `<div class="empty">${esc(empty)}</div>`}</div>`;
}

function row(main, sub, val, lead, cls) {
  return `<div class="row${cls ? " " + cls : ""}">${lead || ""}<div class="main"><div>${main}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>` +
    (val ? `<div class="val">${val}</div>` : "") + "</div>";
}

function today() {
  const d = S.day || {};
  const birthdays = S.villagers.filter((v) => v.birthdayIn != null && v.birthdayIn >= 0 && v.birthdayIn <= 7).sort((a, b) => a.birthdayIn - b.birthdayIn);
  const ready = S.crops.filter((c) => flag(c.ready)).length;
  const thirsty = S.crops.filter((c) => flag(c.needsWater)).length;
  const machines = S.machines.filter((m) => flag(m.ready)).reduce((n, m) => n + (m.count || 1), 0);
  const unpetted = S.animals.filter((a) => !flag(a.petted)).length;
  const luck = d.luck == null ? null : d.luck > 40 ? ["Very lucky", "good"] : d.luck > 0 ? ["Lucky", "good"] : d.luck < -40 ? ["Unlucky", "bad"] : d.luck < 0 ? ["A bit unlucky", "warn"] : ["Neutral", ""];
  const events = (S.calendar && S.calendar.days || []).filter((e) => e.day >= (S.calendar.today || 0) && e.festival).slice(0, 3);
  const chores = [
    row("Crops ready to harvest", null, `<b class="${ready ? "good" : ""}">${ready}</b>`),
    row("Crops that need water", null, `<b class="${thirsty ? "blue" : ""}">${thirsty}</b>`),
    row("Machines with output", null, `<b class="${machines ? "warn" : ""}">${machines}</b>`),
    row("Animals not petted today", null, `<b class="${unpetted ? "bad" : ""}">${unpetted}</b>`),
  ];
  if (S.pet) chores.push(row(esc(S.pet.name || "Pet"), flag(S.pet.bowl) ? "Water bowl filled" : "Water bowl empty", flag(S.pet.petted) ? "Petted" : `<span class="bad">Not petted</span>`));
  const outlook = [];
  if (luck) outlook.push(row("Luck", null, `<span class="${luck[1]}">${luck[0]}</span>`));
  if (d.weatherTomorrow) outlook.push(row("Tomorrow", null, esc(d.weatherTomorrow)));
  for (const e of events) outlook.push(row(esc(e.festival), [e.festivalWhere, e.festivalWhen].filter(Boolean).map(esc).join(" · "), e.day === S.calendar.today ? "Today" : `${cap(S.calendar.season)} ${e.day}`));
  $("today").innerHTML = `<div class="cols"><div><h3>Chores</h3>${list(chores)}<h3>Outlook</h3>${list(outlook, "Nothing on")}</div>` +
    `<div><h3>Birthdays this week</h3>${list(birthdays.map((v) => row(esc(v.name), v.birthdayIn === 0 ? "Bring a gift today" : null,
      v.birthdayIn === 0 ? `<b class="warn">Today</b>` : `In ${v.birthdayIn} day${v.birthdayIn === 1 ? "" : "s"}`, img("npc:" + (v.npc || v.name), "portrait"))), "No birthdays this week")}</div></div>`;
}

function quests() {
  const qs = S.quests.map((q) => row(esc(q.title), esc(q.objective),
    flag(q.complete) ? `<b class="good">Done</b>` : q.daysLeft > 0 ? `${q.daysLeft} day${q.daysLeft === 1 ? "" : "s"}` : (q.reward ? `<span class="warn">${Number(q.reward).toLocaleString()}g</span>` : ""),
    null, flag(q.complete) ? "done" : ""));
  const orders = S.orders.map((o) => row(esc(o.title), esc(o.objective), o.daysLeft > 0 ? `${o.daysLeft} days` : ""));
  $("quests").innerHTML = `<h3>Journal</h3>${list(qs, "No quests")}` + (orders.length ? `<h3>Special orders</h3>${list(orders)}` : "");
}

function farm() {
  const crops = {};
  for (const c of S.crops) {
    const key = `${c.name}|${c.location}`;
    const g = crops[key] || (crops[key] = { name: c.name, id: c.id, location: c.location, count: 0, ready: 0, thirsty: 0, days: 99 });
    g.count++;
    if (flag(c.ready)) g.ready++;
    if (flag(c.needsWater)) g.thirsty++;
    if (!flag(c.ready)) g.days = Math.min(g.days, c.daysLeft | 0);
  }
  const cropRows = Object.values(crops).sort((a, b) => b.ready - a.ready || a.days - b.days).map((g) => row(
    `${esc(g.name)} <span class="sub">×${g.count}</span>`, [g.location, g.thirsty ? `<span class="blue">${g.thirsty} need water</span>` : ""].filter(Boolean).join(" · "),
    g.ready ? `<b class="good">${g.ready} ready</b>` : `${g.days} day${g.days === 1 ? "" : "s"}`, img(g.id)));
  const machineRows = S.machines.slice().sort((a, b) => flag(b.ready) - flag(a.ready) || (a.minutes | 0) - (b.minutes | 0)).map((m) => row(
    `${esc(m.name)}${m.count > 1 ? ` <span class="sub">×${m.count}</span>` : ""}`, [m.output, m.location].filter(Boolean).map(esc).join(" · "),
    flag(m.ready) ? `<b class="warn">Ready</b>` : m.minutes > 0 ? duration(m.minutes) : "", img(m.outputId || m.id)));
  const animalRows = S.animals.map((a) => row(esc(a.name), [a.type, a.produce].filter(Boolean).map(esc).join(" · "),
    hearts(a.hearts, 5) + (flag(a.petted) ? "" : ` <span class="bad">·</span>`), img(a.spriteId ? "animal:" + a.spriteId : a.produceId)));
  $("farm-tab").innerHTML = `<div class="cols"><div><h3>Crops</h3>${list(cropRows, "No crops planted")}</div>` +
    `<div><h3>Machines</h3>${list(machineRows, "No machines working")}${animalRows.length ? `<h3>Animals</h3>${list(animalRows)}` : ""}</div></div>`;
}

function duration(minutes) {
  if (minutes >= 1440) return `${Math.round(minutes / 1440)} d`;
  if (minutes >= 60) return `${Math.round(minutes / 60)} h`;
  return `${minutes} min`;
}

// Android's WebView draws "♥" as a red emoji whatever the colour, so empty hearts would look full.
const HEART = '<svg viewBox="0 0 10 9" aria-hidden="true"><path d="M5 9 .9 4.8A2.5 2.5 0 0 1 5 1.4a2.5 2.5 0 0 1 4.1 3.4Z"/></svg>';

function hearts(n, max) {
  n = Math.max(0, Math.min(max, Math.round(n || 0)));
  return `<span class="hearts">${HEART.repeat(n)}<s>${HEART.repeat(max - n)}</s></span>`;
}

function friends() {
  const rows = S.villagers.slice().sort((a, b) => (b.hearts | 0) - (a.hearts | 0) || String(a.name).localeCompare(b.name)).map((v) => row(
    esc(v.name), [`Gifts ${v.giftsThisWeek | 0}/2`, flag(v.talkedToday) ? "Talked today" : `<span class="warn">Not talked to today</span>`,
      v.birthdayIn >= 0 && v.birthdayIn <= 7 ? (v.birthdayIn === 0 ? "Birthday today" : `Birthday in ${v.birthdayIn} d`) : ""].filter(Boolean).join(" · "),
    hearts(v.hearts, Math.min(v.maxHearts || 10, 14)), img("npc:" + (v.npc || v.name), "portrait")));
  $("friends").innerHTML = list(rows, "Meet the villagers to see them here");
}

function bundles() {
  const rooms = {};
  for (const b of S.bundles) (rooms[b.room] || (rooms[b.room] = [])).push(b);
  const html = Object.keys(rooms).map((room) => `<h3>${esc(room)}</h3>` + list(rooms[room].map((b) => {
    const missing = (b.missing || []).map((m) => `<span class="chip${flag(m.carried) ? " carried" : ""}">${m.id ? img(m.id, "") : ""}${esc(m.name)}${m.count > 1 ? " ×" + m.count : ""}</span>`).join("");
    return `<div class="row"><div class="main"><div>${esc(b.name)} <span class="sub">${b.have | 0}/${b.required | 0}</span></div>` +
      `<div class="progress"><em style="width:${b.required ? (100 * b.have) / b.required : 0}%"></em></div><div class="chips">${missing}</div></div></div>`;
  }))).join("");
  $("bundles").innerHTML = html || `<div class="empty">Every bundle is done, or the Community Center is not open yet</div>`;
}

let toastTimer = 0;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1800);
}

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  tab = b.dataset.tab;
  for (const t of document.querySelectorAll("#tabs button")) t.classList.toggle("on", t === b);
  for (const s of document.querySelectorAll(".tab")) s.classList.toggle("on", s.id === tab);
  render();
});

// Tap a slot to hold it; hold one in the backpack to eat or drink it.
let press = null;
document.addEventListener("pointerdown", (e) => {
  const slot = e.target.closest(".slot");
  if (!slot) return;
  const n = Number(slot.dataset.slot);
  press = { n, long: false, timer: setTimeout(() => {
    if (!press) return;
    press.long = true;
    const item = S.inv.items.find((i) => i.slot === n && i.id);
    if (item) { send({ type: "eat_slot", slot: n }); toast(`Using ${item.name}`); }
  }, 550) };
});
document.addEventListener("pointerup", (e) => {
  if (!press) return;
  clearTimeout(press.timer);
  const p = press;
  press = null;
  if (p.long || !e.target.closest(".slot")) return;
  if (p.n < 12) send({ type: "select_slot", slot: p.n });
  else toast("Only hotbar items can be held. Use ‹ › to rotate rows.");
});
document.addEventListener("pointercancel", () => { if (press) clearTimeout(press.timer); press = null; });
$("sort").addEventListener("click", () => send({ type: "sort_bag" }));
$("shift-back").addEventListener("click", () => send({ type: "shift_toolbar", value: 0 }));
$("shift-next").addEventListener("click", () => send({ type: "shift_toolbar", value: 1 }));

render();
