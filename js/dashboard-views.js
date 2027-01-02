// Super Fit Admin Dashboard - products, customers, coupons, subscribers, settings
import { register, state, $, $$, esc, num, money, fdate, fday, toast, openModal, closeModal, download, toCSV, waLink, render, ICON, FB, fail, ensureSeeded, buildCustomers, loadAll, lsGet, lsSet, setStatus } from "./dashboard.js";
import { SITE_CONFIG } from "./config.js";
import { DEFAULT_CATALOG } from "./catalog.js";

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