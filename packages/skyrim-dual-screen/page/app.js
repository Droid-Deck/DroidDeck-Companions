"use strict";
// Draws the SkyrimWebSocket SKSE plugin's data (ws://127.0.0.1:8765). The plugin sends nothing until asked:
// subscribe {id, settings, fields{alias: key}} -> data {id, fields{alias: value}}; commands carry their parameters at the top level.

const $ = (id) => document.getElementById(id);
const F = {};
let status = "waiting";
let tab = "hotkeys";
let itemCat = "Favorites";
let magicCat = null;
let queued = false;
let seq = 0;
let setupChecked = false;

const SKILLS = [
  ["Combat", ["OneHanded", "One-Handed"], ["TwoHanded", "Two-Handed"], ["Archery", "Archery"], ["Block", "Block"], ["Smithing", "Smithing"], ["HeavyArmor", "Heavy Armor"]],
  ["Magic", ["Alteration", "Alteration"], ["Conjuration", "Conjuration"], ["Destruction", "Destruction"], ["Enchanting", "Enchanting"], ["Illusion", "Illusion"], ["Restoration", "Restoration"]],
  ["Stealth", ["LightArmor", "Light Armor"], ["Sneak", "Sneak"], ["Lockpicking", "Lockpicking"], ["Pickpocket", "Pickpocket"], ["Speech", "Speech"], ["Alchemy", "Alchemy"]],
];
const ITEM_ORDER = ["Favorites", "Weapons", "Apparel", "Potions", "Food", "Scrolls", "Ingredients", "Books", "Ammo", "SoulGems", "Misc", "Keys"];
const MAGIC_ORDER = ["Destruction", "Restoration", "Alteration", "Illusion", "Conjuration", "Enchanting", "Shouts"];
const USE = new Set(["Potion", "Food", "Ingredient", "Scroll"]);
const EQUIP = new Set(["Weapon", "Apparel", "Ammo"]);

function send(message) {
  return droiddeck.send(JSON.stringify(message));
}

function subscribe() {
  const live = {
    health: "ActorValue::kHealth", healthMax: "ActorValue::kHealth::Permanent",
    magicka: "ActorValue::kMagicka", magickaMax: "ActorValue::kMagicka::Permanent",
    stamina: "ActorValue::kStamina", staminaMax: "ActorValue::kStamina::Permanent",
    level: "Player::Level", xp: "Player::XP::Current", xpNext: "Player::XP::Next",
    weight: "Player::InventoryWeight", carry: "Player::CarryWeight", gold: "Inventory::Gold",
    status: "Game::Status", hotkeys: "Hotkey::Items",
  };
  const slow = { quests: "Player::Quests", itemCats: "Inventory::Categories", magicCats: "Magic::Categories" };
  for (const group of SKILLS) for (const [key] of group.slice(1)) {
    slow["skill:" + key] = "ActorValue::k" + key;
    slow["base:" + key] = "ActorValue::k" + key + "::Base";
  }
  send({ type: "subscribe", id: "live", settings: { frequency: 250, sendOnChange: true }, fields: live });
  send({ type: "subscribe", id: "slow", settings: { frequency: 2000, sendOnChange: true }, fields: slow });
  view();
}

// Only the list on screen is read, since whole inventories are large.
function view() {
  if (status !== "connected") return;
  let fields = null;
  if (tab === "items") fields = { ["items:" + itemCat]: "Inventory::Items::" + itemCat };
  else if (tab === "magic" && magicCat) fields = { ["magic:" + magicCat]: "Magic::Items::" + magicCat };
  if (fields) send({ type: "subscribe", id: "view", settings: { frequency: 1000, sendOnChange: true }, fields });
  else send({ type: "unsubscribe", id: "view" });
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
  if (m.type === "data" && m.fields) Object.assign(F, m.fields);
  else if (m.type === "commandResult" && !m.success) toast(m.error || "That didn't work");
  else return;
  schedule();
});

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function command(name, params) {
  if (!send(Object.assign({ type: "command", id: "dd-" + ++seq, command: name }, params))) toast("Not connected");
  else droiddeck.haptic(15);
}

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (v) => (v == null || isNaN(v) ? "–" : Math.round(v).toLocaleString());
const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, (100 * v) / max)) : 0);

