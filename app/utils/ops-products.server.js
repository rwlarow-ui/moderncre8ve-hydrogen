import { adminGraphql, buildAdminBaseUrl } from "./ops-dashboard.server.js";

/**
 * Read-only product lookups for the ops-dashboard MCP server. They need
 * `read_products`, which the ops app has carried since 2026-12-04
 * (./ops-app-scopes.js). Nothing here writes to the store.
 */

export const DEFAULT_PRODUCT_LIMIT = 25;
export const MAX_PRODUCT_LIMIT = 100;
export const PRODUCT_STATUSES = ["ACTIVE", "DRAFT", "ARCHIVED", "UNLISTED"];

const PRODUCT_ROW_FIELDS = `
  id
  legacyResourceId
  title
  handle
  status
  productType
  vendor
  tags
  totalInventory
  updatedAt
  onlineStoreUrl
  priceRangeV2 {
    minVariantPrice { amount currencyCode }
    maxVariantPrice { amount currencyCode }
  }
`;

export const LIST_PRODUCTS_QUERY = `query OpsProducts($first: Int!, $query: String) {
  products(first: $first, query: $query, sortKey: UPDATED_AT, reverse: true) {
    nodes { ${PRODUCT_ROW_FIELDS} }
    pageInfo { hasNextPage }
  }
}`;

const PRODUCT_DETAIL_FIELDS = `
  ${PRODUCT_ROW_FIELDS}
  createdAt
  publishedAt
  templateSuffix
  options { name values }
  featuredMedia { preview { image { url altText } } }
  variants(first: 50) {
    nodes {
      id
      title
      sku
      price
      compareAtPrice
      availableForSale
      inventoryQuantity
    }
    pageInfo { hasNextPage }
  }
`;

export const PRODUCT_BY_ID_QUERY = `query OpsProduct($id: ID!) {
  product(id: $id) { ${PRODUCT_DETAIL_FIELDS} }
}`;

export const PRODUCT_BY_HANDLE_QUERY = `query OpsProductByHandle($handle: String!) {
  productByIdentifier(identifier: { handle: $handle }) { ${PRODUCT_DETAIL_FIELDS} }
}`;

export function normalizeProductFilters(filters = {}) {
  const status = String(filters.status || "")
    .trim()
    .toUpperCase();
  if (status && !PRODUCT_STATUSES.includes(status)) {
    throw new Error(`status must be one of ${PRODUCT_STATUSES.join(", ")}.`);
  }
  const limit = Math.min(
    Math.max(Math.trunc(Number(filters.limit)) || DEFAULT_PRODUCT_LIMIT, 1),
    MAX_PRODUCT_LIMIT,
  );
  return { search: String(filters.search || "").trim(), status, limit };
}

/**
 * Shopify search syntax: the free-text search, narrowed by status. The search
 * is parenthesised when a status follows it, so the status applies to all of
 * `desk OR bench` and not only to its last term.
 */
export function buildProductSearchQuery({ search, status }) {
  const parts = [];
  if (search) {
    parts.push(status ? `(${search})` : search);
  }
  if (status) {
    parts.push(`status:${status.toLowerCase()}`);
  }
  return parts.join(" ") || null;
}

function mapProductRow(config, node) {
  const storeDomain = config.storeDomain || config.PUBLIC_STORE_DOMAIN;
  return {
    id: node.id,
    legacyId: node.legacyResourceId,
    title: node.title,
    handle: node.handle,
    status: node.status,
    productType: node.productType || "",
    vendor: node.vendor || "",
    tags: node.tags ?? [],
    totalInventory: node.totalInventory ?? null,
    priceRange: {
      min: node.priceRangeV2?.minVariantPrice ?? null,
      max: node.priceRangeV2?.maxVariantPrice ?? null,
    },
    updatedAt: node.updatedAt,
    onlineStoreUrl: node.onlineStoreUrl || null,
    adminUrl: `${buildAdminBaseUrl(storeDomain)}/products/${node.legacyResourceId}`,
  };
}

export async function listProducts(config, filters = {}) {
  const normalized = normalizeProductFilters(filters);
  const data = await adminGraphql(config, LIST_PRODUCTS_QUERY, {
    first: normalized.limit,
    query: buildProductSearchQuery(normalized),
  });
  const products = data.products.nodes.map((node) =>
    mapProductRow(config, node),
  );
  return {
    filters: normalized,
    products,
    total: products.length,
    hasMore: Boolean(data.products.pageInfo?.hasNextPage),
  };
}

/** One product by legacy id, Shopify GID or handle. */
export async function getProductDetail(config, { productId, handle } = {}) {
  let node = null;
  if (productId) {
    // Only an all-digit legacy id or a Product GID. Anything else is refused
    // rather than guessed at: "abc-12" is not product 12, and an Order GID
    // is a wrong id, not a missing product.
    const raw = String(productId).trim();
    const id = /^\d+$/.test(raw) ? `gid://shopify/Product/${raw}` : raw;
    if (!/^gid:\/\/shopify\/Product\/\d+$/.test(id)) {
      throw new Error(
        "Invalid product id: use the numeric id or a gid://shopify/Product/… id.",
      );
    }
    node = (await adminGraphql(config, PRODUCT_BY_ID_QUERY, { id })).product;
  } else if (handle) {
    node = (
      await adminGraphql(config, PRODUCT_BY_HANDLE_QUERY, {
        handle: String(handle).trim(),
      })
    ).productByIdentifier;
  } else {
    throw new Error("productId or handle is required.");
  }
  if (!node) {
    throw new Error("Product not found.");
  }
  return {
    ...mapProductRow(config, node),
    createdAt: node.createdAt,
    publishedAt: node.publishedAt || null,
    templateSuffix: node.templateSuffix || null,
    options: node.options ?? [],
    image: node.featuredMedia?.preview?.image
      ? {
          url: node.featuredMedia.preview.image.url,
          alt: node.featuredMedia.preview.image.altText || "",
        }
      : null,
    variants: node.variants.nodes,
    variantsTruncated: Boolean(node.variants.pageInfo?.hasNextPage),
  };
}
