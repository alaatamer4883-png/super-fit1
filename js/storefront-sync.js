// Super Fit storefront <-> dashboard real-time sync (Firestore + instant local cache)
import { fetchSettings, fetchCatalog, watchCatalog, fetchOffers, fetchSections } from "./firebase.js?v=4";
import { DEFAULT_CATALOG } from "./catalog.js?v=4";
import { SITE_CONFIG } from "./config.js?v=4";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (cur, n) => `${cur} ${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const toThumb = (src) => {
  if (!src || !src.startsWith("./images/") || src.includes("/thumbs/") || src.includes("/webp/")) return src;
  const base = src.slice("./images/".length).replace(/\.[^.]+$/, "");
  return `./images/thumbs/${base}.webp`;
};

function applySettings(s) {
  if (!s) return;
  window.__SF.settings = { ...window.__SF.settings, ...s };
  document.title = `${s.storeName} \u2014 ${s.tagline || "Clothing Brand"}`;

  const def = SITE_CONFIG.DEFAULT_SETTINGS;
  const isCustom = (k) => s[k] && s[k] !== def[k];
  if (isCustom("announcement")) {
    const parts = s.announcement.split("|").map((x) => x.trim()).filter(Boolean);
    const track = document.querySelector(".announcement-bar .marquee-track");
    if (track && parts.length) {
      const one = parts.map((p) => `<span>${esc(p)}</span><span class="dot">\u2022</span>`).join("");
      track.innerHTML = one + one + one;
    }
  }
  const badge = document.querySelector(".hero-badge");
  if (badge && isCustom("heroBadge")) badge.textContent = s.heroBadge;
  const title = document.querySelector(".hero-title");
  if (title && isCustom("heroTitle")) {
    const p = s.heroTitle.split("|").map((x) => esc(x.trim()));
    title.innerHTML = `${p[0] || ""}<br><span class="accent">${p[1] || ""}</span><br>${p[2] || ""}`;
  }
  const desc = document.querySelector(".hero-desc");
  if (desc && isCustom("heroDesc")) desc.textContent = s.heroDesc;

  // Design & Images sync
  const setImg = (sel, val) => { const el = document.querySelector(sel); if (el && val) el.src = val; };
  if (s.heroImg) setImg(".hero-media img", s.heroImg);
  if (s.countdownEyebrow) { const el = document.querySelector(".countdown-eyebrow"); if (el) el.textContent = s.countdownEyebrow; }
  if (s.countdownTitle) { const el = document.querySelector(".countdown-title"); if (el) el.textContent = s.countdownTitle; }
  if (s.countdownSub) { const el = document.querySelector(".countdown-sub"); if (el) el.textContent = s.countdownSub; }
  const lookImgs = document.querySelectorAll(".outfit-card .outfit-media img");
  if (lookImgs[0] && s.look1Img) lookImgs[0].src = s.look1Img;
  if (lookImgs[1] && s.look2Img) lookImgs[1].src = s.look2Img;
  if (lookImgs[2] && s.look3Img) lookImgs[2].src = s.look3Img;
  const tileImgs = document.querySelectorAll(".tiles-grid .tile-card img");
  if (tileImgs[0] && s.tileMenImg) tileImgs[0].src = s.tileMenImg;
  if (tileImgs[1] && s.tileWomenImg) tileImgs[1].src = s.tileWomenImg;
  const pieceImgs = document.querySelectorAll(".pieces-grid .piece-card img");
  if (pieceImgs[0] && s.pieceJacketsImg) pieceImgs[0].src = s.pieceJacketsImg;
  if (pieceImgs[1] && s.pieceZipupsImg) pieceImgs[1].src = s.pieceZipupsImg;
  if (pieceImgs[2] && s.pieceKnitwearImg) pieceImgs[2].src = s.pieceKnitwearImg;
  if (pieceImgs[3] && s.pieceSweatshirtsImg) pieceImgs[3].src = s.pieceSweatshirtsImg;
  if (pieceImgs[4] && s.pieceSweatpantsImg) pieceImgs[4].src = s.pieceSweatpantsImg;

  document.querySelectorAll('.footer-col a[href*="instagram"]').forEach((a) => s.instagram && (a.href = s.instagram));
  document.querySelectorAll('.footer-col a[href*="tiktok"]').forEach((a) => s.tiktok && (a.href = s.tiktok));

  const connect = [...document.querySelectorAll(".footer-col")].find((c) => {
    const h = c.querySelector("h4")?.textContent || "";
    return h === "Connect" || h === "تواصل معنا";
  })?.querySelector("ul");
  if (connect && !connect.dataset.contacts) {
    connect.dataset.contacts = "1";
    if (s.whatsapp) connect.insertAdjacentHTML("beforeend", `<li><a href="https://wa.me/${esc(String(s.whatsapp).replace(/\D/g, ""))}" target="_blank">WhatsApp</a></li>`);
    if (s.phone) connect.insertAdjacentHTML("beforeend", `<li><a href="tel:${esc(s.phone)}">${esc(s.phone)}</a></li>`);
    if (s.email) connect.insertAdjacentHTML("beforeend", `<li><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>`);
  }

  if (s.storeOpen === false && !document.getElementById("sfClosedBar")) {
    const bar = document.createElement("div");
    bar.id = "sfClosedBar";
    bar.style.cssText = "background:#7f1d1d;color:#fff;text-align:center;padding:10px 16px;font-weight:700;font-size:14px;position:sticky;top:0;z-index:999";
    bar.textContent = s.closedMessage || "المتجر مغلق حالياً.";
    document.body.prepend(bar);
  }
}

function buildCard(p, cur) {
  const sale = money(cur, p.price);
  const reg = p.reg && p.reg > p.price ? money(cur, p.reg) : "";
  const el = document.createElement("article");
  el.className = "product-card reveal-item is-visible";
  el.dataset.pid = p.id;
  el.innerHTML = `
    <div class="product-media">
      <span class="badge-save"></span>
      <img class="primary" src="${esc(toThumb(p.img))}" alt="${esc(p.title)}" width="480" height="600" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${esc(p.img)}'">
      <img class="secondary" data-src="${esc(toThumb(p.img2 || p.img))}" data-fallback="${esc(p.img2 || p.img)}" alt="${esc(p.title)}" width="480" height="600" loading="lazy" decoding="async">
      <button class="quick-view-btn" data-cat="${esc(p.cat)}" data-desc="${esc(p.desc)}" data-title="${esc(p.title)}" data-price="${sale}" data-reg="${reg}" data-img="${esc(p.img)}">Quick View</button>
    </div>
    <div class="product-info">
      <span class="product-cat">${esc(p.cat)}</span>
      <h3 class="product-title">${esc(p.title)}</h3>
      <div class="product-prices"></div>
      <div class="swatches"></div>
    </div>`;
  return el;
}

function getActiveOffers(offers) {
  const now = Date.now();
  return (offers || []).filter((o) => o && o.active !== false && (!o.startAt || now >= o.startAt) && (!o.endAt || now <= o.endAt));
}

function priceWithOffers(p, activeOffers) {
  const basePrice = Number(p.price || 0);
  let bestPrice = basePrice;
  let reg = p.reg && Number(p.reg) > basePrice ? Number(p.reg) : 0;
  for (const o of activeOffers) {
    const match =
      o.scope === "all" ||
      (o.scope === "section" && p.section === o.target) ||
      (o.scope === "category" && p.cat === o.target) ||
      (o.scope === "product" && p.id === o.target);
    if (!match) continue;
    const cand = o.type === "percent"
      ? Math.max(0, Math.round(basePrice * (1 - Number(o.value) / 100)))
      : Math.max(0, basePrice - Number(o.value));
    if (cand < bestPrice) bestPrice = cand;
  }
  if (bestPrice < basePrice) reg = Math.max(reg, basePrice);
  return { price: bestPrice, reg };
}

function applyProduct(card, p, cur, activeOffers = []) {
  const { price: finalPrice, reg: finalReg } = priceWithOffers(p, activeOffers);
  const sale = money(cur, finalPrice);
  const reg = finalReg > finalPrice ? money(cur, finalReg) : "";
  const soldOut = Number(p.stock) <= 0;
  card.style.display = p.visible === false ? "none" : "";
  card.classList.toggle("is-soldout", soldOut);
  card.dataset.onSale = reg ? "1" : "0";
  card.querySelector(".product-title").textContent = p.title;
  const safeCat = (p.cat && String(p.cat).toLowerCase() !== "undefined") ? p.cat : "STREETWEAR";
  const catEl = card.querySelector(".product-cat");
  catEl.dataset.rawCat = safeCat;
  catEl.textContent = window.SFPrefs ? window.SFPrefs.translateCat(safeCat) : safeCat;
  card.querySelector(".product-prices").innerHTML = reg
    ? `<span class="price-sale">${sale}</span><span class="price-reg">${reg}</span>`
    : `<span class="price-sale">${sale}</span>`;

  // Sync product color swatches
  const swWrap = card.querySelector(".swatches");
  if (swWrap && Array.isArray(p.colors) && p.colors.length) {
    swWrap.innerHTML = p.colors.map((c) => `<span class="swatch" style="background:${esc(c)}" title="${esc(c)}"></span>`).join("");
  }

  // Completely replace primary image and defer hover image
  const pri = card.querySelector("img.primary");
  const sec = card.querySelector("img.secondary");
  if (p.img && pri) {
    const th = toThumb(p.img);
    pri.onerror = () => { if (pri.src !== p.img) pri.src = p.img; };
    pri.src = th;
    pri.alt = p.title;
  }
  if (sec) {
    if (p.img2 && p.img2 !== p.img) {
      sec.style.display = "";
      sec.dataset.src = toThumb(p.img2);
      sec.dataset.fallback = p.img2;
      sec.removeAttribute("src");
      sec.alt = p.title;
    } else {
      sec.style.display = "none";
      sec.removeAttribute("src");
      sec.removeAttribute("data-src");
    }
  }

  const badge = card.querySelector(".badge-save");
  if (badge) {
    const { price: fp, reg: fr } = priceWithOffers(p, activeOffers);
    badge.textContent = soldOut ? "Sold Out" : (fr > fp ? `Save ${money(cur, fr - fp)}` : "");
    badge.style.display = badge.textContent ? "" : "none";
    badge.classList.toggle("badge-soldout", soldOut);
  }
  const qv = card.querySelector(".quick-view-btn");
  if (qv) Object.assign(qv.dataset, { cat: p.cat, desc: p.desc || qv.dataset.desc || "", title: p.title, price: sale, reg, img: p.img });
}

function applySections(sections) {
  if (!Array.isArray(sections)) return;
  const anchor = document.getElementById("arrivals");
  if (!anchor) return;
  const ar = (window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true);
  // Remove deleted/hidden custom sections not in list
  document.querySelectorAll(".sf-custom-sec").forEach((el) => {
    const sid = el.dataset.secId;
    const found = sections.find((s) => s.id === sid);
    if (!found || found.visible === false) el.remove();
  });
  sections.forEach((s) => {
    if (!s.id || s.visible === false) return;
    let secEl = document.getElementById("sec-" + s.id);
    if (!secEl) {
      secEl = document.createElement("section");
      secEl.className = "section sf-custom-sec";
      secEl.id = "sec-" + s.id;
      secEl.dataset.secId = s.id;
      secEl.innerHTML = `
        <div class="section-header">
          <div>
            <div class="section-eyebrow"></div>
            <h2 class="section-title"></h2>
          </div>
          <a href="#sec-${esc(s.id)}" class="link-arrow"><span>${ar ? "تسوق القسم" : "Shop Section"}</span> <span class="circle-arrow">&rsaquo;</span></a>
        </div>
        <div class="carousel-wrap">
          <div class="product-track" id="track-${esc(s.id)}"></div>
          <div class="carousel-controls">
            <div class="progress-line"><div class="progress-fill"></div></div>
            <div class="arrow-btns">
              <button class="arrow-btn" data-target="track-${esc(s.id)}" data-dir="-1" aria-label="Previous">&lsaquo;</button>
              <button class="arrow-btn" data-target="track-${esc(s.id)}" data-dir="1" aria-label="Next">&rsaquo;</button>
            </div>
          </div>
        </div>`;
      anchor.insertAdjacentElement("afterend", secEl);
      secEl.querySelectorAll(".arrow-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const track = document.getElementById(btn.dataset.target);
          if (!track) return;
          const isRtl = document.documentElement.dir === "rtl";
          const dir = Number(btn.dataset.dir || 1) * (isRtl ? -1 : 1);
          track.scrollBy({ left: dir * Math.max(320, track.clientWidth * 0.75), behavior: "smooth" });
        });
      });
    }
    secEl.querySelector(".section-eyebrow").textContent = ar ? (s.eyebrowAr || "كولكشن سوبر فيت") : (s.eyebrowEn || "SUPER FIT");
    secEl.querySelector(".section-title").textContent = ar ? (s.nameAr || s.nameEn) : (s.nameEn || s.nameAr);
  });
}

function addSaleFilterPill(hasSale) {
  const wrap = document.getElementById("styleFilters");
  if (!wrap) return;
  let pill = wrap.querySelector('[data-style="ON_SALE"]');
  if (!hasSale) { if (pill) pill.remove(); return; }
  if (!pill) {
    pill = document.createElement("button");
    pill.className = "filter-pill";
    pill.dataset.style = "ON_SALE";
    const ar = (window.SFPrefs ? window.SFPrefs.getLang() === "ar" : true);
    pill.textContent = ar ? "العروض والخصومات 🔥" : "On Sale 🔥";
    pill.addEventListener("click", () => {
      wrap.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      document.querySelectorAll(".product-card").forEach((card) => {
        card.classList.toggle("is-hidden", card.dataset.onSale !== "1");
      });
    });
    wrap.appendChild(pill);
  }
}

function addFilterPill(cat) {
  const wrap = document.getElementById("styleFilters");
  if (!wrap || [...wrap.children].some((b) => b.dataset.style === cat)) return;
  const b = document.createElement("button");
  b.className = "filter-pill";
  b.dataset.style = cat;
  b.textContent = window.SFPrefs ? window.SFPrefs.translateCat(cat) : (cat.charAt(0) + cat.slice(1).toLowerCase());
  b.addEventListener("click", () => {
    wrap.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
    b.classList.add("active");
    document.querySelectorAll(".product-card").forEach((card) => {
      const raw = card.querySelector(".product-cat")?.dataset.rawCat || card.querySelector(".product-cat")?.textContent.trim();
      card.classList.toggle("is-hidden", raw !== cat);
    });
  });
  wrap.appendChild(b);
}

function applyCatalog(catalog, cur, offers = []) {
  if (!Array.isArray(catalog) || !catalog.length) return;
  const activeOffers = getActiveOffers(offers);
  let hasSale = false;
  catalog.forEach((p) => {
    if (p.deleted) {
      document.querySelector(`.product-card[data-pid="${CSS.escape(p.id)}"]`)?.style.setProperty("display", "none");
      return;
    }
    if (!p.title || !p.cat || !p.img || p.price == null) return;
    let card = document.querySelector(`.product-card[data-pid="${CSS.escape(p.id)}"]`);
    if (!card) {
      const track = document.getElementById(`track-${p.section || "arrivals"}`) || document.getElementById("track-arrivals");
      if (!track) return;
      card = buildCard(p, cur);
      track.prepend(card);
    }
    applyProduct(card, p, cur, activeOffers);
    if (card.dataset.onSale === "1") hasSale = true;
    addFilterPill(p.cat);
  });
  addSaleFilterPill(hasSale);
  window.SFPrefs?.applyLang(window.SFPrefs.getLang());
}

async function init() {
  let cur = "LE";
  let cachedOffers = [];
  let cachedSections = [];
  // 1. Apply cached settings, sections, offers & catalog immediately
  try {
    const cachedSettings = JSON.parse(localStorage.getItem("superfit_settings") || "null");
    if (cachedSettings) { applySettings(cachedSettings); cur = cachedSettings.currency || "LE"; }
    cachedSections = JSON.parse(localStorage.getItem("superfit_sections") || "[]");
    if (cachedSections.length) applySections(cachedSections);
    cachedOffers = JSON.parse(localStorage.getItem("superfit_offers") || "[]");
    const cached = JSON.parse(localStorage.getItem("superfit_dash_products") || "[]");
    if (cached.length) applyCatalog(cached, cur, cachedOffers);
  } catch {}

  // 2. Fetch live settings, sections, offers & catalog from Firestore in parallel
  const [settings, sections, offers, catalog] = await Promise.all([
    fetchSettings().catch(() => null),
    fetchSections().catch(() => []),
    fetchOffers().catch(() => []),
    fetchCatalog().catch(() => []),
  ]);
  if (settings) {
    applySettings(settings);
    cur = settings.currency || "LE";
  }
  const finalSections = sections.length ? sections : cachedSections;
  const finalOffers = offers.length ? offers : cachedOffers;
  if (finalSections.length) applySections(finalSections);
  if (catalog.length) applyCatalog(catalog, cur, finalOffers);

  // 3. Subscribe to real-time Firestore product updates (any edit in Dashboard appears live on all devices!)
  watchCatalog((liveList) => applyCatalog(liveList, cur, finalOffers));
}
init();