function render() {
  const s = F.status;
  const live = status === "connected" && F.health != null && !(s && s.inMainMenu);
  $("waiting").hidden = live;
  $("app").hidden = !live;
  if (!live) {
    $("waiting-title").textContent = status !== "connected" ? "Waiting for Skyrim" : s && s.inMainMenu ? "On the main menu" : "Loading…";
    $("waiting-hint").textContent = status !== "connected" ? "Load a save. The page connects once the game is running." : "Load a save to see your character.";
    return;
  }
  header();
  ({ hotkeys, items, magic, skills, quests })[tab]();
}

function header() {
  for (const [bar, key] of [["hp", "health"], ["mp", "magicka"], ["sp", "stamina"]]) {
    $(bar).style.width = pct(F[key], F[key + "Max"]) + "%";
    $(bar + "-n").textContent = `${num(F[key])} / ${num(F[key + "Max"])}`;
  }
  $("level").textContent = "Level " + num(F.level);
  $("gold").textContent = num(F.gold) + " gold";
  $("carry").textContent = `${num(F.weight)} / ${num(F.carry)}`;
  $("xp").style.width = pct(F.xp, F.xpNext) + "%";
  const s = F.status || {};
  $("state").textContent = s.dead ? "You are dead" : s.loading ? "Loading…" : s.inDialogue ? "In conversation" : s.paused ? "Game paused" : "";
}

function hotkeys() {
  const keys = F.hotkeys || [];
  $("hotkeys").innerHTML = Array.from({ length: 8 }, (_, i) => {
    const k = keys.find((h) => h.slot === i + 1);
    if (!k || !k.bound) return `<div class="key blank"><span class="n">${i + 1}</span><span class="name">Empty</span><span class="d">Set it in the game's Favorites</span></div>`;
    const detail = k.kind === "spell" ? `${k.school && k.school !== "None" ? k.school : k.spellType}${k.cost ? " · " + k.cost + " mp" : ""}`
      : `${k.categoryType}${k.count > 1 ? " · ×" + k.count : ""}`;
    return `<button class="key" data-slot="${i + 1}"><span class="n">${i + 1}</span><span class="name">${esc(k.name)}</span><span class="d">${esc(detail)}</span></button>`;
  }).join("");
}

function chips(el, cats, order, current, attr) {
  const known = new Map((cats || []).map((c) => [c.categoryId, c]));
  el.innerHTML = order.filter((id) => known.has(id)).map((id) =>
    `<button data-${attr}="${id}" class="${id === current ? "on" : ""}">${esc(known.get(id).name)} ${known.get(id).count}</button>`).join("");
}

function items() {
  const cats = F.itemCats || [];
  if (cats.length && !cats.some((c) => c.categoryId === itemCat)) { itemCat = (cats.find((c) => c.categoryId === "Weapons") || cats[0]).categoryId; view(); }
  chips($("item-cats"), cats, ITEM_ORDER, itemCat, "cat");
  const list = F["items:" + itemCat];
  if (!list) { $("item-list").innerHTML = `<div class="empty">Reading…</div>`; return; }
  const sorted = list.slice().sort((a, b) => (b.isEquipped | 0) - (a.isEquipped | 0) || String(a.name).localeCompare(b.name));
  $("item-list").innerHTML = sorted.length ? sorted.map((i) => {
    const extra = i.damage != null ? `${Math.round(i.damage)} dmg` : i.armorRating != null ? `${Math.round(i.armorRating)} ar` : "";
    const hand = i.equippedHand === "left" ? " · L" : i.equippedHand === "both" ? " · L+R" : "";
    return `<button class="row${i.isEquipped ? " on" : ""}${i.isStolen ? " stolen" : ""}" data-form="${esc(i.formId)}">` +
      `<span class="name">${esc(i.name)}${i.count > 1 ? `<small>×${i.count}</small>` : ""}${hand ? `<small>${hand.slice(3)}</small>` : ""}</span>` +
      `<span class="num">${extra}</span><span class="num">${(+i.weight || 0).toFixed(i.weight % 1 ? 1 : 0)} wt · ${num(i.value)} g</span></button>`;
  }).join("") : `<div class="empty">Nothing here</div>`;
}

