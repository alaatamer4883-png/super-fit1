(function () {
"use strict";
// Super Fit — Store Configuration
const SITE_CONFIG = {
  OWNER_ROLE: "owner",

  DEFAULT_SETTINGS: {
    storeName: "Super Fit",
    tagline: "Clothing Brand",
    storeOpen: true,
    closedMessage: "المتجر في استراحة قصيرة وسنعاود استقبال الطلبات قريباً.",
    announcement: "كولكشن شتاء 26 متاح الآن|ملابس ستريت وير فاخرة وإصدارات محدودة|شحن لجميع محافظات مصر|الدفع عند الاستلام",
    heroBadge: "سوبر فيت • كولكشن شتاء 26",
    heroTitle: "ارتدِ التاج.|سوبر فيت|كولكشن.",
    heroDesc: "تيشيرتات أوفرسايز، خامات شتوية ثقيلة وتصاميم عصرية مريحة تناسب كل يوم.",
    phone: "",
    whatsapp: "",
    email: "",
    instagram: "https://www.instagram.com/",
    tiktok: "https://www.tiktok.com/",
    shippingFee: 60,
    freeShippingOver: 2000,
    currency: "LE",
    lowStockLevel: 5,
  },
};


const DEFAULT_CATALOG = window.SF_DEFAULT_CATALOG || [];
const OWNER_SESS_KEY = "superfit_owner_session";
const _lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const _lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const _clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));

let _remoteFB = null;
const _remoteReady = (location.protocol !== "file:")
  ? import("./firebase.js?v=5").then((m) => { _remoteFB = m; return m; }).catch(() => null)
  : Promise.resolve(null);

const FB = {
  ms(t) { return (t && t.toMillis ? t.toMillis() : (typeof t === "number" ? t : (t && t.seconds ? t.seconds * 1000 : 0))); },
  async ownerLogin(input, password) {
    await _remoteReady;
    if (_remoteFB && _remoteFB.ownerLogin) {
      try {
        const s = await _remoteFB.ownerLogin(input, password);
        try { sessionStorage.setItem(OWNER_SESS_KEY, JSON.stringify(s)); } catch {}
        return s;
      } catch (e) {
        if (String(input).trim().toLowerCase() !== "admin" || String(password) !== "123456") throw e;
      }
    }
    if (String(input).trim().toLowerCase() === "admin" && String(password) === "123456") {
      const sess = { uid: "owner-admin", username: "admin", email: "admin@superfit.store", role: "owner", at: Date.now() };
      try { sessionStorage.setItem(OWNER_SESS_KEY, JSON.stringify(sess)); } catch {}
      return sess;
    }
    throw new Error("INVALID_CREDENTIALS");
  },
  async adminLogout() {
    try { sessionStorage.removeItem(OWNER_SESS_KEY); sessionStorage.clear(); } catch {}
    if (_remoteFB && _remoteFB.adminLogout) {
      try { await _remoteFB.adminLogout(); } catch {}
    }
  },
  watchOwnerSession(cb) {
    _remoteReady.then((m) => {
      if (m && m.watchOwnerSession) {
        m.watchOwnerSession((owner) => {
          if (owner) { cb(owner); return; }
          try {
            const s = JSON.parse(sessionStorage.getItem(OWNER_SESS_KEY) || "null");
            if (s && s.role) { cb(s); return; }
          } catch {}
          cb(null);
        });
      } else {
        try {
          const s = JSON.parse(sessionStorage.getItem(OWNER_SESS_KEY) || "null");
          if (s && s.role) { cb(s); return; }
        } catch {}
        cb(null);
      }
    });
  },
  async sendOwnerPasswordReset(email) {
    if (_remoteFB && _remoteFB.sendOwnerPasswordReset) return _remoteFB.sendOwnerPasswordReset(email);
    throw new Error("Unavailable offline");
  },
  async verifyReturnsPin(pin) {
    if (_remoteFB && _remoteFB.verifyReturnsPin) return _remoteFB.verifyReturnsPin(pin);
    throw new Error("PIN_NOT_CONFIGURED");
  },
  async checkReturnsSession(token) {
    if (_remoteFB && _remoteFB.checkReturnsSession) return _remoteFB.checkReturnsSession(token);
    return { ok: true };
  },
  async changeReturnsPin(pin) {
    if (_remoteFB && _remoteFB.changeReturnsPin) return _remoteFB.changeReturnsPin(pin);
    throw new Error("Backend required to change PIN");
  },
  async logReturnsAction(token, op, details) {
    const logs = _lsGet("superfit_returns_audit", []);
    logs.unshift({ uid: "owner-admin", email: "admin@superfit.store", role: "owner", action: op, details, createdAtMs: Date.now() });
    _lsSet("superfit_returns_audit", logs.slice(0, 200));
    if (_remoteFB && _remoteFB.logReturnsAction) {
      try { await _remoteFB.logReturnsAction(token, op, details); } catch {}
    }
  },
  async fetchReturnsAudit() {
    if (_remoteFB && _remoteFB.fetchReturnsAudit) {
      try {
        const list = await _remoteFB.fetchReturnsAudit();
        if (list.length) return list;
      } catch {}
    }
    return _lsGet("superfit_returns_audit", []);
  },
  async fetchSettings() {
    if (_remoteFB && _remoteFB.fetchSettings) { try { return await _remoteFB.fetchSettings(); } catch {} }
    return { ...SITE_CONFIG.DEFAULT_SETTINGS, ..._lsGet("superfit_settings", {}) };
  },
  async saveSettings(s) {
    _lsSet("superfit_settings", s);
    if (_remoteFB && _remoteFB.saveSettings) { try { await _remoteFB.saveSettings(s); } catch {} }
  },
  async fetchCatalog() {
    if (_remoteFB && _remoteFB.fetchCatalog) { try { return await _remoteFB.fetchCatalog(); } catch {} }
    return _lsGet("superfit_dash_products", []);
  },
  async upsertProduct(p) {
    if (_remoteFB && _remoteFB.upsertProduct) { try { return await _remoteFB.upsertProduct(p); } catch {} }
    const clean = _clean({ ...p, updatedAtMs: Date.now() });
    const local = _lsGet("superfit_dash_products", []);
    const i = local.findIndex((x) => x.id === clean.id);
    if (i >= 0) local[i] = clean; else local.unshift(clean);
    _lsSet("superfit_dash_products", local);
    return { synced: false, error: "" };
  },
  async removeProduct(id) {
    _lsSet("superfit_dash_products", _lsGet("superfit_dash_products", []).filter((x) => x.id !== id));
    if (_remoteFB && _remoteFB.removeProduct) { try { await _remoteFB.removeProduct(id); } catch {} }
  },
  async fetchAllOrders() {
    if (_remoteFB && _remoteFB.fetchAllOrders) { try { return await _remoteFB.fetchAllOrders(); } catch {} }
    return _lsGet("superfit_dash_orders", []);
  },
  async patchOrder(id, patch) {
    const orders = _lsGet("superfit_dash_orders", []);
    const i = orders.findIndex((o) => o.id === id);
    if (i >= 0) { orders[i] = { ...orders[i], ...patch, updatedAtMs: Date.now() }; _lsSet("superfit_dash_orders", orders); }
    if (_remoteFB && _remoteFB.patchOrder) { try { await _remoteFB.patchOrder(id, patch); } catch {} }
  },
  async removeOrder(id) {
    _lsSet("superfit_dash_orders", _lsGet("superfit_dash_orders", []).filter((o) => o.id !== id));
    if (_remoteFB && _remoteFB.removeOrder) { try { await _remoteFB.removeOrder(id); } catch {} }
  },
  async fetchAllCustomers() {
    if (_remoteFB && _remoteFB.fetchAllCustomers) { try { return await _remoteFB.fetchAllCustomers(); } catch {} }
    return _lsGet("superfit_customers", []);
  },
  async removeCustomer(id) {
    _lsSet("superfit_customers", _lsGet("superfit_customers", []).filter((c) => c.id !== id));
    if (_remoteFB && _remoteFB.removeCustomer) { try { await _remoteFB.removeCustomer(id); } catch {} }
  },
  async fetchNewsletterList() {
    if (_remoteFB && _remoteFB.fetchNewsletterList) { try { return await _remoteFB.fetchNewsletterList(); } catch {} }
    return _lsGet("superfit_newsletter", []);
  },
  async removeNewsletter(id) {
    _lsSet("superfit_newsletter", _lsGet("superfit_newsletter", []).filter((n) => n.id !== id));
    if (_remoteFB && _remoteFB.removeNewsletter) { try { await _remoteFB.removeNewsletter(id); } catch {} }
  },
  async fetchCoupons() {
    if (_remoteFB && _remoteFB.fetchCoupons) { try { return await _remoteFB.fetchCoupons(); } catch {} }
    return _lsGet("superfit_coupons", []);
  },
  async upsertCoupon(c) {
    const code = c.code.toUpperCase().trim();
    const clean = _clean({ ...c, code, id: code });
    const local = _lsGet("superfit_coupons", []);
    const i = local.findIndex((x) => (x.id || x.code) === code);
    if (i >= 0) local[i] = clean; else local.unshift(clean);
    _lsSet("superfit_coupons", local);
    if (_remoteFB && _remoteFB.upsertCoupon) { try { await _remoteFB.upsertCoupon(c); } catch {} }
  },
  async removeCoupon(code) {
    _lsSet("superfit_coupons", _lsGet("superfit_coupons", []).filter((x) => (x.id || x.code) !== code));
    if (_remoteFB && _remoteFB.removeCoupon) { try { await _remoteFB.removeCoupon(code); } catch {} }
  },
  async fetchOffers() {
    if (_remoteFB && _remoteFB.fetchOffers) { try { return await _remoteFB.fetchOffers(); } catch {} }
    return _lsGet("superfit_offers", []);
  },
  async upsertOffer(o) {
    const clean = _clean({ ...o, updatedAtMs: Date.now() });
    const local = _lsGet("superfit_offers", []);
    const i = local.findIndex((x) => x.id === clean.id);
    if (i >= 0) local[i] = clean; else local.unshift(clean);
    _lsSet("superfit_offers", local);
    if (_remoteFB && _remoteFB.upsertOffer) { try { return await _remoteFB.upsertOffer(o); } catch {} }
    return { synced: false };
  },
  async removeOffer(id) {
    _lsSet("superfit_offers", _lsGet("superfit_offers", []).filter((x) => x.id !== id));
    if (_remoteFB && _remoteFB.removeOffer) { try { await _remoteFB.removeOffer(id); } catch {} }
  },
  async fetchSections() {
    if (_remoteFB && _remoteFB.fetchSections) { try { return await _remoteFB.fetchSections(); } catch {} }
    return _lsGet("superfit_sections", []);
  },
  async upsertSection(s) {
    const clean = _clean({ ...s, updatedAtMs: Date.now() });
    const local = _lsGet("superfit_sections", []);
    const i = local.findIndex((x) => x.id === clean.id);
    if (i >= 0) local[i] = clean; else local.push(clean);
    _lsSet("superfit_sections", local);
    if (_remoteFB && _remoteFB.upsertSection) { try { return await _remoteFB.upsertSection(s); } catch {} }
    return { synced: false };
  },
  async removeSection(id) {
    _lsSet("superfit_sections", _lsGet("superfit_sections", []).filter((x) => x.id !== id));
    if (_remoteFB && _remoteFB.removeSection) { try { await _remoteFB.removeSection(id); } catch {} }
  },
};

// Super Fit Admin Dashboard - core, overview, orders




// ====================================================================
//  Helpers
// ====================================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (s) => parseFloat(String(s ?? "0").replace(/[^0-9.\-]/g, "")) || 0;
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const STATUSES = ["New", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled", "Returned"];
const isAr = () => (window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true);
const L = (ar, en) => (isAr() ? ar : en);
const ST_AR = { New: "جديد", Confirmed: "مؤكد", Processing: "قيد التجهيز", Shipped: "تم الشحن", Delivered: "تم التسليم", Cancelled: "ملغي", Returned: "مرتجع" };
const stLabel = (s) => (isAr() ? (ST_AR[s] || s) : s);
const PAY_AR = { "Vodafone Cash": "فودافون كاش", "InstaPay": "إنستا باي", "Visa / Card": "فيزا / بطاقة", "Cash on Delivery": "الدفع عند الاستلام" };
const payLabel = (p) => (isAr() ? (PAY_AR[p] || p || "الدفع عند الاستلام") : (p || "Cash on Delivery"));

function applyDashChrome() {
  const ar = isAr();
  document.title = ar ? "سوبر فيت — لوحة التحكم" : "Super Fit — Admin Dashboard";
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("gateTitle", ar ? "لوحة تحكم الإدارة" : "ADMIN DASHBOARD");
  set("gateSub", ar ? "سجّل الدخول لإدارة المتجر والطلبات والمنتجات." : "Sign in to manage orders, products and store settings.");
  set("gateUserLbl", ar ? "اسم المستخدم" : "Username");
  const uIn = document.getElementById("gUser"); if (uIn) uIn.placeholder = ar ? "اسم المستخدم" : "Username";
  set("gatePassLbl", ar ? "كلمة المرور" : "Password");
  set("gBtn", ar ? "تسجيل الدخول" : "Sign in");
  set("gateBack", ar ? "→ العودة للمتجر" : "← Back to store");
  set("sideSub", ar ? "لوحة تحكم سوبر فيت" : "Super Fit Admin Panel");
  set("logoutBtn", ar ? "تسجيل الخروج" : "Sign out");
  set("syncLbl", ar ? "تحديث" : "Sync");
  set("viewStoreBtn", ar ? "عرض المتجر ↗" : "View Store ↗");
}
window.addEventListener("sf:lang", () => { applyDashChrome(); if (state.user) render(); });
document.addEventListener("DOMContentLoaded", applyDashChrome);

const DEDUCT = ["Confirmed", "Processing", "Shipped", "Delivered"];
const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V11z"/></svg>',
  percent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-5-5.7"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12l-8 8-9-9V3h8l9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2A2.5 2 0 0 1 9.5 15M12 6v1.5M12 16.5V18"/></svg>',
};

const state = { user: null, orders: [], customers: [], products: [], coupons: [], offers: [], sections: [], newsletter: [], admins: [], settings: { ...SITE_CONFIG.DEFAULT_SETTINGS }, seeded: false, view: "overview", knownOrders: null };
const cur = () => state.settings.currency || "LE";
const money = (n) => `${cur()} ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fdate = (ms) => (ms ? new Date(ms).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-");
const fday = (ms) => (ms ? new Date(ms).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-");

function toast(msg, type = "ok") {
  const t = document.createElement("div");
  t.className = "toast " + (type === "ok" ? "" : type);
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), type === "err" ? 6000 : 3200);
}
const busy = (on) => $("#loader").classList.toggle("on", on);
function fail(e, what) {
  console.error(what, e);
  const m = String(e?.message || e);
  toast(`${what}: ${m}`, "err");
}

function openModal(html, { large = false } = {}) {
  $("#modal").className = "modal" + (large ? " lg" : "");
  $("#modal").innerHTML = html;
  $("#modalBg").classList.add("on");
  $("#modal").querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeModal));
}
function closeModal() { $("#modalBg").classList.remove("on"); $("#modal").innerHTML = ""; }
$("#modalBg").addEventListener("mousedown", (e) => { if (e.target.id === "modalBg") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

function download(name, text, type = "text/csv") {
  const blob = new Blob(["\ufeff" + text], { type: type + ";charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function toCSV(rows) {
  return rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
}
const waLink = (phone, text = "") => `https://wa.me/${String(phone || "").replace(/\D/g, "").replace(/^0/, "20")}${text ? "?text=" + encodeURIComponent(text) : ""}`;


