"use strict";
// Source engine games print their console on the -netconport socket and run each line sent to it as a command.

const $ = (id) => document.getElementById(id);
const MAX_LINES = 300;
const lines = [];
let map = "";
let noteTimer = null;
let pollTimer = null;
let pollUntil = 0;
let inReply = false;

function render() {
  const connected = droiddeck.status === "connected";
  $("waiting").hidden = connected;
  $("main").hidden = !connected;
  $("map").textContent = map || "—";
  const log = $("log");
  const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
  log.textContent = lines.join("\n");
  if (atBottom) log.scrollTop = log.scrollHeight;
}

function note(text) {
  $("note").textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { $("note").textContent = ""; }, 2500);
}

function receive(raw) {
  const line = raw.replace(/\u001b\[[0-9;]*m/g, "").trimEnd();
  // `status` answers with a block from "hostname:" to "#end" that holds "map     : <name> at: …".
  // The game answers nothing while a map loads, so the reply to our own poll can come much later.
  if (Date.now() < pollUntil && line.startsWith("hostname:")) inReply = true;
  const found = /^map\s*:\s*(\S+)/.exec(line) || /^Host_NewGame on map (\S+)/.exec(line);
  if (found) map = found[1];
  const hidden = inReply;
  if (inReply && line === "#end") { inReply = false; pollUntil = 0; }
  if (!hidden && line) {
    lines.push(line);
    if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);
  }
  render();
}

function poll() {
  if (Date.now() < pollUntil) return;
  pollUntil = Date.now() + 60000;
  droiddeck.send("status");
}

for (const button of document.querySelectorAll("#actions button")) {
  button.addEventListener("click", () => {
    if (droiddeck.send(button.dataset.cmd)) {
      droiddeck.haptic(15);
      note(button.dataset.note);
      if (button.dataset.cmd.startsWith("load")) setTimeout(poll, 4000);
    }
  });
}

droiddeck.onMessage(receive);
droiddeck.onStatus((status) => {
  clearInterval(pollTimer);
  pollUntil = 0;
  inReply = false;
  if (status === "connected") {
    setTimeout(poll, 500);
    pollTimer = setInterval(poll, 15000);
  }
  render();
});
