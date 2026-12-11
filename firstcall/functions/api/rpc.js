const ONYX_RPC = "https://rpc.onyx.testnets.gno.land:443";

export async function onRequestPost({ request }) {
  try {
    const body = await request.json();
    const method = body?.method;
    const params = body?.params && typeof body.params === "object" ? body.params : {};

    if (!["status", "abci_query", "tx"].includes(method)) {
      return json({ error: { message: "Only read-only Onyx queries are allowed." } }, 403);
    }

    if (method === "abci_query") {
      const path = String(params.path || "").replaceAll('"', "");
      const balancePath = /^bank\/balances\/g1[a-z0-9]{38,60}$/.test(path);
      if (path !== "vm/qeval" && !balancePath) {
        return json({ error: { message: "Query path is not allowed." } }, 403);
      }
    }

    if (JSON.stringify(body).length > 10000) {
      return json({ error: { message: "Request is too large." } }, 413);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const upstream = await fetch(ONYX_RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: "firstcall", method, params }),
        signal: controller.signal
      });
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        }
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return json({ error: { message: error?.name === "AbortError" ? "Onyx RPC timed out." : "Onyx RPC is unavailable." } }, 502);
  }
}

function json(value, status) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
