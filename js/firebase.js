// Firebase SDK v13.1.0 (App, Analytics, Auth, Firestore)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-analytics.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import {
  getFirestore,
  deleteDoc,
  doc,
  setDoc,
  getDoc,
  addDoc,
  collection,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDjPTdoEJcWd7Y4zGkkfQmace3TXVWgNHg",
  authDomain: "tast-b91f3.firebaseapp.com",
  projectId: "tast-b91f3",
  storageBucket: "tast-b91f3.firebasestorage.app",
  messagingSenderId: "129487182461",
  appId: "1:129487182461:web:8220dbc061305bf65a2f14",
  measurementId: "G-7X0N67D10R",
};

export const app = initializeApp(firebaseConfig);
let analytics = null;
try {
  analytics = getAnalytics(app);
} catch (e) {
  console.warn("Analytics skipped:", e.message);
}
export { analytics };
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function registerCustomer({ fullName, phone, city, address, email, password }) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const profile = {
    uid: cred.user.uid,
    fullName,
    phone,
    city,
    address,
    email,
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, "customers", cred.user.uid), profile);
  localStorage.setItem("superfit_customer", JSON.stringify({ ...profile, createdAt: Date.now() }));
  return profile;
}

export async function loginCustomer(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const snap = await getDoc(doc(db, "customers", cred.user.uid));
  const profile = snap.exists() ? snap.data() : { uid: cred.user.uid, email };
  localStorage.setItem("superfit_customer", JSON.stringify(profile));
  return profile;
}

export async function logoutCustomer() {
  await signOut(auth);
  localStorage.removeItem("superfit_customer");
}

export async function saveNewsletter(email) {
  await addDoc(collection(db, "newsletter"), {
    email,
    subscribedAt: serverTimestamp(),
  });
}

export async function saveOrder(items, extra = {}) {
  const user = auth.currentUser;
  const cached = JSON.parse(localStorage.getItem("superfit_customer") || "null");
  const orderNo = extra.id || ("SF-" + Date.now().toString(36).toUpperCase().slice(-6));
  const order = cleanObj({
    id: orderNo,
    uid: user ? user.uid : "guest",
    customerEmail: user ? user.email : (cached?.email || "guest"),
    items,
    status: "New",
    createdAtMs: Date.now(),
    ...extra,
    id: orderNo,
  });
  await setDoc(doc(db, "orders", orderNo), { ...order, createdAt: serverTimestamp() });
  return orderNo;
}
export async function syncCatalogSnapshot(products) {
  try {
    await setDoc(doc(db, "store_meta", "catalog_v1"), {
      count: products.length,
      items: products.slice(0, 30),
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (e) {
    console.warn("Catalog sync note:", e.message);
  }
}

export function watchAuth(cb) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      cb(null);
      return;
    }
    try {
      const snap = await getDoc(doc(db, "customers", user.uid));
      cb(snap.exists() ? snap.data() : { uid: user.uid, email: user.email });
    } catch {
      cb({ uid: user.uid, email: user.email });
    }
  });
}

// Expose bridge for classic app.js
window.SuperFitFirebase = {
  registerCustomer,
  loginCustomer,
  logoutCustomer,
  saveNewsletter,
  saveOrder,
  syncCatalogSnapshot,
  watchAuth,
};