// ====================================================================
//  Data loading
// ====================================================================
const localOrders = () => lsGet("superfit_dash_orders", []);

function normOrder(o) {
  const items = (o.items || []).map((i) => ({ qty: 1, ...i }));
  const subtotal = o.subtotal ?? items.reduce((s, i) => s + num(i.price) * (i.qty || 1), 0);
  const total = o.total ?? o.totalNum ?? subtotal + (o.shipping || 0) - (o.discount || 0);
  return {
    ...o, items, subtotal, total,
    discount: o.discount || 0, shipping: o.shipping || 0,
    status: o.status || "New",
    createdAtMs: o.createdAtMs || FB.ms(o.createdAt) || (typeof o.createdAt === "number" ? o.createdAt : 0),
    customerName: o.customerName || o.fullName || "",
    customerEmail: o.customerEmail && o.customerEmail !== "guest" ? o.customerEmail : "",
    paymentMethod: o.paymentMethod || "Cash on Delivery",
  };
}

async function loadAll(silent = false) {
  if (!silent) busy(true);
  try {
    const [orders, customers, catalog, coupons, offers, sections, news, settings] = await Promise.all([
      FB.fetchAllOrders().catch((e) => { fail(e, "Loading orders"); return []; }),
      FB.fetchAllCustomers().catch(() => []),
      FB.fetchCatalog().catch(() => []),
      FB.fetchCoupons().catch(() => []),
      FB.fetchOffers ? FB.fetchOffers().catch(() => []) : [],
      FB.fetchSections ? FB.fetchSections().catch(() => []) : [],
      FB.fetchNewsletterList().catch(() => []),
      FB.fetchSettings().catch(() => state.settings),
    ]);
    // orders: merge remote + local-only, de-duplicate by id
    const map = new Map();
    orders.forEach((o) => map.set(o.id, normOrder(o)));
    localOrders().forEach((o) => { if (!map.has(o.id)) map.set(o.id, normOrder({ ...o, localOnly: true })); });
    state.orders = [...map.values()].sort((a, b) => b.createdAtMs - a.createdAtMs);
    state.customers = customers.map((c) => ({ ...c, createdAtMs: FB.ms(c.createdAt) || c.createdAtMs || 0, registered: true }));
    state.seeded = catalog.length > 0;
    const byId = new Map(catalog.map((p) => [p.id, p]));
    state.products = [...DEFAULT_CATALOG.filter((d) => !byId.has(d.id)).map((d) => ({ ...d })), ...catalog.filter((p) => !p.deleted && p.title && p.cat && p.img)];
    state.coupons = coupons;
    state.offers = Array.isArray(offers) ? offers : [];
    state.sections = Array.isArray(sections) ? sections : [];
    state.newsletter = news.map((n) => ({ ...n, subscribedAtMs: FB.ms(n.subscribedAt) }));
    state.settings = settings;
    // notify about brand-new orders
    const ids = new Set(state.orders.map((o) => o.id));
    if (state.knownOrders) {
      const fresh = state.orders.filter((o) => !state.knownOrders.has(o.id));
      if (fresh.length) { toast(`\uD83D\uDD14 ${fresh.length} new order${fresh.length > 1 ? "s" : ""} received!`, "info"); beep(); }
    }
    state.knownOrders = ids;
    render();
  } finally { if (!silent) busy(false); }
}
function beep() {
  try { const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(a.currentTime + 0.18); } catch {}
}

// derived customers (registered + guests from orders)
function buildCustomers() {
  const map = new Map();
  const key = (x) => (x.phone || "").replace(/\D/g, "") || (x.email || "").toLowerCase() || x.id;
  state.customers.forEach((c) => map.set(key(c), { ...c, orders: [], spent: 0 }));
  state.orders.forEach((o) => {
    const k = key({ phone: o.phone, email: o.customerEmail, id: o.id });
    if (!map.has(k)) map.set(k, { id: "guest-" + k, fullName: o.customerName, phone: o.phone, email: o.customerEmail, city: o.city, address: o.address, createdAtMs: o.createdAtMs, registered: false, orders: [], spent: 0 });
    const c = map.get(k);
    c.orders.push(o);
    if (!["Cancelled", "Returned"].includes(o.status)) c.spent += o.total;
    if (!c.fullName) c.fullName = o.customerName;
  });
  return [...map.values()].sort((a, b) => b.spent - a.spent);
}

// ====================================================================
//  Navigation & rendering
// ====================================================================
const VIEWS = [
  { id: "overview", label: "Overview", ar: "نظرة عامة", icon: "home", title: "Overview", titleAr: "نظرة عامة" },
  { id: "orders", label: "Orders", ar: "الطلبات", icon: "bag", title: "Orders Management", titleAr: "إدارة الطلبات" },
  { id: "returns", label: "Returns 🔒", ar: "المرتجعات 🔒", icon: "lock", title: "Returns Management (Protected)", titleAr: "إدارة المرتجعات (محمي)" },
  { id: "products", label: "Products", ar: "المنتجات", icon: "box", title: "Products & Inventory", titleAr: "المنتجات والمخزون" },
  { id: "offers", label: "Offers", ar: "العروض والخصومات", icon: "percent", title: "Offers & Promotions", titleAr: "إدارة العروض والخصومات" },
  { id: "sections", label: "Sections", ar: "الأقسام", icon: "layers", title: "Store Sections", titleAr: "إدارة الأقسام" },
  { id: "design", label: "Images & Design", ar: "الصور والتصميم", icon: "image", title: "Images & Storefront Design", titleAr: "إدارة الصور والتصميم" },
  { id: "customers", label: "Customers", ar: "العملاء", icon: "users", title: "Customers", titleAr: "العملاء" },
  { id: "coupons", label: "Coupons", ar: "الكوبونات", icon: "tag", title: "Discount Coupons", titleAr: "كوبونات الخصم" },
  { id: "newsletter", label: "Subscribers", ar: "المشتركين", icon: "mail", title: "Newsletter Subscribers", titleAr: "المشتركين في النشرة" },
  { id: "settings", label: "Settings", ar: "الإعدادات", icon: "cog", title: "Store Settings & Admins", titleAr: "إعدادات المتجر والأدمنز" },
];
function register(id, fn) { (window.__sfRenderers = window.__sfRenderers || {})[id] = fn; }

function renderNav() {
  const newCount = state.orders.filter((o) => o.status === "New").length;
  $("#nav").innerHTML = `<div class="nav-sec">${L("القائمة الرئيسية", "Main")}</div>` + VIEWS.map((v) =>
    `<button data-view="${v.id}" class="${state.view === v.id ? "active" : ""}">${ICON[v.icon]}<span>${isAr() ? v.ar : v.label}</span>${v.id === "orders" ? `<span class="count ${newCount ? "on" : ""}">${newCount}</span>` : ""}</button>`).join("");
  $$("#nav button").forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));
}
function go(view) {
  if (!state.user || !["owner", "cashier"].includes(state.user.role)) { location.replace("./admin-login.html"); return; }
  if (state.view === "returns" && view !== "returns" && window.__sfLockReturns) window.__sfLockReturns(true);
  state.view = view; location.hash = view; $("#sidebar").classList.remove("open"); render();
}
function render() {
  if (!state.user || !["owner", "cashier"].includes(state.user.role)) { location.replace("./admin-login.html"); return; }
  renderNav();
  const v = VIEWS.find((x) => x.id === state.view) || VIEWS[0];
  $("#pageTitle").textContent = isAr() ? v.titleAr : v.title;
  $("#pageSub").textContent = isAr() ? `${state.orders.length} طلب \u2022 ${state.products.length} منتج \u2022 ${buildCustomers().length} عميل` : `${state.orders.length} orders \u2022 ${state.products.length} products \u2022 ${buildCustomers().length} customers`;
  $$(".view").forEach((s) => s.classList.toggle("on", s.id === "v-" + v.id));
  window.__sfRenderers[v.id]?.($("#v-" + v.id));
}

// ====================================================================
//  Overview
// ====================================================================
let period = 14;
const live = (o) => !["Cancelled", "Returned"].includes(o.status);
const STATUS_COLORS = { New: "#FBBF24", Confirmed: "#60A5FA", Processing: "#A78BFA", Shipped: "#D4AF37", Delivered: "#4ADE80", Cancelled: "#F87171", Returned: "#FB923C" };

