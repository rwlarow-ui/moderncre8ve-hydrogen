import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProductSearchQuery,
  getProductDetail,
  listProducts,
  MAX_PRODUCT_LIMIT,
  normalizeProductFilters,
} from "../app/utils/ops-products.server.js";

const config = {
  PUBLIC_STORE_DOMAIN: "moderncre8ve.myshopify.com",
  OPS_ADMIN_API_TOKEN: "ops-token",
};

const node = {
  id: "gid://shopify/Product/42",
  legacyResourceId: "42",
  title: "Walnut Desk",
  handle: "walnut-desk",
  status: "ACTIVE",
  productType: "Desk",
  vendor: "ModernCre8ve",
  tags: ["desk"],
  totalInventory: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  onlineStoreUrl: null,
  priceRangeV2: {
    minVariantPrice: { amount: "100.0", currencyCode: "USD" },
    maxVariantPrice: { amount: "200.0", currencyCode: "USD" },
  },
};

/** Replaces fetch, records each request body, answers with `data`. */
async function withFetch(data, run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_url, init) => {
    calls.push({
      body: JSON.parse(init.body),
      token: init.headers["X-Shopify-Access-Token"],
    });
    return new Response(JSON.stringify({ data }), { status: 200 });
  };
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

test("normalizeProductFilters clamps the limit and validates status", () => {
  assert.deepEqual(normalizeProductFilters(), {
    search: "",
    status: "",
    limit: 25,
  });
  assert.equal(
    normalizeProductFilters({ limit: 5000 }).limit,
    MAX_PRODUCT_LIMIT,
  );
  assert.equal(normalizeProductFilters({ limit: -3 }).limit, 1);
  assert.equal(normalizeProductFilters({ status: " draft " }).status, "DRAFT");
  assert.throws(() => normalizeProductFilters({ status: "bogus" }), /status/);
});

test("buildProductSearchQuery joins search and status, or is null", () => {
  assert.equal(buildProductSearchQuery({ search: "", status: "" }), null);
  assert.equal(
    buildProductSearchQuery({ search: "wax", status: "ACTIVE" }),
    "(wax) status:active",
  );
  assert.equal(
    buildProductSearchQuery({ search: "desk OR bench", status: "DRAFT" }),
    "(desk OR bench) status:draft",
  );
  assert.equal(
    buildProductSearchQuery({ search: "desk OR bench", status: "" }),
    "desk OR bench",
  );
});

test("listProducts reads with the ops token and maps rows", async () => {
  await withFetch(
    { products: { nodes: [node], pageInfo: { hasNextPage: true } } },
    async (calls) => {
      const result = await listProducts(config, { status: "active", limit: 3 });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].token, "ops-token");
      assert.deepEqual(calls[0].body.variables, {
        first: 3,
        query: "status:active",
      });
      assert.doesNotMatch(calls[0].body.query, /mutation/);
      assert.equal(result.total, 1);
      assert.equal(result.hasMore, true);
      assert.equal(result.products[0].legacyId, "42");
      assert.equal(
        result.products[0].adminUrl,
        "https://admin.shopify.com/store/moderncre8ve/products/42",
      );
      assert.equal(result.products[0].priceRange.max.amount, "200.0");
    },
  );
});

test("getProductDetail accepts a legacy id, a GID or a handle", async () => {
  const detail = {
    ...node,
    createdAt: "2026-01-01T00:00:00Z",
    variants: { nodes: [{ id: "v1", sku: "WD-1" }], pageInfo: {} },
  };
  await withFetch(
    { product: detail, productByIdentifier: detail },
    async (calls) => {
      await getProductDetail(config, { productId: "42" });
      await getProductDetail(config, { productId: "gid://shopify/Product/42" });
      const byHandle = await getProductDetail(config, {
        handle: "walnut-desk",
      });
      assert.deepEqual(calls[0].body.variables, {
        id: "gid://shopify/Product/42",
      });
      assert.deepEqual(calls[1].body.variables, calls[0].body.variables);
      assert.deepEqual(calls[2].body.variables, { handle: "walnut-desk" });
      assert.equal(byHandle.variants[0].sku, "WD-1");
      assert.equal(byHandle.image, null);
      assert.equal(byHandle.variantsTruncated, false);
    },
  );
});

test("getProductDetail rejects missing input and unknown products", async () => {
  await assert.rejects(getProductDetail(config, {}), /required/);
  await assert.rejects(
    getProductDetail(config, { productId: "abc" }),
    /Invalid product id/,
  );
  // No digits are picked out of a malformed id, and another resource's GID
  // is refused before any request is made.
  await withFetch({ product: node }, async (calls) => {
    for (const productId of [
      "abc-12",
      "gid://shopify/Order/42",
      "gid://shopify/Product/42/extra",
    ]) {
      await assert.rejects(
        getProductDetail(config, { productId }),
        /Invalid product id/,
      );
    }
    assert.equal(calls.length, 0);
  });
  await withFetch({ product: null }, async () => {
    await assert.rejects(
      getProductDetail(config, { productId: "7" }),
      /not found/,
    );
  });
});
