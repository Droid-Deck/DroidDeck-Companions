"use strict";
// Draws the Thor Pip-Boy F4SE plugin's data (ws://127.0.0.1:8767). The plugin speaks SkyrimWebSocket's protocol:
// subscribe {id, fields, settings{frequency}} -> data {id, data{field: value}}; command {id, command, params} -> commandResult.

const $ = (id) => document.getElementById(id);
const D = {};
let status = "waiting";
let tab = "stat";
let category = "weapon";
let queued = false;
let seq = 0;
let setupChecked = false;

const STIMPAK = 0x00023736;
const RADAWAY = 0x00023742;
const CATEGORIES = [["weapon", "WEAPONS"], ["apparel", "APPAREL"], ["aid", "AID"], ["misc", "MISC"], ["junk", "JUNK"], ["ammo", "AMMO"]];
const MISC = new Set(["misc", "holotape", "key", "book"]);
const LIMBS = [["head", "HEAD"], ["torso", "TORSO"], ["leftArm", "L ARM"], ["rightArm", "R ARM"], ["leftLeg", "L LEG"], ["rightLeg", "R LEG"]];

function subscribe() {
  const sub = (id, fields, frequency) => droiddeck.send(JSON.stringify({ type: "subscribe", id, fields, settings: { frequency, sendOnChange: true } }));
  sub("core", ["game", "player.stats", "player.inventory", "radio", "world.time", "player.location"], 500);
  sub("slow", ["player.special", "player.limbs", "player.quests"], 2000);
  if (tab === "map") sub("map", ["pipboy.Map"], 1500);
}

droiddeck.onStatus((s) => {
  status = s;
  if (s === "connected") subscribe();
  else checkSetup();
  render();
});
droiddeck.onMessage((text) => {
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (m.type === "data" && m.data) Object.assign(D, m.data);
  else if (m.type === "commandResult") result(m);
  else return;
  schedule();
});

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function command(name, params) {
  const sent = droiddeck.send(JSON.stringify({ type: "command", id: "dd-" + ++seq, command: name, params }));
  if (!sent) toast("NOT CONNECTED");
  else droiddeck.haptic(15);
}

function result(m) {
  if (!m.success) toast(m.error === "not_ready" ? "NOT READY" : m.error === "game_busy" ? "GAME BUSY" : "FAILED");
  else if (m.result && m.result.action === "used") toast("USED");
}

// Form ids arrive as hex strings; the plugin reads them as numbers.
const formId = (item) => parseInt(item.id, 16);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (v, d) => (v == null || isNaN(v) ? "–" : Number(v).toFixed(d || 0));

function render() {
  const game = D.game;
  const live = status === "connected" && game && game.ready && D["player.stats"];
  $("waiting").hidden = !!live;
  $("pip").hidden = !live;
  if (!live) {
    $("waiting-title").textContent = status === "connected" ? "LOADING…" : "WAITING FOR FALLOUT 4";
    $("waiting-hint").textContent = status === "connected" ? "The Pip-Boy fills in once a save is loaded."
      : "Load a save. The Pip-Boy connects once the game is running.";
    return;
  }
  footer();
  ({ stat, inv, data, map, radio, fav })[tab]();
}

function footer() {
  const s = D["player.stats"];
  $("f-hp").textContent = `HP ${num(s.hp)}/${num(s.hpMax)}`;
  $("f-level").textContent = `LEVEL ${s.level}`;
  $("f-ap").textContent = `AP ${num(s.ap)}/${num(s.apMax)}`;
  $("f-caps").textContent = `CAPS ${num(s.caps)}`;
  $("f-weight").textContent = `WT ${num(s.weight)}/${num(s.weightMax)}`;
}

function meter(label, value, max) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (100 * value) / max)) : 0;
  return `<div class="meter"><span>${label}</span><i><em style="width:${pct}%"></em></i><b>${num(value)}/${num(max)}</b></div>`;
}

