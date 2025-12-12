const $ = (sel) => document.querySelector(sel);

function euro(n){
  return new Intl.NumberFormat("fr-FR", { style:"currency", currency:"EUR" }).format(n);
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
  }[c]));
}

function loadCart(){
  try{ return JSON.parse(localStorage.getItem("electroshop_cart")) ?? {}; }
  catch{ return {}; }
}
function saveCart(cart){
  localStorage.setItem("electroshop_cart", JSON.stringify(cart));
}
function cartCount(cart){
  return Object.values(cart).reduce((s,q)=>s+q, 0);
}
function findProduct(id){
  return (window.PRODUCTS || []).find(p => p.id === id);
}

function addToCart(id){
  const cart = loadCart();
  cart[id] = (cart[id] || 0) + 1;
  saveCart(cart);
  syncCartBadge();
}
function setQty(id, qty){
  const cart = loadCart();
  if(qty <= 0) delete cart[id];
  else cart[id] = qty;
  saveCart(cart);
  syncCartBadge();
}
function clearCart(){
  saveCart({});
  syncCartBadge();
}

function computeTotals(){
  const cart = loadCart();
  const items = Object.entries(cart).map(([id, qty]) => {
    const p = findProduct(id);
    return p ? { ...p, qty, line: p.price * qty } : null;
  }).filter(Boolean);

  const subtotal = items.reduce((s,it)=>s+it.line, 0);
  const totalQty = items.reduce((s,it)=>s+it.qty, 0);

  // Exemple de logique commerciale
  const discount = totalQty >= 2 ? subtotal * 0.05 : 0;
  const shipping = (subtotal - discount) >= 1000 ? 0 : (subtotal > 0 ? 9 : 0);
  const total = Math.max(0, subtotal - discount + shipping);

  return { items, subtotal, discount, shipping, total, totalQty };
}

function syncCartBadge(){
  const el = $("#cartCount");
  if(!el) return;
  el.textContent = String(cartCount(loadCart()));
}

/* ============ PAGES ============ */

function renderProductsPage(){
  const grid = $("#productGrid");
  if(!grid) return;

  const qEl = $("#q");
  const catEl = $("#category");
  const sortEl = $("#sort");
  const resetBtn = $("#clearFilters");

  let q = (qEl?.value || "").trim().toLowerCase();
  let cat = catEl?.value || "all";
  let sort = sortEl?.value || "popular";

  let list = [...window.PRODUCTS];

  if(cat !== "all") list = list.filter(p => p.category === cat);
  if(q){
    list = list.filter(p =>
      (p.name + " " + p.desc + " " + p.specs.join(" ")).toLowerCase().includes(q)
    );
  }

  if(sort === "price-asc") list.sort((a,b)=>a.price-b.price);
  if(sort === "price-desc") list.sort((a,b)=>b.price-a.price);
  if(sort === "name-asc") list.sort((a,b)=>a.name.localeCompare(b.name, "fr"));

  if(list.length === 0){
    grid.innerHTML = `<div class="notice" style="grid-column: span 12;">Aucun produit trouvé.</div>`;
    return;
  }

  grid.innerHTML = list.map(p => `
    <article class="card">
      <div class="img" aria-hidden="true"><div class="chip">${escapeHtml(p.tag)}</div></div>
      <div class="content">
        <div class="title">
          <h3>${escapeHtml(p.name)}</h3>
          <div class="price">${euro(p.price)}</div>
        </div>
        <p class="desc">${escapeHtml(p.desc)}</p>
        <div class="specs">${p.specs.map(s=>`<span class="spec">${escapeHtml(s)}</span>`).join("")}</div>
        <div class="actions">
          <a class="btn" href="produit.html?id=${encodeURIComponent(p.id)}">Voir</a>
          <button class="btn primary" onclick="addToCart('${p.id}')">Ajouter</button>
        </div>
      </div>
    </article>
  `).join("");

  qEl?.addEventListener("input", () => renderProductsPage());
  catEl?.addEventListener("change", () => renderProductsPage());
  sortEl?.addEventListener("change", () => renderProductsPage());
  resetBtn?.addEventListener("click", () => {
    if(qEl) qEl.value = "";
    if(catEl) catEl.value = "all";
    if(sortEl) sortEl.value = "popular";
    renderProductsPage();
  });
}

