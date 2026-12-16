import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  altProblem,
  buildManifest,
  decideActions,
  HERO,
  KINDS,
  productActions,
  productsFromJson,
  protectedHandles,
  summarize,
  upscaleFactor,
  validateForPublish,
} from "../scripts/product-photos.mjs";

const node = (id, width, height, alt = "", type = "IMAGE") => ({
  id: `gid://shopify/MediaImage/${id}`,
  alt,
  mediaContentType: type,
  ...(type === "IMAGE"
    ? { image: { url: `https://cdn.example/${id}.jpg`, width, height } }
    : {}),
});

const product = (nodes, extra = {}) => ({
  id: "gid://shopify/Product/1",
  handle: "test-bench",
  title: "Test Bench",
  status: "ACTIVE",
  mediaCount: { count: nodes.length },
  media: { nodes },
  ...extra,
});

const approval = { by: "owner", at: "2026-12-13T00:00:00Z" };
const passImage = { pass: true, scope: "image" };
const passProduct = { pass: true, scope: "product" };

/** A classified two-image product with good alt text and nothing staged. */
function classified() {
  const manifest = buildManifest(
    product([
      node(1, 2560, 2560, "Walnut dining bench on a white background"),
      node(2, 800, 533, "Walnut dining bench seen from the front in the shop"),
    ]),
  );
  manifest.images[0].kind = "hero-cutout";
  manifest.images[1].kind = "studio";
  return manifest;
}

test("upscale factor reaches the minimum long edge and stops at 4x", () => {
  assert.equal(upscaleFactor(800, 533), 2);
  assert.equal(upscaleFactor(533, 800), 2);
  assert.equal(upscaleFactor(640, 427), 4);
  assert.equal(upscaleFactor(300, 200), 4);
  assert.equal(upscaleFactor(1600, 900), null);
  assert.equal(upscaleFactor(2560, 2560), null);
  assert.equal(upscaleFactor(null, null), null);
});

test("alt text problems", () => {
  const title = 'Contemporary Dining Bench - 60" Solid Black Walnut Profile';
  assert.equal(altProblem("", { title }), "missing");
  assert.equal(
    altProblem(
      "[Mid Century Furniture]-[Modern Handmade Furniture]-Benches-Moderncre8ve",
      { title },
    ),
    "keyword template",
  );
  assert.equal(altProblem("IMG_1740.png", { title }), "file name");
  assert.equal(altProblem("DSC 0042", { title }), "file name");
  assert.equal(
    altProblem(`${title} Moderncre8ve`, { title }),
    "product title only",
  );
  const pasted = "Walnut bench in a loft";
  assert.equal(
    altProblem(pasted, { title, siblings: [pasted, pasted, pasted, "other"] }),
    "same text on 3 images",
  );
  assert.equal(
    altProblem("Walnut bench seen from the end, showing the tapered legs", {
      title,
      siblings: [pasted, pasted],
    }),
    null,
  );
});

test("an unclassified image only asks to be classified", () => {
  const image = {
    contentType: "IMAGE",
    kind: null,
    width: 800,
    height: 533,
    alt: "",
  };
  assert.deepEqual(
    decideActions(image).map((a) => a.action),
    ["classify"],
  );
});

test("real photos ask for the original before an upscale; scenes do not", () => {
  const base = { contentType: "IMAGE", width: 800, height: 533, alt: "ok alt" };
  const [studio] = decideActions({ ...base, kind: "studio" });
  assert.deepEqual(
    [studio.action, studio.factor, studio.originalFirst],
    ["upscale", 2, true],
  );
  const [scene] = decideActions({ ...base, kind: "composite-scene" });
  assert.equal(scene.originalFirst, false);
});

test("generated scenes go to the owner and are never upscaled", () => {
  const actions = decideActions({
    contentType: "IMAGE",
    kind: "generated-scene",
    width: 1024,
    height: 1024,
    alt: "fine alt text here",
  });
  assert.deepEqual(
    actions.map((a) => a.action),
    ["owner-review"],
  );
});

