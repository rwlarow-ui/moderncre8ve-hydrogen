---
name: product-photos
description: Improve the photos already on ModernCre8ve products and collections — upscale low-resolution shots, make the 2560 square white hero cutout, remove old watermarks, build room scenes from a real cutout, rewrite alt text — then publish them to Shopify after the owner approves. Use when asked to fix, upscale, clean up, cut out, re-background or replace product or collection images, to audit image quality across the catalog, or to run fal / Adobe / Shopify image tools over existing photos. Not for Furniture Studio concept renders (that is `fal-render`).
---

# Product photos

Works through one product at a time: audit, decide, quote, process, check, review, publish, record.
The furniture in a product photo is never generated or redrawn. Every edit starts from a real photo
of the real piece, and a check plus the owner's review confirm the piece did not change.

## Owner rules (decided 2026-12-13)

- **Hero standard.** The first image of every product is the piece alone on pure white, 2560 x 2560.
- **Originals first.** Full-size camera files exist for most products. Before upscaling a real photo,
  ask the owner for the original and name the files you need. Upscale only what they can't find.
- **Minimum size.** Every other image has a long edge of at least 1600 px. Upscale 2x where that
  reaches it and 4x only for very small sources, since a larger factor means more invented detail.
- **Centred gallery (decided 2026-12-15).** Gallery photos are cropped to one shared shape per
  product with the piece in the middle, so the gallery reads evenly. Crop only: nothing is added
  to a photo to make room. A photo that can't be centred without clipping the piece or dropping
  under the minimum size stays uncropped.
- **Watermarks.** Remove the old MODERNCRE8VE lettering from studio shots.
- **Room scenes.** Allowed only as a real cutout placed in a generated background, never as the
  first image, and each one approved by the owner individually. A scene where the product itself was
  generated (`generated-scene`) is never published; flag existing ones for the owner.
- **Nothing is deleted.** A replaced image is taken out of the product's gallery but stays in
  Shopify Files. Deleting a file needs the owner to ask for it.

## Gates

| Before | Needs |
|---|---|
| Any fal generation | The owner's yes to that batch: model, image count and price if fal gives one. Retries and new variations need a new yes. Record it in `approvals.spend`. |
| Any Shopify write | `node scripts/product-photos.mjs check --handle <h>` exits 0, and the owner has seen the before / after sheet for that product. Record it in `approvals.publish`. |
| A protected product | The owner names it. The four are in `docs/catalog-rollout-2026-11/register.json` → `protectedProducts`; the manifest marks them `protected`. Record it in `approvals.protected`. |
| A room scene | The owner's approval of that image, in its `result.ownerApproved`. |

Approvals are `{ "by": "owner", "at": "<ISO time>", "note": "<what they said>" }`. Write one only
after the owner said yes in the conversation; never infer it.

Live products also feed Microsoft Copilot, Meta AI and Google AI Mode, so a published image change
shows up there as well as on the site. Draft products are handled just before their release.

## Tools

