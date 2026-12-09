import assert from "node:assert/strict";
import test from "node:test";
import {
  cartChangeToGa4Items,
  cartLinesToGa4Items,
  itemsValue,
  toGa4Items,
} from "../app/utils/ga4-items.ts";

const line = (quantity) => ({
  id: "gid://shopify/CartLine/1",
  quantity,
  cost: { amountPerQuantity: { amount: "5025.0", currencyCode: "USD" } },
  merchandise: {
    id: "gid://shopify/ProductVariant/9",
    title: '72" / Walnut',
    price: { amount: "5025.0", currencyCode: "USD" },
    product: {
      id: "gid://shopify/Product/8342152839467",
      title: "The Vista",
      vendor: "Moderncre8ve",
    },
  },
});

test("add_to_cart carries the line price and value", () => {
  // The Nov 26 review saw value 0 and no item price for this $5,025 line.
  const items = cartChangeToGa4Items({ currentLine: line(1) });
  assert.equal(items.length, 1);
  assert.equal(items[0].price, 5025);
  assert.equal(items[0].quantity, 1);
  assert.equal(items[0].item_id, "gid://shopify/Product/8342152839467");
  assert.equal(items[0].item_name, "The Vista");
  assert.equal(itemsValue(items), 5025);
});

test("adding to an existing line reports only the added quantity", () => {
  const items = cartChangeToGa4Items({
    prevLine: line(1),
    currentLine: line(3),
  });
  assert.equal(items[0].quantity, 2);
  assert.equal(itemsValue(items), 10050);
});

test("removing a line reports the removed quantity", () => {
  const items = cartChangeToGa4Items({ prevLine: line(2) });
  assert.equal(items[0].quantity, 2);
  assert.equal(itemsValue(items), 10050);
});

test("price falls back to the line's per-quantity cost", () => {
  const noPrice = line(1);
  noPrice.merchandise.price = undefined;
  assert.equal(cartChangeToGa4Items({ currentLine: noPrice })[0].price, 5025);
});

test("no changed line gives no items", () => {
  assert.deepEqual(cartChangeToGa4Items({}), []);
});

test("cart lines map to priced items", () => {
  const items = cartLinesToGa4Items([line(1), line(2)]);
  assert.equal(itemsValue(items), 15075);
  assert.equal(items[1].index, 1);
});

test("product-view payloads keep their top-level price", () => {
  const items = toGa4Items([{ id: "p1", title: "Wax", price: "24.97" }]);
  assert.equal(items[0].price, 24.97);
  assert.equal(items[0].quantity, 1);
});
