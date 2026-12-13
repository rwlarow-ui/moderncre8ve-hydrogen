#!/usr/bin/env node

/**
 * Product photo audit, plan and publish gate for the product-photos skill
 * (.claude/skills/product-photos/SKILL.md).
 *
 * This script never edits an image, never calls fal and never writes to
 * Shopify. It reads product media, decides what each image needs, keeps one
 * manifest per product under docs/product-photos/<handle>/ and checks that
 * manifest before anything is published.
 *
 * Usage:
 *   node scripts/product-photos.mjs query                      # the Admin query to run
 *   node scripts/product-photos.mjs audit  (--from-json f | --live) [--status active]
 *   node scripts/product-photos.mjs plan   --handle h (--from-json f | --live)
 *   node scripts/product-photos.mjs status --handle h
 *   node scripts/product-photos.mjs fetch  --handle h          # originals -> work folder
 *   node scripts/product-photos.mjs check  --handle h          # publish gate, exit 1 on errors
 *
 * --from-json takes the saved result of the `query` text, e.g. from the
 * claude.ai Shopify connector. --live needs PUBLIC_STORE_DOMAIN and
 * SHOPIFY_ADMIN_API_TOKEN (cloud sessions don't have that token).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const HERO = { size: 2560, background: "#FFFFFF" };
export const MIN_LONG_EDGE = 1600;
export const MAX_UPSCALE = 4;

/** What a picture is. Set by whoever looks at it; the script can't tell. */
export const KINDS = [
  "hero-cutout", // the product alone on the white hero canvas
  "studio", // real photo of the piece in the shop or studio
  "room", // real photo of the piece in a real room
  "detail", // real close-up
  "generated-scene", // AI scene where the product itself was generated
  "composite-scene", // real cutout placed in a generated or stock background
  "diagram", // dimensions, swatches, charts
  "video",
  "other",
];
const REAL_PHOTO = new Set(["studio", "room", "detail"]);

