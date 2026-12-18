#!/usr/bin/env python3
"""Checks companions.json, and with --download every listed zip: its hash, its size and its companion.json.

The manifest rules mirror DroidDeck's CompanionManifest.kt, so a package that passes here imports in the app.

    python tools/validate.py [--download] [--only ID ...]
"""
import argparse
import hashlib
import io
import json
import pathlib
import re
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
ID = re.compile(r"[a-z0-9][a-z0-9._-]{0,63}")
SHA256 = re.compile(r"[0-9a-f]{64}")
ENV_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,127}")
PERMISSIONS = {"commands", "game-files:read"}
MAX_BYTES = 64 * 1024 * 1024
MAX_ENTRIES = 4000


class Invalid(Exception):
    pass


def need(condition, message):
    if not condition:
        raise Invalid(message)


def relative(path, field):
    clean = str(path).strip().strip("/")
    parts = clean.split("/")
    need(clean and "\\" not in clean and ":" not in clean and all(p not in ("", ".", "..") for p in parts)
         and not any(ord(c) < 32 or ord(c) == 127 for c in clean), f"{field} must be a relative path")
    return clean


def control(text):
    return any(ord(c) < 32 or ord(c) == 127 for c in text)


def manifest(data):
    need(data.get("format") == 1, f"unsupported format {data.get('format')}")
    need(isinstance(data.get("id"), str) and ID.fullmatch(data["id"]), "id must be lowercase letters, digits, '.', '_' or '-'")
    name, version = str(data.get("name", "")).strip(), str(data.get("version", "")).strip()
    need(0 < len(name) <= 80, "name must be 1 to 80 characters")
    need(0 < len(version) <= 32, "version must be 1 to 32 characters")
    games = [g.get("steam") for g in data.get("games", []) if isinstance(g, dict)]
    need(games and all(isinstance(g, int) and 1 <= g <= 0xFFFFFFFF for g in games), "games needs at least one Steam app id")
    page = relative(data.get("page", ""), "page")
    need(page.endswith(".html"), "page must be an .html file")
    permissions = set(data.get("permissions", []))
    need(permissions <= PERMISSIONS, f"unknown permissions: {sorted(permissions - PERMISSIONS)}")
    link = data.get("link")
    if link is not None:
        need(("listen" in link) != ("connect" in link), "link needs exactly one of listen or connect")
        listen = "listen" in link
        match = re.fullmatch(r"(tcp|ws)://(127\.0\.0\.1|localhost):(\d+)(/.*)?", link["listen" if listen else "connect"])
        need(match, "link must be tcp:// or ws:// on 127.0.0.1")
        need(1024 <= int(match.group(3)) <= 65535, "link port must be 1024 to 65535")
        need(not (listen and match.group(1) == "ws"), "DroidDeck cannot listen for WebSocket mods yet")
        need(link.get("framing", "lines") == "lines", "framing must be lines")
        need(isinstance(link.get("token", False), bool), "token is true or false")
        hello = link.get("hello")
        need(hello is None or (not listen and isinstance(hello, str) and 0 < len(hello) <= 256 and not control(hello)),
             "hello is one short line, for connect links")
        need(hello is None or "{token}" not in hello or link.get("token"), 'hello uses {token}, so the link needs "token": true')
    install = data.get("install", {})
    for copy in install.get("files", []):
        source = relative(copy["from"], "files.from")
        need(source == "game" or source.startswith("game/"), "files.from must be inside the package's game/ folder")
        relative(copy["to"], "files.to")
    for item in install.get("downloads", []):
        need(str(item.get("url", "")).startswith("https://"), "downloads must use https")
        need(SHA256.fullmatch(str(item.get("sha256", "")).lower()), "downloads need a sha256")
        unzip = bool(item.get("unzip", False))
        if item.get("from"):
            relative(item["from"], "downloads.from")
            need(unzip, 'downloads.from needs "unzip": true')
        if not (unzip and not item.get("to")):
            relative(item.get("to", ""), "downloads.to")
        if item.get("ifMissing"):
            relative(item["ifMissing"], "downloads.ifMissing")
    for copy in install.get("copies", []):
        relative(copy.get("from", ""), "copies.from")
        relative(copy.get("to", ""), "copies.to")
        if copy.get("ifMissing"):
            relative(copy["ifMissing"], "copies.ifMissing")
    exe = install.get("exe")
    if exe is not None:
        replace = exe.get("replace", "")
        need(replace and "/" not in replace and "\\" not in replace and replace.lower().endswith(".exe"), "exe.replace must be an .exe file name")
        relative(exe.get("with", ""), "exe.with")
    args = install.get("args", [])
    need(len(args) <= 32 and all(isinstance(a, str) and a and len(a) <= 256 and not control(a) for a in args), "args must be at most 32 plain strings")
    env = install.get("env", {})
    need(all(ENV_NAME.fullmatch(k) and isinstance(v, str) and len(v) <= 1024 and not control(v) for k, v in env.items()), "env has an invalid name or value")
    for item in data.get("requires", []):
        need(0 < len(str(item.get("name", "")).strip()) <= 80, "requires.name must be 1 to 80 characters")
        need(re.fullmatch(r"[a-z0-9]+/\d+", str(item.get("nexus", ""))), "requires.nexus must be <game>/<mod id>")
        present = item.get("present", [])
        need(present, "requires.present needs a file that shows the mod is installed")
        for path in present:
            relative(path, "requires.present")
    return data


