#!/usr/bin/env python3
"""Plays the SkyrimWebSocket SKSE plugin's side of the socket, so the page can be tried without the game.

    python mock_plugin.py --sample > sample.txt   # the lines the browser preview replays
    adb reverse tcp:8765 tcp:8765 && python mock_plugin.py   # serve ws://127.0.0.1:8765 to DroidDeck, as the plugin does

It answers subscribe (with aliased fields), unsubscribe and the hotkey, equip, use, spell, shout and quest commands
the way the plugin does. The data is made up.
"""
import argparse
import asyncio
import base64
import hashlib
import json
import struct
import sys
import time

PORT = 8765


def item(form, name, cat, count=1, weight=0.0, value=0, **extra):
    return dict({"name": name, "formId": "0x%08X" % form, "count": count, "weight": weight, "value": value,
                 "isFavorite": False, "isStolen": False, "categoryType": cat}, **extra)


def spell(form, name, school, cost, level, **extra):
    return dict({"name": name, "formId": "0x%08X" % form, "categoryType": school, "cost": cost, "level": level,
                 "isEquipped": False, "equippedHand": None, "isFavorite": False, "hotkeys": []}, **extra)


class Hero:
    def __init__(self):
        self.health = 236.0
        self.items = {
            "Weapons": [item(0x101, "Steel Sword", "Weapon", weight=10, value=45, isEquipped=True, equippedHand="right", isTwoHanded=False, damage=11),
                        item(0x102, "Hunting Bow", "Weapon", weight=7, value=50, isEquipped=False, equippedHand=None, isTwoHanded=True, damage=8),
                        item(0x103, "Iron Dagger", "Weapon", weight=2, value=10, isEquipped=False, equippedHand=None, isTwoHanded=False, damage=4, isStolen=True)],
            "Apparel": [item(0x201, "Fur Armor", "Apparel", weight=6, value=25, isEquipped=True, armorRating=23),
                        item(0x202, "Leather Boots", "Apparel", weight=2, value=10, isEquipped=True, armorRating=6),
                        item(0x203, "Iron Helmet", "Apparel", weight=5, value=60, isEquipped=False, armorRating=17)],
            "Potions": [item(0x301, "Potion of Minor Healing", "Potion", count=4, weight=0.5, value=17),
                        item(0x302, "Potion of Minor Stamina", "Potion", count=2, weight=0.5, value=20)],
            "Food": [item(0x401, "Apple Cabbage Stew", "Food", count=2, weight=0.5, value=8)],
            "Ammo": [item(0x501, "Iron Arrow", "Ammo", count=42, weight=0, value=1, isEquipped=True)],
            "Misc": [item(0x601, "Garnet", "Misc", count=1, weight=0.1, value=100)],
        }
        self.items["Favorites"] = [self.items["Weapons"][0], self.items["Potions"][0], self.items["Weapons"][1]]
        self.spells = {
            "Destruction": [spell(0x701, "Flames", "Destruction", 14, 0, isEquipped=True, equippedHand="left"),
                            spell(0x702, "Firebolt", "Destruction", 41, 25)],
            "Restoration": [spell(0x711, "Healing", "Restoration", 12, 0)],
            "Alteration": [spell(0x721, "Candlelight", "Alteration", 21, 0)],
            "Shouts": [{"name": "Unrelenting Force", "formId": "0x00013E08", "isEquipped": True, "isFavorite": True, "hotkeys": [],
                        "words": [{"name": "FUS", "isKnown": True}, {"name": "RO", "isKnown": True}, {"name": "DAH", "isKnown": False}]},
                       {"name": "Whirlwind Sprint", "formId": "0x0002F7BB", "isEquipped": False, "isFavorite": False, "hotkeys": [],
                        "words": [{"name": "WULD", "isKnown": True}, {"name": "NAH", "isKnown": False}, {"name": "KEST", "isKnown": False}]}],
        }
        self.quests = [
            {"questFormId": "0x00036192", "name": "Before the Storm", "type": "MainQuest", "isMisc": False, "isActive": True,
             "steps": [{"index": 10, "text": "Escape Helgen", "completed": True}, {"index": 20, "text": "Talk to the Jarl", "completed": False}]},
            {"questFormId": "0x000A2C9E", "name": "The Golden Claw", "type": "SideQuest", "isMisc": False, "isActive": False,
             "steps": [{"index": 10, "text": "Retrieve the claw from the barrow", "completed": False}]},
            {"questFormId": "0x0003A2E4", "name": "Miscellaneous", "type": "Miscellaneous", "isMisc": True, "isActive": False,
             "steps": [{"index": 0, "text": "Deliver the sword to the smith", "completed": False}]},
        ]
        self.skills = {"OneHanded": 34, "TwoHanded": 15, "Archery": 28, "Block": 22, "Smithing": 19, "HeavyArmor": 16,
                       "Alteration": 18, "Conjuration": 15, "Destruction": 31, "Enchanting": 15, "Illusion": 16, "Restoration": 24,
                       "LightArmor": 26, "Sneak": 29, "Lockpicking": 21, "Pickpocket": 15, "Speech": 23, "Alchemy": 20}

    def hotkeys(self):
        bound = {1: dict(kind="item", **self.items["Weapons"][0]), 2: dict(kind="spell", spellType="Spell", school="Destruction", **self.spells["Destruction"][0]),
                 3: dict(kind="item", **self.items["Potions"][0]), 4: dict(kind="spell", spellType="Shout", school="None", cost=0, **{k: v for k, v in self.spells["Shouts"][0].items() if k != "words"}),
                 6: dict(kind="item", **self.items["Weapons"][1])}
        return [dict(slot=n, bound=True, **bound[n]) if n in bound else {"slot": n, "bound": False} for n in range(1, 9)]

    def resolve(self, key):
        t = time.time()
        if key.startswith("ActorValue::k"):
            name, _, kind = key[len("ActorValue::k"):].partition("::")
            if name in self.skills:
                return float(self.skills[name] + (5 if name == "Sneak" and kind != "Base" else 0))
            maxes = {"Health": 260.0, "Magicka": 150.0, "Stamina": 180.0}
            if kind == "Permanent":
                return maxes.get(name)
            return {"Health": self.health, "Magicka": 90 + 50 * abs((t / 8) % 2 - 1), "Stamina": 180.0}.get(name, maxes.get(name))
        simple = {"Player::Level": 14, "Player::XP::Current": 512.0, "Player::XP::Next": 900.0, "Player::InventoryWeight": 112.4,
                  "Player::CarryWeight": 300.0, "Inventory::Gold": 1873,
                  "Game::Status": {"paused": False, "loading": False, "inMainMenu": False, "inDialogue": False, "inCombat": False,
                                   "dead": False, "controlsEnabled": True, "canAct": True}}
        if key in simple:
            return simple[key]
        if key == "Hotkey::Items":
            return self.hotkeys()
        if key == "Player::Quests":
            return self.quests
        if key == "Inventory::Categories":
            return [{"categoryId": k, "name": k, "count": len(v)} for k, v in self.items.items()]
        if key == "Magic::Categories":
            return [{"categoryId": k, "name": k, "count": len(v)} for k, v in self.spells.items() if k != "Shouts"]
        if key.startswith("Inventory::Items::"):
            return self.items.get(key.rsplit("::", 1)[1], [])
        if key.startswith("Magic::Items::"):
            return self.spells.get(key.rsplit("::", 1)[1], [])
        return None

    def find(self, form):
        for group in list(self.items.values()) + list(self.spells.values()):
            for entry in group:
                if entry["formId"] == form:
                    return entry
        return None

    def command(self, m):
        name, form = m.get("command"), m.get("formId")
        if name == "hotkey_trigger":
            return 1 <= int(m.get("slot", 0)) <= 8, "Invalid slot"
        if name == "quest_set_active":
            for q in self.quests:
                q["isActive"] = q["questFormId"] == form and bool(m.get("active"))
            return True, None
        entry = self.find(form)
        if not entry:
            return False, "Item not in inventory"
        if name == "use":
            entry["count"] -= 1
            self.health = min(260.0, self.health + 25)
            for cat, group in self.items.items():
                self.items[cat] = [i for i in group if i.get("count", 1) > 0]
        elif name in ("equip", "equip_spell", "equip_shout"):
            entry["isEquipped"] = True
            entry["equippedHand"] = m.get("hand", "right") if "hand" in m or name != "equip_shout" else None
        elif name in ("unequip", "unequip_spell", "unequip_shout"):
            entry["isEquipped"] = False
            entry["equippedHand"] = None
        else:
            return False, "Unknown command"
        return True, None


