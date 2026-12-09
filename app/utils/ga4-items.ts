/**
 * GA4 ecommerce `items` built from Shopify analytics payloads.
 * Defensive: payload shapes vary per event, so every field is optional.
 */
export interface Ga4Item {
  item_id?: string;
  item_name?: string;
  item_variant?: string;
  item_brand?: string;
  item_category?: string;
  price?: number;
  quantity: number;
  index: number;
}

function toNumber(value: unknown): number | undefined {
  if (value == null || value === "") {
    return undefined;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** Product-view payload products (`{ id, title, price, vendor, … }`). */
export function toGa4Items(products?: any[]): Ga4Item[] {
  if (!products?.length) {
    return [];
  }
  return products.map((p, index) => ({
    item_id: p.productGid ?? p.id ?? p.variantId,
    item_name: p.title ?? p.name,
    item_variant: p.variantTitle,
    item_brand: p.vendor,
    item_category: p.productType,
    price: toNumber(p.price),
    quantity: toNumber(p.quantity) ?? 1,
    index,
  }));
}

/**
 * One cart line (`{ quantity, cost, merchandise: { price, product } }`) as a
 * GA4 item. Cart lines carry the price on the merchandise, not at the top
 * level, so `toGa4Items` reads them as price-less.
 */
export function cartLineToGa4Item(
  line: any,
  index = 0,
  quantity?: number,
): Ga4Item {
  const merchandise = line?.merchandise ?? {};
  const product = merchandise.product ?? {};
  return {
    item_id: product.id ?? merchandise.id,
    item_name: product.title,
    item_variant: merchandise.title,
    item_brand: product.vendor,
    item_category: product.productType,
    price:
      toNumber(merchandise.price?.amount) ??
      toNumber(line?.cost?.amountPerQuantity?.amount),
    quantity: quantity ?? toNumber(line?.quantity) ?? 1,
    index,
  };
}

export function cartLinesToGa4Items(lines?: any[]): Ga4Item[] {
  return (lines ?? []).map((line, index) => cartLineToGa4Item(line, index));
}

/**
 * Items for add_to_cart / remove_from_cart: only the line that changed, with
 * the quantity that was added or removed rather than the line's new total.
 */
export function cartChangeToGa4Items(data: {
  prevLine?: any;
  currentLine?: any;
}): Ga4Item[] {
  const line = data?.currentLine ?? data?.prevLine;
  if (!line) {
    return [];
  }
  const before = toNumber(data?.prevLine?.quantity) ?? 0;
  const after = toNumber(data?.currentLine?.quantity) ?? 0;
  const delta = Math.abs(after - before);
  return [cartLineToGa4Item(line, 0, delta || toNumber(line.quantity) || 1)];
}

export function itemsValue(items: Ga4Item[]): number {
  return items.reduce((sum, i) => sum + (i.price ?? 0) * (i.quantity ?? 1), 0);
}
