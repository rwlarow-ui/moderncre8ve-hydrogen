#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getOpsAdminToken } from "../app/utils/ops-admin-token.server.js";
import {
  getCustomerDetail,
  getOrderDetail,
  listCurrentOrders,
  normalizeTagList,
  setOpsNote,
  updateOwnerTags,
} from "../app/utils/ops-dashboard.server.js";
import { loadRolloutStatus } from "../app/utils/ops-live.server.js";
import {
  getProductDetail,
  listProducts,
} from "../app/utils/ops-products.server.js";
import {
  findProductionPoForOrder,
  getProductionPo,
  listProductionPosByState,
} from "../app/utils/production-po.server.js";

const serverInfo = {
  name: "moderncre8ve-ops-dashboard",
  version: "1.1.0",
};

loadDotEnv();

// The Ops database settings let this server use (and refresh) the stored
// expiring ops token, exactly as Oxygen does (ADR-0011). Without them it
// uses the static OPS_ADMIN_API_TOKEN, then SHOPIFY_ADMIN_API_TOKEN.
const config = Object.fromEntries(
  [
    "PUBLIC_STORE_DOMAIN",
    "OPS_ADMIN_API_TOKEN",
    "SHOPIFY_ADMIN_API_TOKEN",
    "OPS_SUPABASE_URL",
    "OPS_SUPABASE_SECRET_KEY",
    "OPS_CONNECTION_ENCRYPTION_KEY",
    "OPS_SHOPIFY_CLIENT_ID",
    "OPS_SHOPIFY_CLIENT_SECRET",
  ].map((key) => [key, process.env[key]]),
);

let negotiatedProtocolVersion = "2024-11-05";
let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, Buffer.from(chunk)]);
  consumeMessages();
});

process.stdin.on("end", () => {
  process.exit(0);
});

function loadDotEnv() {
  const envPath = fileURLToPath(new URL("../.env", import.meta.url));

  try {
    const raw = readFileSync(envPath, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }

      const index = trimmed.indexOf("=");
      if (index === -1) {
        continue;
      }

      const key = trimmed.slice(0, index).trim();
      let value = trimmed.slice(index + 1).trim();

      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {}
}

function consumeMessages() {
  while (true) {
    const newlineIndex = buffer.indexOf("\n");
    if (newlineIndex === -1) {
      return;
    }

    const line = buffer.slice(0, newlineIndex).toString("utf8").trim();
    buffer = buffer.slice(newlineIndex + 1);

    if (!line) {
      continue;
    }

    handleMessage(line).catch((error) => {
      const message = error instanceof Error ? error.message : "Unknown error";
      writeError(null, -32603, message);
    });
  }
}

async function handleMessage(payload) {
  const message = JSON.parse(payload);

  if (!message.method) {
    return;
  }

  if (message.method === "notifications/initialized") {
    return;
  }

  if (message.method === "initialize") {
    negotiatedProtocolVersion =
      message.params?.protocolVersion || negotiatedProtocolVersion;
    writeResponse(message.id, {
      protocolVersion: negotiatedProtocolVersion,
      capabilities: {
        tools: {},
      },
      serverInfo,
    });
    return;
  }

  if (message.method === "tools/list") {
    writeResponse(message.id, {
      tools: [
        {
          name: "list_current_orders",
          description:
            "List current Shopify orders filtered by search, fulfillment status, financial status, tag, or limit.",
          inputSchema: {
            type: "object",
            properties: {
              search: { type: "string" },
              fulfillmentStatus: { type: "string" },
              financialStatus: { type: "string" },
              tag: { type: "string" },
              limit: { type: "number" },
            },
          },
        },
        {
          name: "get_order_detail",
          description:
            "Fetch the full ops dashboard detail for a specific order by legacy ID or Shopify GID.",
          inputSchema: {
            type: "object",
            properties: {
              orderId: { type: "string" },
            },
            required: ["orderId"],
          },
        },
        {
          name: "get_customer_detail",
          description:
            "Fetch customer detail and recent order history by legacy ID or Shopify GID.",
          inputSchema: {
            type: "object",
            properties: {
              customerId: { type: "string" },
            },
            required: ["customerId"],
          },
        },
        {
          name: "update_owner_tags",
          description:
            "Add or remove Shopify tags on an order or customer without changing native order statuses.",
          inputSchema: {
            type: "object",
            properties: {
              ownerType: { type: "string", enum: ["order", "customer"] },
              ownerId: { type: "string" },
              addTags: {
                oneOf: [
                  { type: "array", items: { type: "string" } },
                  { type: "string" },
                ],
              },
              removeTags: {
                oneOf: [
                  { type: "array", items: { type: "string" } },
                  { type: "string" },
                ],
              },
            },
            required: ["ownerType", "ownerId"],
          },
        },
        {
          name: "set_ops_note",
          description:
            "Create, update, or clear the internal ops note metafield on an order or customer.",
          inputSchema: {
            type: "object",
            properties: {
              ownerType: { type: "string", enum: ["order", "customer"] },
              ownerId: { type: "string" },
              note: { type: "string" },
            },
            required: ["ownerType", "ownerId", "note"],
          },
        },
        {
          name: "list_products",
          description:
            "Read-only. List Shopify products, newest update first, filtered by search text (Shopify search syntax), status (ACTIVE, DRAFT, ARCHIVED, UNLISTED), or limit (default 25, max 100).",
          inputSchema: {
            type: "object",
            properties: {
              search: { type: "string" },
              status: {
                type: "string",
                enum: ["ACTIVE", "DRAFT", "ARCHIVED", "UNLISTED"],
              },
              limit: { type: "number" },
            },
          },
        },
        {
          name: "get_product_detail",
          description:
            "Read-only. Fetch one product with its variants, prices, SKUs and inventory by legacy ID, Shopify GID, or handle.",
          inputSchema: {
            type: "object",
            properties: {
              productId: { type: "string" },
              handle: { type: "string" },
            },
          },
        },
        {
          name: "get_catalog_rollout_status",
          description:
            "Read-only. Current Shopify status of every product in the 64-product catalog rollout scope, compared with the register in docs/catalog-rollout-2026-11 (flags held products that are Active).",
          inputSchema: { type: "object", properties: {} },
        },
        {
          name: "list_production_pos",
          description:
            "Read-only. List production purchase orders (production_po metaobjects), newest update first, optionally filtered by state, with a limit (default 100, max 250). The limit applies after the state filter; truncated is true when the 250-PO scan was full, so older matches may exist.",
          inputSchema: {
            type: "object",
            properties: {
              state: { type: "string" },
              limit: { type: "number" },
            },
          },
        },
        {
          name: "get_production_po",
          description:
            "Read-only. Fetch one production purchase order by its PO id (metaobject legacy ID or GID), or the PO for an order by orderId. Both answer { po }: po is null for an order with no PO, and an unknown poId is an error.",
          inputSchema: {
            type: "object",
            properties: {
              poId: { type: "string" },
              orderId: { type: "string" },
            },
          },
        },
      ],
    });
    return;
  }

  if (message.method === "tools/call") {
    const { name, arguments: args = {} } = message.params || {};
    let result;
    try {
      result = await callTool(name, args);
    } catch (error) {
      // Answer on this request's id as a tool error. Left to the outer
      // handler it would go out with id null and the caller would wait
      // forever for a reply.
      writeResponse(message.id, {
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : "Unknown error",
          },
        ],
        isError: true,
      });
      return;
    }
    writeResponse(message.id, {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
      structuredContent: result,
    });
    return;
  }

  writeError(message.id, -32601, `Method not found: ${message.method}`);
}