import {
  getDocs,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

export async function fetchOrders() {
  try {
    const snap = await getDocs(collection(db, "orders"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn("fetchOrders:", e.message);
    return [];
  }
}

export async function updateOrderStatus(orderId, status) {
  await updateDoc(doc(db, "orders", orderId), { status, updatedAt: serverTimestamp() });
}

export async function fetchCustomers() {
  try {
    const snap = await getDocs(collection(db, "customers"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn("fetchCustomers:", e.message);
    return [];
  }
}

export async function fetchProducts() {
  try {
    const snap = await getDocs(collection(db, "products"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn("fetchProducts:", e.message);
    return [];
  }
}

export async function saveProduct(product) {
  if (product.id && !product.id.startsWith("local-")) {
    await setDoc(doc(db, "products", product.id), { ...product, updatedAt: serverTimestamp() }, { merge: true });
    return product.id;
  }
  const ref = await addDoc(collection(db, "products"), { ...product, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateProductPrice(productId, price) {
  await setDoc(doc(db, "products", productId), { price, updatedAt: serverTimestamp() }, { merge: true });
}


// ===================================================================
//  Admin / store management API
// ===================================================================
import { SITE_CONFIG } from "./config.js";

export function cleanObj(o) {
  return JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));
}
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const ms = (t) => (t && t.toMillis ? t.toMillis() : (typeof t === "number" ? t : (t?.seconds ? t.seconds * 1000 : 0)));

async function listAll(col) {
  const snap = await getDocs(collection(db, col));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

// ---- Owner / Staff RBAC Authentication (Firebase Auth + Firestore /admins/{uid}) ----
export async function verifyOwnerRole(user) {
  if (!user || !user.uid) return null;
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && (data.role === "owner" || data.role === "cashier")) {
      return {
        uid: user.uid,
        email: user.email || data.email || "",
        username: data.username || user.email || data.role,
        role: data.role,
      };
    }
    return null;
  } catch (e) {
    console.warn("Role check failed:", e.code || e.message);
    return null;
  }
}

export async function ownerLogin(username, password) {
  const u = String(username || "").trim();
  const p = String(password || "");
  if (!u || !p) throw new Error("MISSING_CREDENTIALS");
  const res = await fetch("./api/auth", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "login", username: u, password: p }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "INVALID_CREDENTIALS");
  }
  return data.user;
}

export async function adminLogout() {
  try { sessionStorage.clear(); } catch {}
  await fetch("./api/auth", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "logout" }),
  }).catch(() => {});
  await signOut(auth).catch(() => {});
}

export function watchOwnerSession(cb) {
  fetch("./api/auth", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      return data && data.authenticated && data.user ? data.user : null;
    })
    .then((user) => cb(user))
    .catch(() => cb(null));
  return () => {};
}

// ---- Settings ----
export async function fetchSettings() {
  let remote = null;
  try {
    const ref = doc(db, "settings", "store");
    const s = await getDoc(ref);
    if (s.exists()) {
      remote = s.data();
    } else {
      const seed = cleanObj({ ...SITE_CONFIG.DEFAULT_SETTINGS, updatedAt: Date.now() });
      await setDoc(ref, seed, { merge: true }).catch(() => {});
      remote = seed;
    }
  } catch {}
  return { ...SITE_CONFIG.DEFAULT_SETTINGS, ...lsGet("superfit_settings", {}), ...(remote || {}) };
}
export async function saveSettings(s) {
  lsSet("superfit_settings", s);
  const data = cleanObj({ ...s, updatedAt: Date.now() });
  try { await adminDbCall("set", "settings", "store", data); return; } catch {}
  try { await setDoc(doc(db, "settings", "store"), data, { merge: true }); } catch {}
}

// ---- Products ----
import { DEFAULT_CATALOG } from "./catalog.js";

export async function fetchCatalog() {
  let remote = null;
  try { remote = await listAll("products"); } catch (e) { console.warn("fetchCatalog remote:", e.message); }
  const local = lsGet("superfit_dash_products", []);
  if (remote && remote.length) {
    // Prefer Firestore live data so every device sees the latest images/prices immediately
    const map = new Map();
    remote.forEach((p) => map.set(p.id, p));
    local.forEach((p) => {
      if (!map.has(p.id) && p.localOnly) map.set(p.id, p);
    });
    const merged = [...map.values()];
    lsSet("superfit_dash_products", merged);
    return merged;
  }
  // Auto-seed default catalog into Firestore if products collection is empty
  if (Array.isArray(remote) && remote.length === 0 && DEFAULT_CATALOG.length) {
    try {
      await Promise.all(
        DEFAULT_CATALOG.map((p) => setDoc(doc(db, "products", p.id), cleanObj({ ...p, updatedAtMs: Date.now() }), { merge: true }))
      );
      lsSet("superfit_dash_products", DEFAULT_CATALOG);
      return DEFAULT_CATALOG;
    } catch {}
  }
  return local;
}
export function watchCatalog(cb) {
  try {
    return onSnapshot(collection(db, "products"), (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (list.length) {
        lsSet("superfit_dash_products", list);
        cb(list);
      }
    }, (e) => console.warn("watchCatalog:", e.message));
  } catch (e) {
    console.warn("watchCatalog init:", e.message);
    return () => {};
  }
}
export async function upsertProduct(p) {
  const clean = cleanObj({ ...p, updatedAtMs: Date.now() });
  delete clean.localOnly;
  let synced = false;
  let error = "";
  try {
    await adminDbCall("set", "products", clean.id, clean);
    synced = true;
  } catch {
    try {
      await setDoc(doc(db, "products", clean.id), clean);
      synced = true;
    } catch (e) {
      error = e?.code || e?.message || String(e);
      console.warn("Firestore product sync failed:", error);
    }
  }
  const local = lsGet("superfit_dash_products", []);
  const savedLocal = synced ? clean : { ...clean, localOnly: true };
  const i = local.findIndex((x) => x.id === clean.id);
  if (i >= 0) local[i] = savedLocal; else local.unshift(savedLocal);
  lsSet("superfit_dash_products", local);
  return { synced, error };
}
export async function removeProduct(id) {
  const local = lsGet("superfit_dash_products", []).filter((x) => x.id !== id);
  lsSet("superfit_dash_products", local);
  try { await deleteDoc(doc(db, "products", id)); } catch {}
}

// ---- Authenticated Backend Admin DB Proxy (/api/admin-db) ----
async function adminDbCall(op, col, id = "", data = null) {
  const res = await fetch("./api/admin-db", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, col, id, data }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `HTTP_${res.status}`);
  return out;
}

