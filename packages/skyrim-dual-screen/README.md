# Skyrim Dual Screen

Health, magicka and stamina, level, gold and carry weight above five tabs: your eight **Hotkeys** (tap to fire one, as the number key would), **Items** by category (tap to equip, drink, eat or read; press and hold a one-handed weapon for the left hand), **Magic** by school and shouts (tap for the right hand, hold for the left), **Skills** and **Quests** (tap to track one).

It talks to the [SkyrimWebSocket](https://github.com/andreyvelsk/SkyrimWebSocket) SKSE plugin by andreyvelsk (MIT) on `ws://127.0.0.1:8765`.

## Screens

On an AYN Thor, fed by the mock in `preview/`, so the data is a sample save. The last one is what the page shows until SKSE and the plugin are in place.

<p><img src="../../screenshots/skyrim-dual-screen/hotkeys.png" width="400" alt="hotkeys"> <img src="../../screenshots/skyrim-dual-screen/items.png" width="400" alt="items"> <img src="../../screenshots/skyrim-dual-screen/magic.png" width="400" alt="magic"></p>
<p><img src="../../screenshots/skyrim-dual-screen/skills.png" width="400" alt="skills"> <img src="../../screenshots/skyrim-dual-screen/quests.png" width="400" alt="quests"> <img src="../../screenshots/skyrim-dual-screen/waiting.png" width="400" alt="waiting"></p>

## What DroidDeck sets up

- **SkyrimWebSocket.dll 1.16.3** from the [project's release](https://github.com/andreyvelsk/SkyrimWebSocket/releases/tag/v1.16.3), pinned by sha256, in `Data/SKSE/Plugins`.
- The launch goes through `skse64_loader.exe` instead of `SkyrimSELauncher.exe` once SKSE is in the game folder.

## What you add yourself

SKSE and the Address Library may not be redistributed, so copy them into the Skyrim Special Edition folder once (the page lists what is missing):

- SKSE64 for your game version: `skse64_loader.exe`, its DLL and `Data/Scripts`. The build for the current Steam game (1.7.104) is on [Nexus Mods](https://www.nexusmods.com/skyrimspecialedition/mods/30379?tab=files); older builds are on [skse.silverlock.org](https://skse.silverlock.org/).
- [Address Library for SKSE Plugins](https://www.nexusmods.com/skyrimspecialedition/mods/32444?tab=files), the All in One file: its `.bin` files go in `Data/SKSE/Plugins`.

## Working on the page

```
python preview/mock_plugin.py            # a made-up character on ws://127.0.0.1:8765 (adb reverse tcp:8765 tcp:8765 for a device)
python preview/mock_plugin.py --sample > preview/sample.txt
```

The plugin only answers what the page subscribes to: vitals every 250 ms, skills, quests and categories every 2 s, and only the list on screen. The Elder Scrolls and Skyrim are trademarks of ZeniMax Media / Bethesda Softworks.
