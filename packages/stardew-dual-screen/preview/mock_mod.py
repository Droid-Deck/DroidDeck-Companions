#!/usr/bin/env python3
"""Plays the Stardew Valley Dual Screen Mod's side of the socket, so the page can be tried without the game.

    python mock_mod.py --sample > sample.txt   # the lines the browser preview replays
    adb reverse tcp:7786 tcp:7786 && python mock_mod.py   # serve ws://127.0.0.1:7786 to DroidDeck, as the mod does

It sends a farm on a spring morning, moves the clock, and answers select_slot, eat_slot, sort_bag and shift_toolbar the
way the mod would. The data is made up; no game files are used.
"""
import argparse
import asyncio
import base64
import hashlib
import json
import struct
import sys
import zlib

PORT = 7786
ITEMS = [
    (0, "(T)Axe", "Axe", 1, 0), (1, "(T)Hoe", "Hoe", 1, 0), (2, "(T)WateringCan", "Watering Can", 1, 0),
    (3, "(T)Pickaxe", "Pickaxe", 1, 0), (4, "(W)47", "Scythe", 1, 0), (5, "(O)472", "Parsnip Seeds", 23, 0),
    (6, "(O)24", "Parsnip", 15, 1), (7, "(O)388", "Wood", 99, 0), (8, "(O)390", "Stone", 64, 0), (9, "(O)16", "Wild Horseradish", 3, 2),
    (12, "(O)18", "Daffodil", 4, 0), (13, "(O)20", "Leek", 2, 0), (14, "(O)92", "Sap", 12, 0), (15, "(BC)13", "Furnace", 1, 0),
    (16, "(O)378", "Copper Ore", 31, 0), (17, "(O)382", "Coal", 7, 0), (20, "(O)330", "Clay", 5, 0), (22, "(O)771", "Fiber", 48, 0),
]
COLORS = {"(T)": (176, 176, 186), "(W)": (205, 92, 72), "(O)": (124, 184, 74), "(BC)": (120, 112, 104)}


class Farm:
    def __init__(self):
        self.time = 900
        self.selected = 2
        self.items = [dict(slot=s, id=i, name=n, count=c, quality=q) for s, i, n, c, q in ITEMS]
        self.items[2].update(water=29, waterMax=40)

    def messages(self, sprites=True):
        out = [
            {"type": "game_info", "gameId": "stardew", "saveName": "Sunny Farm"},
            {"type": "sdv_config", "hideGameHud": "1", "allowInventoryEdits": "1"},
            {"type": "sdv_day", "season": "spring", "day": 5, "year": 1, "weekday": "Fri", "timeOfDay": self.time,
             "weatherToday": "Sunny", "weatherTomorrow": "Rain", "gold": 12500, "energy": 204, "maxEnergy": 270,
             "health": 100, "maxHealth": 100, "location": "Farm", "luck": 42, "mapX": 410, "mapY": 520},
            {"type": "sdv_inventory", "selected": self.selected, "capacity": 24, "items": self.items},
            {"type": "sdv_quests", "quests": [
                {"index": 0, "title": "Introductions", "objective": "Meet 28 people (12 of 28)", "daysLeft": -1, "complete": "0"},
                {"index": 1, "title": "How To Win Friends", "objective": "Give a gift to anyone", "daysLeft": -1, "complete": "0"},
                {"index": 2, "title": "Gathering", "objective": "Bring Robin 10 wood", "daysLeft": 2, "reward": 280, "complete": "1"}]},
            {"type": "sdv_villagers", "villagers": [
                {"name": "Haley", "npc": "Haley", "hearts": 2, "maxHearts": 10, "birthdayIn": 0, "giftsThisWeek": 0, "talkedToday": "0"},
                {"name": "Abigail", "npc": "Abigail", "hearts": 4, "maxHearts": 10, "birthdayIn": 3, "giftsThisWeek": 1, "talkedToday": "1"},
                {"name": "Lewis", "npc": "Lewis", "hearts": 3, "maxHearts": 10, "birthdayIn": 31, "giftsThisWeek": 0, "talkedToday": "1"},
                {"name": "Robin", "npc": "Robin", "hearts": 1, "maxHearts": 10, "birthdayIn": 16, "giftsThisWeek": 0, "talkedToday": "0"}]},
            {"type": "sdv_crops", "crops":
                [{"name": "Parsnip", "id": "(O)24", "location": "Farm", "daysLeft": 0, "needsWater": "0", "ready": "1"}] * 6 +
                [{"name": "Potato", "id": "(O)192", "location": "Farm", "daysLeft": 3, "needsWater": "1", "ready": "0"}] * 9 +
                [{"name": "Cauliflower", "id": "(O)190", "location": "Farm", "daysLeft": 7, "needsWater": "0", "ready": "0"}] * 4},
            {"type": "sdv_machines", "machines": [
                {"id": "(BC)13", "name": "Furnace", "outputId": "(O)334", "output": "Copper Bar", "count": 1, "location": "Farm", "minutes": 0, "ready": "1"},
                {"id": "(BC)12", "name": "Keg", "outputId": "(O)350", "output": "Juice", "count": 2, "location": "Shed", "minutes": 1600, "ready": "0"}]},
            {"type": "sdv_animals", "animals": [
                {"name": "Clover", "type": "White Chicken", "hearts": 2, "petted": "1", "produce": "Egg", "produceId": "(O)176"},
                {"name": "Biscuit", "type": "Brown Cow", "hearts": 1, "petted": "0", "produce": "Milk", "produceId": "(O)184"}]},
            {"type": "sdv_pet", "name": "Tofu", "petted": "1", "bowl": "0"},
            {"type": "sdv_calendar", "season": "spring", "today": 5, "days": [
                {"day": 13, "festival": "Egg Festival", "festivalWhen": "9am to 2pm", "festivalWhere": "Town Square"}]},
            {"type": "sdv_bundles", "bundles": [
                {"room": "Pantry", "name": "Spring Crops", "have": 2, "required": 4, "missing": [
                    {"id": "(O)192", "name": "Potato", "count": 1, "carried": "0"}, {"id": "(O)188", "name": "Green Bean", "count": 1, "carried": "0"}]},
                {"room": "Crafts Room", "name": "Spring Foraging", "have": 1, "required": 4, "missing": [
                    {"id": "(O)16", "name": "Wild Horseradish", "count": 1, "carried": "1"}, {"id": "(O)18", "name": "Daffodil", "count": 1, "carried": "1"},
                    {"id": "(O)20", "name": "Leek", "count": 1, "carried": "1"}]}]},
        ]
        if sprites:
            ids = {i["id"] for i in self.items} | {"(O)192", "(O)190", "(O)334", "(O)350", "(O)176", "(O)184", "(O)188"}
            out += [{"type": "sdv_sprite", "id": i, "png": icon(i)} for i in sorted(ids)]
        return out

    def command(self, m):
        kind = m.get("type")
        if kind == "select_slot":
            self.selected = int(m.get("slot", 0)) % 12
        elif kind == "shift_toolbar":
            step = 12 if m.get("value") == 1 else -12
            for item in self.items:
                item["slot"] = (item["slot"] - step) % 24
        elif kind == "sort_bag":
            hotbar = [i for i in self.items if i["slot"] < 12]
            rest = sorted((i for i in self.items if i["slot"] >= 12), key=lambda i: i["name"])
            for n, item in enumerate(rest):
                item["slot"] = 12 + n
            self.items = hotbar + rest
        elif kind == "eat_slot":
            for item in self.items:
                if item["slot"] == m.get("slot") and item["id"].startswith("(O)"):
                    item["count"] -= 1
            self.items = [i for i in self.items if i["count"] > 0]
        else:
            return []
        return [{"type": "sdv_inventory", "selected": self.selected, "capacity": 24, "items": self.items}]