export const PRODUCT_MEDIA_QUERY = `query ProductPhotos($first: Int!, $after: String, $query: String) {
  products(first: $first, after: $after, query: $query, sortKey: TITLE) {
    nodes {
      id
      title
      handle
      status
      productType
      mediaCount { count }
      media(first: 100) {
        nodes {
          id
          alt
          mediaContentType
          ... on MediaImage { image { url width height } }
        }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_DIR = join(ROOT, "docs", "product-photos");
const REGISTER = join(ROOT, "docs", "catalog-rollout-2026-11", "register.json");

// ---------------------------------------------------------------- decisions

const norm = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/moderncre8ve/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Why an alt text is not worth keeping, or null when it is fine.
 * `siblings` is every alt on the same product, to spot one string pasted
 * across a whole gallery.
 */
export function altProblem(alt, { title = "", siblings = [] } = {}) {
  const text = String(alt || "").trim();
  if (!text) return "missing";
  if (/\[[^\]]+\]\s*-\s*\[[^\]]+\]/.test(text)) return "keyword template";
  if (
    /^(img|dsc|dscf|cimg|photo|image|screenshot)[\s_-]?\d/i.test(text) ||
    /\.(jpe?g|png|webp|gif|heic|tiff?)$/i.test(text)
  )
    return "file name";
  if (title && norm(text) === norm(title)) return "product title only";
  const same = siblings.filter((other) => norm(other) === norm(text)).length;
  if (same >= 3) return `same text on ${same} images`;
  return null;
}

/** 2 or 4 to reach the minimum long edge, or null when no upscale is needed. */
export function upscaleFactor(width, height) {
  const long = Math.max(width || 0, height || 0);
  if (!long || long >= MIN_LONG_EDGE) return null;
  return long * 2 >= MIN_LONG_EDGE ? 2 : MAX_UPSCALE;
}

/** The work one image needs. Pure: same input, same answer. */
export function decideActions(image, context = {}) {
  if (image.contentType !== "IMAGE" || image.kind === "video") return [];
  if (!image.kind)
    return [{ action: "classify", reason: "look at the image and set kind" }];
  const actions = [];
  if (image.kind === "hero-cutout") {
    if (image.width !== HERO.size || image.height !== HERO.size)
      actions.push({
        action: "normalize-hero",
        reason: `${image.width} x ${image.height}, hero standard is ${HERO.size} x ${HERO.size} on white`,
      });
  } else if (image.kind === "generated-scene") {
    actions.push({
      action: "owner-review",
      reason:
        "generated scene: keep, drop, or replace with a real-cutout composite",
    });
  } else {
    const factor = upscaleFactor(image.width, image.height);
    if (factor)
      actions.push({
        action: "upscale",
        factor,
        originalFirst: REAL_PHOTO.has(image.kind),
        reason: `long edge ${Math.max(image.width, image.height)} px, minimum is ${MIN_LONG_EDGE}`,
      });
  }
  if (image.watermark)
    actions.push({
      action: "remove-watermark",
      reason: "old watermark lettering on the photo",
    });
  if (image.duplicateOf)
    actions.push({
      action: "owner-review",
      reason: `near-duplicate of image ${image.duplicateOf}: keep one`,
    });
  const problem = altProblem(image.alt, context);
  if (problem && !image.proposedAlt)
    actions.push({ action: "rewrite-alt", reason: `alt text: ${problem}` });
  return actions;
}

/** Work that belongs to the product rather than to one image. */
export function productActions(manifest) {
  const first = manifest.images.find((image) => image.contentType === "IMAGE");
  if (!first) return [{ action: "create-hero", reason: "no images at all" }];
  if (first.kind && first.kind !== "hero-cutout")
    return [
      {
        action: "create-hero",
        reason: `first image is "${first.kind}", not a hero cutout`,
      },
    ];
  return [];
}

// ----------------------------------------------------------------- manifest

/** Product nodes from a saved Admin API reply, whatever wrapper it has. */
export function productsFromJson(json) {
  const data = json?.data ?? json;
  if (data?.products?.nodes) return data.products.nodes;
  if (data?.product) return [data.product];
  if (Array.isArray(data)) return data;
  if (data?.handle && data?.media) return [data];
  throw new Error("No products found: expected the result of the `query` text");
}

export function protectedHandles(register) {
  return new Set((register?.protectedProducts || []).map((p) => p.handle));
}

/**
 * A fresh manifest for one product, carrying over everything a person or an
 * earlier run decided (kind, watermark, results, approvals) from `previous`.
 */
export function buildManifest(product, { previous, protectedSet, now } = {}) {
  const nodes = product.media?.nodes || [];
  const total = product.mediaCount?.count ?? nodes.length;
  if (nodes.length < total)
    throw new Error(
      `${product.handle}: got ${nodes.length} of ${total} media items. Re-run the query with media(first: 100).`,
    );
  const kept = new Map(
    (previous?.images || []).map((image) => [image.mediaId, image]),
  );
  const siblings = nodes.map((node) => node.alt || "");
  const images = nodes.map((node, index) => {
    const old = kept.get(node.id) || {};
    const isImage = node.mediaContentType === "IMAGE";
    const image = {
      mediaId: node.id,
      position: index + 1,
      contentType: node.mediaContentType,
      url: node.image?.url ?? null,
      width: node.image?.width ?? null,
      height: node.image?.height ?? null,
      alt: node.alt || "",
      kind: isImage ? (old.kind ?? null) : "video",
      watermark: old.watermark ?? null,
      duplicateOf: old.duplicateOf ?? null,
      note: old.note ?? null,
      proposedAlt: old.proposedAlt ?? null,
      result: old.result ?? null,
    };
    image.actions = decideActions(image, { title: product.title, siblings });
    return image;
  });
  const manifest = {
    schema: 1,
    handle: product.handle,
    productId: product.id,
    title: product.title,
    status: product.status ?? null,
    protected: Boolean(protectedSet?.has(product.handle)),
    capturedAt: (now ?? new Date()).toISOString(),
    hero: HERO,
    images,
    additions: previous?.additions ?? [],
    approvals: previous?.approvals ?? {
      spend: null,
      publish: null,
      protected: null,
    },
  };
  manifest.productActions = productActions(manifest);
  return manifest;
}

export function summarize(manifest) {
  const counts = {};
  for (const image of manifest.images)
    for (const { action } of image.actions)
      counts[action] = (counts[action] || 0) + 1;
  for (const { action } of manifest.productActions || [])
    counts[action] = (counts[action] || 0) + 1;
  const images = manifest.images.filter((i) => i.contentType === "IMAGE");
  return {
    handle: manifest.handle,
    title: manifest.title,
    protected: manifest.protected,
    media: manifest.images.length,
    images: images.length,
    unclassified: images.filter((i) => !i.kind).length,
    lowRes: images.filter((i) => upscaleFactor(i.width, i.height)).length,
    actions: counts,
  };
}

// ------------------------------------------------------------- publish gate

const signed = (approval) => Boolean(approval?.by && approval?.at);

function resultErrors(label, kind, result, { hero, ownerApproved }) {
  const errors = [];
  if (!(result.width && result.height))
    return [`${label}: result has no width / height recorded`];
  if (hero) {
    if (kind !== "hero-cutout")
      errors.push(
        `${label}: the first image must be a hero cutout, not "${kind}"`,
      );
    if (result.width !== HERO.size || result.height !== HERO.size)
      errors.push(
        `${label}: hero must be ${HERO.size} x ${HERO.size}, got ${result.width} x ${result.height}`,
      );
  } else if (Math.max(result.width, result.height) < MIN_LONG_EDGE) {
    errors.push(
      `${label}: result long edge ${Math.max(result.width, result.height)} px is under ${MIN_LONG_EDGE}`,
    );
  }
  if (kind === "generated-scene")
    errors.push(
      `${label}: a generated product is never published as a product photo`,
    );
  if (kind === "composite-scene") {
    if (hero) errors.push(`${label}: a room scene is never the first image`);
    if (!signed(ownerApproved))
      errors.push(
        `${label}: each room scene needs the owner's own approval (result.ownerApproved)`,
      );
    if (!(result.fidelity?.pass && result.fidelity.scope === "product"))
      errors.push(
        `${label}: room scene needs a passing product-masked fidelity check`,
      );
  } else if (result.source !== "original-file" && !result.fidelity?.pass) {
    errors.push(`${label}: no passing fidelity check against the original`);
  }
  return errors;
}