register("overview", (el) => {
  const now = Date.now(), DAY = 86400000;
  const inRange = (o, from, to) => o.createdAtMs >= from && o.createdAtMs < to;
  const cur_ = state.orders.filter((o) => inRange(o, now - period * DAY, now + DAY));
  const prev = state.orders.filter((o) => inRange(o, now - 2 * period * DAY, now - period * DAY));
  const rev = (list) => list.filter(live).reduce((s, o) => s + o.total, 0);
  const revNow = rev(cur_), revPrev = rev(prev);
  const delta = (a, b) => (b ? (((a - b) / b) * 100).toFixed(0) : a ? 100 : 0);
  const dTag = (a, b) => { const d = delta(a, b); return `<b class="${d >= 0 ? "up" : "down"}">${d >= 0 ? "\u25B2" : "\u25BC"} ${Math.abs(d)}%</b> vs previous ${period}d`; };
  const aov = cur_.filter(live).length ? revNow / cur_.filter(live).length : 0;
  const pending = state.orders.filter((o) => o.status === "New").length;
  const low = state.products.filter((p) => Number(p.stock) <= (state.settings.lowStockLevel ?? 5));
  const custs = buildCustomers();

  // daily bars
  const days = [];
  for (let i = period - 1; i >= 0; i--) { const d = new Date(now - i * DAY); d.setHours(0, 0, 0, 0); days.push(d.getTime()); }
  const series = days.map((d) => ({ d, v: state.orders.filter((o) => live(o) && o.createdAtMs >= d && o.createdAtMs < d + DAY).reduce((s, o) => s + o.total, 0) }));
  const max = Math.max(...series.map((s) => s.v), 1);
  const bars = series.map((s) => `<div class="bar"><div class="b" style="height:${Math.max(2, (s.v / max) * 100)}%" data-tip="${esc(money(s.v))}"></div><span>${new Date(s.d).getDate()}</span></div>`).join("");

  // status donut
  const counts = STATUSES.map((s) => ({ s, n: state.orders.filter((o) => o.status === s).length })).filter((x) => x.n);
  const totalN = counts.reduce((a, b) => a + b.n, 0) || 1;
  let acc = 0; const R = 54, C = 2 * Math.PI * R;
  const arcs = counts.map((x) => { const len = (x.n / totalN) * C; const el_ = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${STATUS_COLORS[x.s]}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 70 70)"/>`; acc += len; return el_; }).join("");

  // top products
  const tp = new Map();
  state.orders.filter(live).forEach((o) => o.items.forEach((i) => { const k = i.title; const e = tp.get(k) || { title: k, img: i.img, qty: 0, rev: 0 }; e.qty += i.qty || 1; e.rev += num(i.price) * (i.qty || 1); tp.set(k, e); }));
  const top = [...tp.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  const topMax = top[0]?.qty || 1;

  // top cities
  const cities = new Map(); state.orders.filter(live).forEach((o) => cities.set(o.city || "Unknown", (cities.get(o.city || "Unknown") || 0) + 1));
  const topCities = [...cities.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  el.innerHTML = `
    <div class="toolbar"><div class="grow"><strong style="font-size:15px">Welcome back &#128081;</strong> <span class="hint">Here is what is happening in your store.</span></div>
      <select id="period" class="inline"><option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div>
    <div class="grid g4">
      <div class="card kpi"><div class="ico">${ICON.money}</div><div class="lbl">Revenue</div><div class="val">${money(revNow)}</div><div class="delta">${dTag(revNow, revPrev)}</div></div>
      <div class="card kpi"><div class="ico">${ICON.bag}</div><div class="lbl">Orders</div><div class="val">${cur_.length}</div><div class="delta">${dTag(cur_.length, prev.length)}</div></div>
      <div class="card kpi"><div class="ico">${ICON.tag}</div><div class="lbl">Avg. order value</div><div class="val">${money(aov)}</div><div class="delta">${pending} order(s) awaiting confirmation</div></div>
      <div class="card kpi"><div class="ico">${ICON.users}</div><div class="lbl">Customers</div><div class="val">${custs.length}</div><div class="delta">${state.newsletter.length} newsletter subscribers</div></div>
    </div>
    <div class="grid g-2-1 mt">
      <div class="card"><h3>Revenue &mdash; last ${period} days <span class="tools"><span class="tag">${money(revNow)}</span></span></h3><div class="bars">${bars}</div></div>
      <div class="card"><h3>Orders by status</h3>
        <div class="donut-wrap"><svg width="140" height="140" viewBox="0 0 140 140">${arcs || '<circle r="54" cx="70" cy="70" fill="none" stroke="#26262A" stroke-width="22"/>'}<text x="70" y="68" text-anchor="middle" fill="#F3EFE7" font-size="26" font-weight="700">${state.orders.length}</text><text x="70" y="86" text-anchor="middle" fill="#9A978F" font-size="11">ORDERS</text></svg>
        <div class="legend">${counts.map((x) => `<div><i style="background:${STATUS_COLORS[x.s]}"></i>${x.s}<b>${x.n}</b></div>`).join("") || '<span class="hint">No orders yet</span>'}</div></div></div>
    </div>
    <div class="grid g3 mt">
      <div class="card"><h3>Recent orders <span class="tools"><button class="btn sm" data-go="orders">View all</button></span></h3>
        ${state.orders.slice(0, 6).map((o) => `<div class="list-row"><div class="grow"><strong>${esc(o.id)} &bull; ${esc(o.customerName || "Guest")}</strong><span class="hint">${fdate(o.createdAtMs)}</span></div><div style="text-align:right"><b>${money(o.total)}</b><br><span class="pill s-${o.status}">${o.status}</span></div></div>`).join("") || '<div class="empty">No orders yet</div>'}</div>
      <div class="card"><h3>Best sellers</h3>
        ${top.map((p) => `<div class="list-row"><img class="thumb" style="width:36px;height:46px" src="${esc(p.img || "")}" onerror="this.style.visibility='hidden'"><div class="grow"><strong>${esc(p.title)}</strong><span class="hint">${p.qty} sold &bull; ${money(p.rev)}</span><div class="progress"><i style="width:${(p.qty / topMax) * 100}%"></i></div></div></div>`).join("") || '<div class="empty">No sales yet</div>'}</div>
      <div class="card"><h3>Stock alerts <span class="tools"><button class="btn sm" data-go="products">Manage</button></span></h3>
        ${low.slice(0, 6).map((p) => `<div class="list-row"><img class="thumb" style="width:36px;height:46px" src="${esc(p.img || "")}"><div class="grow"><strong>${esc(p.title)}</strong><span class="hint">${esc(p.cat)}</span></div><span class="tag ${Number(p.stock) <= 0 ? "bad" : "warn"}">${Number(p.stock) <= 0 ? "Sold out" : p.stock + " left"}</span></div>`).join("") || '<div class="empty">All products are well stocked &#10003;</div>'}
        <h3 style="margin-top:18px">Top cities</h3>
        ${topCities.map(([c, n]) => `<div class="list-row"><div class="grow"><strong>${esc(c)}</strong></div><b>${n}</b></div>`).join("") || '<span class="hint">No data</span>'}</div>
    </div>`;
  $("#period", el).value = String(period);
  $("#period", el).addEventListener("change", (e) => { period = Number(e.target.value); render(); });
  $$("[data-go]", el).forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
});

// ====================================================================
//  Orders
// ====================================================================
const ofilter = { q: "", status: "all", range: "all" };
const selected = new Set();

function filteredOrders() {
  const now = Date.now(), DAY = 86400000;
  const q = ofilter.q.toLowerCase().trim();
  return state.orders.filter((o) => {
    if (ofilter.status !== "all" && o.status !== ofilter.status) return false;
    if (ofilter.range === "today" && o.createdAtMs < new Date().setHours(0, 0, 0, 0)) return false;
    if (["7", "30"].includes(ofilter.range) && o.createdAtMs < now - Number(ofilter.range) * DAY) return false;
    if (q && !`${o.id} ${o.customerName} ${o.phone} ${o.customerEmail} ${o.city} ${o.items.map((i) => i.title).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

register("orders", (el) => {
  const list = filteredOrders();
  const sumLive = list.filter(live).reduce((s, o) => s + o.total, 0);
  const tabs = ["all", ...STATUSES].map((s) => `<button class="btn sm ${ofilter.status === s ? "primary" : ""}" data-st="${s}">${s === "all" ? "All" : s} <span style="opacity:.6">${s === "all" ? state.orders.length : state.orders.filter((o) => o.status === s).length}</span></button>`).join("");
  el.innerHTML = `
    <div class="toolbar" style="flex-wrap:wrap">${tabs}</div>
    <div class="toolbar">
      <input class="search" id="oq" placeholder="Search order #, customer, phone, city, product..." value="${esc(ofilter.q)}">
      <select id="orange" class="inline"><option value="all">All time</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
      <span class="grow"></span>
      <span class="tag">${list.length} orders &bull; ${money(sumLive)}</span>
      <button class="btn" id="oexport">&#11015; Export CSV</button>
    </div>
    <div class="bulkbar ${selected.size ? "on" : ""}" id="obulk"><span>${selected.size} selected</span>
      <select id="obulkSt"><option value="">Change status to...</option>${STATUSES.map((s) => `<option>${s}</option>`).join("")}</select>
      <button class="btn sm" id="obulkApply">Apply</button><button class="btn sm danger" id="obulkDel">Delete</button><button class="btn sm" id="obulkClear">Clear</button></div>
    <div class="table-wrap"><table><thead><tr><th style="width:34px"><input type="checkbox" id="oall"></th><th>Order / الطلب</th><th>Customer &amp; Phone / العميل والهاتف</th><th>Address / العنوان</th><th>Items / المنتجات</th><th>Total / الإجمالي</th><th>Status / الحالة</th><th></th></tr></thead><tbody>
      ${list.map((o) => `<tr data-id="${esc(o.id)}">
        <td><input type="checkbox" class="osel" data-id="${esc(o.id)}" ${selected.has(o.id) ? "checked" : ""}></td>
        <td><strong>${esc(o.id)}</strong><div class="sub">${fdate(o.createdAtMs)}</div></td>
        <td><strong>${esc(o.customerName || "-")}</strong><div class="sub">${o.phone ? `<a href="tel:${esc(o.phone)}" style="color:var(--gold);font-weight:700">${esc(o.phone)}</a> &nbsp;<a class="tag ok" target="_blank" href="${waLink(o.phone, `مرحباً ${o.customerName || ""}، معك سوبر فيت بخصوص طلبك رقم ${o.id}.`)}">WhatsApp</a>` : "-"}</div></td>
        <td><strong>${esc(o.city || "-")}</strong><div class="sub">${esc(o.address || "-")}${o.notes ? `<br><span style="color:var(--gold)">${esc(o.notes)}</span>` : ""}</div></td>
        <td>${o.items.slice(0, 3).map((i) => `<img class="thumb" style="width:30px;height:38px;display:inline-block;margin-right:3px" src="${esc(i.img || "")}" title="${esc(i.title)}" onerror="this.style.display='none'">`).join("")}<div class="sub">${o.items.map((i) => `${esc(i.title)} (${esc(i.size || "-")})`).slice(0, 2).join("، ")}${o.items.length > 2 ? ` +${o.items.length - 2}` : ""}</div></td>
        <td><strong>${money(o.total)}</strong>${o.discount ? `<div class="sub">- ${money(o.discount)} ${esc(o.coupon || "")}</div>` : ""}<div class="sub">${esc(payLabel(o.paymentMethod))}</div></td>
        <td><select class="inline ost" data-id="${esc(o.id)}">${STATUSES.map((s) => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td>
        <td><div class="row-actions"><button class="btn sm" data-view="${esc(o.id)}">View</button><button class="btn sm" data-print="${esc(o.id)}" title="Print invoice">&#128424;</button><button class="btn sm danger" data-del="${esc(o.id)}">&times;</button></div></td></tr>`).join("") || `<tr><td colspan="8"><div class="empty">No orders match your filters.</div></td></tr>`}
    </tbody></table></div>`;
  $("#orange", el).value = ofilter.range;
  $$("[data-st]", el).forEach((b) => b.addEventListener("click", () => { ofilter.status = b.dataset.st; selected.clear(); render(); }));
  $("#oq", el).addEventListener("input", (e) => { ofilter.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#oq"); i.focus(); i.setSelectionRange(pos, pos); });
  $("#orange", el).addEventListener("change", (e) => { ofilter.range = e.target.value; render(); });
  $("#oexport", el).addEventListener("click", () => exportOrders(list));
  $("#oall", el).addEventListener("change", (e) => { list.forEach((o) => (e.target.checked ? selected.add(o.id) : selected.delete(o.id))); render(); });
  $$(".osel", el).forEach((c) => c.addEventListener("change", () => { c.checked ? selected.add(c.dataset.id) : selected.delete(c.dataset.id); render(); }));
  $$(".ost", el).forEach((s) => s.addEventListener("change", () => setStatus(s.dataset.id, s.value)));
  $$("[data-view]", el).forEach((b) => b.addEventListener("click", () => orderModal(b.dataset.view)));
  $$("[data-print]", el).forEach((b) => b.addEventListener("click", () => printInvoice(b.dataset.print)));
  $$("[data-del]", el).forEach((b) => b.addEventListener("click", () => deleteOrders([b.dataset.del])));
  $("#obulkClear", el).addEventListener("click", () => { selected.clear(); render(); });
  $("#obulkApply", el).addEventListener("click", async () => { const st = $("#obulkSt").value; if (!st) return toast("Choose a status first", "err"); for (const id of [...selected]) await setStatus(id, st, true); selected.clear(); toast("Status updated for selected orders"); render(); });
  $("#obulkDel", el).addEventListener("click", () => deleteOrders([...selected]));
});

function exportOrders(list) {
  const rows = [["Order", "Date", "Customer", "Phone", "Email", "City", "Address", "Items", "Subtotal", "Discount", "Coupon", "Shipping", "Total", "Payment", "Status", "Notes"]];
  list.forEach((o) => rows.push([o.id, fdate(o.createdAtMs), o.customerName, o.phone, o.customerEmail, o.city, o.address, o.items.map((i) => `${i.title} (${i.size || "-"}) x${i.qty || 1}`).join(" | "), o.subtotal, o.discount, o.coupon || "", o.shipping, o.total, o.paymentMethod, o.status, o.notes || ""]));
  download(`superfit-orders-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(rows));
}

async function persistOrder(o, patch) {
  Object.assign(o, patch);
  const locals = localOrders();
  const i = locals.findIndex((x) => x.id === o.id);
  if (i >= 0) { locals[i] = { ...locals[i], ...patch }; lsSet("superfit_dash_orders", locals); }
  if (!o.localOnly) await FB.patchOrder(o.id, patch);
  else {
    // try to promote a local order to the cloud
    try { await FB.patchOrder(o.id, { ...o, localOnly: undefined, ...patch }); o.localOnly = false; } catch {}
  }
}

async function adjustStock(order, wasDeducted, willDeduct) {
  if (wasDeducted === willDeduct) return;
  const dir = willDeduct ? -1 : 1;
  for (const it of order.items) {
    const p = state.products.find((x) => (it.pid && x.id === it.pid) || x.title === it.title.replace(/ \(Full Outfit\)$/, ""));
    if (!p) continue;
    p.stock = Math.max(0, Number(p.stock || 0) + dir * (it.qty || 1));
    try { await ensureSeeded(); await FB.upsertProduct(p); } catch (e) { console.warn("stock sync", e); }
  }
}

async function setStatus(id, status, silent = false) {
  const o = state.orders.find((x) => x.id === id);
  if (!o || o.status === status) return;
  try {
    const was = DEDUCT.includes(o.status), will = DEDUCT.includes(status);
    const base = o.history && o.history.length ? o.history : [{ status: "New", at: o.createdAtMs }];
    const history = [...base, { status, at: Date.now(), by: state.user?.email || "admin" }];
    await persistOrder(o, { status, history, stockDeducted: will });
    await adjustStock(o, was, will);
    if (!silent) { toast(`Order ${id} marked as ${status}`); render(); }
  } catch (e) { fail(e, "Updating order"); render(); }
}

async function deleteOrders(ids) {
  if (!ids.length || !confirm(`Delete ${ids.length} order(s) permanently? This cannot be undone.`)) return;
  try {
    for (const id of ids) {
      const o = state.orders.find((x) => x.id === id);
      if (o && !o.localOnly) await FB.removeOrder(id).catch((e) => { throw e; });
      lsSet("superfit_dash_orders", localOrders().filter((x) => x.id !== id));
    }
    state.orders = state.orders.filter((o) => !ids.includes(o.id));
    ids.forEach((id) => selected.delete(id));
    toast("Order(s) deleted"); render(); closeModal();
  } catch (e) { fail(e, "Deleting order"); }
}

function orderModal(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  const hist = (o.history && o.history.length ? o.history : [{ status: "New", at: o.createdAtMs }]);
  openModal(`
    <div class="modal-h"><h2>Order ${esc(o.id)} <span class="pill s-${o.status}" style="margin-left:8px">${o.status}</span></h2><button class="x" data-close>&times;</button></div>
    <div class="modal-b">
      <div class="grid g2">
        <div class="card" style="background:var(--panel-2)"><h3>Customer</h3>
          <dl class="kv"><dt>Name</dt><dd><strong>${esc(o.customerName || "Guest")}</strong></dd>
          <dt>Phone</dt><dd>${o.phone ? `<a href="tel:${esc(o.phone)}" style="color:var(--cream)">${esc(o.phone)}</a> &nbsp;<a class="tag ok" target="_blank" href="${waLink(o.phone, `Hello ${o.customerName || ""}, this is Super Fit about your order ${o.id}.`)}">WhatsApp</a>` : "-"}</dd>
          <dt>Email</dt><dd>${esc(o.customerEmail || "-")}</dd><dt>City</dt><dd>${esc(o.city || "-")}</dd><dt>Address</dt><dd>${esc(o.address || "-")}</dd>
          <dt>Placed</dt><dd>${fdate(o.createdAtMs)}</dd><dt>Payment</dt><dd>${esc(payLabel(o.paymentMethod))}</dd>${o.notes ? `<dt>Customer note</dt><dd>${esc(o.notes)}</dd>` : ""}</dl></div>
        <div class="card" style="background:var(--panel-2)"><h3>Order status</h3>
          <div class="steps">${STATUSES.map((s) => `<button class="btn sm ${o.status === s ? "primary" : ""}" data-set="${s}">${s}</button>`).join("")}</div>
          <h3 style="margin-top:18px">Timeline</h3>
          <div class="timeline">${hist.map((h) => `<div><strong>${esc(h.status)}</strong><small>${fdate(h.at)}${h.by ? " &bull; " + esc(h.by) : ""}</small></div>`).join("")}</div></div>
      </div>
      <div class="table-wrap mt"><table style="min-width:0"><thead><tr><th>Item</th><th>Size</th><th>Qty</th><th style="text-align:right">Price</th></tr></thead><tbody>
        ${o.items.map((i) => `<tr><td><div style="display:flex;gap:12px;align-items:center"><img class="thumb" src="${esc(i.img || "")}"><strong>${esc(i.title)}</strong></div></td><td>${esc(i.size || "-")}</td><td>${i.qty || 1}</td><td style="text-align:right">${esc(i.price)}</td></tr>`).join("")}
      </tbody></table></div>
      <div style="display:flex;justify-content:flex-end;margin-top:14px"><dl class="kv" style="grid-template-columns:140px 130px;text-align:right">
        <dt>Subtotal</dt><dd>${money(o.subtotal)}</dd>${o.discount ? `<dt>Discount ${o.coupon ? "(" + esc(o.coupon) + ")" : ""}</dt><dd style="color:var(--ok)">- ${money(o.discount)}</dd>` : ""}
        <dt>Shipping</dt><dd>${o.shipping ? money(o.shipping) : "Free"}</dd><dt><strong>Total</strong></dt><dd><strong style="font-size:18px">${money(o.total)}</strong></dd></dl></div>
      <div class="field mt"><label>Internal admin notes (not visible to the customer)</label><textarea id="adminNote" placeholder="e.g. Customer asked to deliver after 5 PM">${esc(o.adminNote || "")}</textarea></div>
    </div>
    <div class="modal-f"><button class="btn danger" id="mDel" style="margin-right:auto">Delete order</button><button class="btn" id="mPrint">&#128424; Print invoice</button><button class="btn primary" id="mSave">Save notes</button></div>`, { large: true });
  $$("[data-set]", $("#modal")).forEach((b) => b.addEventListener("click", async () => { await setStatus(o.id, b.dataset.set, true); orderModal(o.id); render(); toast(`Order ${o.id} marked as ${b.dataset.set}`); }));
  $("#mSave").addEventListener("click", async () => { try { await persistOrder(o, { adminNote: $("#adminNote").value }); toast("Notes saved"); } catch (e) { fail(e, "Saving notes"); } });
  $("#mPrint").addEventListener("click", () => printInvoice(o.id));
  $("#mDel").addEventListener("click", () => deleteOrders([o.id]));
}

function printInvoice(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  const w = window.open("", "_blank", "width=820,height=900");
  const origin = location.href.replace(/[^/]*$/, "");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.id)}</title><style>
    body{font-family:Segoe UI,Arial,sans-serif;color:#111;margin:40px}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:18px}
    img.l{height:70px}h1{margin:0;font-size:26px;letter-spacing:.1em}table{width:100%;border-collapse:collapse;margin-top:26px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left;font-size:14px}th{background:#f3f0e9;text-transform:uppercase;font-size:11px;letter-spacing:.08em}
    .tot{margin-left:auto;margin-top:18px;width:280px}.tot div{display:flex;justify-content:space-between;padding:5px 0}.tot .g{font-size:18px;font-weight:700;border-top:2px solid #111;margin-top:6px;padding-top:10px}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:22px;font-size:14px;line-height:1.7}.foot{margin-top:50px;text-align:center;color:#666;font-size:12px}</style></head><body>
    <div class="top"><img class="l" src="${origin}images/superfit-wordmark.png"><div style="text-align:right"><h1>INVOICE</h1><div>#${esc(o.id)}<br>${fday(o.createdAtMs)}</div></div></div>
    <div class="meta"><div><strong>Bill / Ship to</strong><br>${esc(o.customerName || "Guest")}<br>${esc(o.phone || "")}<br>${esc(o.city || "")}<br>${esc(o.address || "")}</div><div style="text-align:right"><strong>Payment</strong><br>${esc(payLabel(o.paymentMethod))}<br><strong>Status</strong><br>${esc(o.status)}</div></div>
    <table><thead><tr><th>Item</th><th>Size</th><th>Qty</th><th>Price</th></tr></thead><tbody>${o.items.map((i) => `<tr><td>${esc(i.title)}</td><td>${esc(i.size || "-")}</td><td>${i.qty || 1}</td><td>${esc(i.price)}</td></tr>`).join("")}</tbody></table>
    <div class="tot"><div><span>Subtotal</span><span>${money(o.subtotal)}</span></div>${o.discount ? `<div><span>Discount</span><span>- ${money(o.discount)}</span></div>` : ""}<div><span>Shipping</span><span>${o.shipping ? money(o.shipping) : "Free"}</span></div><div class="g"><span>Total</span><span>${money(o.total)}</span></div></div>
    <div class="foot">Thank you for shopping with Super Fit &#128081;${state.settings.phone ? " &bull; " + esc(state.settings.phone) : ""}</div>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
}

// ====================================================================
//  Shared: seed catalog
// ====================================================================
async function ensureSeeded() {
  return; // defaults are merged on load; tombstones handle deletion
  if (state.seeded) return;
  for (const d of DEFAULT_CATALOG) {
    const p = state.products.find((x) => x.id === d.id) || d;
    await FB.upsertProduct(p);
  }
  state.seeded = true;
}



// Super Fit Admin Dashboard - products, customers, coupons, subscribers, settings



const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const BASE_SECTIONS = { arrivals: "New Arrivals (Winter 26) / وصل حديثاً", winter25: "Winter 25 / شتاء 25", summer: "Summer / الصيف" };
const ALL_SECTIONS = () => {
  const m = { ...BASE_SECTIONS };
  (state.sections || []).forEach((s) => { if (s.id) m[s.id] = `${s.nameAr || s.nameEn || s.id}${s.nameEn && s.nameAr ? " / " + s.nameEn : ""}`; });
  return m;
};
const CATS = () => [...new Set([...DEFAULT_CATALOG.map((p) => p.cat), ...state.products.map((p) => p.cat), ...(state.sections || []).map((s) => (s.nameEn || s.id).toUpperCase())])].filter(Boolean);
const ALL_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];
const PRESET_COLORS = ["#000000", "#FFFFFF", "#E5D9CC", "#9A5630", "#4A4A4A", "#1E3A5F", "#2D4A3E", "#7F1D1D", "#D4AF37", "#808080"];

// ====================================================================
//  Products
// ====================================================================
const pf = { q: "", cat: "all", stock: "all" };

register("products", (el) => {
  const low = state.settings.lowStockLevel ?? 5;
  const list = state.products.filter((p) => {
    if (pf.cat !== "all" && p.cat !== pf.cat) return false;
    if (pf.stock === "out" && Number(p.stock) > 0) return false;
    if (pf.stock === "low" && !(Number(p.stock) > 0 && Number(p.stock) <= low)) return false;
    if (pf.stock === "hidden" && p.visible !== false) return false;
    if (pf.q && !`${p.title} ${p.cat}`.toLowerCase().includes(pf.q.toLowerCase())) return false;
    return true;
  });
  const stockValue = state.products.reduce((s, p) => s + num(p.price) * Number(p.stock || 0), 0);
  el.innerHTML = `
    <div class="grid g4" style="margin-bottom:18px">
      <div class="card kpi"><div class="lbl">Products</div><div class="val">${state.products.length}</div><div class="delta">${state.products.filter((p) => p.visible === false).length} hidden</div></div>
      <div class="card kpi"><div class="lbl">Units in stock</div><div class="val">${state.products.reduce((s, p) => s + Number(p.stock || 0), 0)}</div><div class="delta">Inventory value ${money(stockValue)}</div></div>
      <div class="card kpi"><div class="lbl">Low stock</div><div class="val" style="color:var(--warn)">${state.products.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= low).length}</div><div class="delta">&le; ${low} units</div></div>
      <div class="card kpi"><div class="lbl">Sold out</div><div class="val" style="color:var(--bad)">${state.products.filter((p) => Number(p.stock) <= 0).length}</div><div class="delta">Hidden "Add to cart"</div></div>
    </div>
    <div class="toolbar">
      <input class="search" id="pq" placeholder="Search products..." value="${esc(pf.q)}">
      <select id="pcat" class="inline"><option value="all">All categories</option>${CATS().map((c) => `<option ${pf.cat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <select id="pstock" class="inline"><option value="all">All stock</option><option value="low">Low stock</option><option value="out">Sold out</option><option value="hidden">Hidden</option></select>
      <span class="grow"></span>
      <button class="btn" id="pbulk">% Bulk price</button><button class="btn" id="pexport">&#11015; CSV</button><button class="btn primary" id="padd">+ Add product</button>
    </div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Section</th><th>Price</th><th>Stock</th><th>Visible</th><th></th></tr></thead><tbody>
    ${list.map((p) => `<tr>
      <td><div style="display:flex;gap:12px;align-items:center"><img class="thumb" src="${esc(p.img)}" onerror="this.style.opacity=.2"><div><strong>${esc(p.title)}</strong><div class="sub">${esc(p.id)}</div></div></div></td>
      <td><span class="tag">${esc(p.cat)}</span></td><td class="sub">${esc(ALL_SECTIONS()[p.section] || p.section || "-")}</td>
      <td><input class="inline pprice" data-id="${esc(p.id)}" type="number" min="0" value="${num(p.price)}" style="width:96px">${p.reg ? `<div class="sub"><s>${money(p.reg)}</s></div>` : ""}</td>
      <td><input class="inline pstock" data-id="${esc(p.id)}" type="number" min="0" value="${Number(p.stock ?? 0)}" style="width:76px">${Number(p.stock) <= 0 ? ' <span class="tag bad">out</span>' : Number(p.stock) <= low ? ' <span class="tag warn">low</span>' : ""}</td>
      <td><label class="switch"><input type="checkbox" class="pvis" data-id="${esc(p.id)}" ${p.visible === false ? "" : "checked"}><span></span></label></td>
      <td><div class="row-actions"><button class="btn sm" data-edit="${esc(p.id)}">Edit</button><button class="btn sm" data-dup="${esc(p.id)}" title="Duplicate">&#10064;</button><button class="btn sm danger" data-del="${esc(p.id)}">&times;</button></div></td></tr>`).join("") || `<tr><td colspan="7"><div class="empty">No products found.</div></td></tr>`}
    </tbody></table></div>`;
  $("#pstock", el).value = pf.stock;
  $("#pq", el).addEventListener("input", (e) => { pf.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#pq"); i.focus(); i.setSelectionRange(pos, pos); });
  $("#pcat", el).addEventListener("change", (e) => { pf.cat = e.target.value; render(); });
  $("#pstock", el).addEventListener("change", (e) => { pf.stock = e.target.value; render(); });
  $("#padd", el).addEventListener("click", () => productModal());
  $("#pbulk", el).addEventListener("click", bulkPriceModal);
  $("#pexport", el).addEventListener("click", () => download("superfit-products.csv", toCSV([["ID", "Title", "Category", "Section", "Price", "Compare price", "Stock", "Visible"], ...state.products.map((p) => [p.id, p.title, p.cat, p.section, p.price, p.reg, p.stock, p.visible !== false])])));
  const quick = async (id, patch, msg) => { const p = state.products.find((x) => x.id === id); try { Object.assign(p, patch); await ensureSeeded(); await FB.upsertProduct(p); toast(msg); render(); } catch (e) { fail(e, "Saving product"); } };
  $$(".pprice", el).forEach((i) => i.addEventListener("change", () => quick(i.dataset.id, { price: Number(i.value) }, "Price updated")));
  $$(".pstock", el).forEach((i) => i.addEventListener("change", () => quick(i.dataset.id, { stock: Math.max(0, Number(i.value)) }, "Stock updated")));
  $$(".pvis", el).forEach((i) => i.addEventListener("change", () => quick(i.dataset.id, { visible: i.checked }, i.checked ? "Product is now visible" : "Product hidden from store")));
  $$("[data-edit]", el).forEach((b) => b.addEventListener("click", () => productModal(b.dataset.edit)));
  $$("[data-dup]", el).forEach((b) => b.addEventListener("click", () => { const p = state.products.find((x) => x.id === b.dataset.dup); productModal(null, { ...p, title: p.title + " (copy)" }); }));
  $$("[data-del]", el).forEach((b) => b.addEventListener("click", async () => {
    const p = state.products.find((x) => x.id === b.dataset.del);
    if (!confirm(`Remove "${p.title}" from the store?`)) return;
    try { await ensureSeeded(); await FB.upsertProduct({ id: p.id, title: p.title, deleted: true, visible: false }); state.products = state.products.filter((x) => x.id !== p.id); toast("Product removed"); render(); } catch (e) { fail(e, "Deleting product"); }
  }));
});

function compress(file, maxW = 720, q = 0.72) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const sc = Math.min(1, maxW / img.width);
        const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        let out = c.toDataURL("image/jpeg", q);
        if (out.length > 280000) out = c.toDataURL("image/jpeg", 0.56);
        resolve(out);
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

function productModal(id, preset) {
  const p = preset ? { ...preset } : id ? { ...state.products.find((x) => x.id === id) } : { title: "", cat: "BOXY TEE", section: "arrivals", price: "", reg: "", stock: 20, visible: true, desc: "Crafted in premium fabric with a relaxed fit, reinforced seams and clean finishing.", img: "", img2: "", colors: ["#000000", "#E5D9CC"], sizes: ["S", "M", "L", "XL"] };
  const isNew = !id;
  const prodColors = Array.isArray(p.colors) && p.colors.length ? [...p.colors] : ["#000000"];
  const prodSizes = Array.isArray(p.sizes) && p.sizes.length ? [...p.sizes] : ["S", "M", "L", "XL"];
  openModal(`
    <div class="modal-h"><h2>${isNew ? "إضافة منتج جديد / Add product" : "تعديل المنتج / Edit product"}</h2><button class="x" data-close>&times;</button></div>
    <form id="pForm"><div class="modal-b"><div class="form">
      <div class="field full"><label>اسم المنتج / Product name</label><input id="fTitle" required value="${esc(p.title)}" placeholder="Oversized Cream Tee"></div>
      <div class="field"><label>التصنيف / Category</label><input id="fCat" list="catList" required value="${esc(p.cat)}"><datalist id="catList">${CATS().map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
      <div class="field"><label>القسم / Store section</label><select id="fSec">${Object.entries(ALL_SECTIONS()).map(([k, v]) => `<option value="${esc(k)}" ${p.section === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>
      <div class="field"><label>السعر بعد الخصم / Price (${esc(state.settings.currency)})</label><input id="fPrice" type="number" min="0" step="1" required value="${esc(p.price)}"></div>
      <div class="field"><label>السعر قبل الخصم (اختياري) / Old price</label><input id="fReg" type="number" min="0" step="1" value="${p.reg || ""}"><span class="hint">يظهر مشطوباً مع شارة التوفير عند وجود خصم.</span></div>
      <div class="field"><label>الكمية المتاحة في المخزون / Stock</label><input id="fStock" type="number" min="0" required value="${esc(p.stock ?? 0)}"></div>
      <div class="field"><label>الظهور في المتجر / Visibility</label><select id="fVis"><option value="1" ${p.visible !== false ? "selected" : ""}>ظاهر في المتجر / Visible</option><option value="0" ${p.visible === false ? "selected" : ""}>مخفي / Hidden</option></select></div>
      <div class="field full"><label>الوصف / Description</label><textarea id="fDesc">${esc(p.desc || "")}</textarea></div>
      <div class="field full">
        <label>الألوان المتاحة / Colors</label>
        <div id="pColorsWrap" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px"></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
          ${PRESET_COLORS.map((c) => `<button type="button" class="cpreset" data-c="${c}" title="${c}" style="width:24px;height:24px;border-radius:50%;border:2px solid var(--line);background:${c}"></button>`).join("")}
          <input type="color" id="cPick" value="#000000" style="width:36px;height:30px;padding:0;border:1px solid var(--line);border-radius:8px;background:none">
          <button type="button" class="btn sm" id="cAddBtn">+ إضافة لون</button>
        </div>
      </div>
      <div class="field full">
        <label>المقاسات المتاحة / Sizes</label>
        <div id="pSizesWrap" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          ${ALL_SIZES.map((sz) => `<label style="display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel-2);cursor:pointer"><input type="checkbox" class="psize-cb" value="${sz}" ${prodSizes.includes(sz) ? "checked" : ""}><span>${sz}</span></label>`).join("")}
          <input id="fCustomSizes" placeholder="مقاسات إضافية مفصولة بفاصلة (مثال: 30, 32)" value="${esc(prodSizes.filter((s) => !ALL_SIZES.includes(s)).join(", "))}" style="min-width:180px;flex:1">
        </div>
      </div>
      <div class="field"><label>الصورة الرئيسية / Main image</label><div class="img-up"><img id="prev1" src="${esc(p.img)}"><div class="col"><input type="file" id="up1" accept="image/*"><input id="fImg" placeholder="أو رابط / مسار الصورة" value="${esc(p.img && !p.img.startsWith("data:") ? p.img : "")}"></div></div></div>
      <div class="field"><label>صورة إضافية (اختياري) / Hover image</label><div class="img-up"><img id="prev2" src="${esc(p.img2 || p.img)}"><div class="col"><input type="file" id="up2" accept="image/*"><div style="display:flex;gap:6px"><input id="fImg2" style="flex:1" placeholder="رابط أو مسار الصورة" value="${esc(p.img2 && !p.img2.startsWith("data:") ? p.img2 : "")}"><button type="button" class="btn sm danger" id="clrImg2">مسح</button></div></div></div></div>
    </div></div>
    <div class="modal-f"><button type="button" class="btn" data-close>إلغاء</button><button type="submit" class="btn primary">${isNew ? "إضافة المنتج" : "حفظ التعديلات"}</button></div></form>`, { large: true });
  const renderColorChips = () => {
    $("#pColorsWrap").innerHTML = prodColors.map((c, idx) =>
      `<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid var(--line);background:var(--panel-2);font-size:12px"><i style="width:14px;height:14px;border-radius:50%;background:${esc(c)};border:1px solid rgba(255,255,255,.25);display:inline-block"></i>${esc(c)}<button type="button" data-rmc="${idx}" style="background:none;border:0;color:var(--bad);font-weight:700;padding:0 2px">&times;</button></span>`
    ).join("") || `<span class="hint">لم يتم اختيار ألوان</span>`;
    $$("[data-rmc]", $("#pColorsWrap")).forEach((b) => b.addEventListener("click", () => { prodColors.splice(Number(b.dataset.rmc), 1); renderColorChips(); }));
  };
  renderColorChips();
  $$(".cpreset").forEach((b) => b.addEventListener("click", () => { if (!prodColors.includes(b.dataset.c)) { prodColors.push(b.dataset.c); renderColorChips(); } }));
  $("#cAddBtn").addEventListener("click", () => { const c = $("#cPick").value.toUpperCase(); if (!prodColors.includes(c)) { prodColors.push(c); renderColorChips(); } });
  const data = { img: p.img || "", img2: p.img2 || "" };
  const bindImg = (n, key, pathInput) => {
    $("#up" + n).addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        data[key] = await compress(f);
        $("#prev" + n).src = data[key];
        $(pathInput).value = "";
        // When main image changes, wipe old hover image so the old photo never appears anywhere
        if (key === "img") {
          data.img2 = "";
          $("#prev2").src = data.img;
          $("#fImg2").value = "";
        }
        toast(`الصورة جاهزة (${Math.round(data[key].length / 1024)} KB)`, "info");
      } catch { toast("تعذر قراءة الصورة", "err"); }
    });
    $(pathInput).addEventListener("input", (e) => {
      data[key] = e.target.value.trim();
      $("#prev" + n).src = data[key];
      if (key === "img") {
        data.img2 = "";
        $("#prev2").src = data.img;
        $("#fImg2").value = "";
      }
    });
  };
  bindImg(1, "img", "#fImg"); bindImg(2, "img2", "#fImg2");
  $("#clrImg2")?.addEventListener("click", () => { data.img2 = ""; $("#fImg2").value = ""; $("#prev2").src = data.img || ""; toast("تم مسح الصورة الإضافية", "info"); });
  $("#pForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!data.img) return toast("Please add a main image", "err");
    const pickedSizes = $$(".psize-cb:checked").map((cb) => cb.value);
    const customSizes = ($("#fCustomSizes").value || "").split(",").map((s) => s.trim()).filter(Boolean);
    const finalSizes = [...new Set([...pickedSizes, ...customSizes])];
    const out = {
      ...(isNew ? {} : p), id: isNew ? `${slug($("#fTitle").value)}-${Date.now().toString(36)}` : p.id,
      title: $("#fTitle").value.trim(), cat: $("#fCat").value.trim().toUpperCase(), section: $("#fSec").value,
      price: Number($("#fPrice").value), reg: Number($("#fReg").value) || 0, stock: Math.max(0, Number($("#fStock").value)),
      visible: $("#fVis").value === "1", desc: $("#fDesc").value.trim(), img: data.img, img2: (data.img2 && data.img2 !== data.img) ? data.img2 : "",
      colors: prodColors.length ? prodColors : ["#000000"],
      sizes: finalSizes.length ? finalSizes : ["S", "M", "L", "XL"],
      deleted: false,
    };
    if (out.reg && out.reg <= out.price) out.reg = 0;
    if ((out.img.length + out.img2.length) > 900000) return toast("Images are too large for one product. Use smaller images or paste an image path.", "err");
    try {
      await ensureSeeded(); const res = await FB.upsertProduct(out);
      const i = state.products.findIndex((x) => x.id === out.id);
      if (i >= 0) state.products[i] = out; else state.products.unshift(out);
      closeModal(); if (res?.synced) { toast(isNew ? "تمت إضافة المنتج وحفظ الصورة للجميع بنجاح ✓" : "تم تحديث الصورة والمنتج للجميع بنجاح ✓"); } else { toast("تحذير: اتحفظت على جهازك فقط! السبب: " + (res?.error || "صلاحيات Firestore"), "err"); } render();
    } catch (err) { fail(err, "Saving product"); }
  });
}

function bulkPriceModal() {
  openModal(`<div class="modal-h"><h2>Bulk price update</h2><button class="x" data-close>&times;</button></div>
    <form id="bForm"><div class="modal-b"><div class="form">
      <div class="field"><label>Apply to</label><select id="bCat"><option value="all">All products</option>${CATS().map((c) => `<option>${esc(c)}</option>`).join("")}</select></div>
      <div class="field"><label>Change by (%)</label><input id="bPct" type="number" step="1" required placeholder="-10 for 10% off, 15 for +15%"></div>
      <div class="field full"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bReg"> Keep the old price as a strikethrough (sale mode)</label></div>
    </div></div><div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Apply</button></div></form>`);
  $("#bForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pct = Number($("#bPct").value), cat = $("#bCat").value, keep = $("#bReg").checked;
    const targets = state.products.filter((p) => cat === "all" || p.cat === cat);
    if (!confirm(`Change the price of ${targets.length} product(s) by ${pct}%?`)) return;
    try {
      await ensureSeeded();
      for (const p of targets) { const old = num(p.price); p.price = Math.max(0, Math.round(old * (1 + pct / 100))); if (keep && pct < 0) p.reg = old; await FB.upsertProduct(p); }
      closeModal(); toast(`${targets.length} prices updated`); render();
    } catch (err) { fail(err, "Bulk update"); }
  });
}

// ====================================================================
//  Customers
// ====================================================================
let cq = "";
register("customers", (el) => {
  const all = buildCustomers();
  const list = all.filter((c) => !cq || `${c.fullName} ${c.phone} ${c.email} ${c.city}`.toLowerCase().includes(cq.toLowerCase()));
  el.innerHTML = `
    <div class="grid g3" style="margin-bottom:18px">
      <div class="card kpi"><div class="lbl">Total customers</div><div class="val">${all.length}</div><div class="delta">${all.filter((c) => c.registered).length} registered &bull; ${all.filter((c) => !c.registered).length} guests</div></div>
      <div class="card kpi"><div class="lbl">Repeat buyers</div><div class="val">${all.filter((c) => c.orders.length > 1).length}</div><div class="delta">more than one order</div></div>
      <div class="card kpi"><div class="lbl">Lifetime value (avg)</div><div class="val">${money(all.length ? all.reduce((s, c) => s + c.spent, 0) / all.length : 0)}</div><div class="delta">per customer</div></div>
    </div>
    <div class="toolbar"><input class="search" id="cq" placeholder="Search name, phone, email, city..." value="${esc(cq)}"><span class="grow"></span><button class="btn" id="cexport">&#11015; Export CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Customer</th><th>Contact</th><th>City</th><th>Orders</th><th>Spent</th><th>Type</th><th></th></tr></thead><tbody>
    ${list.map((c, i) => `<tr><td><strong>${esc(c.fullName || "-")}</strong><div class="sub">${c.createdAtMs ? "Since " + fday(c.createdAtMs) : ""}</div></td>
      <td>${esc(c.phone || "-")}<div class="sub">${esc(c.email || "")}</div></td><td>${esc(c.city || "-")}</td><td>${c.orders.length}</td><td><strong>${money(c.spent)}</strong></td>
      <td><span class="tag ${c.registered ? "ok" : ""}">${c.registered ? "Registered" : "Guest"}</span></td>
      <td><div class="row-actions"><button class="btn sm" data-c="${i}">Details</button>${c.phone ? `<a class="btn sm" target="_blank" href="${waLink(c.phone)}">WhatsApp</a>` : ""}</div></td></tr>`).join("") || `<tr><td colspan="7"><div class="empty">لا يوجد عملاء بعد — يظهر العملاء هنا تلقائياً بمجرد إرسال أي طلب.</div></td></tr>`}
    </tbody></table></div>`;
  $("#cq", el).addEventListener("input", (e) => { cq = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#cq"); i.focus(); i.setSelectionRange(pos, pos); });
  $("#cexport", el).addEventListener("click", () => download("superfit-customers.csv", toCSV([["Name", "Phone", "Email", "City", "Address", "Orders", "Spent", "Type"], ...list.map((c) => [c.fullName, c.phone, c.email, c.city, c.address, c.orders.length, c.spent, c.registered ? "Registered" : "Guest"])])));
  $$("[data-c]", el).forEach((b) => b.addEventListener("click", () => customerModal(list[Number(b.dataset.c)])));
});

function customerModal(c) {
  openModal(`<div class="modal-h"><h2>${esc(c.fullName || "Customer")}</h2><button class="x" data-close>&times;</button></div>
    <div class="modal-b"><dl class="kv"><dt>Phone</dt><dd>${esc(c.phone || "-")}</dd><dt>Email</dt><dd>${esc(c.email || "-")}</dd><dt>City</dt><dd>${esc(c.city || "-")}</dd><dt>Address</dt><dd>${esc(c.address || "-")}</dd>
    <dt>Orders</dt><dd>${c.orders.length}</dd><dt>Total spent</dt><dd><strong>${money(c.spent)}</strong></dd></dl>
    <h3 style="margin:20px 0 10px">Order history</h3>
    ${c.orders.map((o) => `<div class="list-row"><div class="grow"><strong>${esc(o.id)}</strong><span class="hint">${fdate(o.createdAtMs)} &bull; ${o.items.length} item(s)</span></div><b>${money(o.total)}</b><span class="pill s-${o.status}">${o.status}</span></div>`).join("") || '<div class="hint">No orders yet.</div>'}</div>
    <div class="modal-f">${c.registered ? '<button class="btn danger" id="cDel" style="margin-right:auto">Delete customer profile</button>' : ""}${c.phone ? `<a class="btn" target="_blank" href="${waLink(c.phone)}">WhatsApp</a>` : ""}<button class="btn primary" data-close>Close</button></div>`);
  $("#cDel")?.addEventListener("click", async () => {
    if (!confirm("Delete this customer profile? (Their orders are kept.)")) return;
    try { await FB.removeCustomer(c.id); state.customers = state.customers.filter((x) => x.id !== c.id); closeModal(); toast("Customer deleted"); render(); } catch (e) { fail(e, "Deleting customer"); }
  });
}

// ====================================================================
//  Coupons
// ====================================================================
register("coupons", (el) => {
  const now = Date.now();
  el.innerHTML = `
    <div class="toolbar"><span class="hint">Customers enter these codes in the cart to get a discount.</span><span class="grow"></span><button class="btn primary" id="cadd">+ New coupon</button></div>
    <div class="table-wrap"><table><thead><tr><th>Code</th><th>Discount</th><th>Min. order</th><th>Usage</th><th>Expires</th><th>Active</th><th></th></tr></thead><tbody>
    ${state.coupons.map((c) => `<tr><td><strong style="letter-spacing:.08em">${esc(c.code || c.id)}</strong></td>
      <td>${c.type === "percent" ? c.value + "%" : money(c.value)}</td><td>${c.minOrder ? money(c.minOrder) : "-"}</td>
      <td>${c.used || 0}${c.maxUses ? " / " + c.maxUses : ""}</td>
      <td>${c.expiresAt ? (c.expiresAt < now ? '<span class="tag bad">Expired</span> ' : "") + fday(c.expiresAt) : "Never"}</td>
      <td><label class="switch"><input type="checkbox" class="cact" data-id="${esc(c.id)}" ${c.active === false ? "" : "checked"}><span></span></label></td>
      <td><div class="row-actions"><button class="btn sm" data-ce="${esc(c.id)}">Edit</button><button class="btn sm danger" data-cd="${esc(c.id)}">&times;</button></div></td></tr>`).join("") || `<tr><td colspan="7"><div class="empty">No coupons yet. Create your first discount code.</div></td></tr>`}
    </tbody></table></div>`;
  $("#cadd", el).addEventListener("click", () => couponModal());
  $$("[data-ce]", el).forEach((b) => b.addEventListener("click", () => couponModal(b.dataset.ce)));
  $$(".cact", el).forEach((i) => i.addEventListener("change", async () => { const c = state.coupons.find((x) => x.id === i.dataset.id); c.active = i.checked; try { await FB.upsertCoupon(c); toast("Coupon updated"); } catch (e) { fail(e, "Updating coupon"); } }));
  $$("[data-cd]", el).forEach((b) => b.addEventListener("click", async () => { if (!confirm("Delete this coupon?")) return; try { await FB.removeCoupon(b.dataset.cd); state.coupons = state.coupons.filter((c) => c.id !== b.dataset.cd); toast("Coupon deleted"); render(); } catch (e) { fail(e, "Deleting coupon"); } }));
});

function couponModal(id) {
  const c = id ? state.coupons.find((x) => x.id === id) : { code: "", type: "percent", value: 10, minOrder: 0, maxUses: 0, active: true };
  const d = c.expiresAt ? new Date(c.expiresAt).toISOString().slice(0, 10) : "";
  openModal(`<div class="modal-h"><h2>${id ? "Edit" : "New"} coupon</h2><button class="x" data-close>&times;</button></div>
    <form id="cpForm"><div class="modal-b"><div class="form">
      <div class="field"><label>Code</label><input id="kCode" required ${id ? "readonly" : ""} value="${esc(c.code || "")}" placeholder="SUPER10" style="text-transform:uppercase"></div>
      <div class="field"><label>Type</label><select id="kType"><option value="percent" ${c.type === "percent" ? "selected" : ""}>Percentage (%)</option><option value="fixed" ${c.type === "fixed" ? "selected" : ""}>Fixed amount</option></select></div>
      <div class="field"><label>Value</label><input id="kVal" type="number" min="1" required value="${c.value}"></div>
      <div class="field"><label>Minimum order (0 = none)</label><input id="kMin" type="number" min="0" value="${c.minOrder || 0}"></div>
      <div class="field"><label>Max uses (0 = unlimited)</label><input id="kMax" type="number" min="0" value="${c.maxUses || 0}"></div>
      <div class="field"><label>Expiry date (optional)</label><input id="kExp" type="date" value="${d}"></div>
    </div></div><div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Save coupon</button></div></form>`);
  $("#cpForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("#kCode").value.trim().toUpperCase();
    const out = { ...c, code, id: code, type: $("#kType").value, value: Number($("#kVal").value), minOrder: Number($("#kMin").value) || 0, maxUses: Number($("#kMax").value) || 0, expiresAt: $("#kExp").value ? new Date($("#kExp").value + "T23:59:59").getTime() : 0, active: c.active !== false, used: c.used || 0 };
    if (out.type === "percent" && out.value > 100) return toast("Percentage cannot exceed 100", "err");
    try { await FB.upsertCoupon(out); const i = state.coupons.findIndex((x) => x.id === code); if (i >= 0) state.coupons[i] = out; else state.coupons.unshift(out); closeModal(); toast("Coupon saved"); render(); } catch (err) { fail(err, "Saving coupon"); }
  });
}

// ====================================================================
//  Newsletter
// ====================================================================
register("newsletter", (el) => {
  const list = [...state.newsletter].sort((a, b) => (b.subscribedAtMs || 0) - (a.subscribedAtMs || 0));
  el.innerHTML = `
    <div class="toolbar"><span class="tag">${list.length} subscribers</span><span class="grow"></span><button class="btn" id="ncopy">Copy all emails</button><button class="btn" id="nexport">&#11015; Export CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Email</th><th>Subscribed</th><th></th></tr></thead><tbody>
    ${list.map((n) => `<tr><td><strong>${esc(n.email)}</strong></td><td class="sub">${fdate(n.subscribedAtMs)}</td><td><div class="row-actions"><a class="btn sm" href="mailto:${esc(n.email)}">Email</a><button class="btn sm danger" data-nd="${esc(n.id)}">&times;</button></div></td></tr>`).join("") || `<tr><td colspan="3"><div class="empty">No subscribers yet.</div></td></tr>`}
    </tbody></table></div>`;
  $("#ncopy", el).addEventListener("click", async () => { await navigator.clipboard.writeText(list.map((n) => n.email).join(", ")); toast("Emails copied"); });
  $("#nexport", el).addEventListener("click", () => download("superfit-subscribers.csv", toCSV([["Email", "Subscribed"], ...list.map((n) => [n.email, fdate(n.subscribedAtMs)])])));
  $$("[data-nd]", el).forEach((b) => b.addEventListener("click", async () => { if (!confirm("Remove this subscriber?")) return; try { await FB.removeNewsletter(b.dataset.nd); state.newsletter = state.newsletter.filter((n) => n.id !== b.dataset.nd); toast("Subscriber removed"); render(); } catch (e) { fail(e, "Removing subscriber"); } }));
});

// ====================================================================
//  Settings, admins, backup
// ====================================================================
register("settings", (el) => {
  const s = state.settings;
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const f = (id, label, val, type = "text", hint = "", cls = "") => `<div class="field ${cls}"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(val ?? "")}">${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
  el.innerHTML = `
    <form id="sForm" class="grid g-2-1">
      <div class="grid">
        <div class="card"><h3>${L("حالة المتجر", "Store Status")}</h3>
          <div class="list-row"><div class="grow"><strong>${L("استقبال الطلبات الجديدة", "Accept New Orders")}</strong><span class="hint">${L("عند الإيقاف، يظهر شريط تنبيه ويتم إيقاف إتمام الطلبات مؤقتاً.", "When off, the store shows a banner and checkout is paused.")}</span></div><label class="switch"><input type="checkbox" id="sOpen" ${s.storeOpen === false ? "" : "checked"}><span></span></label></div>
          <div class="form" style="margin-top:14px">${f("sClosedMsg", L("رسالة إغلاق المتجر", "Closed Store Message"), s.closedMessage, "text", "", "full")}</div></div>
        <div class="card"><h3>${L("محتوى الواجهة الرئيسية", "Storefront Content")}</h3><div class="form">
          ${f("sName", L("اسم المتجر", "Store Name"), s.storeName)}${f("sTag", L("الوصف المختصر", "Tagline"), s.tagline)}
          ${f("sAnn", L("شريط الإعلانات العلوي", "Announcement Bar"), s.announcement, "text", L("افصل بين كل جملة والأخرى بعلامة |", "Separate messages with the | character"), "full")}
          ${f("sHBadge", L("شارة البانر الرئيسي", "Hero Badge"), s.heroBadge, "text", "", "full")}
          ${f("sHTitle", L("العنوان الرئيسي", "Hero Headline"), s.heroTitle, "text", L("3 سطور مفصولة بعلامة | (السطر الأوسط يظهر باللون الذهبي)", "3 lines separated by | (middle line is highlighted)"), "full")}
          <div class="field full"><label for="sHDesc">${L("وصف البانر الرئيسي", "Hero Description")}</label><textarea id="sHDesc">${esc(s.heroDesc)}</textarea></div></div></div>
        <div class="card"><h3>${L("الشحن والعملة والمخزون", "Shipping, Currency & Stock")}</h3><div class="form">
          ${f("sShip", L("مصاريف الشحن", "Shipping Fee"), s.shippingFee, "number")}${f("sFree", L("شحن مجاني للطلبات فوق (0 = غير مفعل)", "Free Shipping Over (0 = disabled)"), s.freeShippingOver, "number")}
          ${f("sCur", L("رمز العملة", "Currency Label"), s.currency)}${f("sLow", L("حد تنبيه انخفاض المخزون", "Low-Stock Alert Level"), s.lowStockLevel, "number")}</div></div>
        <div class="card"><h3>${L("بيانات التواصل والسوشيال ميديا", "Contact & Social Links")}</h3><div class="form">
          ${f("sPhone", L("رقم الهاتف", "Phone Number"), s.phone)}${f("sWa", L("رقم الواتساب", "WhatsApp Number"), s.whatsapp, "text", L("بكود الدولة، مثال: 201001234567", "With country code, e.g. 201001234567"))}
          ${f("sMail", L("البريد الإلكتروني للدعم", "Support Email"), s.email, "email")}${f("sIg", L("رابط إنستجرام", "Instagram URL"), s.instagram)}${f("sTt", L("رابط تيك توك", "TikTok URL"), s.tiktok)}</div></div>
        <div><button class="btn primary" type="submit" style="padding:12px 28px">${L("حفظ جميع الإعدادات", "Save All Settings")}</button></div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h3>${L("أمان حساب المالك (Owner RBAC)", "Owner Account Security")}</h3>
          <dl class="kv" style="margin:0 0 14px">
            <dt>${L("الحساب", "Email")}</dt><dd>${esc(state.user?.email || "-")}</dd>
            <dt>${L("الصلاحية", "Role")}</dt><dd><span class="tag ok">${esc(state.user?.role || "owner").toUpperCase()}</span></dd>
          </dl>
          <div style="display:grid;gap:8px">
            <button type="button" class="btn primary" id="sendResetBtn" style="width:100%;justify-content:center">${L("إرسال رابط تغيير كلمة المرور", "Send Password Reset Email")}</button>
          </div>
          <span class="hint" style="display:block;margin-top:10px">${L("الحساب محمي عبر Firebase Auth وقواعد Firestore، ولا يمكن لأي زائر إنشاء حساب مالك.", "Protected via Firebase Auth & Firestore RBAC rules. Self-signup is disabled.")}</span></div>
        <div class="card"><h3>${L("النسخ الاحتياطي والاستعادة", "Backup & Restore")}</h3>
          <p class="hint" style="margin-top:0">${L("تحميل نسخة احتياطية كاملة للمنتجات والكوبونات والإعدادات والطلبات، أو استعادتها من ملف.", "Download a full backup of products, coupons, settings and orders, or restore from a file.")}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="bk">&#11015; ${L("تحميل نسخة احتياطية", "Download Backup")}</button><label class="btn" style="cursor:pointer">&#11014; ${L("استعادة نسخة", "Restore")}<input type="file" id="rs" accept=".json" style="display:none"></label></div></div>
      </div>
    </form>`;
  $("#sForm", el).addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = { ...state.settings, storeOpen: $("#sOpen").checked, closedMessage: $("#sClosedMsg").value, storeName: $("#sName").value, tagline: $("#sTag").value, announcement: $("#sAnn").value, heroBadge: $("#sHBadge").value, heroTitle: $("#sHTitle").value, heroDesc: $("#sHDesc").value,
      shippingFee: Number($("#sShip").value) || 0, freeShippingOver: Number($("#sFree").value) || 0, currency: $("#sCur").value || "LE", lowStockLevel: Number($("#sLow").value) || 0,
      phone: $("#sPhone").value, whatsapp: $("#sWa").value, email: $("#sMail").value, instagram: $("#sIg").value, tiktok: $("#sTt").value };
    try { await FB.saveSettings(out); state.settings = out; toast(L("تم حفظ الإعدادات بنجاح ✓", "Settings saved ✓")); render(); } catch (err) { fail(err, L("حفظ الإعدادات", "Saving settings")); }
  });
  $("#sendResetBtn", el).addEventListener("click", async () => {
    const email = state.user?.email;
    if (!email) return toast(L("لا يوجد بريد إلكتروني مسجل", "No email found"), "err");
    try {
      await FB.sendOwnerPasswordReset(email);
      toast(L("تم إرسال رابط تغيير كلمة المرور إلى بريدك الإلكتروني ✓", "Password reset email sent ✓"));
    } catch (err) { fail(err, L("تغيير كلمة المرور", "Password reset")); }
  });
  $("#bk", el).addEventListener("click", () => download(`superfit-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ version: 1, exportedAt: Date.now(), settings: state.settings, products: state.products, coupons: state.coupons, orders: state.orders, newsletter: state.newsletter }, null, 2), "application/json"));
  $("#rs", el).addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse((await file.text()).replace(/^\ufeff/, ""));
      if (!confirm(L(`هل تريد استعادة ${data.products?.length || 0} منتج و ${data.coupons?.length || 0} كوبون والإعدادات من هذه النسخة؟`, `Restore ${data.products?.length || 0} products, ${data.coupons?.length || 0} coupons and settings from this backup?`))) return;
      for (const p of data.products || []) await FB.upsertProduct(p);
      for (const c of data.coupons || []) await FB.upsertCoupon(c);
      if (data.settings) await FB.saveSettings(data.settings);
      toast(L("تمت استعادة النسخة الاحتياطية بنجاح ✓", "Backup restored ✓")); await loadAll();
    } catch (err) { fail(err, L("استعادة النسخة", "Restore")); }
  });
});