function stat() {
  const s = D["player.stats"];
  const limbs = D["player.limbs"] || {};
  const special = D["player.special"] || [];
  const limbHtml = LIMBS.filter(([k]) => limbs[k]).map(([k, label]) => {
    const l = limbs[k];
    return meter(l.crippled ? label + " ✕" : label, l.value, l.max || 100);
  }).join("");
  $("stat").innerHTML = `<div class="cols"><div>
      <h3>${esc(s.name || "VAULT DWELLER")} · LEVEL ${s.level}</h3>
      ${meter("HP", s.hp, s.hpMax)}${meter("AP", s.ap, s.apMax)}${meter("XP", Math.round((s.xpProgress || 0) * 100), 100)}
      <h3>S.P.E.C.I.A.L.</h3>
      <div class="special">${special.map((a) => `<div><span>${esc(a.key)}</span><b class="${a.value > a.base ? "up" : ""}">${num(a.value)}</b></div>`).join("")}</div>
    </div><div>
      <h3>CONDITION</h3>${limbHtml || `<div class="empty">–</div>`}
      <h3>STATUS</h3>
      <div class="kv"><span>RADS</span><b>${num(s.rads)}</b></div>
      <div class="kv"><span>DAMAGE RESIST</span><b>${num(s.damageResist)}</b></div>
      <div class="kv"><span>ENERGY RESIST</span><b>${num(s.energyResist)}</b></div>
      <div class="kv"><span>RAD RESIST</span><b>${num(s.radResist)}</b></div>
    </div></div>`;
}

function items(cat) {
  return (D["player.inventory"] || []).filter((i) => (cat === "misc" ? MISC.has(i.type) : i.type === cat));
}

function inv() {
  $("inv-cats").innerHTML = CATEGORIES.map(([k, label]) => `<button data-cat="${k}" class="${k === category ? "on" : ""}">${label} ${items(k).length || ""}</button>`).join("");
  const list = items(category).slice().sort((a, b) => (b.equipped - a.equipped) || String(a.name).localeCompare(b.name));
  $("inv-list").innerHTML = list.length ? list.map((i) => `<button class="item" data-id="${esc(i.id)}" data-stack="${i.stack | 0}">` +
    `<span class="eq${i.equipped ? " on" : ""}"></span><span class="name">${esc(i.name)}${i.count > 1 ? ` (${i.count})` : ""}</span>` +
    `<span class="num">${num(i.weight, i.weight % 1 ? 1 : 0)} wt</span><span class="num">${num(i.value)} ¢</span></button>`).join("")
    : `<div class="empty">NOTHING HERE</div>`;
}

function data() {
  const quests = {};
  for (const q of D["player.quests"] || []) (quests[q.questId || q.quest] || (quests[q.questId || q.quest] = { name: q.quest, objectives: [] })).objectives.push(q);
  const list = Object.values(quests).sort((a, b) => b.objectives.some((o) => o.state === "active") - a.objectives.some((o) => o.state === "active"));
  const t = D["world.time"] || {};
  const loc = D["player.location"] || {};
  const hour = t.hour == null ? null : `${String(Math.floor(t.hour)).padStart(2, "0")}:${String(Math.floor((t.hour % 1) * 60)).padStart(2, "0")}`;
  $("data").innerHTML = `<div class="cols"><div><h3>QUESTS</h3>${list.map((q) => `<div class="quest"><b>${esc(q.name)}</b>` +
    q.objectives.sort((a, b) => (b.index | 0) - (a.index | 0)).map((o) => `<div class="${o.state}">${esc(o.objective)}</div>`).join("") + "</div>").join("") || `<div class="empty">NO QUESTS</div>`}</div>
    <div><h3>WORKSHOP</h3>
      <div class="kv"><span>DATE</span><b>${t.month != null ? `${num(t.month + 1)}.${num(t.day)}.${num(t.year)}` : "–"}</b></div>
      <div class="kv"><span>TIME</span><b>${hour || "–"}</b></div>
      <div class="kv"><span>LOCATION</span><b>${esc(loc.location || loc.cell || "–")}</b></div>
      <div class="kv"><span>DAYS PASSED</span><b>${num(t.daysPassed)}</b></div>
    </div></div>`;
}

