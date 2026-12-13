#!/usr/bin/env python3
"""Publishes a package kept in this repository: zips packages/<id>, attaches it to the release <id>-<version> and
updates its companions.json entry. Packages kept elsewhere are added to companions.json by hand (see CONTRIBUTING.md).

    python tools/release.py isaac-duo [--dry-run]
"""
import argparse
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
REPO = "Droid-Deck/DroidDeck-Companions"
sys.path.insert(0, str(ROOT / "tools"))
import validate  # noqa: E402


def pack(folder, out):
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(folder.rglob("*")):
            rel = file.relative_to(folder)
            if file.is_file() and rel.parts[0] != "preview" and not any(p.startswith(".") or p == "__pycache__" for p in rel.parts):
                archive.write(file, rel.as_posix())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("id")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    folder = ROOT / "packages" / args.id
    manifest = validate.manifest(json.loads((folder / "companion.json").read_text(encoding="utf-8")))
    tag = f"{manifest['id']}-{manifest['version']}"
    asset = f"{tag}.ddcompanion"
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / asset
        pack(folder, out)
        blob = out.read_bytes()
        validate.package_zip(blob)
        if not args.dry_run:
            exists = subprocess.run(["gh", "release", "view", tag, "-R", REPO], capture_output=True).returncode == 0
            if exists:
                sys.exit(f"{tag} is already released; raise the version in companion.json")
            subprocess.run(["gh", "release", "create", tag, str(out), "-R", REPO, "--title", f"{manifest['name']} {manifest['version']}",
                            "--notes", manifest.get("description", "")], check=True)
    index_path = ROOT / "companions.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    packages = index.setdefault("packages", [])
    current = next((p for p in packages if p["id"] == manifest["id"]), None)
    entry = {
        "id": manifest["id"], "name": manifest["name"], "version": manifest["version"],
        "author": manifest.get("author", ""), "description": manifest.get("description", ""),
        "games": [g["steam"] for g in manifest["games"]],
        "permissions": sorted(manifest.get("permissions", [])),
        "url": f"https://github.com/{REPO}/releases/download/{tag}/{asset}",
        "sha256": hashlib.sha256(blob).hexdigest(), "size": len(blob),
    }
    if current and current.get("screenshot"):
        entry["screenshot"] = current["screenshot"]
    elif (ROOT / "screenshots" / f"{manifest['id']}.png").is_file():
        entry["screenshot"] = f"screenshots/{manifest['id']}.png"
    if current:
        packages[packages.index(current)] = entry
    else:
        packages.append(entry)
    packages.sort(key=lambda p: p["name"].lower())
    index_path.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{'would release' if args.dry_run else 'released'} {tag} ({len(blob)} bytes)")


if __name__ == "__main__":
    main()
