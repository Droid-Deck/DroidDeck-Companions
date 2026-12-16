# DroidDeck companions

Companion pages for PC games on the bottom screen of dual-screen handhelds (AYN Thor, Retroid Pocket Duo), running inside [DroidDeck](https://github.com/Droid-Deck/DroidDeck).

**Players:** start the game, open the bottom screen's **Companion** panel, tap **Packages** and install one from the Catalog. DroidDeck sets up whatever the game needs (mod files, launch options) and takes it all out again when you turn the package off. You can also turn a package on from the game's settings before you launch it.

**Authors:** start from [DroidDeck-Companion-Template](https://github.com/Droid-Deck/DroidDeck-Companion-Template), then see [CONTRIBUTING.md](CONTRIBUTING.md) to list your package here.

## Packages

| | Package | Game | How it talks to the game |
| --- | --- | --- | --- |
| <img src="screenshots/isaac-duo.png" width="360"> | **[Isaac Duo](packages/isaac-duo)**<br>Map, pickups, items, stats and item descriptions; tap to use your active and pocket items. | The Binding of Isaac: Repentance(+) | [isaacDuo](https://github.com/Kyss007/isaacDuo)'s Lua mod by Kyss007, unchanged, with the REPENTOGON launcher fetched from its official release |
| <img src="screenshots/skyrim-dual-screen.png" width="360"> | **[Skyrim Dual Screen](packages/skyrim-dual-screen)**<br>Vitals, the eight hotkeys, items, spells and shouts, skills and quests; tap to equip, cast, drink or track. | The Elder Scrolls V: Skyrim Special Edition | [SkyrimWebSocket](https://github.com/andreyvelsk/SkyrimWebSocket)'s SKSE plugin by andreyvelsk (MIT), fetched from its release. You add SKSE and the Address Library. |
| <img src="screenshots/source-console.png" width="360"> | **[Source Console](packages/source-console)**<br>Quick save and load, the current map and the live console. | Portal 2 | The game's own console port (`-netconport`), password-protected with a secret DroidDeck makes. No mod. |
| <img src="screenshots/stardew-dual-screen.png" width="360"> | **[Stardew Dual Screen](packages/stardew-dual-screen)**<br>The day, gold, energy, hotbar, backpack, quests, crops, machines, friends and bundles; tap the hotbar to switch tools. | Stardew Valley | Profmags's [Stardew Dual Screen Mod](https://github.com/JoeCorrell/AYN-Thor-Dualscreen-Mods) and SMAPI, both fetched from their releases. |
| <img src="screenshots/thor-pipboy.png" width="360"> | **[Thor Pip-Boy](packages/thor-pipboy)**<br>A green-screen Pip-Boy: stats, inventory, quests, map, radio and favourites; tap to equip or use. | Fallout 4 | [Thor Pip-Boy](https://github.com/harmssi/thor-pipboy)'s F4SE plugin by harmssi, fetched from its release. You add F4SE and the Address Library. |

The Skyrim, Stardew and Fallout 4 screenshots are from an AYN Thor with each page fed by the mock in its `preview/` folder; each package's README has every tab.

## On a real device

Both screens of an AYN Thor, each with the game running and its companion on the bottom screen.

| Stardew Valley with Stardew Dual Screen | Portal 2 with Source Console | Skyrim Special Edition with Skyrim Dual Screen | Fallout 4 with Thor Pip-Boy |
| --- | --- | --- | --- |
| <img src="screenshots/dual-screen/stardew-dual-screen.jpg" width="300"> | <img src="screenshots/dual-screen/source-console.jpg" width="300"> | <img src="screenshots/dual-screen/skyrim-dual-screen.jpg" width="300"> | <img src="screenshots/dual-screen/thor-pipboy.jpg" width="300"> |
| A new farm on day one: the hotbar on the bottom screen switched the game to the axe. | Quick save and the FPS counter (top left) pressed on the bottom screen; the map name comes from the game's own console. | In the Sleeping Giant Inn: health, magicka, stamina, level, gold, carry weight and the potions in the pack, read from the game through SKSE. | Outside Diamond City at noon: the HP bar in the game's HUD matches the page. Level, HP, AP, XP, S.P.E.C.I.A.L., limb condition, rads, caps and carry weight, read from the game through F4SE. |

## How it works

`companions.json` lists each package's zip (a GitHub release asset), its sha256 and size, its games and permissions. DroidDeck reads it from this repository and installs a package only if the download matches. CI ([`tools/validate.py`](tools/validate.py)) downloads every listed zip and checks it against the same rules DroidDeck applies, and that the entry matches the package's own `companion.json`. The format is described in DroidDeck's [`docs/development/bottom-screen-companion-api.md`](https://github.com/Droid-Deck/DroidDeck/blob/main/docs/development/bottom-screen-companion-api.md#companion-packages).

Packages kept in this repository are published with `python tools/release.py <id>`, which zips `packages/<id>`, attaches it to the release `<id>-<version>` and updates its entry.