function map() {
  const canvas = $("map-canvas");
  const box = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(box.width * ratio)) { canvas.width = Math.round(box.width * ratio); canvas.height = Math.round(box.height * ratio); }
  const g = canvas.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, box.width, box.height);
  const world = (D["pipboy.Map"] || {}).World;
  const loc = D["player.location"] || {};
  $("map-label").textContent = (loc.location || loc.worldspace || "").toUpperCase();
  if (!world || !world.Extents) {
    g.fillStyle = "rgba(61,255,140,.6)";
    g.font = "bold 14px sans-serif";
    g.textAlign = "center";
    g.fillText(loc.interior ? "NO MAP INDOORS" : "READING MAP…", box.width / 2, box.height / 2);
    return;
  }
  const e = world.Extents;
  const minX = Math.min(e.NWX, e.SWX), maxX = Math.max(e.NEX, e.NWX), minY = Math.min(e.SWY, e.NWY), maxY = Math.max(e.NWY, e.NEY);
  const scale = Math.min(box.width / (maxX - minX), box.height / (maxY - minY));
  const ox = (box.width - (maxX - minX) * scale) / 2, oy = (box.height - (maxY - minY) * scale) / 2;
  const px = (x) => ox + (x - minX) * scale, py = (y) => oy + (maxY - y) * scale;
  g.strokeStyle = "rgba(61,255,140,.1)";
  for (let i = 1; i < 8; i++) {
    g.beginPath(); g.moveTo(ox + (i * (maxX - minX) * scale) / 8, oy); g.lineTo(ox + (i * (maxX - minX) * scale) / 8, oy + (maxY - minY) * scale); g.stroke();
    g.beginPath(); g.moveTo(ox, oy + (i * (maxY - minY) * scale) / 8); g.lineTo(ox + (maxX - minX) * scale, oy + (i * (maxY - minY) * scale) / 8); g.stroke();
  }
  for (const l of world.Locations || []) {
    if (l.Visible === false) continue;
    g.fillStyle = l.Discovered ? "#3dff8c" : "rgba(61,255,140,.3)";
    g.fillRect(px(l.X) - 2.5, py(l.Y) - 2.5, 5, 5);
  }
  const p = world.Player;
  if (p) {
    g.save();
    g.translate(px(p.X), py(p.Y));
    g.rotate(((p.Rotation || 0) * Math.PI) / 180);
    g.fillStyle = "#c8ffd9";
    g.shadowColor = "#3dff8c";
    g.shadowBlur = 8;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
  }
}

function radio() {
  const r = D.radio || {};
  const stations = r.stations || [];
  $("radio").innerHTML = `<button class="toggle${r.enabled ? " on" : ""}" id="radio-toggle">RADIO ${r.enabled ? "ON" : "OFF"}</button>` +
    `<div class="scroll">${stations.map((s) => `<div class="station${s.active ? " active" : ""}${s.inRange === false ? " out" : ""}"><b>${esc(s.text)}</b><span>${s.active ? "▶ PLAYING" : s.inRange === false ? "OUT OF RANGE" : ""}</span></div>`).join("") ||
      `<div class="empty">NO STATIONS IN RANGE</div>`}</div>`;
}