// ====================================================================
//  Offers & Promotions
// ====================================================================
register("offers", (el) => {
  const now = Date.now();
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const statusOf = (o) => {
    if (o.active === false) return { cls: "bad", lbl: L("معطل", "Disabled") };
    if (o.startAt && now < o.startAt) return { cls: "warn", lbl: L("قادم", "Scheduled") };
    if (o.endAt && now > o.endAt) return { cls: "bad", lbl: L("منتهي", "Expired") };
    return { cls: "ok", lbl: L("نشط الآن", "Active Now") };
  };
  const scopeLabel = (o) => {
    if (o.scope === "section") return L("قسم: ", "Section: ") + (ALL_SECTIONS()[o.target] || o.target);
    if (o.scope === "category") return L("تصنيف: ", "Category: ") + o.target;
    if (o.scope === "product") {
      const pr = state.products.find((p) => p.id === o.target);
      return L("منتج: ", "Product: ") + (pr ? pr.title : o.target);
    }
    return L("جميع المنتجات", "All Products");
  };
  el.innerHTML = `
    <div class="toolbar">
      <span class="hint">${L("العروض النشطة تُطبّق تلقائياً على أسعار المنتجات وتظهر في الموقع بشارة الخصم.", "Active offers automatically discount matching products on the storefront.")}</span>
      <span class="grow"></span>
      <button class="btn primary" id="ofAdd">+ ${L("إنشاء عرض جديد", "New Offer")}</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>${L("اسم العرض", "Offer Title")}</th><th>${L("الخصم", "Discount")}</th><th>${L("النطاق", "Applies To")}</th><th>${L("تاريخ البداية", "Start")}</th><th>${L("تاريخ النهاية", "End")}</th><th>${L("الحالة", "Status")}</th><th>${L("تفعيل", "Active")}</th><th></th></tr></thead>
      <tbody>
      ${(state.offers || []).map((o) => {
        const st = statusOf(o);
        return `<tr>
          <td><strong>${esc(o.title)}</strong></td>
          <td><strong style="color:var(--gold)">${o.type === "percent" ? o.value + "%" : money(o.value)}</strong></td>
          <td class="sub">${esc(scopeLabel(o))}</td>
          <td class="sub">${o.startAt ? fdate(o.startAt) : L("فوراً", "Immediate")}</td>
          <td class="sub">${o.endAt ? fdate(o.endAt) : L("مفتوح", "No end")}</td>
          <td><span class="tag ${st.cls}">${st.lbl}</span></td>
          <td><label class="switch"><input type="checkbox" class="ofact" data-id="${esc(o.id)}" ${o.active === false ? "" : "checked"}><span></span></label></td>
          <td><div class="row-actions"><button class="btn sm" data-ofe="${esc(o.id)}">${L("تعديل", "Edit")}</button><button class="btn sm danger" data-ofd="${esc(o.id)}">&times;</button></div></td>
        </tr>`;
      }).join("") || `<tr><td colspan="8"><div class="empty">${L("لا توجد عروض حالياً. أنشئ أول عرض ليظهر تلقائياً على المنتجات.", "No offers yet. Create your first promotion.")}</div></td></tr>`}
      </tbody>
    </table></div>`;

  $("#ofAdd", el).addEventListener("click", () => offerModal());
  $$("[data-ofe]", el).forEach((b) => b.addEventListener("click", () => offerModal(b.dataset.ofe)));
  $$(".ofact", el).forEach((i) => i.addEventListener("change", async () => {
    const o = state.offers.find((x) => x.id === i.dataset.id);
    if (!o) return;
    o.active = i.checked;
    try { await FB.upsertOffer(o); toast(L("تم تحديث حالة العرض", "Offer updated")); render(); } catch (e) { fail(e, "Offer"); }
  }));
  $$("[data-ofd]", el).forEach((b) => b.addEventListener("click", async () => {
    if (!confirm(L("هل تريد حذف هذا العرض؟", "Delete this offer?"))) return;
    try { await FB.removeOffer(b.dataset.ofd); state.offers = state.offers.filter((x) => x.id !== b.dataset.ofd); toast(L("تم حذف العرض", "Offer deleted")); render(); } catch (e) { fail(e, "Offer"); }
  }));
});