test("hero cutouts are held to the 2560 square standard", () => {
  const hero = { contentType: "IMAGE", kind: "hero-cutout", alt: "ok alt" };
  assert.deepEqual(decideActions({ ...hero, width: 2560, height: 2560 }), []);
  assert.deepEqual(
    decideActions({ ...hero, width: 1080, height: 1080 }).map((a) => a.action),
    ["normalize-hero"],
  );
});

test("watermark, duplicate and alt flags add their own actions", () => {
  const actions = decideActions({
    contentType: "IMAGE",
    kind: "studio",
    width: 3000,
    height: 2000,
    alt: "",
    watermark: true,
    duplicateOf: 3,
  }).map((a) => a.action);
  assert.deepEqual(actions, [
    "remove-watermark",
    "owner-review",
    "rewrite-alt",
  ]);
  // A proposed alt settles the alt action.
  assert.deepEqual(
    decideActions({
      contentType: "IMAGE",
      kind: "studio",
      width: 3000,
      height: 2000,
      alt: "",
      proposedAlt: "Walnut bench from the side",
    }),
    [],
  );
});

test("videos get no actions and are not counted as images", () => {
  const manifest = buildManifest(
    product([node(1, 2560, 2560, "alt one"), node(2, 0, 0, "", "VIDEO")]),
  );
  assert.equal(manifest.images[1].kind, "video");
  assert.deepEqual(manifest.images[1].actions, []);
  assert.equal(summarize(manifest).images, 1);
});

test("a product whose first image is not a cutout needs a hero", () => {
  const manifest = classified();
  manifest.images[0].kind = "studio";
  assert.deepEqual(
    productActions(manifest).map((a) => a.action),
    ["create-hero"],
  );
  manifest.images[0].kind = "hero-cutout";
  assert.deepEqual(productActions(manifest), []);
});

test("a manifest refuses incomplete media", () => {
  assert.throws(
    () =>
      buildManifest(
        product([node(1, 800, 533)], { mediaCount: { count: 51 } }),
      ),
    /1 of 51 media items/,
  );
});

test("re-planning keeps what people decided, by media id", () => {
  const first = classified();
  first.images[1].watermark = true;
  first.images[1].result = { file: "02.jpg", width: 1600, height: 1066 };
  first.approvals.spend = approval;
  // Shopify order changed and a new image appeared.
  const again = buildManifest(
    product([
      node(2, 800, 533, "Walnut dining bench seen from the front in the shop"),
      node(3, 900, 600, ""),
      node(1, 2560, 2560, "Walnut dining bench on a white background"),
    ]),
    { previous: first },
  );
  assert.deepEqual(
    again.images.map((i) => [i.position, i.kind]),
    [
      [1, "studio"],
      [2, null],
      [3, "hero-cutout"],
    ],
  );
  assert.equal(again.images[0].watermark, true);
  assert.equal(again.images[0].result.file, "02.jpg");
  assert.deepEqual(again.approvals.spend, approval);
  assert.equal(again.productActions[0].action, "create-hero");
});

test("protected products come from the rollout register", () => {
  const register = JSON.parse(
    readFileSync(
      new URL("../docs/catalog-rollout-2026-11/register.json", import.meta.url),
      "utf8",
    ),
  );
  const set = protectedHandles(register);
  assert.equal(set.size, 4);
  assert.ok(set.has("minimalist-bed-frame-ohio"));
  const manifest = buildManifest(
    product([node(1, 2560, 2560, "alt")], {
      handle: "minimalist-bed-frame-ohio",
    }),
    { protectedSet: set },
  );
  assert.equal(manifest.protected, true);
});

test("saved Admin replies are read in any wrapper", () => {
  const p = product([node(1, 800, 533)]);
  assert.equal(productsFromJson({ data: { products: { nodes: [p] } } })[0], p);
  assert.equal(productsFromJson({ data: { product: p } })[0], p);
  assert.equal(productsFromJson({ products: { nodes: [p] } })[0], p);
  assert.equal(productsFromJson(p)[0], p);
  assert.throws(() => productsFromJson({ data: {} }), /No products found/);
});