def package_zip(blob):
    """The companion.json of a .ddcompanion, applying the app's size, path and top-folder rules."""
    archive = zipfile.ZipFile(io.BytesIO(blob))
    entries = archive.infolist()
    need(len(entries) <= MAX_ENTRIES, "the package has too many files")
    need(sum(e.file_size for e in entries) <= MAX_BYTES, "the package is larger than 64 MiB")
    names = [relative(e.filename, "zip entry") for e in entries if not e.is_dir()]
    prefix = ""
    if "companion.json" not in names:
        tops = {n.split("/", 1)[0] for n in names}
        need(len(tops) == 1 and f"{next(iter(tops))}/companion.json" in names, "the package has no companion.json")
        prefix = next(iter(tops)) + "/"
    data = manifest(json.loads(archive.read(prefix + "companion.json")))
    need(prefix + data["page"] in names, f"the package has no {data['page']}")
    for copy in data.get("install", {}).get("files", []):
        need(any(n == prefix + copy["from"] or n.startswith(prefix + copy["from"] + "/") for n in names), f"the package has no {copy['from']}")
    return data


def entry(item, download):
    need(ID.fullmatch(str(item.get("id", ""))), "id")
    for key in ("name", "version", "author", "description", "url", "sha256"):
        need(isinstance(item.get(key), str) and item[key].strip(), f"{key} is required")
    need(item["url"].startswith("https://github.com/") and "/releases/download/" in item["url"], "url must be a GitHub release asset")
    need(SHA256.fullmatch(item["sha256"]), "sha256 must be 64 lowercase hex digits")
    need(isinstance(item.get("size"), int) and 0 < item["size"] <= MAX_BYTES, "size must be the zip's size in bytes")
    need(item.get("games") and all(isinstance(g, int) for g in item["games"]), "games must list Steam app ids")
    names = item.get("gameNames", {})
    need(isinstance(names, dict) and all(
        key in {str(g) for g in item["games"]} and isinstance(name, str) and name.strip()
        for key, name in names.items()
    ), "gameNames must map listed Steam app ids to nonblank titles")
    need(set(item.get("permissions", [])) <= PERMISSIONS, "unknown permissions")
    shot = item.get("screenshot")
    need(shot is None or (ROOT / shot).is_file(), f"screenshot {shot} is not in the repository")
    if not download:
        return
    with urllib.request.urlopen(item["url"], timeout=60) as response:
        blob = response.read(MAX_BYTES + 1)
    need(len(blob) == item["size"], f"size is {len(blob)}, the entry says {item['size']}")
    need(hashlib.sha256(blob).hexdigest() == item["sha256"], "the download does not match sha256")
    data = package_zip(blob)
    need(data["id"] == item["id"] and data["version"] == item["version"], "id and version must match the package's companion.json")
    need(sorted(g["steam"] for g in data["games"]) == sorted(item["games"]), "games must match the package's companion.json")
    need(sorted(data.get("permissions", [])) == sorted(item.get("permissions", [])), "permissions must match the package's companion.json")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    index = json.loads((ROOT / "companions.json").read_text(encoding="utf-8"))
    failed = 0
    if index.get("version") != 1:
        print("companions.json: version must be 1")
        return 1
    seen = set()
    for item in index.get("packages", []):
        name = item.get("id", "?")
        if args.only and name not in args.only:
            continue
        try:
            need(name not in seen, "id is listed twice")
            seen.add(name)
            entry(item, args.download)
            print(f"ok   {name} {item.get('version')}")
        except (Invalid, KeyError, ValueError, OSError, zipfile.BadZipFile) as error:
            failed += 1
            print(f"FAIL {name}: {error}")
    for folder in sorted((ROOT / "packages").glob("*/companion.json")):
        try:
            manifest(json.loads(folder.read_text(encoding="utf-8")))
        except (Invalid, KeyError, ValueError) as error:
            failed += 1
            print(f"FAIL {folder.parent.name}/companion.json: {error}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
