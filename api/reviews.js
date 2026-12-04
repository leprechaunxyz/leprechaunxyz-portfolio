import { verifyMessage } from "ethers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const COOKIE = "ppc_session";
const COOKIE_AGE = 60 * 60 * 24 * 7;
const workerUrl = () => String(process.env.PPC_DATA_WORKER_URL || "").replace(/\/$/, "");
const secret = () => process.env.PPC_DATA_WORKER_SECRET || "";
const authSecret = () => process.env.PPC_AUTH_SECRET || "";

function send(res, status, data, extra = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
  res.end(JSON.stringify(data));
}
function cookieValue(req) {
  const raw = req.headers.cookie || "";
  const match = raw.split(";").map(x => x.trim()).find(x => x.startsWith(COOKIE + "="));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : "";
}
function sign(value) {
  return createHmac("sha256", authSecret()).update(value).digest("base64url");
}
function issueSession(address) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: address.toLowerCase(), iat: now, exp: now + COOKIE_AGE })).toString("base64url");
  const body = "v1." + payload;
  return body + "." + sign(body);
}
function readSession(req) {
  if (!authSecret()) return null;
  const token = cookieValue(req);
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const body = parts.slice(0, 2).join(".");
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!/^0x[0-9a-f]{40}$/.test(payload.sub) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
async function worker(path, method, body) {
  const response = await fetch(workerUrl() + path, {
    method, headers: { "Content-Type": "application/json", "X-PPC-Service": secret() },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.detail || result.error || "Cloud storage request failed");
  return result;
}
function hostOf(req) {
  const host = String(req.headers.host || "").split(":")[0].toLowerCase();
  if (!host || !/^(localhost|([a-z0-9-]+\.)*vercel\.app|ppc-portfolio-clarity\.vercel\.app)$/.test(host)) throw new Error("Unrecognized PPC sign-in domain");
  return host;
}
function messageFor(address, host, nonce, issuedAt, expiresAt) {
  return [
    "PPC Portfolio Clarity sign-in",
    "",
    "Address: " + address,
    "Domain: " + host,
    "Chain ID: 8453",
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "",
    "Sign-in authentication only. No transaction, token approval or transfer is authorized."
  ].join("\n");
}
export default async function handler(req, res) {
  if (!workerUrl() || !secret() || !authSecret()) return send(res, 503, { error: "Secure account storage is not configured" });
  const action = String(req.query?.action || "");
  try {
    if (req.method === "POST" && action === "challenge") {
      const address = String(req.body?.address || "").toLowerCase();
      if (!/^0x[0-9a-f]{40}$/.test(address)) return send(res, 400, { error: "A valid connected account is required" });
      const host = hostOf(req), nonce = randomBytes(16).toString("hex");
      const issuedAt = new Date().toISOString(), expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      await worker("/challenge", "POST", { address, nonce, expiresAt: Date.parse(expiresAt) });
      return send(res, 200, { message: messageFor(address, host, nonce, issuedAt, expiresAt), nonce, issuedAt, expiresAt });
    }
    if (req.method === "POST" && action === "verify") {
      const address = String(req.body?.address || "").toLowerCase();
      const nonce = String(req.body?.nonce || "");
      const signature = String(req.body?.signature || "");
      const issuedAt = String(req.body?.issuedAt || ""), expiresAt = String(req.body?.expiresAt || "");
      if (!/^0x[0-9a-f]{40}$/.test(address) || !/^[a-f0-9]{32}$/.test(nonce) || !/^0x[0-9a-f]{130}$/i.test(signature)) return send(res, 400, { error: "Invalid sign-in payload" });
      const expiry = Date.parse(expiresAt), issued = Date.parse(issuedAt);
      if (!Number.isFinite(expiry) || !Number.isFinite(issued) || expiry <= Date.now() || expiry - issued > 5 * 60 * 1000 || issued > Date.now() + 30000) return send(res, 401, { error: "Sign-in challenge expired. Try again." });
      const message = messageFor(address, hostOf(req), nonce, issuedAt, expiresAt);
      let recovered;
      try { recovered = verifyMessage(message, signature).toLowerCase(); } catch { return send(res, 401, { error: "Signature could not be verified" }); }
      if (recovered !== address) return send(res, 401, { error: "The signature does not match the connected account" });
      const consumed = await worker("/challenge/consume", "POST", { address, nonce });
      if (!consumed.valid) return send(res, 401, { error: "Sign-in challenge was already used or expired" });
      const token = issueSession(address);
      return send(res, 200, { authenticated: true, address }, {
        "Set-Cookie": COOKIE + "=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + COOKIE_AGE
      });
    }
    if (req.method === "GET" && action === "session") {
      const session = readSession(req);
      return send(res, 200, { authenticated: !!session, address: session?.sub || null });
    }
    const session = readSession(req);
    if (!session) return send(res, 401, { error: "Sign in to access your saved PPC data" });
    if (action === "alerts" && req.method === "GET") {
      const [subscriptions, events] = await Promise.all([
        worker("/alerts?address=" + encodeURIComponent(session.sub), "GET"),
        worker("/alert-events?address=" + encodeURIComponent(session.sub), "GET")
      ]);
      return send(res, 200, { ...subscriptions, ...events });
    }
    if (action === "alerts" && req.method === "POST") {
      const result = await worker("/alerts", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "alerts" && req.method === "DELETE") {
      const result = await worker("/alerts", "DELETE", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "push-public-key" && req.method === "GET") {
      const result = await worker("/push-public-key", "GET");
      return send(res, 200, result);
    }
    if (action === "push-subscription" && req.method === "POST") {
      const result = await worker("/push-subscriptions", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "push-subscription" && req.method === "DELETE") {
      const result = await worker("/push-subscriptions", "DELETE", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "monitoring-status" && req.method === "GET") {
      const result = await worker("/monitoring-status?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }

    if (action === "email-preferences" && req.method === "GET") {
      const result = await worker("/email-preferences?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }
    if (action === "email-preferences" && req.method === "POST") {
      const result = await worker("/email-preferences", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "email-delivery-status" && req.method === "GET") {
      const result = await worker("/email-delivery-status?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }
    if (action === "notification-preferences" && req.method === "GET") {
      const result = await worker("/notification-preferences?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }
    if (action === "notification-preferences" && req.method === "POST") {
      const result = await worker("/notification-preferences", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "alert-events-read" && req.method === "POST") {
      const result = await worker("/alert-events/read", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "alert-event" && req.method === "POST") {
      const result = await worker("/alert-events", "POST", { ...(req.body || {}), address: session.sub });
      return send(res, 200, result);
    }
    if (action === "watchlist" && req.method === "GET") {
      const result = await worker("/watchlist?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }
    if (action === "watchlist" && req.method === "POST") {
      const data = req.body || {};
      const result = await worker("/watchlist", "POST", { ...data, address: session.sub });
      return send(res, 200, result);
    }
    if (action === "watchlist" && req.method === "DELETE") {
      const data = req.body || {};
      const result = await worker("/watchlist", "DELETE", { ...data, address: session.sub });
      return send(res, 200, result);
    }
    if (req.method === "GET") {
      const result = await worker("/reviews?address=" + encodeURIComponent(session.sub), "GET");
      return send(res, 200, result);
    }
    if (req.method === "POST") {
      const data = req.body || {};
      const result = await worker("/reviews", "POST", { ...data, address: session.sub });
      return send(res, 200, result);
    }
    return send(res, 405, { error: "Method not allowed" }, { Allow: "GET, POST, DELETE" });
  } catch (error) {
    return send(res, 500, { error: error?.message || "Account service failed" });
  }
}