// ---- Orders ----
export async function fetchAllOrders() {
  try { const r = await adminDbCall("list", "orders"); return r.items || []; } catch (e) {
    if (String(e.message) === "UNAUTHORIZED") return [];
  }
  try { return await listAll("orders"); } catch { return []; }
}
export async function patchOrder(id, patch) {
  const data = cleanObj({ ...patch, updatedAtMs: Date.now() });
  try { await adminDbCall("set", "orders", id, data); return; } catch {}
  try { await setDoc(doc(db, "orders", id), data, { merge: true }); } catch {}
}
export async function removeOrder(id) {
  try { await adminDbCall("delete", "orders", id); return; } catch {}
  try { await deleteDoc(doc(db, "orders", id)); } catch {}
}

// ---- Customers / newsletter ----
export async function fetchAllCustomers() {
  try { const r = await adminDbCall("list", "customers"); return r.items || []; } catch (e) {
    if (String(e.message) === "UNAUTHORIZED") return [];
  }
  try { return await listAll("customers"); } catch { return []; }
}
export async function removeCustomer(id) {
  try { await adminDbCall("delete", "customers", id); return; } catch {}
  try { await deleteDoc(doc(db, "customers", id)); } catch {}
}
export async function fetchNewsletterList() {
  try { const r = await adminDbCall("list", "newsletter"); return r.items || []; } catch (e) {
    if (String(e.message) === "UNAUTHORIZED") return [];
  }
  try { return await listAll("newsletter"); } catch { return []; }
}
export async function removeNewsletter(id) {
  try { await adminDbCall("delete", "newsletter", id); return; } catch {}
  try { await deleteDoc(doc(db, "newsletter", id)); } catch {}
}

// ---- Coupons ----
export async function fetchCoupons() {
  let remote = [];
  try { remote = await listAll("coupons"); } catch {}
  const local = lsGet("superfit_coupons", []);
  const map = new Map();
  remote.forEach((c) => map.set(c.id || c.code, c));
  local.forEach((c) => map.set(c.id || c.code, c));
  return [...map.values()];
}
export async function upsertCoupon(c) {
  const code = c.code.toUpperCase().trim();
  const clean = cleanObj({ ...c, code, id: code });
  const local = lsGet("superfit_coupons", []);
  const i = local.findIndex((x) => (x.id || x.code) === code);
  if (i >= 0) local[i] = clean; else local.unshift(clean);
  lsSet("superfit_coupons", local);
  try { await setDoc(doc(db, "coupons", code), clean, { merge: true }); } catch {}
}
export async function removeCoupon(code) {
  lsSet("superfit_coupons", lsGet("superfit_coupons", []).filter((x) => (x.id || x.code) !== code));
  try { await deleteDoc(doc(db, "coupons", code)); } catch {}
}
export async function findCoupon(code) {
  const key = String(code).toUpperCase().trim();
  const local = lsGet("superfit_coupons", []).find((x) => (x.id || x.code) === key);
  if (local) return local;
  try {
    const s = await getDoc(doc(db, "coupons", key));
    return s.exists() ? { ...s.data(), id: s.id } : null;
  } catch { return null; }
}
export async function bumpCouponUse(code) {
  try {
    const c = await findCoupon(code);
    if (c) await upsertCoupon({ ...c, used: (c.used || 0) + 1 });
  } catch {}
}

