# Battlefield art blueprint

[KayKit Medieval Hexagon Pack 1.0](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/tree/84fa4e91af6a88989be7c99e0891cede11f2ca38) by Kay Lousberg supplies 23 models. The [CC0 license](../public/art/world/LICENSE.txt) accompanies the [combined GLB](../public/art/world/kingdom.glb). The game serves it locally.

## Scene layout

The [layout manifest](../client/src/game/kingdom.ts) stores a site type, column and row for each landmark. A site contains named GLB parts with offsets and a longest dimension measured in tiles. Place the pivot at ground level in the center of its cell. Positive X goes right and positive Z goes down the initial map. The terrain renderer paints the route from the actual engine waypoints. The decorative meshes have no collision.

| Site | Contents |
| --- | --- |
| Farm | Windmill, grain, fence and wheelbarrow |
| Village | Blue-roofed house, well, barrel and crate |
| Camp | Tent, target, timber and red banner |
| Ruins | Broken masonry, boulder and tree |
| Peak | Layered mountain, forest and outcrop |

Each map has five site anchors. A seeded layout distributes additional trees, rocks and aquatic plants. Path and power cells reject scenery placements. Tower placement clears props centered on that cell. Selling restores them. The red banner marks the spawn, and the castle and blue banner mark the keep. The renderer groups repeated props by mesh, updates instance transforms when tower occupancy changes, and uses the base terrain while the pack loads.

## Rebuilding the GLB

Use an empty scratch directory and run these commands from the repository root in PowerShell. The game needs no authoring packages at runtime.

```powershell
$kit = Join-Path $env:TEMP ("td-world-" + [guid]::NewGuid())
python scripts/fetch-world.py $kit
npm install --prefix $kit @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4
Copy-Item scripts/pack-world.mjs $kit
Copy-Item "$kit/LICENSE.txt" public/art/world
$dest = "$PWD/public/art/world/kingdom.glb"
Push-Location $kit
node pack-world.mjs $dest
Pop-Location
```

The packer normalizes pivots and scale, welds vertices, quantizes attributes, removes unused data, and combines buffers. The resulting pack uses a single shared texture. Khronos glTF Validator reported zero errors and zero warnings for the scenery pack.

See [towers](towers.md), [units](units.md) and [combat checks](combat.md) for the other blueprints.
