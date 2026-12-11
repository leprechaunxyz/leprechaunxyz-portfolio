const FAUCET_HEALTH = "https://faucet.onyx.testnets.gno.land/health";

export async function onRequestGet() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(FAUCET_HEALTH, {
      method: "GET",
      headers: { "accept": "application/json,text/plain,*/*" },
      signal: controller.signal
    });
    return json({
      ok: response.status === 200,
      status: response.status,
      endpoint: "Onyx faucet health endpoint",
      checkedAt: new Date().toISOString()
    }, 200);
  } catch (error) {
    return json({
      ok: false,
      status: null,
      endpoint: "Onyx faucet health endpoint",
      reason: error?.name === "AbortError" ? "timeout" : "unreachable",
      checkedAt: new Date().toISOString()
    }, 200);
  } finally {
    clearTimeout(timeout);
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
