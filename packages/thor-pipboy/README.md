# Thor Pip-Boy

A green-screen Pip-Boy for Fallout 4 on the bottom screen: STAT with limbs and S.P.E.C.I.A.L., INV by category, DATA with quests, MAP, RADIO and FAV with your twelve quick keys and Stimpak and RadAway buttons. Tap an item to equip, unequip or use it.

It talks to the [Thor Pip-Boy](https://github.com/harmssi/thor-pipboy) F4SE plugin by harmssi (GPL-3.0-or-later) on `ws://127.0.0.1:8767`. This package draws its own page and does not use the project's Android app.

## Screens

On an AYN Thor, fed by the mock in `preview/`, so the data is a sample save. The last one is what the page shows until F4SE and the plugin are in place.

<p><img src="../../screenshots/thor-pipboy/stat.png" width="400" alt="stat"> <img src="../../screenshots/thor-pipboy/inv.png" width="400" alt="inv"> <img src="../../screenshots/thor-pipboy/data.png" width="400" alt="data"></p>
<p><img src="../../screenshots/thor-pipboy/map.png" width="400" alt="map"> <img src="../../screenshots/thor-pipboy/radio.png" width="400" alt="radio"> <img src="../../screenshots/thor-pipboy/fav.png" width="400" alt="fav"></p>
<p><img src="../../screenshots/thor-pipboy/waiting.png" width="400" alt="waiting"></p>

## What DroidDeck sets up

- **ThorPipBoy.dll 0.2.0** from the [project's release](https://github.com/harmssi/thor-pipboy/releases/tag/v0.2.0), pinned by sha256, in `Data/F4SE/Plugins`.
- The launch goes through `f4se_loader.exe` instead of `Fallout4Launcher.exe` once F4SE is in the game folder.

## What you add yourself

F4SE and the Address Library may not be redistributed, so copy them into the Fallout 4 folder once (the page lists what is missing):

- [F4SE 0.7.x](https://f4se.silverlock.org/) for runtime 1.11.240: `f4se_loader.exe`, `f4se_1_11_240.dll` and `Data/Scripts`.
- [Address Library for F4SE Plugins](https://www.nexusmods.com/fallout4/mods/47327): `Data/F4SE/Plugins/version-1-11-240-0.bin`.

## Working on the page

```
python preview/mock_plugin.py            # a made-up wanderer on ws://127.0.0.1:8767 (adb reverse tcp:8767 tcp:8767 for a device)
python preview/mock_plugin.py --sample > preview/sample.txt
```

Fallout and Pip-Boy are trademarks of ZeniMax Media / Bethesda Softworks. This is an unofficial fan page with no game artwork.
