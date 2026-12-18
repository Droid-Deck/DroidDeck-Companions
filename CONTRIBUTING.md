# Adding a companion to the catalog

The catalog lists packages; it does not hold yours. Keep your package in your own repository and send a pull request that adds one entry to `companions.json`.

1. Build your package from [DroidDeck-Companion-Template](https://github.com/Droid-Deck/DroidDeck-Companion-Template) and test it on a device with `droiddeckctl companion push`.
2. Zip it (`python tools/pack.py packages/<id>` in the template) and attach the `.ddcompanion` to a tagged GitHub release in your repository. Never replace an asset after it is listed: raise `version` and make a new release.
3. Add your entry to `companions.json`, sorted by name:

   ```json
   {
     "id": "my-game", "name": "My Game", "version": "1.0.0", "author": "you",
     "description": "One sentence: what the page shows.",
     "games": [123456],
     "gameNames": {"123456": "My Game"},
     "permissions": ["commands"],
     "url": "https://github.com/you/my-game-companion/releases/download/v1.0.0/my-game-1.0.0.ddcompanion",
     "sha256": "…", "size": 12345,
     "screenshot": "screenshots/my-game.png"
   }
   ```

   `id`, `version`, `games` and `permissions` must match the package's `companion.json`. `sha256` and `size` are those of the zip (`sha256sum`, `stat`). Optional `gameNames` maps a listed Steam app ID to its Steam title so players can see it without installing the game first.
4. Add `screenshots/<id>.png`: the bottom screen with the game running, ideally the top and bottom screens stacked (top above bottom).
5. Run `python tools/validate.py --download --only <id>`. CI runs the same check on every pull request.

## What a reviewer checks

- The page only asks for the permissions it uses, and the mod only talks to `127.0.0.1`.
- `install.downloads` point at the official releases of the tools they fetch, pinned by hash.
- Launch changes (`exe`, `args`, `env`) are the ones the mod needs and are explained in the description or README.
- Credits and licenses for any mod or tool the package carries are included.
- It works: a screenshot from a real device, and a short note of which device and game version.

Packages that pass are installable from DroidDeck's Packages list and show as Verified.
