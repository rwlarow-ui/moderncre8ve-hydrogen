import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { REFERENCE_MODELS } from "../app/utils/furniture-reference-models.js";
import { FORMS } from "../app/utils/furniture-studio.js";

const dir = fileURLToPath(
  new URL("../app/assets/furniture-studio/reference/", import.meta.url),
);

/** The JSON chunk of a binary glTF. */
function gltfJson(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  const length = bytes.readUInt32LE(12);
  assert.equal(bytes.toString("ascii", 16, 20), "JSON");
  return JSON.parse(bytes.toString("utf8", 20, 20 + length));
}

test("every reference model has exactly one prepared GLB", () => {
  const keys = REFERENCE_MODELS.map((m) => m.key);
  assert.equal(new Set(keys).size, keys.length);
  const files = readdirSync(dir).filter((f) => f.endsWith(".glb"));
  assert.deepEqual(
    files.map((f) => f.replace(/\.glb$/, "")).sort(),
    [...keys].sort(),
  );
});

for (const model of REFERENCE_MODELS) {
  test(`${model.key}: prepared GLB and its record`, () => {
    const bytes = readFileSync(join(dir, `${model.key}.glb`));
    // Small enough to serve: the originals are 47-72 MB.
    assert.ok(bytes.byteLength < 4 * 1024 * 1024, `${bytes.byteLength} bytes`);
    const json = gltfJson(bytes);
    assert.ok(json.extensionsRequired?.includes("EXT_meshopt_compression"));
    for (const image of json.images || [])
      assert.equal(image.mimeType, "image/webp");
    assert.ok(json.materials?.length > 0);
    // Scaled once, in the wrapper node the prepare script adds.
    const wrapper = json.nodes.find((n) => n.name === "reference-model");
    assert.ok(wrapper, "reference-model node");
    // A file already in metres keeps the default scale, which glTF omits.
    const [scale] = wrapper.scale || [1];
    assert.ok(
      Math.abs(scale - model.inPerUnit * 0.0254) < 1e-6,
      "scale matches inPerUnit",
    );
    assert.equal(model.size.length, 3);
    for (const v of model.size) assert.ok(v > 5 && v < 200);
    assert.match(model.driveId, /^[\w-]{25,}$/);
    if (model.form) assert.ok(Object.hasOwn(FORMS, model.form));
    assert.ok(model.notes.length > 0);
  });
}

test("every reference model that is not a form has its library stills", () => {
  const files = new Set(readdirSync(dir).filter((f) => f.endsWith(".jpg")));
  const expected = REFERENCE_MODELS.filter((m) => !m.form).flatMap((m) => [
    `${m.key}.jpg`,
    `${m.key}-front.jpg`,
  ]);
  for (const file of expected) assert.ok(files.has(file), file);
  // Stills of a model that became a form would be dead weight.
  assert.deepEqual([...files].sort(), expected.sort());
});