| Job | Tool |
|---|---|
| Read product media | claude.ai Shopify connector `graphql_query` with the text from `node scripts/product-photos.mjs query`; or `--live` where `SHOPIFY_ADMIN_API_TOKEN` is set (not in cloud sessions) |
| Audit, manifest, publish gate | `scripts/product-photos.mjs` (never edits an image or writes to Shopify) |
| Fidelity check, near-duplicates, hero canvas, centred gallery crop, scene canvas, review sheets | `scripts/product-photos-image.py` (python3 + Pillow, local only) |
| Upscale, cutout, watermark inpaint, scene background | fal (`recommend_model` first; don't hard-code model ids). The Adobe connector's background removal is a second option for cutouts |
| Upload and attach | Shopify connector `graphql_mutation` |

Send fal only the product images. No customer names, order data or anything from the ops tools.

## Workflow

### 1. Audit
Run the query (`first: 100`, `query: "status:active"`), save the reply to a file, then:

```bash
node scripts/product-photos.mjs audit --from-json <file>
```

Pick the product with the owner. Then write its manifest and download its images:

```bash
node scripts/product-photos.mjs plan --handle <handle> --from-json <file>
```

```bash
node scripts/product-photos.mjs fetch --handle <handle>
```

Files land in `~/.moderncre8ve/product-photos/<handle>/` (or `$PRODUCT_PHOTOS_DIR/<handle>/`).
The manifest is `docs/product-photos/<handle>/manifest.json`. Image files stay out of the repo.

### 2. Classify
Look at every image (a contact sheet helps: `product-photos-image.py sheet --out sheet.jpg orig/*`)
and set these in the manifest:

- `kind`: `hero-cutout`, `studio`, `room`, `detail`, `generated-scene`, `composite-scene`, `diagram` or `other`.
- `watermark`: `true` where the old lettering shows.
- `duplicateOf`: the position of the image it nearly repeats. `product-photos-image.py dupes orig`
  lists candidates; confirm by eye.
- `note`: anything the owner should know, such as wrong proportions in a generated scene or a
  machine-caption alt text the script can't detect.

Run `plan` again. It keeps what you set and works out each image's actions:
`upscale`, `normalize-hero`, `remove-watermark`, `rewrite-alt`, `owner-review`, and for the product
`create-hero`.

### 3. Ask for originals, then quote
Show the owner the action list (`status --handle <h>`). Ask for the original files of every image
whose upscale says "ask for the original file first". For what remains, call fal `recommend_model`
per kind of job and tell the owner the model, the number of images and the price before running
anything. One image first is a good habit for a new model.

### 4. Process
Keep outputs in the work folder under `out/`.

- **Original supplied.** Use it as is, resized down only if huge. `result.source` is `original-file`.
- **Upscale.** A fidelity-first upscaler, not a creative one. The 2026-12 bench pilot used
  `topaz/upscale/image/precision` (model "Low Resolution V2", `face_enhancement: false`): at 4x the
  shape and colour held but some wood grain was reconstructed, which is why 2x is the default.
- **Watermark.** Inpaint only the lettering, on the original-size image, before any upscale. If the
  lettering crosses the furniture, don't inpaint: tell the owner and offer a crop instead.
- **Hero cutout.** Remove the background from the best real photo of the whole piece, then
  `product-photos-image.py hero --cutout cut.png --out out/hero.png`. If it reports `enlarged`, the
  cutout was too small for the canvas: upscale the source photo first.
- **Centred crop.** For every gallery photo (not the hero), with a mask of the piece in that photo:

  ```bash
  python3 scripts/product-photos-image.py center --image orig/03.jpg --mask masks/03.png
  ```

  Without `--out` it reports which of 4:3, 3:2 and 16:9 fit. Run it over the whole gallery first
  and pick the squarest ratio that fits the most photos (a long bench needed 16:9), then crop
  each photo that fits with that one ratio:

  ```bash
  python3 scripts/product-photos-image.py center --image orig/03.jpg --mask masks/03.png --ratio 16:9 --out out/03.jpg
  ```

  It exits 1 and writes nothing when the piece would touch the edge, sit more than 12% off
  centre, or the crop would fall under 1600 px; leave that photo uncropped and say so. The mask
  is a cutout of the same photo (fal or Adobe background removal, or a local `rembg` run, which
  costs nothing). Props standing on or against the piece end up in the mask: look at it, and
  pass `--box x0,y0,x1,y1` for the piece alone when they throw the centre off. Crop from the
  largest file you have, since a crop of a small photo is smaller still. Record `result.settings`
  with the `crop` box and ratio, and the `fidelity` the command returns. Centring removes
  surroundings (wall art, rugs), so show the owner the cropped sheet before publishing.
- **Room scene.** `product-photos-image.py place --cutout cut.png --out out/canvas.png --size 3200x2400`
  puts the cutout on a canvas and writes its mask. Give the canvas to a background-generation model
  that keeps the product's pixels. Describe a plain, believable room; brand palette in the `brand` skill.
- **Alt text.** Write `proposedAlt` for every image that has `rewrite-alt`: what the photo shows
  (piece, wood, angle, setting) in one plain sentence. No keyword lists, no "Moderncre8ve" suffix.

### 5. Check
Every edited image gets a fidelity check against what it was made from. Exit code 1 means it failed.

```bash
python3 scripts/product-photos-image.py fidelity --before orig/03.jpg --after out/03.jpg
```

- Watermark removed: add `--ignore x,y,w,h` (fractions of the image) for the lettering's box only.
- Cutout: `--before orig/03.jpg --after cut.png --mask cut.png` compares only the product.
- Room scene: `--before out/canvas.png --after out/scene.jpg --mask out/canvas.mask.png`.

A failed image is not shown to the owner as a candidate. Retry (with a new spend approval) or drop it.
The check catches changed shape, edges, brightness and colour. It cannot see grain redrawn in place,
so say that plainly when the source was very small.

Record each result in the manifest on its image, or under `additions` for a new image such as a
new hero or a scene:

```json
"result": {
  "file": "out/03.jpg", "width": 1600, "height": 1066,
  "source": "fal", "endpoint": "<endpoint id>", "requestId": "<fal request id>",
  "settings": { "upscale_factor": 2 },
  "fidelity": { "pass": true, "scope": "image", "meanDiff": 2.2, "maxBlockDiff": 4 }
}
```

An addition also has `kind`, `position`, `alt` and `sourceMediaId` (the photo it was made from).

### 6. Review
Make the before / after sheet and send it to the owner with the list of flagged images
(duplicates, generated scenes, anything that failed):

```bash
python3 scripts/product-photos-image.py sheet --out review.jpg orig/03.jpg:out/03.jpg orig/04.jpg:out/04.jpg
```

### 7. Publish
Only after `check` exits 0. Load the Shopify connector's `admin-graphql` skill and its
`references/files.md` first, and look each mutation up before using it.

1. Create the file in Shopify Files from a public HTTPS URL (the fal result URL, or a fal upload of
   a local file) with `fileCreate`, setting `alt`. Wait until its `fileStatus` is `READY`.
2. Attach it to the product with `fileUpdate` → `referencesToAdd`. Never attach by URL
   (`productCreateMedia`, `productUpdate` media): that makes a second copy.
3. Move it to the old image's position with `productReorderMedia` (positions are zero-based; select
   `mediaUserErrors`; it returns a job, so read the order back afterwards).
4. Take the old image out of the gallery with `fileUpdate` → `referencesToRemove`. Do not delete it.
   Removing it also clears it from any variant that used it as its image, so read the variants'
   images first and point those variants at the new image.
5. For alt-only changes, `fileUpdate` with the new `alt`.
6. Read the product's media back and confirm order, sizes and alt text. Then load the product page
   on `https://moderncre8ve.com/products/<handle>` and confirm the gallery shows the new images.

Record `publishedMediaId`, `publishedAt` and `replacedMediaId` on each result.

### 8. Record
Run `plan` again from a fresh read so the manifest shows the live state, then commit the manifest.
Format it first (`npx biome format --write docs/product-photos`): CI's Biome check fails on a manifest
whose short arrays, such as a crop's `offset`, are written one value per line.
In a cloud session the work folder disappears with the container and fal result URLs expire, so
publish or hand the files to the owner before the session ends.

## Collections
Run collections after their products. A collection image should be a finished product hero or an
approved room scene from this workflow, set with `collectionUpdate`. Same gates.

## Tests
`npm run test:product-photos` covers the decisions, the publish gate and the image helper.
