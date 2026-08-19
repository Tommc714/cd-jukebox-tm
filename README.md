# CD Jukebox TM

A 50's-style **touchscreen CD jukebox** for Windows, with a **GAME / JUKE** swap to **Touchmaster** (`tm8k`). This is cabinet version **2.1.2**.

The Golden Tee cabinet is a separate app: [CD-Jukebox GT](../CD-Jukebox%20GT).

Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See `LICENSE`.

## What it does

- Browse a local music library (artist → album → tracks) on a touch screen
- Queue albums or single songs, with optional exit animations and a 7-band equalizer
- Swap to Touchmaster with the corner **GAME** button; **JUKE** brings the jukebox back
- A **25¢** overlay inserts a coin while the game is on screen
- Music **keeps playing** while Touchmaster is up
- The jukebox, MAME window, and overlay buttons stay on the cabinet / touch-screen monitor you pick in Settings

## Requirements

- Windows 10/11
- [Node.js](https://nodejs.org/) (for development or `npm run dist`)
- [MAME](https://www.mamedev.org/) installed on the machine (default path `C:\MAME\mame.exe`)
- A **legally obtained** Touchmaster set that you already own (typically `tm8k`), placed where **your** MAME install expects ROMs

This repository does **not** include MAME binaries, ROMs, or CHDs. It will not tell you how to find dumps. Install MAME from the official site. Use only game files you obtained legally (for example a set you dumped from hardware you own).

## Run (development)

```powershell
cd "C:\Users\tommc\CD-Jukebox TM"
npm install
npm run dev
```

`npm run dev` always launches the **Touchmaster** cabinet.

## Build the Windows installer

```powershell
npm run dist
```

Creates `release\CD Jukebox TM Setup 2.1.2.exe`. It can be installed next to CD Jukebox GT on the same PC (different app id, name, and Start Menu shortcut).

## Settings (arcade)

- **MAME executable** — path to `mame.exe`
- **Touchmaster arguments** — default `tm8k`
- **Cabinet / touch screen** — which monitor the jukebox and game use
- **GAME / JUKE** corner and button size
- Volume, music folder, album art, equalizer, queue exit animation

## Arcade swap

| Control | Action |
|---------|--------|
| **GAME** | Show Touchmaster (normal taps on the game screen) |
| **JUKE** | Return to the jukebox |
| **25¢** | Insert a coin |

MAME is started **windowed** on the cabinet screen and parked under the jukebox so the swap is quick.

## Music library layout

Default library path: `%USERPROFILE%\Music`

```
Music/
  Artist Name/
    Album Name/
      01 Song Title.mp3
      cover.jpg
```

`cover.jpg` / `folder.jpg` are optional. Album art can also be fetched in Settings.

## License

[Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) (CC BY-SA 4.0). Credit the authors, note changes, and share adaptations under the same license.
