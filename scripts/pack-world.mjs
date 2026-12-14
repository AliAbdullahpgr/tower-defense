import { NodeIO, Document, getBounds } from "@gltf-transform/core";
import {
  unpartition,
  mergeDocuments,
  prune,
  dedup,
  weld,
  quantize,
} from "@gltf-transform/functions";
import fs from "node:fs";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS),
  out = new Document(),
  scene = out.createScene("Kingdom");
for (const file of fs
  .readdirSync(".")
  .filter(f => f.endsWith(".gltf"))
  .sort()) {
  const src = await io.read(file);
  const key = file.split(".")[0];
  const copy = mergeDocuments(out, src).get(src.getRoot().listScenes()[0]);
  const node = out.createNode(key);
  for (const child of copy.listChildren()) {
    child.setName(key + "_" + child.getName());
    node.addChild(child);
  }
  copy.dispose();
  const { min, max } = getBounds(node);
  const k = 1 / Math.max(...max.map((v, i) => v - min[i]));
  node
    .setScale([k, k, k])
    .setTranslation([
      (-(min[0] + max[0]) * k) / 2,
      -min[1] * k,
      (-(min[2] + max[2]) * k) / 2,
    ]);
  scene.addChild(node);
}
await out.transform(
  prune(),
  dedup(),
  weld(),
  quantize({ quantizePosition: 14, quantizeTexcoord: 14 }),
  dedup(),
  unpartition()
);
console.log(scene.listChildren().length, out.getRoot().listTextures().length);
await io.write(process.argv[2], out);
