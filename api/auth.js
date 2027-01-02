// Vercel Serverless Function: Secure Owner Authentication, Scrypt Password Hashing & HttpOnly Session Cookies
import crypto from "node:crypto";

const COOKIE_NAME = "sf_admin_session";
const SESSION_TTL_SEC = 8 * 60 * 60; // 8 hours
const attempts = new Map();

function getSecret() {
  return process.env.ADMIN_SESSION_SECRET || "";
}

function json(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

function parseCookies(req) {
  const raw = req.headers?.cookie || "";
  const out = {};
  raw.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function verifyScryptHash(password, stored) {
  // Format: scrypt:<saltHex>:<hashHex>
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function signSession(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token, secret) {
  if (!token || !secret || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getAuthenticatedAdmin(req) {
  const secret = getSecret();
  if (!secret) return null;
  const cookies = parseCookies(req);
  const payload = verifySessionToken(cookies[COOKIE_NAME], secret);
  if (!payload || payload.role !== "owner") return null;
  return payload;
}

function makeCookie(value, maxAgeSec, req) {
  const isHttps = req.headers?.["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function isRateLimited(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > rec.resetAt) {
    attempts.set(ip, { count: 0, resetAt: now + 15 * 60 * 1000 });
    return false;
  }
  return rec.count >= 10;
}

function recordFailure(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  rec.count += 1;
  attempts.set(ip, rec);
}

export default async function handler(req, res) {
  const secret = getSecret();
  const envUser = (process.env.ADMIN_USERNAME || "").trim();
  const envHash = (process.env.ADMIN_PASSWORD_HASH || "").trim();

  if (req.method === "GET") {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) return json(res, 401, { authenticated: false, error: "UNAUTHORIZED" });
    return json(res, 200, {
      authenticated: true,
      user: { username: admin.username, role: admin.role },
    });
  }

  if (req.method !== "POST") return json(res, 405, { error: "METHOD_NOT_ALLOWED" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { action, username, password } = body;

  if (action === "logout") {
    return json(res, 200, { ok: true }, { "Set-Cookie": makeCookie("", 0, req) });
  }

  if (action === "session") {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) return json(res, 401, { authenticated: false, error: "UNAUTHORIZED" });
    return json(res, 200, { authenticated: true, user: { username: admin.username, role: admin.role } });
  }

  if (action === "login") {
    if (!secret || !envUser || !envHash) {
      return json(res, 503, { error: "AUTH_NOT_CONFIGURED" });
    }
    const ip = req.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
    if (isRateLimited(ip)) {
      return json(res, 429, { error: "TOO_MANY_ATTEMPTS" });
    }
    const u = String(username || "").trim();
    const p = String(password || "");
    const uOk = u.length === envUser.length && crypto.timingSafeEqual(Buffer.from(u), Buffer.from(envUser));
    const pOk = verifyScryptHash(p, envHash);
    if (!uOk || !pOk) {
      recordFailure(ip);
      return json(res, 401, { error: "INVALID_CREDENTIALS" });
    }
    attempts.delete(ip);
    const exp = Date.now() + SESSION_TTL_SEC * 1000;
    const token = signSession({ username: envUser, role: "owner", exp }, secret);
    return json(
      res,
      200,
      { ok: true, user: { username: envUser, role: "owner" } },
      { "Set-Cookie": makeCookie(token, SESSION_TTL_SEC, req) }
    );
  }

  return json(res, 400, { error: "UNKNOWN_ACTION" });
}
