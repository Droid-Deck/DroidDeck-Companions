#!/usr/bin/env python3
"""Plays the Thor Pip-Boy F4SE plugin's side of the socket, so the page can be tried without the game.

    python mock_plugin.py --sample > sample.txt   # the lines the browser preview replays
    adb reverse tcp:8767 tcp:8767 && python mock_plugin.py   # serve ws://127.0.0.1:8767 to DroidDeck, as the plugin does

It answers subscribe, unsubscribe and the toggle, use and radio commands the way the plugin does. The data is made up.
"""
import argparse
import asyncio
import base64
import hashlib
import json
import math
import struct
import sys
import time

PORT = 8767


def item(form, name, kind, count=1, equipped=False, fav=None, weight=0.0, value=0):
    entry = {"id": "0x%08X" % form, "stack": 0, "name": name, "type": kind, "count": count, "equipped": equipped,
             "weight": weight, "value": value}
    if fav is not None:
        entry["fav"] = fav
    return entry


class Wanderer:
    def __init__(self):
        self.radio = True
        self.inventory = [
            item(0x1001, "Pipe Revolver", "weapon", equipped=True, fav=0, weight=2.5, value=48),
            item(0x1002, "Hunting Rifle", "weapon", fav=1, weight=11.0, value=110),
            item(0x1003, "Machete", "weapon", fav=2, weight=3.0, value=50),
            item(0x1101, "Road Leathers", "apparel", equipped=True, weight=1.0, value=10),
            item(0x1102, "Metal Chest Piece", "apparel", fav=4, weight=8.0, value=45),
            item(0x00023736, "Stimpak", "aid", count=6, fav=8, weight=0.1, value=50),
            item(0x00023742, "RadAway", "aid", count=2, weight=0.1, value=80),
            item(0x1203, "Purified Water", "aid", count=5, fav=9, weight=0.5, value=20),
            item(0x1301, ".44 Round", "ammo", count=37, value=4),
            item(0x1401, "Desk Fan", "junk", weight=3.0, value=12),
            item(0x1402, "Duct Tape", "junk", count=3, weight=0.1, value=10),
            item(0x1501, "Holotape: Field Notes", "holotape"),
        ]

    def collect(self, key):
        t = time.time()
        if key == "game":
            return {"ready": True, "player": True, "pipboyOpen": False}
        if key == "player.stats":
            return {"name": "Wanderer", "level": 17, "xpProgress": 0.62, "hp": 212, "hpMax": 265, "ap": 74, "apMax": 95,
                    "rads": 40, "caps": 912, "weight": 143.6, "weightMax": 235, "damageResist": 58, "energyResist": 31, "radResist": 10}
        if key == "player.special":
            base = {"S": 4, "P": 5, "E": 3, "C": 4, "I": 6, "A": 7, "L": 5}
            return [{"key": k, "value": v + (1 if k == "A" else 0), "base": v} for k, v in base.items()]
        if key == "player.limbs":
            return {k: {"value": 30 if k == "rightArm" else 100, "max": 100, "crippled": False}
                    for k in ("head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg")}
        if key == "player.inventory":
            return self.inventory
        if key == "player.quests":
            return [{"quest": "Signal in the Static", "questId": "0x2001", "objective": "Follow the signal to the relay", "index": 20, "state": "active"},
                    {"quest": "Signal in the Static", "questId": "0x2001", "objective": "Repair the receiver", "index": 10, "state": "completed"},
                    {"quest": "Clean Water", "questId": "0x2002", "objective": "Bring the pump parts back", "index": 10, "state": "active"}]
        if key == "player.location":
            return {"x": 1500 * math.sin(t / 15), "y": -2500, "z": 80, "heading": 0, "interior": False,
                    "cell": "Wilderness", "location": "Riverside Relay", "worldspace": "Commonwealth"}
        if key == "world.time":
            return {"year": 2287, "month": 9, "day": 14, "hour": 9 + (t / 60) % 12, "daysPassed": 21}
        if key == "radio":
            return {"enabled": self.radio, "frequency": 96.4,
                    "stations": [{"text": "Settlement Broadcast", "active": self.radio, "inRange": True},
                                 {"text": "Classical Radio", "active": False, "inRange": True},
                                 {"text": "Distress Signal", "active": False, "inRange": False}]}
        if key == "pipboy.Map":
            places = [{"X": -80000 + (i * 7523) % 160000, "Y": -80000 + (i * 15901) % 160000, "Discovered": i % 4 != 0, "Visible": True}
                      for i in range(48)]
            return {"World": {"Extents": {"NWX": -90000, "NWY": 90000, "NEX": 90000, "NEY": 90000, "SWX": -90000, "SWY": -90000},
                              "Locations": places, "Player": {"X": 1500 * math.sin(t / 15), "Y": -2500, "Rotation": (t * 15) % 360}}}
        return None

    def command(self, m):
        params = m.get("params") or {}
        if m.get("command") == "radio":
            self.radio = params.get("enable", not self.radio)
            return True, {"enabled": self.radio}, None
        if not isinstance(params.get("id"), (int, float)):
            return False, None, "item_not_found"
        form = "0x%08X" % int(params["id"])
        found = next((i for i in self.inventory if i["id"] == form and i["stack"] == params.get("stack", 0)), None)
        if not found:
            return False, None, "item_not_found"
        if found["type"] == "aid":
            found["count"] -= 1
            self.inventory = [i for i in self.inventory if i["count"] > 0]
            return True, {"action": "used", "id": form, "stack": 0}, None
        if found["equipped"] and m["command"] in ("toggle", "unequip"):
            found["equipped"] = False
            return True, {"action": "unequipped", "id": form, "stack": 0}, None
        if found["type"] == "weapon":
            for other in self.inventory:
                if other["type"] == "weapon":
                    other["equipped"] = False
        found["equipped"] = True
        return True, {"action": "equipped", "id": form, "stack": 0}, None