function offerModal(id) {
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const o = id ? state.offers.find((x) => x.id === id) : { title: "", type: "percent", value: 20, scope: "all", target: "", startAt: 0, endAt: 0, active: true };
  const toDt = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
  openModal(`
    <div class="modal-h"><h2>${id ? L("تعديل العرض", "Edit Offer") : L("إنشاء عرض جديد", "New Offer")}</h2><button class="x" data-close>&times;</button></div>
    <form id="ofForm"><div class="modal-b"><div class="form">
      <div class="field full"><label>${L("اسم العرض", "Offer Title")}</label><input id="ofTitle" required value="${esc(o.title)}" placeholder="${L("مثال: عرض الشتاء 20%", "e.g. Winter Flash Sale 20%")}"></div>
      <div class="field"><label>${L("نوع الخصم", "Discount Type")}</label><select id="ofType"><option value="percent" ${o.type === "percent" ? "selected" : ""}>${L("نسبة مئوية (%)", "Percentage (%)")}</option><option value="fixed" ${o.type === "fixed" ? "selected" : ""}>${L("مبلغ ثابت", "Fixed Amount")}</option></select></div>
      <div class="field"><label>${L("قيمة الخصم", "Discount Value")}</label><input id="ofVal" type="number" min="1" required value="${o.value}"></div>
      <div class="field"><label>${L("تاريخ ووقت البداية (اختياري)", "Start Date & Time")}</label><input id="ofStart" type="datetime-local" value="${toDt(o.startAt)}"></div>
      <div class="field"><label>${L("تاريخ ووقت النهاية (اختياري)", "End Date & Time")}</label><input id="ofEnd" type="datetime-local" value="${toDt(o.endAt)}"></div>
      <div class="field"><label>${L("تطبيق العرض على", "Apply To")}</label><select id="ofScope">
        <option value="all" ${o.scope === "all" ? "selected" : ""}>${L("جميع المنتجات", "All Products")}</option>
        <option value="section" ${o.scope === "section" ? "selected" : ""}>${L("قسم معين", "Specific Section")}</option>
        <option value="category" ${o.scope === "category" ? "selected" : ""}>${L("تصنيف معين", "Specific Category")}</option>
        <option value="product" ${o.scope === "product" ? "selected" : ""}>${L("منتج محدد", "Specific Product")}</option>
      </select></div>
      <div class="field" id="ofTargetWrap"><label>${L("اختر الهدف", "Target")}</label><select id="ofTarget"></select></div>
    </div></div>
    <div class="modal-f"><button type="button" class="btn" data-close>${L("إلغاء", "Cancel")}</button><button type="submit" class="btn primary">${L("حفظ العرض", "Save Offer")}</button></div></form>`);

  const fillTarget = () => {
    const sc = $("#ofScope").value;
    const wrap = $("#ofTargetWrap");
    const sel = $("#ofTarget");
    if (sc === "all") { wrap.style.display = "none"; sel.innerHTML = ""; return; }
    wrap.style.display = "";
    if (sc === "section") sel.innerHTML = Object.entries(ALL_SECTIONS()).map(([k, v]) => `<option value="${esc(k)}" ${o.target === k ? "selected" : ""}>${esc(v)}</option>`).join("");
    else if (sc === "category") sel.innerHTML = CATS().map((c) => `<option value="${esc(c)}" ${o.target === c ? "selected" : ""}>${esc(c)}</option>`).join("");
    else sel.innerHTML = state.products.map((p) => `<option value="${esc(p.id)}" ${o.target === p.id ? "selected" : ""}>${esc(p.title)}</option>`).join("");
  };
  fillTarget();
  $("#ofScope").addEventListener("change", fillTarget);

  $("#ofForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const type = $("#ofType").value;
    const value = Number($("#ofVal").value);
    if (type === "percent" && value > 95) return toast(L("النسبة يجب ألا تتعدى 95%", "Percentage max is 95%"), "err");
    const out = {
      id: id || "offer-" + Date.now().toString(36),
      title: $("#ofTitle").value.trim(),
      type, value,
      scope: $("#ofScope").value,
      target: $("#ofScope").value === "all" ? "" : $("#ofTarget").value,
      startAt: $("#ofStart").value ? new Date($("#ofStart").value).getTime() : 0,
      endAt: $("#ofEnd").value ? new Date($("#ofEnd").value).getTime() : 0,
      active: o.active !== false,
    };
    try {
      await FB.upsertOffer(out);
      const i = state.offers.findIndex((x) => x.id === out.id);
      if (i >= 0) state.offers[i] = out; else state.offers.unshift(out);
      closeModal(); toast(L("تم حفظ العرض وسيظهر تلقائياً على الموقع ✓", "Offer saved & live ✓")); render();
    } catch (err) { fail(err, "Offer"); }
  });
}