def icon(item_id):
    """A plain 16x16 tile in the item kind's colour, standing in for the game's own art."""
    r, g, b = next((c for p, c in COLORS.items() if item_id.startswith(p)), (200, 200, 200))
    shade = int(hashlib.md5(item_id.encode()).hexdigest()[:2], 16) // 4 - 32
    r, g, b = (max(0, min(255, v + shade)) for v in (r, g, b))
    rows = b"".join(b"\0" + b"".join(bytes((r, g, b, 255 if 2 <= x <= 13 and 2 <= y <= 13 else 0)) for x in range(16)) for y in range(16))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 16, 16, 8, 6, 0, 0, 0)) + \
        chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")
    return base64.b64encode(png).decode()


def frame(text):
    data = text.encode()
    n = len(data)
    head = struct.pack("!BB", 0x81, n) if n < 126 else struct.pack("!BBH", 0x81, 126, n) if n < 65536 else struct.pack("!BBQ", 0x81, 127, n)
    return head + data


async def serve(reader, writer, farm):
    request = await reader.readuntil(b"\r\n\r\n")
    key = next(line.split(b":", 1)[1].strip() for line in request.split(b"\r\n") if line.lower().startswith(b"sec-websocket-key"))
    accept = base64.b64encode(hashlib.sha1(key + b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest())
    writer.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + b"\r\n\r\n")
    for m in farm.messages():
        writer.write(frame(json.dumps(m)))

    async def tick():
        while True:
            await asyncio.sleep(7)
            farm.time = farm.time + 10 if farm.time % 100 < 50 else farm.time + 50
            writer.write(frame(json.dumps(farm.messages(sprites=False)[2])))
    clock = asyncio.create_task(tick())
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
            message = json.loads(data)
            print("<-", message, file=sys.stderr)
            replies = farm.messages() if message.get("type") == "refresh" else farm.command(message)
            for reply in replies:
                writer.write(frame(json.dumps(reply)))
    except (asyncio.IncompleteReadError, ConnectionError):
        pass
    finally:
        clock.cancel()
        writer.close()


async def main():
    farm = Farm()
    server = await asyncio.start_server(lambda r, w: serve(r, w, farm), "127.0.0.1", PORT)
    print(f"mock Stardew mod on ws://127.0.0.1:{PORT}", file=sys.stderr)
    await server.serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="print the lines the browser preview replays")
    if parser.parse_args().sample:
        for m in Farm().messages():
            print(json.dumps(m))
    else:
        asyncio.run(main())