def frame(text):
    data = text.encode()
    n = len(data)
    head = struct.pack("!BB", 0x81, n) if n < 126 else struct.pack("!BBH", 0x81, 126, n) if n < 65536 else struct.pack("!BBQ", 0x81, 127, n)
    return head + data


async def serve(reader, writer, game):
    request = await reader.readuntil(b"\r\n\r\n")
    key = next(line.split(b":", 1)[1].strip() for line in request.split(b"\r\n") if line.lower().startswith(b"sec-websocket-key"))
    accept = base64.b64encode(hashlib.sha1(key + b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest())
    writer.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + b"\r\n\r\n")
    writer.write(frame(json.dumps({"type": "hello", "server": "ThorPipBoy", "protocol": 1, "ready": True})))
    subs = {}

    async def push():
        while True:
            now = time.time()
            for sid, s in list(subs.items()):
                if now >= s["due"]:
                    s["due"] = now + s["every"]
                    payload = json.dumps({"type": "data", "id": sid, "data": {k: game.collect(k) for k in s["fields"]}})
                    if payload != s.get("last"):
                        s["last"] = payload
                        writer.write(frame(payload))
            await writer.drain()
            await asyncio.sleep(0.05)
    pusher = asyncio.create_task(push())
    try:
        while True:
            b0, b1 = await reader.readexactly(2)
            n = b1 & 0x7F
            if n == 126:
                n = struct.unpack("!H", await reader.readexactly(2))[0]
            elif n == 127:
                n = struct.unpack("!Q", await reader.readexactly(8))[0]
            mask = await reader.readexactly(4) if b1 & 0x80 else b"\0\0\0\0"
            data = bytes(c ^ mask[i % 4] for i, c in enumerate(await reader.readexactly(n)))
            if b0 & 0x0F == 8:
                break
            m = json.loads(data)
            print("<-", m, file=sys.stderr)
            kind = m.get("type")
            if kind == "subscribe":
                fields = m.get("fields") or []
                subs[m["id"]] = {"fields": fields if isinstance(fields, list) else list(fields.values()),
                                 "every": (m.get("settings") or {}).get("frequency", 500) / 1000, "due": 0}
            elif kind == "unsubscribe":
                subs.pop(m.get("id"), None)
            elif kind == "command":
                ok, result, error = game.command(m)
                reply = {"type": "commandResult", "id": m.get("id"), "command": m.get("command"), "success": ok, "result": result}
                if error:
                    reply["error"] = error
                writer.write(frame(json.dumps(reply)))
                for s in subs.values():
                    s["due"] = 0
    except (asyncio.IncompleteReadError, ConnectionError):
        pass
    finally:
        pusher.cancel()
        writer.close()


async def main():
    game = Wanderer()
    server = await asyncio.start_server(lambda r, w: serve(r, w, game), "127.0.0.1", PORT)
    print(f"mock Thor Pip-Boy plugin on ws://127.0.0.1:{PORT}", file=sys.stderr)
    await server.serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="print the lines the browser preview replays")
    if parser.parse_args().sample:
        game = Wanderer()
        keys = ["game", "player.stats", "player.special", "player.limbs", "player.inventory", "player.quests",
                "player.location", "world.time", "radio", "pipboy.Map"]
        print(json.dumps({"type": "hello", "server": "ThorPipBoy", "protocol": 1, "ready": True}))
        print(json.dumps({"type": "data", "id": "core", "data": {k: game.collect(k) for k in keys}}))
    else:
        asyncio.run(main())
