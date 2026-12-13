#!/usr/bin/env python3
"""Plays the isaacDuo mod's side of the protocol, so the page can be tried without the game.

    python mock_mod.py --sample > sample.txt   # the lines the browser preview replays
    adb forward tcp:19832 tcp:19832 && python mock_mod.py   # connect to DroidDeck the way the mod does

It connects like the mod (client to 127.0.0.1:19832), sends a run, ticks the clock, walks through the map and answers
use_active / use_pocket / drop_* the way the game would.
"""
import argparse
import socket
import sys
import time

TAB = "\t"

COLLECTIBLES = {
    1: ("The Sad Onion", 3, 0, 0), 4: ("Cricket's Head", 4, 0, 0), 12: ("Magic Mushroom", 4, 0, 0),
    33: ("The Bible", 2, 4, 1), 45: ("Yum Heart", 1, 4, 1), 118: ("Brimstone", 4, 0, 0), 149: ("Ipecac", 3, 0, 0),
    534: ("Schoolbag", 2, 0, 0),
}
TRINKETS = {19: "Paper Clip", 32: "Rainbow Worm"}
ROOMS = [
    (84, 1, 1, 7, 1), (83, 1, 1, 7, 1), (85, 6, 1, 7, 1), (71, 1, 4, 7, 1), (97, 4, 1, 5, 0), (82, 1, 2, 5, 0),
    (70, 1, 1, 5, 0), (55, 8, 5, 4, 0), (99, 1, 7, 4, 0), (87, 1, 1, 5, 0), (61, 10, 1, 5, 0),
]
PATH = [84, 83, 70, 71, 84, 85, 87]


def line(*fields):
    return TAB.join(str(f) for f in fields)


def opening():
    out = [line("HELLO", 2), line("RGON", 1), line("MODE", "game"), line("SEED", "K4ZD 9LMF"), line("PAUSE", 0),
           line("FLOOR", "Basement II", 1), line("TIME", 754), line("PICK", 17, 3, 2, 0, 0),
           line("STAT", "1.20", "3.02", "5.25", "6.50", "1.10", "1.00", 34, 0, 9)]
    for cid, (name, quality, charges, active) in COLLECTIBLES.items():
        out.append(line("DEFC", cid, name, f"gfx/items/collectibles/{cid:03}.png", quality, charges, active))
    for tid, name in TRINKETS.items():
        out.append(line("DEFT", tid, name, f"gfx/items/trinkets/{tid:03}.png"))
    out += [line("ACT", 33, 3, 0), line("ACT2", 45, 4, 0), line("POCK", "card", 4, "The Hermit"),
            line("TRNK", 19 | 0x8000, 32), line("ITEMS", "1,4,12,118,149,534"),
            line("EIDCOL", "ColorRed=E25D4E,ColorYellow=F2D45C"),
            line("DESC", "c", 149, "Ipecac", "eid", 3,
                 "{{ArrowUp}} +40 damage up#Tears become {{ColorYellow}}explosive{{CR}} lobbed shots#{{ArrowDown}} x0.33 tears"),
            rooms_line(84)]
    return out


def rooms_line(current):
    visited = {r[0] for r in ROOMS if r[4]} | {current}
    rooms = ",".join(f"{i}:{shape}:{kind}:{flags}:{1 if i in visited else 0}" for i, shape, kind, flags, _ in ROOMS)
    return line("MAP", 0, current, rooms)


def run(host, port):
    while True:
        try:
            sock = socket.create_connection((host, port), timeout=2)
        except OSError:
            print("waiting for the page on %s:%d" % (host, port), file=sys.stderr)
            time.sleep(2)
            continue
        print("connected", file=sys.stderr)
        sock.settimeout(1.0)
        try:
            serve(sock)
        except OSError as error:
            print("disconnected: %s" % error, file=sys.stderr)
        sock.close()
        time.sleep(2)


def serve(sock):
    send = lambda text: sock.sendall((text + "\n").encode())
    for text in opening():
        send(text)
    clock, step, charge, pocket, buffer = 754, 0, 3, True, b""
    while True:
        try:
            data = sock.recv(4096)
            if not data:
                return
            buffer += data
        except socket.timeout:
            pass
        while b"\n" in buffer:
            raw, buffer = buffer.split(b"\n", 1)
            cmd = raw.decode().strip()
            print("command:", cmd, file=sys.stderr)
            if cmd == "use_active" and charge >= 4:
                charge = 0
                send(line("ACT", 33, charge, 0))
            elif cmd == "use_pocket" and pocket:
                pocket = False
                send(line("POCK", "none", 0, ""))
            elif cmd == "drop_trinket":
                send(line("TRNK", 32, 0))
        clock += 1
        send(line("TIME", clock))
        if clock % 3 == 0:
            step = (step + 1) % len(PATH)
            send(rooms_line(PATH[step]))
            if charge < 4:
                charge += 1
                send(line("ACT", 33, charge, 0))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=19832)
    parser.add_argument("--sample", action="store_true", help="print the opening lines and exit")
    args = parser.parse_args()
    if args.sample:
        print("\n".join(opening()))
        return
    run(args.host, args.port)


if __name__ == "__main__":
    main()
