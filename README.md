# Fantasy Tower Defense

[Play in your browser](https://tower-defense-iota.vercel.app/) · [Report a bug](https://github.com/AliAbdullahpgr/tower-defense/issues) · [Contribute](#contributing)

Defend the palace across six floating battlefields in this open-source 3D tower defense game built with Three.js, React and Next.js. Scout the next formation, summon infantry and decide whether to build on a blue rune or leave it open for a well-timed snare.

![Viridia and her escorts under fire at the entrance to Serpentine Valley](docs/screenshots/hydra.jpg)

| Choose a battlefield | Inspect a boss |
| --- | --- |
| ![The Serpentine Valley map and difficulty selection](docs/screenshots/valley.jpg) | ![Cinderwing in the animated boss gallery](docs/screenshots/bosses.jpg) |

## Your first defense

1. Pick **Serpentine Valley** and start the campaign. Place a tower near a bend so it can fire at both stretches of road.
2. Tap the wave banner to scout the next formation. Tap an enemy to focus fire, or tap the boss banner to follow the fight up close.
3. Keep one blue rune free. Tap it during a wave to slow nearby enemies for 4.5 seconds. All runes share one activation per wave.
4. Drag to move the camera, pinch or scroll to zoom, and press **Home** to return to the overview.

Want to try the final battles first? **Last Stand** starts at wave 19 with 6,000 gold and runs through wave 23. It is unranked and leaves campaign progress alone.

![A fortified valley seen from the tactical camera on wave 19](docs/screenshots/battle.jpg)

## Run locally

Use Node.js 22 and pnpm 10.4.1. No API keys are required to play.

```sh
git clone https://github.com/AliAbdullahpgr/tower-defense.git
cd tower-defense
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). For a production build, run `pnpm build` followed by `pnpm start`. Add `?fps` to the game URL to show frame times, resolution and draw calls.

## Contributing

Fork the repository, create a branch and open a pull request against `main`. For a gameplay change, include the map, difficulty, wave and tower setup that reproduce the issue. For visual changes, include a screenshot. Credit new assets and include their licenses.

```sh
pnpm exec vitest run scripts/tests client/src/game
pnpm build
```

Start with the [combat guide](docs/combat.md), [game engine](client/src/game/engine.ts) or [3D renderer](client/src/game/world3d.ts). Merges to `main` trigger a production deployment on Vercel.

## License and credits

The game code is released under the [MIT License](LICENSE). Third-party assets and fonts retain their own licenses. See the notes for [Kenney towers](docs/towers.md), [KayKit scenery](docs/world.md), [KayKit and Quaternius units](docs/units.md), [custom Blender bosses](docs/bosses.md), [Bitter](public/fonts/bitter-LICENSE.txt) and [Nunito](public/fonts/nunito-LICENSE.txt).