async function callTool(name, args) {
  switch (name) {
    case "list_current_orders":
      return await listCurrentOrders(config, args);
    case "get_order_detail":
      assertRequired(args.orderId, "orderId");
      return await getOrderDetail(config, args.orderId);
    case "get_customer_detail":
      assertRequired(args.customerId, "customerId");
      return await getCustomerDetail(config, args.customerId);
    case "update_owner_tags":
      assertOwner(args);
      return await updateOwnerTags(config, {
        ownerType: args.ownerType,
        ownerId: args.ownerId,
        addTags: normalizeTagList(args.addTags),
        removeTags: normalizeTagList(args.removeTags),
      });
    case "set_ops_note":
      assertOwner(args);
      return await setOpsNote(config, {
        ownerType: args.ownerType,
        ownerId: args.ownerId,
        note: String(args.note || ""),
      });
    case "list_products":
      return await listProducts(config, args);
    case "get_product_detail":
      return await getProductDetail(config, args);
    case "get_catalog_rollout_status":
      return await loadRolloutStatus(config);
    case "list_production_pos": {
      const result = await listProductionPosByState(await poConfig(), {
        state: args.state,
        limit: args.limit,
      });
      return { ...result, total: result.pos.length };
    }
    case "get_production_po":
      // Both lookups answer { po }, so a caller reads one shape.
      if (args.poId) {
        return { po: await getProductionPo(await poConfig(), args.poId) };
      }
      assertRequired(args.orderId, "poId or orderId");
      return {
        po: await findProductionPoForOrder(await poConfig(), args.orderId),
      };
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// The PO module puts SHOPIFY_ADMIN_API_TOKEN first (see getPoAdminConfig).
// This server prefers the ops token everywhere, so hide the general token
// from PO reads whenever an ops token is available.
async function poConfig() {
  return (await getOpsAdminToken(config))
    ? { ...config, SHOPIFY_ADMIN_API_TOKEN: undefined }
    : config;
}

function assertRequired(value, field) {
  if (!value) {
    throw new Error(`${field} is required.`);
  }
}

function assertOwner(args) {
  assertRequired(args.ownerId, "ownerId");
  if (!["order", "customer"].includes(String(args.ownerType || ""))) {
    throw new Error("ownerType must be 'order' or 'customer'.");
  }
}

function writeResponse(id, result) {
  writeMessage({
    jsonrpc: "2.0",
    id,
    result,
  });
}

function writeError(id, code, message) {
  writeMessage({
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
    },
  });
}

function writeMessage(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}