/**
 * Everything that must hold before a manifest's results go to Shopify.
 * Returns a list of plain-language errors; empty means it may be published.
 */
export function validateForPublish(manifest) {
  const errors = [];
  const images = manifest.images.filter((i) => i.contentType === "IMAGE");
  const unclassified = images.filter((i) => !i.kind);
  if (unclassified.length)
    errors.push(
      `${unclassified.length} image(s) not classified: ${unclassified.map((i) => i.position).join(", ")}`,
    );
  if (!signed(manifest.approvals?.publish))
    errors.push("owner has not approved publishing (approvals.publish)");
  if (manifest.protected && !signed(manifest.approvals?.protected))
    errors.push(
      "protected product: needs the owner to name it (approvals.protected)",
    );

  const additions = manifest.additions || [];
  const heroAddition = additions.find((a) => a.position === 1);
  const first = images[0];
  let staged = 0;
  for (const image of images) {
    if (!image.result) continue;
    staged += 1;
    errors.push(
      ...resultErrors(`image ${image.position}`, image.kind, image.result, {
        hero: image === first && !heroAddition,
        ownerApproved: image.result.ownerApproved,
      }),
    );
    const alt = image.proposedAlt || image.alt;
    const problem = altProblem(alt, {
      title: manifest.title,
      siblings: images.map((i) => i.proposedAlt || i.alt),
    });
    if (problem) errors.push(`image ${image.position}: alt text is ${problem}`);
  }
  for (const [index, addition] of additions.entries()) {
    const label = `addition ${index + 1}`;
    if (!addition.result) {
      errors.push(`${label}: no result`);
      continue;
    }
    staged += 1;
    if (!KINDS.includes(addition.kind))
      errors.push(`${label}: unknown kind "${addition.kind}"`);
    if (!addition.sourceMediaId && addition.result.source !== "original-file")
      errors.push(
        `${label}: say which existing photo it was made from (sourceMediaId)`,
      );
    errors.push(
      ...resultErrors(label, addition.kind, addition.result, {
        hero: addition.position === 1,
        ownerApproved: addition.result.ownerApproved,
      }),
    );
    if (altProblem(addition.alt, { title: manifest.title }))
      errors.push(`${label}: needs its own alt text`);
  }
  if (!staged) errors.push("nothing to publish: no results recorded");
  return errors;
}

