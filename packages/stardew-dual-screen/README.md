# Stardew Dual Screen

The day, clock, gold, energy and health, the hotbar, backpack, quests, crops, machines, animals, friends and bundles of Stardew Valley on the bottom screen. Tap a hotbar item to hold it, press and hold food to eat it, and sort the backpack.

## What DroidDeck sets up

- **SMAPI 4.5.2**, from its [official release](https://github.com/Pathoschild/SMAPI/releases/tag/4.5.2), unless `StardewModdingAPI.exe` is already there. The game starts through `StardewModdingAPI.exe` while the package is on.
- **Stardew Dual Screen Mod 2.0** by Profmags, from [JoeCorrell/AYN-Thor-Dualscreen-Mods](https://github.com/JoeCorrell/AYN-Thor-Dualscreen-Mods/releases/tag/v2.0), in `Mods/StardewDualScreenMod`.

Both are downloaded from their own releases and checked against a pinned sha256; neither is copied into this package. Turning the package off takes them out again and puts the launch back as it was.

The mod listens on `ws://127.0.0.1:7786` and hides the game's own HUD while the page is connected; with the bottom screen dark the page lets go, so the HUD comes back.

## Working on the page

```
python preview/mock_mod.py            # a made-up farm on ws://127.0.0.1:7786 (adb reverse tcp:7786 tcp:7786 for a device)
python preview/mock_mod.py --sample > preview/sample.txt
```

The page is DroidDeck's own (MIT). The mod and SMAPI keep their authors' terms. Stardew Valley is ConcernedApe's.
