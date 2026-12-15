"use strict";
// Isaac Duo page: reads the isaacDuo mod's tab-separated lines (see PROTOCOL.md in Kyss007/isaacDuo) and sends its commands.

const $ = (id) => document.getElementById(id);
const CURSES = [[1, "Darkness"], [2, "Labyrinth"], [4, "the Lost"], [8, "the Unknown"], [16, "the Cursed"], [32, "the Maze"], [64, "the Blind"], [128, "the Giant"]];
const ROOM_GLYPHS = {
  2: ["$", "#e8c14a"], 4: ["★", "#f2d45c"], 5: ["☠", "#e25d4e"], 6: ["☠", "#d08a6a"], 7: ["?", "#9fb6d9"], 8: ["?", "#c9a0e8"],
  9: ["♧", "#7fc77f"], 10: ["✝", "#c25a9d"], 11: ["⚔", "#e25d4e"], 12: ["▤", "#c9b48a"], 13: ["▲", "#d05050"], 14: ["⛧", "#e25d4e"],
  15: ["✦", "#f4f0d0"], 17: ["☠", "#f2d45c"], 18: ["z", "#9fb6d9"], 19: ["z", "#9fb6d9"], 20: ["▣", "#c9b48a"], 21: ["⚄", "#f4f0d0"],
  24: ["✪", "#9fd0f2"], 29: ["?", "#e25d4e"],
};
// Android's WebView draws ♥, ♣ and ⚡ as colour emoji whatever the colour asked for, so the page avoids them.
const HEART = '<svg viewBox="0 0 10 9" width="0.9em" height="0.8em" fill="currentColor" aria-hidden="true"><path d="M5 9 .9 4.8A2.5 2.5 0 0 1 5 1.4a2.5 2.5 0 0 1 4.1 3.4Z"/></svg>';
const ICON_TEXT = { ArrowUp: "↑", ArrowDown: "↓", Heart: HEART, HalfHeart: "♡", SoulHeart: HEART, BlackHeart: HEART, Coin: "¢", Bomb: "●", Key: "⚷", Card: "▭", Pill: "◖", Battery: "ϟ" };

let s = fresh();
function fresh() {
  return {
    mode: "menu", rgon: false, seed: "", paused: false, floor: "", curses: 0, time: 0,
    pick: [0, 0, 0, 0, 0], stat: [], act: [0, 0, 0], act2: [0, 0, 0], pocket: ["none", 0, ""], trinkets: [0, 0],
    collectibles: {}, trinketDefs: {}, map: { lost: false, current: -1, rooms: [] }, desc: null, colors: {}, items: [],
  };
}

function receive(line) {
  const f = line.split("\t");
  const n = (i) => Number(f[i]) || 0;
  switch (f[0]) {
    case "HELLO": s = fresh(); break;
    case "RGON": s.rgon = f[1] === "1"; break;
    case "MODE": s.mode = f[1]; break;
    case "SEED": s.seed = f[1] || ""; break;
    case "PAUSE": s.paused = f[1] === "1"; break;
    case "FLOOR": s.floor = f[1] || ""; s.curses = n(2); break;
    case "TIME": s.time = n(1); break;
    case "PICK": s.pick = [n(1), n(2), n(3), n(4), n(5)]; break;
    case "STAT": s.stat = f.slice(1).map(Number); break;
    case "ACT": s.act = [n(1), n(2), n(3)]; break;
    case "ACT2": s.act2 = [n(1), n(2), n(3)]; break;
    case "POCK": s.pocket = [f[1] || "none", n(2), f[3] || ""]; break;
    case "TRNK": s.trinkets = [n(1), n(2)]; break;
    case "DEFC": s.collectibles[n(1)] = { name: f[2], gfx: f[3], quality: n(4), maxCharge: n(5), active: f[6] === "1" }; break;
    case "DEFT": s.trinketDefs[n(1)] = { name: f[2], gfx: f[3] }; break;
    case "MAP": s.map = { lost: f[1] === "1", current: n(2), rooms: parseRooms(f[3] || "") }; break;
    case "DESC": s.desc = f[1] === "none" ? null : { kind: f[1], id: n(2), name: f[3] || "", source: f[4] || "", quality: n(5), text: f.slice(6).join("\t") }; break;
    case "EIDCOL": s.colors = Object.fromEntries((f[1] || "").split(",").filter(Boolean).map((kv) => kv.split("="))); break;
    case "ITEMS": s.items = (f[1] || "").split(",").filter(Boolean).map(Number); break;
    default: return;
  }
  schedule();
}

function parseRooms(text) {
  return text.split(",").filter(Boolean).map((r) => {
    const [idx, shape, type, flags, visited] = r.split(":").map(Number);
    return { idx, shape, type, flags, visited: visited === 1 };
  });
}

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}