// ====================================================================
//  Sections Management (Men's, Women's, Custom)
// ====================================================================
register("sections", (el) => {
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  el.innerHTML = `
    <div class="toolbar">
      <span class="hint">${L("أضف أقساماً جديدة (مثل: ملابس رجالي، ملابس حريمي) لتظهر تلقائياً في الصفحة الرئيسية وقائمة المنتجات.", "Add new store sections (e.g. Men's Wear, Women's Wear) to display on the homepage.")}</span>
      <span class="grow"></span>
      <button class="btn primary" id="secAdd">+ ${L("إضافة قسم جديد", "Add Section")}</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>${L("الصورة", "Image")}</th><th>${L("اسم القسم (عربي)", "Name (AR)")}</th><th>${L("الاسم (EN)", "Name (EN)")}</th><th>${L("عدد المنتجات", "Products")}</th><th>${L("ظاهر", "Visible")}</th><th></th></tr></thead>
      <tbody>
      ${(state.sections || []).map((s) => {
        const cnt = state.products.filter((p) => p.section === s.id).length;
        return `<tr>
          <td>${s.image ? `<img class="thumb" src="${esc(s.image)}" style="width:48px;height:48px;object-fit:cover;border-radius:8px">` : `<span class="tag">${esc(s.id)}</span>`}</td>
          <td><strong>${esc(s.nameAr || "-")}</strong></td>
          <td class="sub">${esc(s.nameEn || "-")}</td>
          <td>${cnt}</td>
          <td><label class="switch"><input type="checkbox" class="secvis" data-id="${esc(s.id)}" ${s.visible === false ? "" : "checked"}><span></span></label></td>
          <td><div class="row-actions"><button class="btn sm" data-se="${esc(s.id)}">${L("تعديل", "Edit")}</button><button class="btn sm danger" data-sd="${esc(s.id)}">&times;</button></div></td>
        </tr>`;
      }).join("") || `<tr><td colspan="6"><div class="empty">${L("لا توجد أقسام مضافة بعد. اضغط «إضافة قسم جديد» لإضافة ملابس رجالي أو حريمي.", "No custom sections yet. Click Add Section to create one.")}</div></td></tr>`}
      </tbody>
    </table></div>`;

  $("#secAdd", el).addEventListener("click", () => sectionModal());
  $$("[data-se]", el).forEach((b) => b.addEventListener("click", () => sectionModal(b.dataset.se)));
  $$(".secvis", el).forEach((i) => i.addEventListener("change", async () => {
    const s = state.sections.find((x) => x.id === i.dataset.id);
    if (!s) return;
    s.visible = i.checked;
    try { await FB.upsertSection(s); toast(L("تم تحديث القسم", "Section updated")); render(); } catch (e) { fail(e, "Section"); }
  }));
  $$("[data-sd]", el).forEach((b) => b.addEventListener("click", async () => {
    if (!confirm(L("هل تريد حذف هذا القسم؟", "Delete this section?"))) return;
    try { await FB.removeSection(b.dataset.sd); state.sections = state.sections.filter((x) => x.id !== b.dataset.sd); toast(L("تم حذف القسم", "Section deleted")); render(); } catch (e) { fail(e, "Section"); }
  }));
});