def frame(text):
    data = text.encode()
    n = len(data)
    head = struct.pack("!BB", 0x81, n) if n < 126 else struct.pack("!BBH", 0x81, 126, n) if n < 65536 else struct.pack("!BBQ", 0x81, 127, n)
    return head + data


async def serve(reader, writer, hero):
    request = await reader.readuntil(b"\r\n\r\n")
    key = next(line.split(b":", 1)[1].strip() for line in request.split(b"\r\n") if line.lower().startswith(b"sec-websocket-key"))
    accept = base64.b64encode(hashlib.sha1(key + b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest())
    writer.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + b"\r\n\r\n")
    subs = {}

    async def push():
        while True:
            now = time.time()
            for sid, s in list(subs.items()):
                if now >= s["due"]:
                    s["due"] = now + s["every"]
                    values = {alias: hero.resolve(k) for alias, k in s["fields"].items()}
                    changed = {a: v for a, v in values.items() if s["last"].get(a) != v} if s["onChange"] else values
                    if changed:
                        s["last"].update(changed)
                        writer.write(frame(json.dumps({"type": "data", "id": sid, "ts": int(now * 1000), "fields": changed})))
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
                settings = m.get("settings") or {}
                subs[m["id"]] = {"fields": m.get("fields") or {}, "every": max(50, settings.get("frequency", 500)) / 1000,
                                 "onChange": bool(settings.get("sendOnChange")), "due": 0, "last": {}}
            elif kind == "unsubscribe":
                if "id" in m:
                    subs.pop(m["id"], None)
                else:
                    subs.clear()
            elif kind == "command":
                ok, error = hero.command(m)
                reply = {"type": "commandResult", "id": m.get("id"), "success": ok}
                if not ok:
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
    hero = Hero()
    server = await asyncio.start_server(lambda r, w: serve(r, w, hero), "127.0.0.1", PORT)
    print(f"mock SkyrimWebSocket plugin on ws://127.0.0.1:{PORT}", file=sys.stderr)
    await server.serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="print the lines the browser preview replays")
    if parser.parse_args().sample:
        hero = Hero()
        keys = {"health": "ActorValue::kHealth", "healthMax": "ActorValue::kHealth::Permanent", "magicka": "ActorValue::kMagicka",
                "magickaMax": "ActorValue::kMagicka::Permanent", "stamina": "ActorValue::kStamina", "staminaMax": "ActorValue::kStamina::Permanent",
                "level": "Player::Level", "xp": "Player::XP::Current", "xpNext": "Player::XP::Next", "weight": "Player::InventoryWeight",
                "carry": "Player::CarryWeight", "gold": "Inventory::Gold", "status": "Game::Status", "hotkeys": "Hotkey::Items",
                "quests": "Player::Quests", "itemCats": "Inventory::Categories", "magicCats": "Magic::Categories"}
        for skill in hero.skills:
            keys["skill:" + skill] = "ActorValue::k" + skill
            keys["base:" + skill] = "ActorValue::k" + skill + "::Base"
        for cat in hero.items:
            keys["items:" + cat] = "Inventory::Items::" + cat
        for school in hero.spells:
            keys["magic:" + school] = "Magic::Items::" + school
        print(json.dumps({"type": "data", "id": "live", "ts": 0, "fields": {a: hero.resolve(k) for a, k in keys.items()}}))
    else:
        asyncio.run(main())