function render() {
  const connected = droiddeck.status === "connected";
  const inRun = connected && s.mode === "game";
  $("waiting").hidden = inRun;
  $("run").hidden = !inRun;
  $("waiting-hint").textContent = connected ? "Isaac is in the menu. Start or continue a run." : "Start a run. The mod connects within a couple of seconds.";
  if (!inRun) return;
  $("floor").textContent = s.floor;
  $("curses").textContent = CURSES.filter(([bit]) => s.curses & bit).map(([, name]) => "Curse of " + name).join(", ");
  $("time").textContent = clock(s.time);
  $("seed").textContent = s.seed;
  $("paused").hidden = !s.paused;
  ["coins", "bombs", "keys"].forEach((id, i) => {
    $(id).textContent = String(s.pick[i]).padStart(2, "0");
    $(id).parentElement.classList.toggle("golden", (i === 1 && s.pick[4] === 1) || (i === 2 && s.pick[3] === 1));
  });
  slot("active", s.act);
  $("active2").hidden = !s.act2[0];
  if (s.act2[0]) slot("active2", s.act2);
  const [kind, , pocketName] = s.pocket;
  $("pocket").querySelector(".name").textContent = kind === "none" ? "" : pocketName;
  trinket("trinket0", s.trinkets[0]);
  $("trinket1").hidden = !s.trinkets[1];
  trinket("trinket1", s.trinkets[1]);
  renderDesc();
  renderStats();
  $("items").replaceChildren(...s.items.map((id) => {
    const el = document.createElement("span");
    el.textContent = s.collectibles[id]?.name || "#" + id;
    return el;
  }));
  drawMap();
}

function slot(id, [item, charge, battery]) {
  const el = $(id);
  const def = s.collectibles[item];
  el.querySelector(".name").textContent = item ? def?.name || "#" + item : "";
  const max = def?.maxCharge || 0;
  const bar = el.querySelector(".charge");
  bar.classList.toggle("none", !item || max <= 0);
  const fill = bar.querySelector("i");
  fill.style.width = max > 0 ? Math.min(100, (100 * charge) / max) + "%" : "0";
  fill.classList.toggle("full", max > 0 && charge >= max);
  if (battery > 0) fill.style.width = "100%";
}

function trinket(id, raw) {
  const golden = (raw & 0x8000) !== 0;
  const def = s.trinketDefs[raw & 0x7fff];
  $(id).querySelector(".name").textContent = raw ? (golden ? "Golden " : "") + (def?.name || "#" + (raw & 0x7fff)) : "";
}

function renderDesc() {
  const box = $("desc");
  if (!s.desc) { box.innerHTML = '<div class="none">Walk up to an item to read about it here.</div>'; return; }
  const q = s.desc.quality >= 0 ? '<span class="q">' + "★".repeat(s.desc.quality) + "</span>" : "";
  const bullets = s.desc.text.split("#").map((t) => t.trim()).filter(Boolean).map((t) => "<li>" + eid(t) + "</li>").join("");
  box.innerHTML = '<div class="title">' + escapeHtml(s.desc.name) + q + "</div><ul>" + bullets + "</ul>";
}

// External Item Descriptions markup: {{ColorName}} ... {{CR}} colours text, other {{Tokens}} are inline icons.
function eid(text) {
  let out = "";
  let open = 0;
  for (const part of text.split(/(\{\{[^}]*\}\})/)) {
    const token = part.startsWith("{{") ? part.slice(2, -2) : null;
    if (token === null) out += escapeHtml(part);
    else if (token === "CR") { out += "</span>".repeat(open); open = 0; }
    else if (s.colors[token]) { out += '<span style="color:#' + s.colors[token].replace(/[^0-9a-fA-F]/g, "") + '">'; open++; }
    else if (ICON_TEXT[token]) out += ICON_TEXT[token];
  }
  return out + "</span>".repeat(open);
}

function renderStats() {
  const names = ["Speed", "Tears", "Damage", "Range", "Shot speed", "Luck", "Devil", "Angel", "Planetarium"];
  $("stats").innerHTML = names.map((name, i) => {
    const v = s.stat[i];
    if (v === undefined || (i === 8 && v < 0)) return "";
    const text = i >= 6 ? Math.round(v) + "%" : v.toFixed(2);
    return "<div><span>" + name + "</span><b>" + text + "</b></div>";
  }).join("");
}

