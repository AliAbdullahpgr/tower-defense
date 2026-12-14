# Tower art

[Kenney Castle Kit 2.0](https://kenney.nl/assets/castle-kit) was released on March 27, 2024 under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The [downloaded mirror](https://github.com/Evolis-Work/kenney-castle-kit/tree/83e2f3c1cb8e88cac430f7098006d8c5ae36f126) includes the [original license](../public/art/towers/License.txt). No remote service is needed at runtime.

## Blueprint

The [renderer](../client/src/game/towers3d.ts) maps engine keys to layouts, then stacks these parts from [castle.glb](../public/art/towers/castle.glb). Each row names the actual castle modules with the common tower- prefix omitted. Animated spell effects, the cannon, trim, finials, flags, and tier ornaments are original procedural additions.

| Engine key | Lower assembly | Upper assembly |
|---|---|---|
| archer | lookout | hexagon-roof over a second timber gallery |
| mage | hex | revolving violet focus and gold ring |
| cannon | round | aimed cannon |
| frost | hex | ice spires |
| lightning | round | gold coil with three points |
| poison | hex | bubbling vat |
| ballista | keep | siege-ballista |
| catapult | round | siege-catapult or siege-trebuchet |
| infantry | gate | square-top-roof |
| hero | keep | square-top-roof-high-windows |
| beastmaster | lookout | hexagon-roof-secondary and horns |
| necromancer | hex | hexagon-roof with soul gem |
| tesla | keep | turquoise coil |
| archer_barracks | gallery | square-top-roof-rounded |
| pikeman_barracks | gate | square-top-roof-high-windows |
| paladin_shrine | hex | hexagon-roof-secondary and cross |

- Round combines tower-base and tower-top.
- Hex combines tower-hexagon-base, tower-hexagon-mid and tower-hexagon-top. Lookout uses tower-hexagon-top-wood in the last position.
- Keep, gate and gallery pair tower-square-top-color with tower-square-mid-windows, tower-square-mid-door and tower-square-mid-open respectively.

Each upgrade raises the platform by 0.055 cells. Level two adds gold trim, level three adds buttresses, and level four adds eight crystals. The twenty specialization IDs select livery colors. Trebuchet also changes the siege model. The engine owns target selection and damage. The adapter turns siege models toward targets, applies recoil, and rotates and lifts magical crowns. Grid occupancy provides collision and selection.

## Packaging and validation

The source files are in Models/GLB format, named after their corresponding nodes. The build flattens each hierarchy with its world transforms, orients the siege modules toward +Z, centers the base at the origin, and normalizes each axis to a unit extent so the blueprint can size each module independently. It samples Textures/colormap.png at the vertex UVs and stores linear RGB as normalized unsigned bytes. The renderer remaps blue livery and computes flat normals. glTF Transform weld, dedup and prune produce one self-contained 114,972-byte GLB with 18 named nodes and one material. This size allows direct loading without additional geometry decoders.

The renderer caches merged geometry by tower type, tier and specialization. One mesh holds the static structure and a second holds any moving crown. A single detail level supports the fixed board view. Dynamic light and shadows are supplied by the world renderer. Built-in geometry is available while loading or if the file is unavailable.

Khronos glTF Validator reported zero errors and zero warnings. A Three.js GLTFLoader smoke test built all sixteen tower types at each level, checked finite bounding spheres, swapped to the trebuchet variant, and cleared the group after sale.