function sectionModal(id) {
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const s = id ? state.sections.find((x) => x.id === id) : { nameAr: "", nameEn: "", eyebrowAr: "كولكشن مميز", eyebrowEn: "FEATURED", image: "", visible: true, order: (state.sections?.length || 0) + 1 };
  openModal(`
    <div class="modal-h"><h2>${id ? L("تعديل القسم", "Edit Section") : L("إضافة قسم جديد", "Add New Section")}</h2><button class="x" data-close>&times;</button></div>
    <form id="secForm"><div class="modal-b"><div class="form">
      <div class="field"><label>${L("اسم القسم بالعربي", "Arabic Title")}</label><input id="secAr" required value="${esc(s.nameAr)}" placeholder="${L("مثال: ملابس رجالي", "e.g. ملابس رجالي")}"></div>
      <div class="field"><label>${L("اسم القسم بالإنجليزي", "English Title")}</label><input id="secEn" required value="${esc(s.nameEn)}" placeholder="e.g. Men's Wear"></div>
      <div class="field"><label>${L("عنوان فرعي (عربي)", "Eyebrow (AR)")}</label><input id="secEyAr" value="${esc(s.eyebrowAr || "كولكشن سوبر فيت")}"></div>
      <div class="field"><label>${L("عنوان فرعي (EN)", "Eyebrow (EN)")}</label><input id="secEyEn" value="${esc(s.eyebrowEn || "SUPER FIT COLLECTION")}"></div>
      <div class="field full"><label>${L("صورة القسم (اختياري)", "Section Image (optional)")}</label>
        <div class="img-up"><img id="secPrev" src="${esc(s.image || "")}"><div class="col"><input type="file" id="secUp" accept="image/*"><input id="secImg" placeholder="${L("أو رابط / مسار الصورة", "or image path / URL")}" value="${esc(s.image && !s.image.startsWith("data:") ? s.image : "")}"></div></div>
      </div>
    </div></div>
    <div class="modal-f"><button type="button" class="btn" data-close>${L("إلغاء", "Cancel")}</button><button type="submit" class="btn primary">${L("حفظ القسم", "Save Section")}</button></div></form>`);

  let imgData = s.image || "";
  $("#secUp").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { imgData = await compress(f); $("#secPrev").src = imgData; $("#secImg").value = ""; toast(L("تم تجهيز الصورة", "Image ready"), "info"); } catch { toast(L("تعذر قراءة الصورة", "Invalid image"), "err"); }
  });
  $("#secImg").addEventListener("input", (e) => { imgData = e.target.value.trim(); $("#secPrev").src = imgData; });
  $("#secForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = {
      id: id || (slug($("#secEn").value) || "sec") + "-" + Date.now().toString(36).slice(-4),
      nameAr: $("#secAr").value.trim(),
      nameEn: $("#secEn").value.trim(),
      eyebrowAr: $("#secEyAr").value.trim(),
      eyebrowEn: $("#secEyEn").value.trim(),
      image: imgData,
      visible: s.visible !== false,
      order: s.order || 1,
    };
    try {
      await FB.upsertSection(out);
      const i = state.sections.findIndex((x) => x.id === out.id);
      if (i >= 0) state.sections[i] = out; else state.sections.push(out);
      closeModal(); toast(L("تم حفظ القسم بنجاح ✓", "Section saved ✓")); render();
    } catch (err) { fail(err, "Section"); }
  });
}

