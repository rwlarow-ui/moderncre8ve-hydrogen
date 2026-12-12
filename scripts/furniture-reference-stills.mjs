#!/usr/bin/env node
/**
 * Furniture Studio reference models: render the 3/4 and Front stills that the
 * /ops/design Models library shows for a reference model that is not a form.
 *
 *   node scripts/furniture-reference-stills.mjs [key ...]
 *
 * Draws each prepared GLB in `app/assets/furniture-studio/reference/` with the
 * page's own viewer (`furniture-reference-scene.client.ts`) in headless
 * Chrome, at the viewer's "model" (3/4) and "front" camera, on the stage's
 * #E2E0DB, and writes `<key>.jpg` and `<key>-front.jpg` (1600 x 1200) next to
 * the GLB. These are drawings of the owner's model, not AI renders, so they
 * are at the model's scale. With no keys it renders every model whose record
 * has no `form`.
 *
 * Needs Google Chrome (Playwright's `chrome` channel); WebGL runs on
 * SwiftShader, so no GPU is needed.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";
import { REFERENCE_MODELS } from "../app/utils/furniture-reference-models.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const dir = join(root, "app/assets/furniture-studio/reference");
const W = 1600;
const H = 1200;
const STAGE = "#E2E0DB";
const FLOOR = 0xd6d3cc;

const keys = process.argv.slice(2);
const models = keys.length
  ? REFERENCE_MODELS.filter((m) => keys.includes(m.key))
  : REFERENCE_MODELS.filter((m) => !m.form);

const bundle = await build({
  stdin: {
    contents: `import { mountReferenceScene } from "./app/components/ops/furniture-reference-scene.client.ts";
window.mountReferenceScene = mountReferenceScene;`,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  format: "iife",
  write: false,
  logLevel: "error",
});

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
});
await page.route("http://stills.local/**", async (route) => {
  const name = new URL(route.request().url()).pathname.slice(1);
  if (name === "") {
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><body style="margin:0"><div id="stage" style="width:${W}px;height:${H}px;position:relative"></div></body>`,
    });
  }
  return route.fulfill({
    contentType: "model/gltf-binary",
    body: await readFile(join(dir, name)),
  });
});
await page.goto("http://stills.local/");
await page.addScriptTag({ content: bundle.outputFiles[0].text });

for (const model of models) {
  const shots = await page.evaluate(
    async ({ key, floor, stageColor }) => {
      const stage = document.getElementById("stage");
      stage.replaceChildren();
      const scene = await window.mountReferenceScene(stage, `/${key}.glb`, {
        floorColor: floor,
        view: "model",
      });
      const gl = stage.querySelector("canvas");
      const out = {};
      for (const view of ["model", "front"]) {
        scene.setView(view);
        // Read back in the same task as the draw, before the buffer clears.
        const flat = document.createElement("canvas");
        flat.width = gl.width;
        flat.height = gl.height;
        const ctx = flat.getContext("2d");
        ctx.fillStyle = stageColor;
        ctx.fillRect(0, 0, flat.width, flat.height);
        ctx.drawImage(gl, 0, 0);
        out[view] = flat.toDataURL("image/jpeg", 0.86);
      }
      scene.dispose();
      return out;
    },
    { key: model.key, floor: FLOOR, stageColor: STAGE },
  );
  for (const [view, suffix] of [
    ["model", ""],
    ["front", "-front"],
  ]) {
    const file = join(dir, `${model.key}${suffix}.jpg`);
    await writeFile(file, Buffer.from(shots[view].split(",")[1], "base64"));
    console.log(file.replace(`${root}`, ""));
  }
}
await browser.close();