// ---- Offers & Promotions ----
export async function fetchOffers() {
  let remote = [];
  try { remote = await listAll("offers"); } catch {}
  const local = lsGet("superfit_offers", []);
  if (remote && remote.length) {
    const map = new Map();
    remote.forEach((o) => map.set(o.id, o));
    local.forEach((o) => { if (!map.has(o.id) && o.localOnly) map.set(o.id, o); });
    const merged = [...map.values()];
    lsSet("superfit_offers", merged);
    return merged;
  }
  return local;
}
export async function upsertOffer(o) {
  const clean = cleanObj({ ...o, updatedAtMs: Date.now() });
  delete clean.localOnly;
  let synced = false;
  try {
    await setDoc(doc(db, "offers", clean.id), clean);
    synced = true;
  } catch {}
  const local = lsGet("superfit_offers", []);
  const saved = synced ? clean : { ...clean, localOnly: true };
  const i = local.findIndex((x) => x.id === clean.id);
  if (i >= 0) local[i] = saved; else local.unshift(saved);
  lsSet("superfit_offers", local);
  return { synced };
}
export async function removeOffer(id) {
  lsSet("superfit_offers", lsGet("superfit_offers", []).filter((x) => x.id !== id));
  try { await deleteDoc(doc(db, "offers", id)); } catch {}
}

// ---- Store Sections / Categories ----
export async function fetchSections() {
  let remote = [];
  try { remote = await listAll("sections"); } catch {}
  const local = lsGet("superfit_sections", []);
  if (remote && remote.length) {
    const map = new Map();
    remote.forEach((s) => map.set(s.id, s));
    local.forEach((s) => { if (!map.has(s.id) && s.localOnly) map.set(s.id, s); });
    const merged = [...map.values()].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    lsSet("superfit_sections", merged);
    return merged;
  }
  return local;
}
export async function upsertSection(s) {
  const clean = cleanObj({ ...s, updatedAtMs: Date.now() });
  delete clean.localOnly;
  let synced = false;
  try {
    await setDoc(doc(db, "sections", clean.id), clean);
    synced = true;
  } catch {}
  const local = lsGet("superfit_sections", []);
  const saved = synced ? clean : { ...clean, localOnly: true };
  const i = local.findIndex((x) => x.id === clean.id);
  if (i >= 0) local[i] = saved; else local.push(saved);
  lsSet("superfit_sections", local);
  return { synced };
}
export async function removeSection(id) {
  lsSet("superfit_sections", lsGet("superfit_sections", []).filter((x) => x.id !== id));
  try { await deleteDoc(doc(db, "sections", id)); } catch {}
}

// ---- Returns Section Backend PIN & Audit Log ----
async function callReturnsApi(payload) {
  const user = auth.currentUser;
  const idToken = user ? await user.getIdToken().catch(() => "") : "";
  const res = await fetch("./api/returns-pin", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, idToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP_${res.status}`);
  return data;
}

export async function verifyReturnsPin(pin) {
  return callReturnsApi({ action: "verify", pin: String(pin || "") });
}

export async function checkReturnsSession(returnsToken) {
  return callReturnsApi({ action: "check_session", returnsToken });
}

export async function changeReturnsPin(newPin) {
  return callReturnsApi({ action: "change_pin", newPin: String(newPin || "") });
}

export async function logReturnsAction(returnsToken, op, details) {
  try {
    return await callReturnsApi({ action: "log_action", returnsToken, op, details });
  } catch {
    const user = auth.currentUser;
    if (!user) return;
    await addDoc(collection(db, "returns_audit"), cleanObj({
      uid: user.uid,
      email: user.email || "",
      op,
      action: op,
      details: String(details || ""),
      createdAtMs: Date.now(),
    })).catch(() => {});
  }
}

export async function fetchReturnsAudit() {
  try {
    const list = await listAll("returns_audit");
    return list.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
  } catch {
    return [];
  }
}

// Extend the classic-script bridge
Object.assign(window.SuperFitFirebase, { fetchSettings, fetchCatalog, findCoupon, bumpCouponUse, fetchOffers, fetchSections });