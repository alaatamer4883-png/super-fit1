// Vercel Serverless Function: Backend-Only Authenticated Firestore Admin Proxy
import crypto from "node:crypto";
import { getAuthenticatedAdmin } from "./auth.js";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "tast-b91f3";
let cachedToken = { token: "", exp: 0 };

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

async function getServiceAccessToken() {
  if (cachedToken.token && Date.now() < cachedToken.exp - 60000) {
    return cachedToken.token;
  }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })).toString("base64url");
  const unsigned = `${header}.${claim}`;
  const sig = crypto.createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const jwt = `${unsigned}.${sig}`;

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`,
  });
  if (!r.ok) throw new Error("SA_TOKEN_ERROR");
  const d = await r.json();
  cachedToken = { token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return cachedToken.token;
}

function fromFsValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return Date.parse(v.timestampValue) || 0;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ("mapValue" in v) {
    const o = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) o[k] = fromFsValue(val);
    return o;
  }
  return null;
}

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === "object") {
    const fields = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== undefined) fields[k] = toFsValue(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function docToObj(doc) {
  const id = (doc.name || "").split("/").pop();
  const out = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) out[k] = fromFsValue(v);
  return out;
}

const ALLOWED_COLLECTIONS = new Set(["orders", "customers", "newsletter", "products", "offers", "sections", "coupons", "settings", "returns_audit"]);

export default async function handler(req, res) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) return json(res, 401, { error: "UNAUTHORIZED" });

  if (req.method !== "POST") return json(res, 405, { error: "METHOD_NOT_ALLOWED" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { op, col, id, data } = body;

  if (!ALLOWED_COLLECTIONS.has(col)) return json(res, 400, { error: "INVALID_COLLECTION" });

  const token = await getServiceAccessToken().catch(() => null);
  if (!token) return json(res, 503, { error: "SERVICE_ACCOUNT_NOT_CONFIGURED" });

  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  if (op === "list") {
    const r = await fetch(`${base}/${col}?pageSize=500`, { headers });
    if (!r.ok) return json(res, r.status, { error: "FIRESTORE_LIST_FAILED" });
    const d = await r.json();
    return json(res, 200, { ok: true, items: (d.documents || []).map(docToObj) });
  }

  if (op === "set" && id && data) {
    const fields = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    const r = await fetch(`${base}/${col}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ fields }),
    });
    if (!r.ok) return json(res, r.status, { error: "FIRESTORE_WRITE_FAILED" });
    return json(res, 200, { ok: true });
  }

  if (op === "delete" && id) {
    if (col === "returns_audit") return json(res, 403, { error: "AUDIT_IMMUTABLE" });
    const r = await fetch(`${base}/${col}/${encodeURIComponent(id)}`, { method: "DELETE", headers });
    if (!r.ok) return json(res, r.status, { error: "FIRESTORE_DELETE_FAILED" });
    return json(res, 200, { ok: true });
  }

  return json(res, 400, { error: "INVALID_OP" });
}
