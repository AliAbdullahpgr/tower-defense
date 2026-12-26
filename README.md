<div align="center">

# Fantasy Tower Defense

<br/>

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-0.180-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![GitHub stars](https://img.shields.io/github/stars/AliAbdullahpgr/tower-defense?style=flat-square&logo=github)](https://github.com/AliAbdullahpgr/tower-defense/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/AliAbdullahpgr/tower-defense?style=flat-square&logo=github)](https://github.com/AliAbdullahpgr/tower-defense/network/members)

<br/>

**Defend the palace across floating battlefields in a painterly 3D tower defense game that runs in the browser.**

Scout the next formation, build on glowing rune pads, and decide whether to occupy a blue rune or leave it free for a well-timed snare.

<br/>

[![Play live](https://img.shields.io/badge/Play_live-F0C14D?style=for-the-badge)](https://tower-defense-iota.vercel.app)
&nbsp;
[![Quick start](https://img.shields.io/badge/Quick_start-0F3D3A?style=for-the-badge)](#quick-start)

[Live demo](https://tower-defense-iota.vercel.app) · [Report a bug](https://github.com/AliAbdullahpgr/tower-defense/issues)

<br/>

[Overview](#overview) &nbsp;•&nbsp; [Screenshots](#screenshots) &nbsp;•&nbsp; [Features](#features) &nbsp;•&nbsp; [Controls](#controls) &nbsp;•&nbsp; [Quick Start](#quick-start) &nbsp;•&nbsp; [Repository Layout](#repository-layout)

</div>

---

## Overview

Fantasy Tower Defense is an open-source browser game built with Next.js, React, and Three.js. You hold a winding road against goblins, flyers, armored columns, and named bosses, then spend gold on towers, upgrades, and battlefield spells.

A campaign run lasts 23 waves. After each cleared wave you choose a blessing, and Captain rank carries across battles. Last Stand skips ahead to waves 19–23 with 6,000 gold and leaves campaign progress alone.

The live build is at [https://tower-defense-iota.vercel.app](https://tower-defense-iota.vercel.app). No API keys are required to play.

## Screenshots

| Map and difficulty select | Glowing build pads |
| --- | --- |
| ![Serpentine Valley map and difficulty selection](docs/screenshots/menu.png) | ![Archer selected with glowing rune pads across the valley](docs/screenshots/build-pads.png) |

| Invalid placement feedback | Wave 1 combat |
| --- | --- |
| ![Red highlight and toast after clicking the road](docs/screenshots/invalid-place.png) | ![Wave 1 goblins under fire on Serpentine Valley](docs/screenshots/wave-combat.png) |

| Blessing draft | Tower upgrade |
| --- | --- |
| ![Choose a blessing after clearing wave 1](docs/screenshots/blessings.png) | ![Archer Tower inspector with upgrade, sell, and targeting](docs/screenshots/upgrade.png) |

## Features

### Battlefields

- **Serpentine Valley** — winding beginner road through the green valley
- **Crossroads** — split fronts around the keep
- **Spiral Depths** — tight spiral with overlapping coverage
- **The Maze** — long maze path with many turns
- **Gauntlet Run** — straight run with bottlenecks
- **Starfall Keep** — twin switchbacks, unlocked at Captain rank 3
- Each map has three blue rune pads. A tower built on a pad gains 25% damage, 15% range, and 20% fire rate. Leaving a pad empty lets you tap it in battle to slow nearby enemies for 4.5 seconds, once per wave.

### Towers

Sixteen towers sit in four dock categories:

- **Ranged** — Archer, Mage, Cannon, Frost, Storm, Poison, Ballista
- **Barracks** — Infantry, Rangers, Pikemen, Hero, Paladin
- **Summons** — Beasts, Undead
- **Siege** — Catapult, Tesla

Towers upgrade through level 3, then projectile towers can specialize. Barracks and summon towers rally troops onto the road. Mage, Frost, Storm, Tesla, Hero, Paladin, and Rangers can hit flying enemies.

### Roguelike blessings

After a cleared wave, pick one of three cards. Drafts mix supplies, tower boons, and runes:

- Supplies such as **Royal purse**, **Sanctuary**, and **Second wind**
- Tower boons such as **Quickdraw**, **Siege works**, **Spellweave**, **Eagle eye**, and **War banner**
- Battle runes such as **Thunder covenant**, **Soul harvest**, **Last stand**, **Hunter seal**, **Brittle steel**, and **Royal ransom**
- Later trophy relics: **Ember fang**, **Stormcaller**, and **Headsman**

Some waves also offer an optional sortie, such as sounding the West Bell, that trades part of the next formation.

### Captain system

- A Captain or Ranger fights beside the towers. Rank 1 unlocks the Ranger swap.
- **H** or the commander card issues a move order. **G** casts Shield or Volley once per wave.
- Team kills raise commander level. Rank 2 adds Mend and royal banners. Rank 3 unlocks Starfall Keep.
- Claimed blessings persist in `localStorage` under `kingdom.rewards.claimed.v1`.

### Difficulty and modes

| Menu name | Key | Notes |
| --- | --- | --- |
| Apprentice | `easy` | Extra gold, weaker enemies, 30 lives |
| Knight | `normal` | Standard gold, health, and 20 lives |
| Warlord | `hard` | Tougher enemies, 15 lives |
| Nightmare | `nightmare` | Double enemy health, 10 lives |

- **Campaign** — 23 waves, map charters, blessings, and Captain rank
- **Last Stand** — unranked waves 19–23 with 6,000 gold
- **Boss trials** — fight a single boss from the Bosses gallery
- **Endless** — continue past wave 23 from the HUD

Active spells are Lightning Storm, Freeze Wave, and Gold Rush.

## Controls

| Input | Action |
| --- | --- |
| `1`–`0`, `Q` `W` `E` `R` `T` `Y` | Select a tower from the dock |
| Click a glowing rune pad | Place the selected tower |
| Drag a dock tower | Drop it onto a pad |
| `Esc` | Cancel placement or close tower details |
| Click a placed tower | Open upgrade, targeting, rally, and sell |
| Click an enemy | Focus tower fire |
| Double-tap an enemy | Follow that unit |
| Tap an empty blue rune in battle | Slow nearby enemies for 4.5s, once per wave |
| Hold a tower in battle | Double fire or muster speed for 8s, once per wave |
| Hold the road from wave 4 | Place a frost ward, once per wave |
| `H` | Command the Captain or Ranger |
| `G` | Cast Shield or Volley |
| Drag | Orbit the camera |
| Drag up / down | Tilt the camera |
| `Shift`-drag or right-drag | Pan |
| Scroll, pinch, `+` / `−` | Zoom |
| Double-tap terrain | Close view, then pull back |
| `Z` `X` `C` | Look at the entrance, center, or palace |
| `V` | Follow a marked enemy, boss, or commander |
| `F` | Reverse the camera |
| `Home` | Reset the overview |
| `Space` or `P` | Pause or resume |
| Help icon in the HUD | Open the compact battlefield shortcut list |

When a tower is selected, valid build pads glow. Clicking the road or another blocked tile shows **Place on glowing rune pads**.

## Quick Start

Use Node.js 22 and pnpm 10.4.1.

```sh
git clone https://github.com/AliAbdullahpgr/tower-defense.git
cd tower-defense
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Production build:

```sh
pnpm build
pnpm start
```

Add `?fps` to the game URL to show frame times, resolution, and draw calls.

Run the engine tests:

```sh
pnpm exec vitest run scripts/tests client/src/game
```

## Repository Layout

```text
tower-defense/
├── app/                      # Next.js App Router layout, page, and battle CSS
├── client/src/
│   ├── components/           # Menu, HUD, tower dock, blessings, overlays
│   ├── game/                 # Engine, 3D world, combat, campaign, audio
│   ├── pages/Home.tsx        # Main game page and hotkeys
│   └── lib/                  # Shared UI helpers
├── docs/                     # Combat notes, art credits, screenshots
│   └── screenshots/          # Running-game captures used in this README
├── public/                   # GLB art, sprites, fonts, favicon, icons
├── scripts/                  # Vitest suites and Blender/art tooling
├── shared/                   # Shared constants
├── LICENSE
├── package.json
└── README.md
```

## Core Components

- [`client/src/pages/Home.tsx`](client/src/pages/Home.tsx) — game session, hotkeys, HUD wiring
- [`client/src/game/engine.ts`](client/src/game/engine.ts) — waves, placement, combat, economy
- [`client/src/game/world3d.ts`](client/src/game/world3d.ts) — Three.js battlefield, camera, health bars
- [`client/src/game/constants.ts`](client/src/game/constants.ts) — maps, towers, waves, difficulty
- [`client/src/game/campaign.ts`](client/src/game/campaign.ts) — formations, sorties, map charters
- [`client/src/game/rewards.ts`](client/src/game/rewards.ts) — blessings, Captain rank, persistent unlocks
- [`client/src/components/TowerShop.tsx`](client/src/components/TowerShop.tsx) — dock, tooltips, upgrades
- [`client/src/components/GameCanvas.tsx`](client/src/components/GameCanvas.tsx) — input, placement feedback, canvas
- [`docs/combat.md`](docs/combat.md) — combat playtest notes
- [`docs/towers.md`](docs/towers.md), [`docs/world.md`](docs/world.md), [`docs/units.md`](docs/units.md), [`docs/bosses.md`](docs/bosses.md) — art credits and rebuild notes

## Contributing

Fork the repository, create a branch, and open a pull request against `main`. For a gameplay change, include the map, difficulty, wave, and tower setup that reproduce the issue. For visual changes, include a screenshot. Credit new assets and include their licenses.

```sh
pnpm exec vitest run scripts/tests client/src/game
pnpm build
```

Merges to `main` trigger a production deployment on Vercel.

## License

The game code is released under the [MIT License](LICENSE). Third-party assets and fonts keep their own licenses. See [Kenney towers](docs/towers.md), [KayKit scenery](docs/world.md), [KayKit and Quaternius units](docs/units.md), [custom Blender bosses](docs/bosses.md), [Bitter](public/fonts/bitter-LICENSE.txt), and [Nunito](public/fonts/nunito-LICENSE.txt).

---

<div align="center">

**Play the live build at [tower-defense-iota.vercel.app](https://tower-defense-iota.vercel.app)**

</div>