// ---------------------------------------------------------------------- CLI

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};
  for (let i = 0; i < rest.length; i += 1) {
    if (!rest[i].startsWith("--")) continue;
    const [key, inline] = rest[i].slice(2).split("=");
    const next = rest[i + 1];
    if (inline !== undefined) options[key] = inline;
    else if (next !== undefined && !next.startsWith("--")) {
      options[key] = next;
      i += 1;
    } else options[key] = true;
  }
  return { command, options };
}

function loadEnv() {
  const env = { ...process.env };
  const path = join(ROOT, ".env");
  if (!existsSync(path)) return env;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && env[match[1]] === undefined)
      env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

async function liveProducts(search) {
  const env = loadEnv();
  const domain = env.PUBLIC_STORE_DOMAIN;
  const token = env.SHOPIFY_ADMIN_API_TOKEN;
  if (!(domain && token))
    throw new Error(
      "--live needs PUBLIC_STORE_DOMAIN and SHOPIFY_ADMIN_API_TOKEN. Without them, run the `query` text through the Shopify connector and pass --from-json.",
    );
  const products = [];
  let after = null;
  do {
    const response = await fetch(
      `https://${domain}/admin/api/2025-04/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({
          query: PRODUCT_MEDIA_QUERY,
          variables: { first: 25, after, query: search },
        }),
      },
    );
    if (!response.ok)
      throw new Error(`Shopify Admin API request failed (${response.status})`);
    const json = await response.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    products.push(...json.data.products.nodes);
    after = json.data.products.pageInfo.hasNextPage
      ? json.data.products.pageInfo.endCursor
      : null;
  } while (after);
  return products;
}

async function loadProducts(options, search) {
  if (options["from-json"])
    return productsFromJson(
      JSON.parse(readFileSync(resolve(options["from-json"]), "utf8")),
    );
  if (options.live) return liveProducts(search);
  throw new Error("Give --from-json <file> or --live");
}

const manifestPath = (handle) => join(MANIFEST_DIR, handle, "manifest.json");

function readManifest(handle) {
  if (!handle) throw new Error("Give --handle <product handle>");
  const path = manifestPath(handle);
  if (!existsSync(path))
    throw new Error(`No manifest for ${handle}. Run plan first.`);
  return JSON.parse(readFileSync(path, "utf8"));
}

function readRegister() {
  return existsSync(REGISTER) ? JSON.parse(readFileSync(REGISTER, "utf8")) : {};
}

export function workDir(handle, env = process.env) {
  return join(
    env.PRODUCT_PHOTOS_DIR ||
      join(homedir(), ".moderncre8ve", "product-photos"),
    handle,
  );
}

function printStatus(manifest) {
  const summary = summarize(manifest);
  console.log(
    `${manifest.title}\n${manifest.handle}${manifest.protected ? "  [PROTECTED]" : ""}  ${summary.images} images, ${summary.media - summary.images} other media`,
  );
  for (const action of manifest.productActions || [])
    console.log(`  product: ${action.action} (${action.reason})`);
  for (const image of manifest.images) {
    const size = image.width ? `${image.width}x${image.height}` : "-";
    const done = image.result ? "  [result staged]" : "";
    console.log(
      `  ${String(image.position).padStart(2)}  ${(image.kind || "?").padEnd(16)} ${size.padEnd(10)}${done}`,
    );
    for (const action of image.actions) {
      const detail =
        action.action === "upscale"
          ? `${action.factor}x${action.originalFirst ? ", ask for the original file first" : ""}; `
          : "";
      console.log(`        ${action.action}: ${detail}${action.reason}`);
    }
  }
}

async function main(argv) {
  const { command, options } = parseArgs(argv);
  if (command === "query") {
    console.log(PRODUCT_MEDIA_QUERY);
    return 0;
  }
  if (command === "audit") {
    const status = options.status || "active";
    const products = await loadProducts(options, `status:${status}`);
    const protectedSet = protectedHandles(readRegister());
    console.log(
      "images lowres  alt-problems  hero  product (P = protected)\n" +
        "------ ------  ------------  ----  -----------------------",
    );
    for (const product of products) {
      const nodes = (product.media?.nodes || []).filter((n) => n.image);
      const siblings = nodes.map((n) => n.alt || "");
      const low = nodes.filter((n) =>
        upscaleFactor(n.image.width, n.image.height),
      ).length;
      const alts = nodes.filter((n) =>
        altProblem(n.alt, { title: product.title, siblings }),
      ).length;
      const first = nodes[0]?.image;
      const hero =
        first?.width === HERO.size && first?.height === HERO.size ? "ok" : "no";
      const partial =
        (product.media?.nodes || []).length < (product.mediaCount?.count ?? 0)
          ? "+"
          : " ";
      console.log(
        `${String(nodes.length).padStart(5)}${partial} ${String(low).padStart(6)}  ${String(alts).padStart(12)}  ${hero.padEnd(4)}  ${protectedSet.has(product.handle) ? "P " : "  "}${product.title}`,
      );
    }
    console.log(
      `\n${products.length} products. "+" = not every media item was in the data. "hero ok" only means the first image is ${HERO.size} square; whether it is a clean cutout needs a look.`,
    );
    return 0;
  }
  if (command === "plan") {
    if (!options.handle) throw new Error("Give --handle <product handle>");
    const products = await loadProducts(options, `handle:${options.handle}`);
    const product = products.find((p) => p.handle === options.handle);
    if (!product) throw new Error(`${options.handle} is not in that data`);
    const path = manifestPath(options.handle);
    const previous = existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : undefined;
    const manifest = buildManifest(product, {
      previous,
      protectedSet: protectedHandles(readRegister()),
    });
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
    printStatus(manifest);
    console.log(`\nWrote ${path}`);
    return 0;
  }
  if (command === "status") {
    printStatus(readManifest(options.handle));
    return 0;
  }
  if (command === "fetch") {
    const manifest = readManifest(options.handle);
    const folder = join(workDir(manifest.handle, loadEnv()), "orig");
    mkdirSync(folder, { recursive: true });
    for (const image of manifest.images) {
      if (!image.url) continue;
      const extension = new URL(image.url).pathname.split(".").pop();
      const file = join(
        folder,
        `${String(image.position).padStart(2, "0")}.${extension}`,
      );
      if (!existsSync(file)) {
        const response = await fetch(image.url);
        if (!response.ok)
          throw new Error(`${image.url}: download failed (${response.status})`);
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      }
      console.log(file);
    }
    return 0;
  }
  if (command === "check") {
    const manifest = readManifest(options.handle);
    const errors = validateForPublish(manifest);
    if (!errors.length) {
      console.log(`${manifest.handle}: ready to publish`);
      return 0;
    }
    console.log(`${manifest.handle}: not ready to publish`);
    for (const error of errors) console.log(`  - ${error}`);
    return 1;
  }
  console.log(
    "Commands: query, audit, plan, status, fetch, check. See the header of this file.",
  );
  return command ? 2 : 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error.message);
      process.exit(2);
    },
  );
}