function drawMap() {
  const canvas = $("map");
  const box = canvas.parentElement;
  $("lost").hidden = !s.map.lost;
  const dpr = window.devicePixelRatio || 1;
  const w = box.clientWidth, h = box.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  if (s.map.lost || !s.map.rooms.length) return;
  const rooms = s.map.rooms.map((r) => ({ r, g: geom(r) }));
  let minX = 99, maxX = -1, minY = 99, maxY = -1;
  for (const { g } of rooms) {
    minX = Math.min(minX, g.x); maxX = Math.max(maxX, g.x + g.w);
    minY = Math.min(minY, g.y); maxY = Math.max(maxY, g.y + g.h);
  }
  const cols = Math.max(3, maxX - minX), rows = Math.max(3, maxY - minY);
  const cell = Math.min((w - 16) / cols, ((h - 16) / rows) * (18 / 16));
  const cw = cell, ch = (cell * 16) / 18;
  const x0 = (w - (maxX - minX) * cw) / 2 - minX * cw, y0 = (h - (maxY - minY) * ch) / 2 - minY * ch;
  const gap = Math.max(1.5, cell * 0.08);
  for (const pass of [0, 1, 2]) {
    for (const { r, g } of rooms) {
      const current = r.idx === s.map.current;
      const layer = current ? 2 : r.visited ? 1 : 0;
      if (layer !== pass || ((r.flags & 3) === 0 && !current)) continue;
      c.fillStyle = current ? "#f4efe6" : r.visited ? "#8c8076" : "#3d342e";
      for (const [dx, dy] of g.cells) c.fillRect(x0 + (g.x + dx) * cw + gap, y0 + (g.y + dy) * ch + gap, cw - 2 * gap, ch - 2 * gap);
      // Joined cells of a big room drawn as one block.
      for (const [dx, dy] of g.cells) {
        if (g.cells.some(([ex, ey]) => ex === dx + 1 && ey === dy)) c.fillRect(x0 + (g.x + dx + 1) * cw - gap, y0 + (g.y + dy) * ch + gap, 2 * gap, ch - 2 * gap);
        if (g.cells.some(([ex, ey]) => ex === dx && ey === dy + 1)) c.fillRect(x0 + (g.x + dx) * cw + gap, y0 + (g.y + dy + 1) * ch - gap, cw - 2 * gap, 2 * gap);
      }
    }
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "600 " + Math.round(ch * 0.62) + "px system-ui, sans-serif";
  for (const { r, g } of rooms) {
    const glyph = ROOM_GLYPHS[r.type];
    if (!glyph || (r.flags & 4) === 0) continue;
    c.fillStyle = r.idx === s.map.current ? "#1a120c" : glyph[1];
    c.fillText(glyph[0], x0 + g.ix * cw, y0 + g.iy * ch);
  }
}

// RoomShape: 1 1x1, 2 IH, 3 IV, 4 1x2, 5 IIV, 6 2x1, 7 IIH, 8 2x2, 9-12 L shapes missing one corner. LTL's index is its top-right cell.
function geom(r) {
  const shape = r.shape >= 1 && r.shape <= 12 ? r.shape : 1;
  const x = (r.idx % 13) - (shape === 9 ? 1 : 0), y = Math.floor(r.idx / 13);
  const full = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const shapes = {
    1: [[0, 0]], 2: [[0, 0]], 3: [[0, 0]], 4: [[0, 0], [0, 1]], 5: [[0, 0], [0, 1]], 6: [[0, 0], [1, 0]], 7: [[0, 0], [1, 0]], 8: full,
    9: full.filter(([a, b]) => !(a === 0 && b === 0)), 10: full.filter(([a, b]) => !(a === 1 && b === 0)),
    11: full.filter(([a, b]) => !(a === 0 && b === 1)), 12: full.filter(([a, b]) => !(a === 1 && b === 1)),
  };
  const cells = shapes[shape];
  const w = Math.max(...cells.map(([a]) => a)) + 1, h = Math.max(...cells.map(([, b]) => b)) + 1;
  const icon = { 9: [1.5, 1.5], 10: [0.5, 1.5], 11: [1.5, 0.5], 12: [0.5, 0.5] }[shape] || [w / 2, h / 2];
  return { x, y, w, h, cells, ix: x + icon[0], iy: y + icon[1] };
}

function clock(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), sec = Math.floor(seconds % 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return (h ? h + ":" : "") + mm + ":" + String(sec).padStart(2, "0");
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

// Tap sends data-cmd; holding half a second sends data-hold instead.
for (const button of document.querySelectorAll(".slot")) {
  let timer = null, held = false;
  button.addEventListener("pointerdown", () => {
    held = false;
    button.classList.add("pressed");
    if (button.dataset.hold) timer = setTimeout(() => { held = true; command(button.dataset.hold); }, 500);
  });
  const end = (fire) => {
    clearTimeout(timer);
    button.classList.remove("pressed");
    if (fire && !held && button.dataset.cmd) command(button.dataset.cmd);
  };
  button.addEventListener("pointerup", () => end(true));
  button.addEventListener("pointercancel", () => end(false));
  button.addEventListener("pointerleave", () => end(false));
}

function command(name) {
  if (droiddeck.send(name)) droiddeck.haptic(15);
}

for (const tab of document.querySelectorAll("#tabs button")) {
  tab.addEventListener("click", () => {
    for (const other of document.querySelectorAll("#tabs button")) other.classList.toggle("on", other === tab);
    for (const panel of document.querySelectorAll(".tab")) panel.hidden = panel.id !== tab.dataset.tab;
  });
}

window.addEventListener("resize", schedule);
droiddeck.onMessage(receive);
droiddeck.onStatus(schedule);
