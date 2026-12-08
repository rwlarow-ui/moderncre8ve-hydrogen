#!/usr/bin/env node
/**
 * Furniture Studio reference models: inspect and prepare the owner's GLBs.
 *
 * The owner's furniture GLBs (Google Drive, "3d Models, Moderncre8ve /
 * Robert GLBS") are 47-72 MB each, almost all of it textures, and carry no
 * real-world unit. This script measures one and writes a small copy for the
 * /ops/design "Reference models" row:
 *
 *   inspect: node scripts/furniture-reference-glb.mjs inspect <in.glb>
 *   prepare: node scripts/furniture-reference-glb.mjs prepare <in.glb> <out.glb> \
 *              --in-per-unit <n> [--rotate-y <deg>] [--up z] [--texture <px>]
 *
 * `prepare` scales the model to metres (glTF's unit) from the inches one model
 * unit stands for, optionally turns it so its front faces +Z, stands it on the
 * floor (y = 0) centred on the origin, then dedupes, welds, resizes textures
 * to WebP (1024 px by default) and meshopt-compresses the geometry. It prints
 * the overall size in inches, mesh, material and texture counts.
 *
 * The gltf-transform packages are not dependencies of the storefront. Install
 * them first, without saving:
 *   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 \
 *     @gltf-transform/functions@4 meshoptimizer sharp
 */
import { readFile } from "node:fs/promises";
import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from "@gltf-transform/extensions";
import {
  dedup,
  getBounds,
  meshopt,
  prune,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const M_PER_IN = 0.0254;
const [command, input, output, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? fallback : rest[i + 1];
};

const frac16 = (inches) => {
  const sixteenths = Math.round(inches * 16);
  const whole = Math.floor(sixteenths / 16);
  let n = sixteenths % 16;
  let d = 16;
  while (n && n % 2 === 0) {
    n /= 2;
    d /= 2;
  }
  return n ? `${whole} ${n}/${d}` : `${whole}`;
};

async function io() {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
}

function summary(doc, inPerUnit) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const { min, max } = getBounds(scene);
  const size = max.map((v, i) => v - min[i]);
  const textures = root.listTextures().map((t) => {
    const [w, h] = t.getSize() || [0, 0];
    return `${t.getMimeType()} ${w}x${h} ${Math.round((t.getImage()?.byteLength || 0) / 1024)} KB`;
  });
  let triangles = 0;
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      triangles +=
        (idx ? idx.getCount() : prim.getAttribute("POSITION").getCount()) / 3;
    }
  const out = {
    boundsMin: min.map((v) => +v.toFixed(4)),
    boundsMax: max.map((v) => +v.toFixed(4)),
    sizeUnits: size.map((v) => +v.toFixed(4)),
    meshes: root.listMeshes().length,
    nodes: root.listNodes().length,
    triangles: Math.round(triangles),
    materials: root.listMaterials().map((m) => ({
      name: m.getName(),
      color: m.getBaseColorFactor().map((v) => +v.toFixed(3)),
      texture: Boolean(m.getBaseColorTexture()),
      normal: Boolean(m.getNormalTexture()),
      roughness: +m.getRoughnessFactor().toFixed(2),
      metalness: +m.getMetallicFactor().toFixed(2),
      alpha: m.getAlphaMode(),
    })),
    textures,
  };
  if (inPerUnit) out.sizeInches = size.map((v) => frac16(v * inPerUnit));
  return out;
}

async function inspect() {
  const doc = await (await io()).read(input);
  console.log(JSON.stringify(summary(doc), null, 2));
}

async function prepare() {
  const inPerUnit = Number(flag("in-per-unit"));
  if (!output || !(inPerUnit > 0))
    throw new Error("prepare needs <in.glb> <out.glb> --in-per-unit <n>");
  const rotateY = Number(flag("rotate-y", 0));
  const zUp = flag("up", "y") === "z";
  const texture = Number(flag("texture", 1024));

  const reader = await io();
  const doc = await reader.read(input);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];

  // One wrapper node carries the unit scale and the turn; bake nothing so
  // the source hierarchy stays as the owner modelled it.
  const wrapper = doc.createNode("reference-model");
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    wrapper.addChild(child);
  }
  scene.addChild(wrapper);
  const s = inPerUnit * M_PER_IN;
  const yaw = (rotateY * Math.PI) / 180;
  // Z-up sources: turn -90 deg about X first so Z becomes Y.
  const qx = zUp ? [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] : [0, 0, 0, 1];
  const qy = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
  wrapper.setRotation(mul(qy, qx)).setScale([s, s, s]);
  const b = getBounds(scene);
  wrapper.setTranslation([
    -(b.min[0] + b.max[0]) / 2,
    -b.min[1],
    -(b.min[2] + b.max[2]) / 2,
  ]);

  await doc.transform(
    dedup(),
    prune(),
    weld(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [texture, texture],
      quality: 82,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await reader.write(output, doc);

  const bytes = (await readFile(output)).byteLength;
  const info = summary(doc, 1 / M_PER_IN);
  console.log(
    JSON.stringify(
      { output, bytes, inPerUnit, rotateY, zUp, ...info },
      null,
      2,
    ),
  );
}

if (command === "inspect" && input) await inspect();
else if (command === "prepare" && input) await prepare();
else {
  console.error(
    "Usage: furniture-reference-glb.mjs inspect <in.glb> | prepare <in.glb> <out.glb> --in-per-unit <n> [--rotate-y <deg>] [--up z] [--texture <px>]",
  );
  process.exit(1);
}
