const RPCS = {
  onyx: "https://rpc.onyx.testnets.gno.land:443",
  mainnet: "https://rpc.gno.land:443"
};

export async function onRequestPost({ request }) {
  try {
    const body = await request.json();
    const network = body?.network;
    const method = body?.method;
    const params = body?.params && typeof body.params === "object" ? body.params : {};
    const endpoint = RPCS[network];

    if (!endpoint) return json({ error: { message: "Unsupported network." } }, 400);
    if (!["tx", "abci_query", "status"].includes(method)) {
      return json({ error: { message: "Only read-only verification methods are allowed." } }, 403);
    }
    if (method === "abci_query") {
      const path = String(params.path || "").replaceAll('"', "");
      if (!["vm/qpkgmeta_json", "vm/qfile"].includes(path)) {
        return json({ error: { message: "ABCI query path is not allowed." } }, 403);
      }
    }
    if (JSON.stringify(body).length > 12000) {
      return json({ error: { message: "Request is too large." } }, 413);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: "proofline", method, params }),
        signal: controller.signal
      });
      const responseBody = await upstream.text();
      return new Response(responseBody, {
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
    return json({ error: { message: error?.name === "AbortError" ? "Gno RPC timed out." : "Gno RPC is unavailable." } }, 502);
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
