# Animated bosses

All ten bosses load custom Blender GLBs in the [gallery](../client/src/components/BossGallery.tsx) and in battle. Blender supplies movement loops. Three.js layers attacks, health or skill reactions, glowing particles and defeat motion over those loops. Attacks are visual. Existing battle rules still govern damage. Preview buttons change only gallery actors.

## Full-body references

Each original full-body concept was reconstructed with TripoSR using local ONNX inference. The generated surfaces guide silhouettes. Blender scripts build the game meshes separately. Sköll's tail plume, Viridia's spread necks, Aurelion's crystal mane, Pale Rider's spectral tail, Vesper's scalloped wings, both bears' shoulders, Nyxara's coils and Calderon's segmented tail follow these studies.

Editable sources and references are local to `build/boss-studio`. Save that folder or the archive before clearing builds. The game needs only the GLBs under `public/art/bosses`. For the nine new references, place the named PNGs in `build/boss-studio/fullbody` and the [TripoSR ONNX pair](https://huggingface.co/alegauss/modelado-models) in `build/boss-studio`. From that directory run `python ../../scripts/fullbody.py path/to/blender` with NumPy, Pillow and onnxruntime installed. Existing NPZ and preview files are reused.

## Rebuilding in Blender 5.3

From the repository root run `blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-pride.py`. Substitute the scripts below and append arguments where shown. Create `build/boss-studio/temp` first. Save any hand edits before regenerating.

| Models | Blender script and arguments |
| --- | --- |
| Sköll, Aurelion, Pale Rider | sculpt-pride.py |
| Cinderwing | sculpt-cinderwing.py |
| Vesper | sculpt-cinderwing.py -- --vesper |
| Viridia | sculpt-viridia.py |
| Nyxara | sculpt-nyxara.py |
| Ravok | sculpt-bears.py -- Ravok |
| Tor Granite | sculpt-bears.py -- TorGranite |
| Calderon | sculpt-calderon.py |

## Integration criteria

Export textured GLB. Verify the silhouette from above and at three-quarter view. Check the mesh for fused legs, duplicate heads and thin disconnected pieces. A static generated model needs rigging and movement clips before replacing the current actor. Use positive Y up and positive Z forward, ground the feet, and keep textures local. Match the game key in [unitAssets3d.ts](../client/src/game/unitAssets3d.ts). Retain the procedural fallback and disable duplicate equipment for a replacement mesh that already includes armor. Verify in the Bosses gallery and the one-life challenge before shipping.

Nyxara uses a straight bind pose. The 33 coil controls follow the road in serpentMotion.ts. The gallery uses a compact curved pose. The Blender loop can be previewed independently of the runtime path override.
