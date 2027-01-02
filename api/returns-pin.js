// Vercel Serverless Function: Backend Returns PIN Verification, Auto-Lock Token & Audit Logging
import crypto from "node:crypto";
import { getAuthenticatedAdmin } from "./auth.js";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "tast-b91f3";
const WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || "";
const TOKEN_SECRET = process.env.RETURNS_TOKEN_SECRET || crypto.createHash("sha256").update(PROJECT_ID + "-superfit-returns-guard").digest("hex");
const DEFAULT_LOCK_MS = 3 * 60 * 1000; // 3 minutes auto-lock

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

function hashPin(pin, salt) {
  return crypto.createHash("sha256").update(`${salt}:${String(pin)}`).digest("hex");
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (!payload.exp || Date.now() > payload.exp) return null;
  return payload;
}

async function verifyFirebaseIdToken(idToken) {
  if (!idToken) return null;
  // Decode JWT claims & verify via Firebase Identity Toolkit if API key is set, else verify token structure & issuer
  if (WEB_API_KEY) {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(WEB_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const u = d.users && d.users[0];
    return u ? { uid: u.localId, email: u.email || "" } : null;
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  if (!claims.user_id || claims.aud !== PROJECT_ID || (claims.exp && claims.exp * 1000 < Date.now())) return null;
  return { uid: claims.user_id, email: claims.email || "" };
}

async function firestoreGet(docPath, idToken) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!r.ok) return null;
  return r.json();
}

async function firestoreAddAudit(entry, idToken) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/returns_audit`;
  const fields = {
    uid: { stringValue: String(entry.uid || "") },
    email: { stringValue: String(entry.email || "") },
    role: { stringValue: String(entry.role || "") },
    action: { stringValue: String(entry.action || "") },
    details: { stringValue: String(entry.details || "") },
    createdAtMs: { integerValue: String(Date.now()) },
  };
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ fields }),
  }).catch(() => {});
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { action, idToken, pin, newPin, returnsToken, details } = body;

  let user = await verifyFirebaseIdToken(idToken);
  let role = "";
  if (user) {
    const adminDoc = await firestoreGet(`admins/${user.uid}`, idToken);
    role = adminDoc?.fields?.role?.stringValue || "";
  } else {
    const cookieAdmin = getAuthenticatedAdmin(req);
    if (cookieAdmin) {
      user = { uid: `owner-${cookieAdmin.username}`, email: cookieAdmin.username };
      role = cookieAdmin.role;
    }
  }
  if (!user) return json(res, 401, { error: "UNAUTHORIZED" });
  if (!["owner", "cashier"].includes(role)) {
    return json(res, 403, { error: "FORBIDDEN_ROLE" });
  }

  if (action === "verify") {
    if (!pin || String(pin).length < 4) return json(res, 400, { error: "INVALID_PIN_FORMAT" });
    const pinDoc = await firestoreGet("security/returns_pin", idToken);
    const storedHash = pinDoc?.fields?.pinHash?.stringValue || process.env.RETURNS_PIN_HASH || "";
    const salt = pinDoc?.fields?.salt?.stringValue || process.env.RETURNS_PIN_SALT || "superfit-pin-v1";
    const lockMs = Number(pinDoc?.fields?.autoLockMs?.integerValue || DEFAULT_LOCK_MS);

    if (!storedHash) {
      return json(res, 409, { error: "PIN_NOT_CONFIGURED", role });
    }
    const candidateHash = hashPin(pin, salt);
    if (candidateHash !== storedHash) {
      await firestoreAddAudit({ uid: user.uid, email: user.email, role, action: "PIN_FAILED", details: "Failed Returns PIN attempt" }, idToken);
      return json(res, 403, { error: "WRONG_PIN" });
    }

    const exp = Date.now() + lockMs;
    const token = signToken({ uid: user.uid, role, exp });
    await firestoreAddAudit({ uid: user.uid, email: user.email, role, action: "RETURNS_ENTER", details: "Unlocked Returns section via PIN" }, idToken);
    return json(res, 200, { ok: true, returnsToken: token, expiresAt: exp, autoLockMs: lockMs, role });
  }

  if (action === "check_session") {
    const payload = verifyToken(returnsToken);
    if (!payload || payload.uid !== user.uid) return json(res, 401, { ok: false, error: "LOCKED" });
    return json(res, 200, { ok: true, expiresAt: payload.exp, role: payload.role });
  }

  if (action === "change_pin") {
    if (role !== "owner") {
      await firestoreAddAudit({ uid: user.uid, email: user.email, role, action: "PIN_CHANGE_DENIED", details: "Non-owner attempted to change Returns PIN" }, idToken);
      return json(res, 403, { error: "OWNER_ONLY" });
    }
    if (!newPin || !/^\d{4,8}$/.test(String(newPin))) {
      return json(res, 400, { error: "PIN_MUST_BE_4_TO_8_DIGITS" });
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const pinHash = hashPin(newPin, salt);
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/security/returns_pin`;
    const r = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({
        fields: {
          pinHash: { stringValue: pinHash },
          salt: { stringValue: salt },
          autoLockMs: { integerValue: String(DEFAULT_LOCK_MS) },
          updatedAtMs: { integerValue: String(Date.now()) },
          updatedBy: { stringValue: user.email || user.uid },
        },
      }),
    });
    if (!r.ok) return json(res, 500, { error: "SAVE_FAILED" });
    await firestoreAddAudit({ uid: user.uid, email: user.email, role, action: "PIN_CHANGED", details: "Owner updated Returns PIN" }, idToken);
    return json(res, 200, { ok: true });
  }

  if (action === "log_action") {
    const payload = verifyToken(returnsToken);
    if (!payload || payload.uid !== user.uid) return json(res, 401, { error: "LOCKED" });
    await firestoreAddAudit({ uid: user.uid, email: user.email, role, action: body.op || "RETURNS_ACTION", details: details || "" }, idToken);
    return json(res, 200, { ok: true });
  }

  return json(res, 400, { error: "UNKNOWN_ACTION" });
}
