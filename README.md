# DroidDeck companions

Companion pages for PC games on the bottom screen of dual-screen handhelds (AYN Thor, Retroid Pocket Duo), running inside [DroidDeck](https://github.com/Droid-Deck/DroidDeck).

**Players:** start the game, open the bottom screen's **Companion** panel, tap **Packages** and install one from the Catalog. DroidDeck sets up whatever the game needs (mod files, launch options) and takes it all out again when you turn the package off. You can also turn a package on from the game's settings before you launch it.

**Authors:** start from [DroidDeck-Companion-Template](https://github.com/Droid-Deck/DroidDeck-Companion-Template), then see [CONTRIBUTING.md](CONTRIBUTING.md) to list your package here.

## Packages

| | Package | Game | How it talks to the game |
| --- | --- | --- | --- |
| <img src="screenshots/isaac-duo.png" width="360"> | **[Isaac Duo](packages/isaac-duo)**<br>Map, pickups, items, stats and item descriptions; tap to use your active and pocket items. | The Binding of Isaac: Repentance(+) | [isaacDuo](https://github.com/Kyss007/isaacDuo)'s Lua mod by Kyss007, unchanged, with the REPENTOGON launcher fetched from its official release |
| <img src="screenshots/source-console.png" width="360"> | **[Source Console](packages/source-console)**<br>Quick save and load, the current map and the live console. | Portal 2 | The game's own console port (`-netconport`), password-protected with a secret DroidDeck makes. No mod. |

## How it works

`companions.json` lists each package's zip (a GitHub release asset), its sha256 and size, its games and permissions. DroidDeck reads it from this repository and installs a package only if the download matches. CI ([`tools/validate.py`](tools/validate.py)) downloads every listed zip and checks it against the same rules DroidDeck applies, and that the entry matches the package's own `companion.json`. The format is described in DroidDeck's [`docs/development/bottom-screen-companion-api.md`](https://github.com/Droid-Deck/DroidDeck/blob/main/docs/development/bottom-screen-companion-api.md#companion-packages).

Packages kept in this repository are published with `python tools/release.py <id>`, which zips `packages/<id>`, attaches it to the release `<id>-<version>` and updates its entry.