test("publish gate: nothing staged, unclassified and unapproved all block", () => {
  const manifest = buildManifest(product([node(1, 800, 533, "")]));
  const errors = validateForPublish(manifest);
  assert.ok(errors.some((e) => e.includes("not classified: 1")));
  assert.ok(errors.some((e) => e.includes("approvals.publish")));
  assert.ok(errors.some((e) => e.includes("nothing to publish")));
});

test("publish gate: a checked upscale with owner approval passes", () => {
  const manifest = classified();
  manifest.images[1].result = {
    width: 1600,
    height: 1066,
    source: "fal",
    fidelity: passImage,
  };
  manifest.approvals.publish = approval;
  assert.deepEqual(validateForPublish(manifest), []);
});

test("publish gate: a failed or missing fidelity check blocks", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  manifest.images[1].result = { width: 1600, height: 1066, source: "fal" };
  assert.match(validateForPublish(manifest)[0], /no passing fidelity check/);
  manifest.images[1].result.fidelity = { pass: false, scope: "image" };
  assert.match(validateForPublish(manifest)[0], /no passing fidelity check/);
});

test("publish gate: the owner's original file needs no fidelity check", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  manifest.images[1].result = {
    width: 5472,
    height: 3648,
    source: "original-file",
  };
  assert.deepEqual(validateForPublish(manifest), []);
});

test("publish gate: results under the minimum size block", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  manifest.images[1].result = {
    width: 1200,
    height: 800,
    source: "fal",
    fidelity: passImage,
  };
  assert.match(validateForPublish(manifest)[0], /under 1600/);
});

test("publish gate: protected products need the owner to name them", () => {
  const manifest = classified();
  manifest.protected = true;
  manifest.approvals.publish = approval;
  manifest.images[1].result = {
    width: 1600,
    height: 1066,
    source: "fal",
    fidelity: passImage,
  };
  assert.match(validateForPublish(manifest)[0], /protected product/);
  manifest.approvals.protected = approval;
  assert.deepEqual(validateForPublish(manifest), []);
});

test("publish gate: junk alt text on a staged image blocks", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  manifest.images[1].alt = "IMG_0042.jpg";
  manifest.images[1].result = {
    width: 1600,
    height: 1066,
    source: "fal",
    fidelity: passImage,
  };
  assert.match(validateForPublish(manifest)[0], /alt text is file name/);
  manifest.images[1].proposedAlt = "Walnut bench from the front in the shop";
  assert.deepEqual(validateForPublish(manifest), []);
});

test("publish gate: room scenes need a masked check and their own approval", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  const scene = {
    kind: "composite-scene",
    sourceMediaId: manifest.images[0].mediaId,
    position: 3,
    alt: "Walnut dining bench at a dining table in a bright room",
    result: {
      width: 3200,
      height: 2400,
      source: "fal",
      fidelity: passImage, // whole-image check is not enough for a scene
    },
  };
  manifest.additions = [scene];
  let errors = validateForPublish(manifest);
  assert.ok(errors.some((e) => e.includes("owner's own approval")));
  assert.ok(errors.some((e) => e.includes("product-masked fidelity")));
  scene.result.fidelity = passProduct;
  scene.result.ownerApproved = approval;
  assert.deepEqual(validateForPublish(manifest), []);
  // ...and never as the first image.
  scene.position = 1;
  errors = validateForPublish(manifest);
  assert.ok(errors.some((e) => e.includes("never the first image")));
  assert.ok(errors.some((e) => e.includes("must be a hero cutout")));
});

test("publish gate: a generated product is never publishable", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  manifest.additions = [
    {
      kind: "generated-scene",
      sourceMediaId: manifest.images[0].mediaId,
      position: 3,
      alt: "Walnut dining bench in a generated room",
      result: {
        width: 2048,
        height: 2048,
        source: "fal",
        fidelity: passImage,
        ownerApproved: approval,
      },
    },
  ];
  assert.ok(
    validateForPublish(manifest).some((e) => e.includes("never published")),
  );
});