function magic() {
  const cats = (F.magicCats || []).slice();
  if (!cats.some((c) => c.categoryId === "Shouts")) cats.push({ categoryId: "Shouts", name: "Shouts", count: "" });
  if (!magicCat || !cats.some((c) => c.categoryId === magicCat)) { magicCat = cats[0].categoryId; view(); }
  chips($("magic-cats"), cats, MAGIC_ORDER, magicCat, "school");
  const list = F["magic:" + magicCat];
  if (!list) { $("magic-list").innerHTML = `<div class="empty">Reading…</div>`; return; }
  $("magic-list").innerHTML = list.length ? list.slice().sort((a, b) => (a.level | 0) - (b.level | 0) || String(a.name).localeCompare(b.name)).map((sp) => {
    const shout = magicCat === "Shouts";
    const detail = shout ? (sp.words || []).map((w) => (w.isKnown ? w.name : "·")).join(" ") : `${sp.cost} mp`;
    const hand = sp.equippedHand === "left" ? "L" : sp.equippedHand === "right" ? "R" : sp.equippedHand === "both" ? "L+R" : "";
    return `<button class="row${sp.isEquipped ? " on" : ""}" data-spell="${esc(sp.formId)}"><span class="name">${esc(sp.name)}${hand ? `<small>${hand}</small>` : ""}</span>` +
      `<span class="num">${shout ? "" : esc(["Novice", "Apprentice", "Adept", "Expert", "Master"][Math.min(4, (sp.level | 0) / 25)] || "")}</span><span class="num">${esc(detail)}</span></button>`;
  }).join("") : `<div class="empty">No ${esc(magicCat.toLowerCase())} known</div>`;
}

function skills() {
  $("skills").innerHTML = SKILLS.map(([group, ...list]) => `<div class="group">${group}</div>` + list.map(([key, label]) => {
    const v = F["skill:" + key], base = F["base:" + key];
    return `<div class="skill${v > base ? " up" : ""}"><span>${label}</span><b>${num(v)}</b><i><em style="width:${pct(v, 100)}%"></em></i></div>`;
  }).join("")).join("");
}

function quests() {
  const list = (F.quests || []).slice().sort((a, b) => (b.isActive | 0) - (a.isActive | 0) || (a.isMisc | 0) - (b.isMisc | 0));
  $("quests").innerHTML = list.length ? list.map((q) => {
    const steps = (q.steps || []).filter((s) => !s.failed).slice(-3);
    return `<button class="quest${q.isActive ? " active" : ""}" data-quest="${esc(q.questFormId)}" data-active="${q.isActive ? 1 : 0}">` +
      `<div class="t">${esc(q.name)}<small>${esc(q.isMisc ? "Misc" : String(q.type || "").replace(/Quest$/, ""))}</small></div>` +
      steps.map((s) => `<div class="s${s.completed ? " done" : ""}">${esc(s.text)}</div>`).join("") + `</button>`;
  }).join("") : `<div class="empty">No quests in your journal</div>`;
}

let toastTimer = 0;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1600);
}