// ====================================================================
//  Images & Storefront Design
// ====================================================================
register("design", (el) => {
  const s = state.settings;
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const imgFields = [
    { key: "heroImg", label: L("صورة البانر الرئيسي (Hero)", "Hero Main Banner Image"), def: "./images/look-outfit-1.jpg" },
    { key: "tileMenImg", label: L("صورة قسم الرجالي", "Men's Tile Image"), def: "./images/star9-winter26-tile-men.jpg" },
    { key: "tileWomenImg", label: L("صورة قسم الحريمي", "Women's Tile Image"), def: "./images/star9-winter26-tile-women.jpg" },
    { key: "look1Img", label: L("صورة إطلالة 01", "Look 01 Image"), def: "./images/look-outfit-1.jpg" },
    { key: "look2Img", label: L("صورة إطلالة 02", "Look 02 Image"), def: "./images/star9-winter26-lookbook.jpg" },
    { key: "look3Img", label: L("صورة إطلالة 03", "Look 03 Image"), def: "./images/star9-winter26-tile-women.jpg" },
    { key: "pieceJacketsImg", label: L("صورة قطعة: جاكيتات", "Piece: Jackets"), def: "./images/star9-winter26-piece-jackets.jpg" },
    { key: "pieceZipupsImg", label: L("صورة قطعة: زيب أب", "Piece: Zip-Ups"), def: "./images/star9-winter26-piece-zip-ups.jpg" },
    { key: "pieceKnitwearImg", label: L("صورة قطعة: تريكو", "Piece: Knitwear"), def: "./images/star9-winter26-piece-knitwear.jpg" },
    { key: "pieceSweatshirtsImg", label: L("صورة قطعة: سويت شيرت", "Piece: Sweatshirts"), def: "./images/star9-winter26-piece-sweatshirts.jpg" },
    { key: "pieceSweatpantsImg", label: L("صورة قطعة: سويت بانتس", "Piece: Sweatpants"), def: "./images/star9-winter26-piece-sweatpants.jpg" },
  ];
  const vals = {};
  imgFields.forEach((f) => { vals[f.key] = s[f.key] || f.def; });

  el.innerHTML = `
    <form id="dForm" class="grid" style="gap:18px">
      <div class="card">
        <h3>${L("صور البانرات والأقسام الرئيسية", "Banners & Section Images")}</h3>
        <div class="form">
          ${imgFields.map((f) => `
            <div class="field">
              <label>${f.label}</label>
              <div class="img-up">
                <img id="dp_${f.key}" src="${esc(vals[f.key])}">
                <div class="col">
                  <input type="file" class="dupload" data-k="${f.key}" accept="image/*">
                  <input id="di_${f.key}" class="durl" data-k="${f.key}" placeholder="${L("رابط أو مسار الصورة", "Image URL / path")}" value="${esc(vals[f.key].startsWith("data:") ? "" : vals[f.key])}">
                </div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="card">
        <h3>${L("نصوص وعناوين الصفحة الرئيسية", "Homepage Headlines & Texts")}</h3>
        <div class="form">
          <div class="field"><label>${L("شارة البانر الرئيسي", "Hero Badge")}</label><input id="dHBadge" value="${esc(s.heroBadge || "")}"></div>
          <div class="field"><label>${L("العنوان الرئيسي (افصل بـ |)", "Hero Title (separate with |)")}</label><input id="dHTitle" value="${esc(s.heroTitle || "")}"></div>
          <div class="field full"><label>${L("وصف البانر الرئيسي", "Hero Description")}</label><textarea id="dHDesc">${esc(s.heroDesc || "")}</textarea></div>
          <div class="field"><label>${L("عنوان شريط العرض التنازلي", "Countdown Eyebrow")}</label><input id="dCdEye" value="${esc(s.countdownEyebrow || "سوبر فيت — عرض خاص")}"></div>
          <div class="field"><label>${L("عنوان العرض التنازلي", "Countdown Title")}</label><input id="dCdTitle" value="${esc(s.countdownTitle || "عرض الموسم المحدود")}"></div>
          <div class="field full"><label>${L("وصف العرض التنازلي", "Countdown Subtitle")}</label><input id="dCdSub" value="${esc(s.countdownSub || "أسعار خاصة على الجاكيتات والهوديز لفترة محدودة")}"></div>
        </div>
      </div>
      <div><button class="btn primary" type="submit" style="padding:12px 28px">${L("حفظ الصور والتصميم وتطبيقها على الموقع ✓", "Save & Apply Design to Store ✓")}</button></div>
    </form>`;

  $$(".dupload", el).forEach((inp) => inp.addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const k = inp.dataset.k;
    try {
      vals[k] = await compress(f, 960, 0.76);
      $("#dp_" + k).src = vals[k];
      $("#di_" + k).value = "";
      toast(L("تم تجهيز الصورة", "Image ready"), "info");
    } catch { toast(L("تعذر قراءة الصورة", "Invalid image"), "err"); }
  }));
  $$(".durl", el).forEach((inp) => inp.addEventListener("input", () => {
    const k = inp.dataset.k;
    vals[k] = inp.value.trim() || imgFields.find((x) => x.key === k).def;
    $("#dp_" + k).src = vals[k];
  }));
  $("#dForm", el).addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = {
      ...state.settings,
      ...vals,
      heroBadge: $("#dHBadge").value,
      heroTitle: $("#dHTitle").value,
      heroDesc: $("#dHDesc").value,
      countdownEyebrow: $("#dCdEye").value,
      countdownTitle: $("#dCdTitle").value,
      countdownSub: $("#dCdSub").value,
    };
    try {
      await FB.saveSettings(out);
      state.settings = out;
      toast(L("تم حفظ الصور والتصميم وظهرت على الموقع ✓", "Design & images saved ✓"));
    } catch (err) { fail(err, "Design"); }
  });
});

// ====================================================================
//  Protected Returns Section (Backend PIN + Auto-Lock + Audit Log)
// ====================================================================
const returnsSession = { token: null, expiresAt: 0, autoLockMs: 180000, idleTimer: null, tickTimer: null, audit: [] };

function lockReturnsSection(silent = false) {
  const hadToken = !!returnsSession.token;
  const oldToken = returnsSession.token;
  returnsSession.token = null;
  returnsSession.expiresAt = 0;
  clearTimeout(returnsSession.idleTimer);
  clearInterval(returnsSession.tickTimer);
  returnsSession.idleTimer = null;
  returnsSession.tickTimer = null;
  if (hadToken && oldToken && !silent) {
    FB.logReturnsAction(oldToken, "RETURNS_LOCKED", "Returns section locked");
  }
  if (!silent && state.view === "returns") render();
}
window.__sfLockReturns = lockReturnsSection;

function resetReturnsIdleTimer() {
  if (!returnsSession.token) return;
  clearTimeout(returnsSession.idleTimer);
  returnsSession.expiresAt = Date.now() + returnsSession.autoLockMs;
  returnsSession.idleTimer = setTimeout(() => {
    toast("تم قفل قسم المرتجعات تلقائياً لعدم الاستخدام 🔒", "info");
    lockReturnsSection(false);
  }, returnsSession.autoLockMs);
}

function openChangePinModal() {
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  if (state.user?.role !== "owner") {
    return toast(L("غير مصرح: تغيير رمز PIN متاح لصاحب المتجر فقط.", "Owner permission required."), "err");
  }
  openModal(`
    <div class="modal-h"><h2>${L("تعيين / تغيير رمز PIN لقسم المرتجعات", "Set / Change Returns PIN")}</h2><button class="x" data-close>&times;</button></div>
    <form id="pinChangeForm"><div class="modal-b"><div class="form" style="grid-template-columns:1fr">
      <div class="field"><label>${L("رمز PIN الجديد (4 إلى 8 أرقام)", "New PIN (4-8 digits)")}</label><input id="np1" type="password" inputmode="numeric" pattern="\\d{4,8}" minlength="4" maxlength="8" required placeholder="••••"></div>
      <div class="field"><label>${L("تأكيد رمز PIN الجديد", "Confirm New PIN")}</label><input id="np2" type="password" inputmode="numeric" pattern="\\d{4,8}" minlength="4" maxlength="8" required placeholder="••••"></div>
      <span class="hint">${L("هذا الرمز مستقل تماماً عن كلمة مرور الدخول، ولا يستطيع أي موظف تغييره.", "Independent of login password. Only Owner can change it.")}</span>
    </div></div>
    <div class="modal-f"><button type="button" class="btn" data-close>${L("إلغاء", "Cancel")}</button><button type="submit" class="btn primary">${L("حفظ الرمز السري", "Save PIN")}</button></div></form>`);
  $("#pinChangeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p1 = $("#np1").value.trim(), p2 = $("#np2").value.trim();
    if (p1 !== p2) return toast(L("الرمزان غير متطابقين", "PINs do not match"), "err");
    try {
      await FB.changeReturnsPin(p1);
      closeModal();
      toast(L("تم حفظ رمز PIN لقسم المرتجعات بنجاح ✓", "Returns PIN updated ✓"));
    } catch (err) {
      fail(err, L("تغيير رمز PIN", "Change PIN"));
    }
  });
}

register("returns", (el) => {
  const ar = window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true;
  const L = (a, e) => (ar ? a : e);
  const isOwner = state.user?.role === "owner";

  // Guard: Never render Returns content before Backend PIN verification
  if (!returnsSession.token || Date.now() >= returnsSession.expiresAt) {
    returnsSession.token = null;
    el.innerHTML = `
      <div class="card" id="returnsPinGate" style="max-width:440px;margin:36px auto;text-align:center;padding:32px 26px">
        <div style="width:52px;height:52px;border-radius:14px;background:rgba(212,175,55,.12);color:var(--gold);display:inline-flex;align-items:center;justify-content:center;margin:0 auto 14px;border:1px solid rgba(212,175,55,.3)">${ICON.lock}</div>
        <h2 style="margin:0 0 6px">${L("قسم المرتجعات محمي برمز PIN", "Returns Section Locked")}</h2>
        <p class="hint" style="margin:0 0 20px">${L("أدخل رمز PIN السري الخاص بالمرتجعات للتحقق من السيرفر وإظهار المحتوى.", "Enter the secret Returns PIN. Verified via backend.")}</p>
        <form id="retPinForm" style="display:grid;gap:12px;text-align:start">
          <div class="field"><label for="retPinInput">${L("رمز PIN السري", "Secret PIN")}</label>
            <input id="retPinInput" type="password" inputmode="numeric" minlength="4" maxlength="8" required autocomplete="off" placeholder="••••" style="text-align:center;font-size:20px;letter-spacing:6px">
          </div>
          <button type="submit" class="btn primary" id="retPinBtn" style="width:100%;justify-content:center;padding:12px">${L("فتح قسم المرتجعات", "Unlock Returns")}</button>
          <div id="retPinErr" style="color:var(--bad);font-size:13px;min-height:18px;text-align:center"></div>
        </form>
        ${isOwner ? `<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line)"><button type="button" class="btn sm" id="retSetPinBtn">${L("تعيين / تغيير رمز PIN (للمالك فقط)", "Set / Change PIN (Owner Only)")}</button></div>` : ""}
      </div>`;

    $("#retSetPinBtn", el)?.addEventListener("click", openChangePinModal);
    $("#retPinForm", el).addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#retPinErr", el);
      const btn = $("#retPinBtn", el);
      errEl.textContent = "";
      btn.disabled = true;
      btn.textContent = L("جاري التحقق من السيرفر...", "Verifying...");
      try {
        const res = await FB.verifyReturnsPin($("#retPinInput").value.trim());
        returnsSession.token = res.returnsToken;
        returnsSession.autoLockMs = res.autoLockMs || 180000;
        returnsSession.expiresAt = res.expiresAt || (Date.now() + returnsSession.autoLockMs);
        returnsSession.audit = await FB.fetchReturnsAudit();
        resetReturnsIdleTimer();
        toast(L("تم التحقق وفتح قسم المرتجعات ✓", "Returns section unlocked ✓"));
        render();
      } catch (err) {
        const msg = String(err?.message || "");
        if (msg.includes("PIN_NOT_CONFIGURED")) {
          errEl.textContent = isOwner
            ? L("لم يتم تعيين رمز PIN بعد. اضغط «تعيين / تغيير رمز PIN» بالأسفل.", "PIN not configured yet. Click Set PIN below.")
            : L("لم يتم تفعيل رمز PIN من المالك بعد.", "PIN not configured by Owner yet.");
        } else if (msg.includes("WRONG_PIN")) {
          errEl.textContent = L("رمز PIN غير صحيح. تم تسجيل المحاولة.", "Incorrect PIN. Attempt logged.");
        } else {
          errEl.textContent = L("تعذر التحقق من الخادم. تأكد من الاتصال.", "Backend verification failed.");
        }
      } finally {
        btn.disabled = false;
        btn.textContent = L("فتح قسم المرتجعات", "Unlock Returns");
      }
    });
    return;
  }

  // Unlocked: verify token still valid on backend in background
  FB.checkReturnsSession(returnsSession.token).catch(() => lockReturnsSection(true));

  const returnedOrders = state.orders.filter((o) => o.status === "Returned");
  const eligibleOrders = state.orders.filter((o) => ["Delivered", "Shipped", "Confirmed", "Processing"].includes(o.status));
  const totalRefunded = returnedOrders.reduce((s, o) => s + Number(o.total || 0), 0);

  el.innerHTML = `
    <div class="toolbar" style="background:rgba(212,175,55,.08);border:1px solid rgba(212,175,55,.3);padding:10px 14px;border-radius:12px;margin-bottom:16px">
      <span class="tag ok">${L("مفتوح", "Unlocked")}</span>
      <span>${L("القفل التلقائي خلال:", "Auto-lock in:")} <strong id="retCountdown" style="color:var(--gold)">03:00</strong></span>
      <span class="grow"></span>
      ${isOwner ? `<button type="button" class="btn sm" id="retChangePinBtn">${L("تغيير رمز PIN", "Change PIN")}</button>` : ""}
      <button type="button" class="btn sm danger" id="retLockNowBtn">🔒 ${L("قفل القسم الآن", "Lock Now")}</button>
    </div>

    <div class="grid g3" style="margin-bottom:18px">
      <div class="card kpi"><div class="lbl">${L("إجمالي طلبات المرتجع", "Returned Orders")}</div><div class="val">${returnedOrders.length}</div></div>
      <div class="card kpi"><div class="lbl">${L("إجمالي قيمة المرتجعات", "Refunded Value")}</div><div class="val" style="color:var(--bad)">${money(totalRefunded)}</div></div>
      <div class="card kpi"><div class="lbl">${L("عمليات مسجلة في السجل", "Audit Log Entries")}</div><div class="val">${returnsSession.audit.length}</div></div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <h3>${L("تسجيل مرتجع جديد لطلب", "Create Return for Existing Order")}</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <select id="retOrderPick" class="inline" style="flex:1;min-width:220px">
          <option value="">${L("-- اختر الطلب لتحويله لمرتجع --", "-- Select order to mark Returned --")}</option>
          ${eligibleOrders.map((o) => `<option value="${esc(o.id)}">${esc(o.id)} — ${esc(o.customerName || "Guest")} (${money(o.total)})</option>`).join("")}
        </select>
        <input id="retReason" placeholder="${L("سبب المرتجع (مثال: مقاس غير مناسب)", "Return reason")}" style="flex:1;min-width:200px;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text)">
        <button type="button" class="btn primary" id="retMarkBtn">${L("تأكيد المرتجع", "Mark as Returned")}</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <h3>${L("الطلبات المرتجعة", "Returned Orders")}</h3>
      <div class="table-wrap"><table>
        <thead><tr><th>${L("رقم الطلب", "Order")}</th><th>${L("العميل", "Customer")}</th><th>${L("المنتجات", "Items")}</th><th>${L("المبلغ", "Amount")}</th><th>${L("إجراءات", "Actions")}</th></tr></thead>
        <tbody>
        ${returnedOrders.map((o) => `<tr>
          <td><strong>${esc(o.id)}</strong><div class="sub">${fdate(o.createdAtMs)}</div></td>
          <td><strong>${esc(o.customerName || "-")}</strong><div class="sub">${esc(o.phone || "")}</div></td>
          <td class="sub">${o.items.map((i) => `${esc(i.title)} (${esc(i.size || "-")}) x${i.qty || 1}`).join("، ")}</td>
          <td><strong>${money(o.total)}</strong></td>
          <td><div class="row-actions">
            <button type="button" class="btn sm" data-restock="${esc(o.id)}">${L("إرجاع للمخزون", "Restock")}</button>
            <button type="button" class="btn sm" data-refund="${esc(o.id)}">${L("تأكيد الاسترداد", "Confirm Refund")}</button>
          </div></td>
        </tr>`).join("") || `<tr><td colspan="5"><div class="empty">${L("لا توجد طلبات مرتجعة حالياً.", "No returned orders.")}</div></td></tr>`}
        </tbody>
      </table></div>
    </div>

    <div class="card">
      <h3>${L("سجل الدخول والعمليات (Audit Log)", "Returns Access & Action Audit Log")}</h3>
      <div class="table-wrap"><table>
        <thead><tr><th>${L("التوقيت", "Time")}</th><th>${L("المستخدم", "User")}</th><th>${L("الصلاحية", "Role")}</th><th>${L("العملية", "Action")}</th><th>${L("التفاصيل", "Details")}</th></tr></thead>
        <tbody>
        ${returnsSession.audit.slice(0, 50).map((a) => `<tr>
          <td class="sub">${fdate(Number(a.createdAtMs || 0))}</td>
          <td>${esc(a.email || a.uid || "-")}</td>
          <td><span class="tag">${esc(a.role || "-")}</span></td>
          <td><span class="tag ${String(a.action).includes("FAIL") || String(a.action).includes("DENIED") ? "bad" : "ok"}">${esc(a.action || "-")}</span></td>
          <td class="sub">${esc(a.details || "-")}</td>
        </tr>`).join("") || `<tr><td colspan="5"><div class="empty">${L("لا توجد سجلات بعد.", "No audit logs yet.")}</div></td></tr>`}
        </tbody>
      </table></div>
    </div>`;

  // Activity listeners to reset auto-lock idle timer
  ["mousemove", "keydown", "click", "touchstart"].forEach((ev) => el.addEventListener(ev, resetReturnsIdleTimer, { passive: true }));
  clearInterval(returnsSession.tickTimer);
  returnsSession.tickTimer = setInterval(() => {
    const cd = $("#retCountdown", el);
    if (!cd || !returnsSession.token) return;
    const left = Math.max(0, Math.floor((returnsSession.expiresAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    cd.textContent = `${mm}:${ss}`;
    if (left <= 0) lockReturnsSection(false);
  }, 1000);

  $("#retLockNowBtn", el).addEventListener("click", () => lockReturnsSection(false));
  $("#retChangePinBtn", el)?.addEventListener("click", openChangePinModal);

  $("#retMarkBtn", el).addEventListener("click", async () => {
    const oid = $("#retOrderPick", el).value;
    const reason = $("#retReason", el).value.trim() || "No reason";
    if (!oid) return toast(L("اختر الطلب أولاً", "Select an order first"), "err");
    try {
      await setStatus(oid, "Returned", true);
      await FB.logReturnsAction(returnsSession.token, "ORDER_MARKED_RETURNED", `Order ${oid}: ${reason}`);
      returnsSession.audit = await FB.fetchReturnsAudit();
      toast(L("تم تحويل الطلب إلى مرتجع وتسجيل العملية ✓", "Order marked Returned & logged ✓"));
      render();
    } catch (err) { fail(err, "Return"); }
  });

  $$("[data-restock]", el).forEach((b) => b.addEventListener("click", async () => {
    const o = state.orders.find((x) => x.id === b.dataset.restock);
    if (!o) return;
    try {
      for (const it of o.items || []) {
        const p = state.products.find((x) => x.id === it.pid || x.title === it.title);
        if (p) { p.stock = Number(p.stock || 0) + Number(it.qty || 1); await FB.upsertProduct(p); }
      }
      await FB.logReturnsAction(returnsSession.token, "RETURN_RESTOCKED", `Restocked items from ${o.id}`);
      returnsSession.audit = await FB.fetchReturnsAudit();
      toast(L("تمت إعادة الكميات للمخزون وتسجيل العملية ✓", "Restocked & logged ✓"));
      render();
    } catch (err) { fail(err, "Restock"); }
  }));

  $$("[data-refund]", el).forEach((b) => b.addEventListener("click", async () => {
    const oid = b.dataset.refund;
    await FB.logReturnsAction(returnsSession.token, "RETURN_REFUNDED", `Confirmed refund for ${oid}`);
    returnsSession.audit = await FB.fetchReturnsAudit();
    toast(L("تم تأكيد الاسترداد وتسجيل العملية ✓", "Refund confirmed & logged ✓"));
    render();
  }));
});

// ====================================================================
//  Boot (Gate Form + Session)
// ====================================================================
let poll;

async function enterDashboard(sess) {
  if (!sess || !["owner", "cashier"].includes(sess.role)) {
    exitDashboard();
    return;
  }
  state.user = sess;
  $("#whoAmI").textContent = sess.username + " (" + (sess.role === "owner" ? "Owner" : "Cashier") + ")";
  $("#gate").style.display = "none";
  $("#app").classList.add("on");
  state.view = VIEWS.some((v) => v.id === location.hash.slice(1)) ? location.hash.slice(1) : "overview";
  await loadAll();
  clearInterval(poll);
  poll = setInterval(() => loadAll(true), 45000);
}

function exitDashboard() {
  clearInterval(poll);
  if (window.__sfLockReturns) window.__sfLockReturns(true);
  state.user = null;
  $("#app").classList.remove("on");
  $("#gate").style.display = "grid";
  const p = document.getElementById("gPass");
  if (p) p.value = "";
}

const gateForm = document.getElementById("gateForm");
if (gateForm) {
  gateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("gateErr");
    const btn = document.getElementById("gBtn");
    if (errEl) errEl.textContent = "";
    btn.disabled = true;
    btn.textContent = L("جاري الدخول...", "Signing in...");
    try {
      const sess = await FB.ownerLogin($("#gUser").value.trim(), $("#gPass").value);
      await enterDashboard(sess);
    } catch (err) {
      if (errEl) errEl.textContent = L("اسم المستخدم أو كلمة المرور غير صحيحة.", "Invalid username or password.");
    } finally {
      btn.disabled = false;
      btn.textContent = L("تسجيل الدخول", "Sign in");
    }
  });
}

$("#logoutBtn").addEventListener("click", async () => {
  await FB.adminLogout();
  exitDashboard();
});
$("#refreshBtn").addEventListener("click", async () => {
  if (!state.user) return;
  await loadAll();
  toast(L("تم تحديث البيانات", "Data synced"), "info");
});
$("#burger").addEventListener("click", () => $("#sidebar").classList.toggle("open"));

FB.watchOwnerSession((owner) => {
  if (owner && ["owner", "cashier"].includes(owner.role)) {
    enterDashboard(owner);
  } else {
    exitDashboard();
  }
});

})();