function renderProductDetailPage(){
  const mount = $("#productDetail");
  if(!mount) return;

  const params = new URLSearchParams(location.search);
  const id = params.get("id");
  const p = id ? findProduct(id) : null;

  if(!p){
    mount.innerHTML = `<div class="notice">Produit introuvable. <a href="produits.html">Retour aux produits</a>.</div>`;
    return;
  }

  mount.innerHTML = `
    <div class="panel">
      <div class="panelHeader">
        <h2>${escapeHtml(p.name)}</h2>
        <a class="btn" href="produits.html">Retour</a>
      </div>
      <div style="padding:14px; display:grid; gap:12px;">
        <div class="img" style="border-radius:14px; border:1px solid var(--border); height:220px;">
          <div class="chip">${escapeHtml(p.tag)}</div>
        </div>
        <div style="display:flex; justify-content:space-between; gap:12px; align-items:flex-start;">
          <div style="color:var(--muted)">${escapeHtml(p.desc)}</div>
          <div style="font-weight:900; font-size:20px;">${euro(p.price)}</div>
        </div>
        <div class="specs">${p.specs.map(s=>`<span class="spec">${escapeHtml(s)}</span>`).join("")}</div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn primary" onclick="addToCart('${p.id}')">Ajouter au panier</button>
          <a class="btn" href="panier.html">Aller au panier</a>
        </div>
        <div class="notice">
          Astuce: tu peux brancher un vrai paiement (Stripe/PayPal) plus tard.
        </div>
      </div>
    </div>
  `;
}

function renderCartPage(){
  const listEl = $("#cartList");
  const subtotalEl = $("#subtotal");
  const discountEl = $("#discount");
  const shippingEl = $("#shipping");
  const totalEl = $("#total");
  const clearBtn = $("#clearCart");
  const placeBtn = $("#placeOrder");
  if(!listEl) return;

  const { items, subtotal, discount, shipping, total } = computeTotals();

  if(items.length === 0){
    listEl.innerHTML = `<div style="color:var(--muted);">Ton panier est vide. <a href="produits.html">Voir les produits</a></div>`;
  } else {
    listEl.innerHTML = items.map(it => `
      <div class="item">
        <div>
          <b>${escapeHtml(it.name)}</b>
          <small>${euro(it.price)} × ${it.qty} = ${euro(it.line)}</small>
        </div>
        <div class="qty">
          <button class="btn" onclick="setQty('${it.id}', ${it.qty - 1}); renderCartPage();">−</button>
          <span>${it.qty}</span>
          <button class="btn" onclick="setQty('${it.id}', ${it.qty + 1}); renderCartPage();">+</button>
        </div>
      </div>
    `).join("");
  }

  if(subtotalEl) subtotalEl.textContent = euro(subtotal);
  if(discountEl) discountEl.textContent = discount ? ("− " + euro(discount)) : euro(0);
  if(shippingEl) shippingEl.textContent = shipping ? euro(shipping) : euro(0);
  if(totalEl) totalEl.textContent = euro(total);

  clearBtn?.addEventListener("click", () => { clearCart(); renderCartPage(); });

  placeBtn?.addEventListener("click", () => {
    const name = ($("#name")?.value || "").trim();
    const email = ($("#email")?.value || "").trim();
    const address = ($("#address")?.value || "").trim();
    const msg = $("#orderMsg");

    if(items.length === 0){ if(msg) msg.textContent = "Ajoute au moins un produit."; return; }
    if(!name || !email || !address){ if(msg) msg.textContent = "Remplis nom, email et adresse."; return; }

    const orderId = "CMD-" + Math.random().toString(16).slice(2,8).toUpperCase();
    if(msg) msg.innerHTML = `✅ Commande <b>${orderId}</b> créée (démo) — Total: <b>${euro(total)}</b>.`;
    clearCart();
    renderCartPage();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  syncCartBadge();
  renderProductsPage();
  renderProductDetailPage();
  renderCartPage();

  const year = $("#year");
  if(year) year.textContent = String(new Date().getFullYear());
});