function fav() {
  const inv = D["player.inventory"] || [];
  const slots = new Array(12).fill(null);
  for (const i of inv) if (i.fav != null && i.fav >= 0 && i.fav < 12) slots[i.fav] = i;
  const stim = inv.find((i) => formId(i) === STIMPAK);
  const rad = inv.find((i) => formId(i) === RADAWAY);
  $("fav").innerHTML = `<div class="quick">` +
    `<button data-id="${stim ? esc(stim.id) : ""}" data-stack="${stim ? stim.stack | 0 : 0}" ${stim ? "" : "disabled"}>STIMPAK (${stim ? stim.count : 0})</button>` +
    `<button data-id="${rad ? esc(rad.id) : ""}" data-stack="${rad ? rad.stack | 0 : 0}" ${rad ? "" : "disabled"}>RADAWAY (${rad ? rad.count : 0})</button></div>` +
    `<div class="grid">${slots.map((i, n) => i ? `<button class="tile${i.equipped ? " on" : ""}" data-id="${esc(i.id)}" data-stack="${i.stack | 0}"><span class="k">${n + 1}</span>` +
      `<span class="n">${esc(i.name)}</span><span class="s">${i.equipped ? "EQUIPPED" : i.count > 1 ? "×" + i.count : i.type.toUpperCase()}</span></button>`
      : `<div class="tile none"><span class="k">${n + 1}</span><span class="n">–</span><span class="s">EMPTY</span></div>`).join("")}</div>`;
}

let toastTimer = 0;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1500);
}

// Says which of the plugin's own requirements are missing from the game folder, as far as the page can see.
async function checkSetup() {
  if (setupChecked || !droiddeck.info.gameFiles) return;
  setupChecked = true;
  const has = async (path) => { try { return (await fetch(droiddeck.gameFileUrl(path))).ok; } catch (e) { return false; } };
  const missing = [];
  if (!(await has("f4se_loader.exe"))) missing.push("<b>F4SE 0.7.x</b> for Fallout 4 1.11.240: copy f4se_loader.exe, its DLL and Data/Scripts into the Fallout 4 folder (Nexus Mods or f4se.silverlock.org). DroidDeck can fetch it: Companions tab, this package, Get.");
  if (!(await has("Data/F4SE/Plugins/version-1-11-240-0.bin"))) missing.push("<b>Address Library for F4SE Plugins</b>: version-1-11-240-0.bin in Data/F4SE/Plugins (Nexus Mods). DroidDeck can fetch it: Companions tab, this package, Get.");
  if (!(await has("Data/F4SE/Plugins/ThorPipBoy.dll"))) missing.push("<b>ThorPipBoy.dll</b>: turn this package off and on again to reinstall it");
  if (!missing.length) return;
  $("setup").innerHTML = `<li>Still needed in the game folder:</li>` + missing.map((m) => `<li>• ${m}</li>`).join("") + `<li>Then restart Fallout 4.</li>`;
  $("setup").hidden = false;
}

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  if (tab === "map" && b.dataset.tab !== "map") droiddeck.send(JSON.stringify({ type: "unsubscribe", id: "map" }));
  tab = b.dataset.tab;
  for (const t of document.querySelectorAll("#tabs button")) t.classList.toggle("on", t === b);
  for (const s of document.querySelectorAll(".tab")) s.classList.toggle("on", s.id === tab);
  if (tab === "map" && status === "connected") droiddeck.send(JSON.stringify({ type: "subscribe", id: "map", fields: ["pipboy.Map"], settings: { frequency: 1500, sendOnChange: true } }));
  render();
});
$("inv-cats").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cat]");
  if (!b) return;
  category = b.dataset.cat;
  render();
});
// Weapons and apparel toggle; aid is used.
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-id]");
  if (!b || !b.dataset.id) return;
  const item = (D["player.inventory"] || []).find((i) => i.id === b.dataset.id && (i.stack | 0) === Number(b.dataset.stack));
  if (!item) return;
  command(item.type === "aid" ? "use" : "toggle", { id: formId(item), stack: item.stack | 0 });
});
document.addEventListener("click", (e) => { if (e.target.id === "radio-toggle") command("radio", { enable: !(D.radio && D.radio.enabled) }); });
window.addEventListener("resize", () => { if (tab === "map") render(); });

render();
checkSetup();