// Says which of the plugin's own requirements are missing from the game folder, as far as the page can see.
async function checkSetup() {
  if (setupChecked || !droiddeck.info.gameFiles) return;
  setupChecked = true;
  const has = async (path) => { try { return (await fetch(droiddeck.gameFileUrl(path))).ok; } catch (e) { return false; } };
  const missing = [];
  if (!(await has("skse64_loader.exe"))) missing.push("<b>SKSE64</b> for your Skyrim version: copy skse64_loader.exe, its DLLs and Data/Scripts into the Skyrim Special Edition folder (Nexus Mods or skse.silverlock.org). DroidDeck can fetch it: Companions tab, this package, Get.");
  // The page cannot list a folder, so it looks for the Address Library files of the game versions SkyrimWebSocket supports.
  const libraries = ["versionlib-1-7-104-0.bin", "versionlib-1-6-1179-0.bin", "versionlib-1-6-1170-0.bin", "version-1-5-97-0.bin"];
  let library = false;
  for (const name of libraries) if (!library) library = await has("Data/SKSE/Plugins/" + name);
  if (!library) missing.push("<b>Address Library for SKSE Plugins</b> (All in One) in Data/SKSE/Plugins (Nexus Mods). DroidDeck can fetch it: Companions tab, this package, Get.");
  if (!(await has("Data/SKSE/Plugins/SkyrimWebSocket.dll"))) missing.push("<b>SkyrimWebSocket.dll</b>: turn this package off and on again to reinstall it");
  if (!missing.length) return;
  $("setup").innerHTML = `<li>Still needed in the game folder:</li>` + missing.map((m) => `<li>• ${m}</li>`).join("") + `<li>Then restart Skyrim.</li>`;
  $("setup").hidden = false;
}

function pressed(e, fn) {
  // A long press acts on the left hand.
  let timer = 0, long = false;
  e.addEventListener("pointerdown", (ev) => { long = false; timer = setTimeout(() => { long = true; fn(ev, true); }, 500); });
  for (const end of ["pointerup", "pointercancel", "pointerleave"]) e.addEventListener(end, () => clearTimeout(timer));
  e.addEventListener("click", (ev) => { if (!long) fn(ev, false); });
}

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  tab = b.dataset.tab;
  for (const t of document.querySelectorAll("#tabs button")) t.classList.toggle("on", t === b);
  for (const s of document.querySelectorAll(".tab")) s.classList.toggle("on", s.id === tab);
  view();
  render();
});
$("hotkeys").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-slot]");
  if (b) command("hotkey_trigger", { slot: Number(b.dataset.slot) });
});
$("item-cats").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cat]");
  if (!b) return;
  itemCat = b.dataset.cat;
  view();
  render();
});
$("magic-cats").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-school]");
  if (!b) return;
  magicCat = b.dataset.school;
  view();
  render();
});
pressed($("item-list"), (e, left) => {
  const b = e.target.closest && e.target.closest("button[data-form]");
  const item = b && (F["items:" + itemCat] || []).find((i) => i.formId === b.dataset.form);
  if (!item) return;
  const kind = item.categoryType;
  if (USE.has(kind)) command("use", { formId: item.formId });
  else if (kind === "Book") command("read_book", { formId: item.formId });
  else if (EQUIP.has(kind)) {
    const hand = kind === "Weapon" ? (left && !item.isTwoHanded ? "left" : "right") : undefined;
    const on = item.isEquipped && (!hand || item.equippedHand === hand || item.equippedHand === "both");
    command(on ? "unequip" : "equip", hand ? { formId: item.formId, hand } : { formId: item.formId });
  } else toast("Can't use that from here");
});
pressed($("magic-list"), (e, left) => {
  const b = e.target.closest && e.target.closest("button[data-spell]");
  const spell = b && (F["magic:" + magicCat] || []).find((s) => s.formId === b.dataset.spell);
  if (!spell) return;
  if (magicCat === "Shouts") return command(spell.isEquipped ? "unequip_shout" : "equip_shout", { formId: spell.formId });
  const hand = left ? "left" : "right";
  const on = spell.equippedHand === hand || spell.equippedHand === "both";
  command(on ? "unequip_spell" : "equip_spell", { formId: spell.formId, hand });
});
$("quests").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-quest]");
  if (b) command("quest_set_active", { formId: b.dataset.quest, active: b.dataset.active !== "1" });
});

render();
checkSetup();