test("publish gate: a new hero must be a 2560 square cutout", () => {
  const manifest = classified();
  manifest.approvals.publish = approval;
  const hero = {
    kind: "hero-cutout",
    sourceMediaId: manifest.images[1].mediaId,
    position: 1,
    alt: "Walnut dining bench on a white background, front view",
    result: {
      width: 2000,
      height: 2000,
      source: "local",
      fidelity: passProduct,
    },
  };
  manifest.additions = [hero];
  assert.match(validateForPublish(manifest)[0], /hero must be 2560 x 2560/);
  hero.result.width = HERO.size;
  hero.result.height = HERO.size;
  assert.deepEqual(validateForPublish(manifest), []);
  delete hero.sourceMediaId;
  assert.match(validateForPublish(manifest)[0], /which existing photo/);
});

test("the bench pilot manifest is classified and its published results pass the gate", () => {
  const manifest = JSON.parse(
    readFileSync(
      new URL(
        "../docs/product-photos/contemporary-dining-bench-vermonter/manifest.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(summarize(manifest).unclassified, 0);
  assert.ok(manifest.images.every((i) => KINDS.includes(i.kind)));
  assert.deepEqual(validateForPublish(manifest), []);
  const published = manifest.images.filter((i) => i.result);
  assert.equal(published.length, 8);
  assert.ok(
    published.every(
      (i) =>
        i.result.source === "original-file" &&
        i.result.publishedMediaId === i.mediaId &&
        i.result.replacedMediaId,
    ),
  );
  assert.ok(manifest.images.every((i) => i.kind !== "generated-scene"));
});

// The image helper needs python3 with Pillow; skip where that is missing.
const helper = fileURLToPath(
  new URL("../scripts/product-photos-image.py", import.meta.url),
);
const hasPillow =
  spawnSync("python3", ["-c", "import PIL"], { stdio: "ignore" }).status === 0;

test(
  "image helper: fidelity passes a faithful resize and fails an edit",
  {
    skip: !hasPillow && "python3 with Pillow not available",
  },
  () => {
    const dir = mkdtempSync(join(tmpdir(), "product-photos-"));
    execFileSync("python3", [
      "-c",
      `
from PIL import Image, ImageDraw
import random
random.seed(7)
im = Image.new("RGB", (400, 300), (236, 232, 226))
d = ImageDraw.Draw(im)
d.rectangle((60, 120, 340, 150), fill=(96, 64, 44))
d.rectangle((80, 150, 100, 260), fill=(96, 64, 44))
d.rectangle((300, 150, 320, 260), fill=(96, 64, 44))
for _ in range(400):
    x, y = random.randrange(400), random.randrange(300)
    d.point((x, y), fill=(220, 214, 206))
im.save("${dir}/before.png")
big = im.resize((1600, 1200), Image.LANCZOS)
big.save("${dir}/after.jpg", quality=92)
bad = big.copy()
ImageDraw.Draw(bad).rectangle((1200, 600, 1340, 1040), fill=(96, 64, 44))
bad.save("${dir}/edited.jpg", quality=92)
big.crop((0, 0, 1400, 1200)).save("${dir}/cropped.jpg")
`,
    ]);
    const run = (after) =>
      spawnSync("python3", [
        helper,
        "fidelity",
        "--before",
        `${dir}/before.png`,
        "--after",
        `${dir}/${after}`,
      ]);
    const ok = run("after.jpg");
    assert.equal(ok.status, 0, ok.stdout.toString());
    assert.equal(JSON.parse(ok.stdout).pass, true);
    const edited = run("edited.jpg");
    assert.equal(edited.status, 1);
    assert.match(JSON.parse(edited.stdout).reason, /local difference/);
    const cropped = run("cropped.jpg");
    assert.equal(cropped.status, 1);
    assert.match(JSON.parse(cropped.stdout).reason, /aspect ratio/);
  },
);

test(
  "image helper: hero is a 2560 white square and rejects non-cutouts",
  {
    skip: !hasPillow && "python3 with Pillow not available",
  },
  () => {
    const dir = mkdtempSync(join(tmpdir(), "product-photos-"));
    execFileSync("python3", [
      "-c",
      `
from PIL import Image, ImageDraw
im = Image.new("RGBA", (900, 500), (0, 0, 0, 0))
ImageDraw.Draw(im).rectangle((100, 200, 800, 320), fill=(96, 64, 44, 255))
im.save("${dir}/cut.png")
Image.new("RGB", (900, 500), (200, 200, 200)).save("${dir}/photo.jpg")
`,
    ]);
    const made = JSON.parse(
      execFileSync("python3", [
        helper,
        "hero",
        "--cutout",
        `${dir}/cut.png`,
        "--out",
        `${dir}/hero.png`,
      ]),
    );
    assert.deepEqual(made.size, [2560, 2560]);
    assert.equal(made.enlarged, true); // a 700 px cutout had to be enlarged
    const [left, top, right, bottom] = made.productBox;
    assert.ok(left > 150 && right < 2410 && top > 0 && bottom < 2560);
    const corner = execFileSync("python3", [
      "-c",
      `from PIL import Image; print(Image.open("${dir}/hero.png").getpixel((5, 5)))`,
    ])
      .toString()
      .trim();
    assert.equal(corner, "(255, 255, 255)");
    const notCutout = spawnSync("python3", [
      helper,
      "hero",
      "--cutout",
      `${dir}/photo.jpg`,
      "--out",
      `${dir}/x.png`,
    ]);
    assert.notEqual(notCutout.status, 0);
    assert.match(notCutout.stderr.toString(), /not a cutout/);
  },
);

test(
  "image helper: center crops to a shared shape, centred, and refuses a bad fit",
  {
    skip: !hasPillow && "python3 with Pillow not available",
  },
  () => {
    const dir = mkdtempSync(join(tmpdir(), "product-photos-"));
    // A 3000 x 2400 photo with the piece low and to the left, and its mask.
    execFileSync("python3", [
      "-c",
      `
from PIL import Image, ImageDraw
im = Image.new("RGB", (3000, 2400), (236, 232, 226))
ImageDraw.Draw(im).rectangle((300, 1300, 1700, 1700), fill=(96, 64, 44))
im.save("${dir}/photo.jpg", quality=92)
mask = Image.new("L", (1500, 1200), 0)
ImageDraw.Draw(mask).rectangle((150, 650, 850, 850), fill=255)
mask.save("${dir}/mask.png")
`,
    ]);
    const made = JSON.parse(
      execFileSync("python3", [
        helper,
        "center",
        "--image",
        `${dir}/photo.jpg`,
        "--mask",
        `${dir}/mask.png`,
        "--ratio",
        "4:3",
        "--out",
        `${dir}/out.jpg`,
      ]),
    );
    assert.equal(made.fits, true);
    assert.equal(made.ratio, "4:3");
    // Never enlarged: the crop is 1752 px wide, so the result is too.
    assert.deepEqual(made.size, [1752, 1314]);
    assert.ok(
      Math.abs(made.offset[0]) < 0.01 && Math.abs(made.offset[1]) < 0.01,
    );
    assert.ok(made.fill > 0.78 && made.fill < 0.82);
    assert.equal(made.fidelity.pass, true);
    const [left, top, right, bottom] = made.crop;
    assert.ok(left >= 0 && top >= 0 && right <= 3000 && bottom <= 2400);
    // The product's centre (1000, 1500) is the crop's centre.
    assert.ok(Math.abs((left + right) / 2 - 1000) <= 2);
    assert.ok(Math.abs((top + bottom) / 2 - 1500) <= 2);

    // A piece that fills the frame edge to edge cannot be centred with a margin.
    const tight = spawnSync("python3", [
      helper,
      "center",
      "--image",
      `${dir}/photo.jpg`,
      "--box",
      "20,900,2980,1700",
      "--out",
      `${dir}/tight.jpg`,
    ]);
    assert.equal(tight.status, 1);
    const report = JSON.parse(tight.stdout.toString());
    assert.equal(report.fits, false);
    assert.ok(report.tried.every((t) => t.reasons.length > 0));
    assert.equal(existsSync(`${dir}/tight.jpg`), false);

    // A crop that would fall under the 1600 px minimum is refused too.
    const small = spawnSync("python3", [
      helper,
      "center",
      "--image",
      `${dir}/photo.jpg`,
      "--box",
      "300,1300,900,1500",
      "--ratio",
      "4:3",
    ]);
    assert.equal(small.status, 1);
    assert.match(small.stdout.toString(), /under the 1600 px minimum/);
  },
);
