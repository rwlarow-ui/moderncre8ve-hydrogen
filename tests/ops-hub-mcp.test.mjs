import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(
  new URL("../scripts/ops-dashboard-mcp.mjs", import.meta.url),
);

/**
 * Runs the MCP server, sends the requests and resolves with the replies by
 * id. Every request here fails argument checks before any network call, so
 * no token or store is needed.
 */
function exchange(requests) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    const replies = new Map();
    let pending = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Only ${replies.size} of ${requests.length} replies.`));
    }, 10_000);
    child.stdout.on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const message = JSON.parse(line);
        replies.set(message.id, message);
      }
      if (replies.size === requests.length) {
        clearTimeout(timer);
        child.kill();
        resolve(replies);
      }
    });
    child.on("error", reject);
    for (const request of requests) {
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...request })}\n`);
    }
  });
}

const call = (id, name, args = {}) => ({
  id,
  method: "tools/call",
  params: { name, arguments: args },
});

test("a failing tool call answers on its own id as a tool error", async () => {
  const replies = await exchange([
    call(1, "get_product_detail"),
    call(2, "get_production_po"),
    call(3, "get_product_detail", { productId: "gid://shopify/Order/42" }),
    call(4, "no_such_tool"),
  ]);
  const expected = {
    1: /productId or handle is required/,
    2: /poId or orderId is required/,
    3: /Invalid product id/,
    4: /Unknown tool: no_such_tool/,
  };
  for (const [id, pattern] of Object.entries(expected)) {
    const reply = replies.get(Number(id));
    assert.ok(reply, `no reply for request ${id}`);
    assert.equal(reply.error, undefined);
    assert.equal(reply.result.isError, true);
    assert.match(reply.result.content[0].text, pattern);
  }
});

test("tools/list offers the read-only product and PO lookups", async () => {
  const replies = await exchange([{ id: 1, method: "tools/list" }]);
  const names = replies.get(1).result.tools.map((tool) => tool.name);
  for (const name of [
    "list_products",
    "get_product_detail",
    "get_catalog_rollout_status",
    "list_production_pos",
    "get_production_po",
  ]) {
    assert.ok(names.includes(name), name);
  }
});
