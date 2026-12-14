# Unit art and animation blueprint

The renderer loads animated GLBs for 25 enemy roles and all eight allies. Ten [original Blender bosses](bosses.md) have dedicated models. The renderer preloads the opening goblin and imp and warms up boss assets ahead of their wave. Art is served locally.

## Art sources

All third-party art below is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The author links identify the source packs. The Quaternius glTF files came from the [FreeModels mirror at db3df04](https://github.com/agentkaerf/FreeModels/tree/db3df04d1e4714298a09510b26fb6de6645138a2). The KayKit GLBs came directly from the author repositories, with their original license files included in public/art/units.

| Artist and source | Local model stems | Roles |
| --- | --- | --- |
| Quaternius · [Cube World Kit](https://quaternius.com/packs/cubeworldkit.html) | CubGoblin, CubGiant | Scout, green giant as orc |
| Quaternius · [Cute Animated Monsters](https://quaternius.com/packs/cutemonsters.html) | CutBat, CutCrab, CutDemon, CutGhost | Flyer, magma crab, imp, banshee |
| Same pack | CutYellowDragon, CutCyclops, CutYeti | Legacy dragon, stone and allied golems, troll |
| Quaternius · [Ultimate Animated Animals](https://quaternius.com/packs/ultimateanimatedanimals.html) | UltWolf, UltHorse | Werewolf, boss wolf, allied wolf, boss horse |
| Kay Lousberg · [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) | Knight, Barbarian, Mage, Rogue_Hooded | Armored enemy, soldier, paladin, pikeman, hero, healer and allied archer |
| Kay Lousberg · [KayKit Skeletons](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0) | Skeleton_Minion, Skeleton_Warrior, Skeleton_Rogue | Enemy skeleton, dark knight, tunneler and allied skeleton |

Firebug, leafbug, scorpion, splitter boss, bear, lion, stone bear and serpent retain their distinct procedural silhouettes. Some imported roles share a rig with role-specific scale or color. The allied archer carries a crossbow. The pikeman has a custom shaft, ferrule and point attached to the knight's animated right-hand socket.

## Runtime contract

- Use glTF 2.0, Y up, local +Z forward, feet near zero. One map cell equals one world unit. The renderer converts enemy headings from radians and allied headings from degrees. Rig scale in unitAssets3d.ts comes from animated bounds and multiplies the gameplay size factor.
- Preserve the engine's position, hit testing, timing, and collision rules. Render meshes cast dynamic shadows. Models provide no collision data.
- Load one template per GLB through GLTFLoader. Clone skeletons via SkeletonUtils, share geometry and textures, and clone materials per actor so damage and status colors stay local. A missing or loading GLB uses the existing four instanced geometry batches. The burrow effect also uses these batches.
- Select Walk, Walking_A or Flying for ordinary movement, Run, Running_A or Gallop when available for fast movement, and Idle for resting units. Ally attacks use the timer reset, with a 450 ms animation window. Freeze pauses mixer advancement. Dying units tip and shrink over the engine's 300 ms removal interval.
- Remove actors by engine ID after each frame. Dispose per-actor skeletons and material clones on removal. Release shared GPU resources at renderer teardown.

## Asset preparation and verification

The source files were converted with glTF Transform outside the application dependency tree. Unused equipment, unused clips and orphan accessors were removed. Compatible body primitives sharing a skin and material were joined. Keyframes were resampled, vertices welded, identical resources deduplicated, and textures limited to 256 pixels per side. The files use regular PNG textures where textured, with no runtime decoder dependency. Materials use dynamic lighting.

All 18 output files passed Khronos glTF Validator with zero errors. A Node test used Three.js GLTFLoader with stub image decoding, inspected animated bounds and forward-facing bones, advanced 27 actors for 48 frames, checked transform values and verified that cleanup removed all actors. The test exercised rig loading and animation without rendering textures or measuring GPU performance.

To check the models visually, start a wave and zoom in on the goblins. Place a barracks and inspect movement and attacks near an enemy. Freeze a group and verify that only affected rigs stop and turn blue. Block a model request before reloading to check fallback rendering. Look for one local request per file, stable feet, independent hit flashes and no lingering units after a wave.
