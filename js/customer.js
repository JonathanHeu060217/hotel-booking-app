// ===== NUTRA Customer JS =====
const API = 'api';
let cart = JSON.parse(localStorage.getItem('nutra_cart') || '[]');
let categories = [];
let addons = [];
let currentItem = null;
let currentModalQty = 1;
let selectedAddons = [];
let activeFilter = '';
let activeCategoryId = 0;
let searchTimer = null;
let tableNumber = '';

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
  // Get table from QR token or URL param
  const params = new URLSearchParams(window.location.search);
  const qrToken = params.get('t');
  const tableParam = params.get('table');

  if (qrToken) {
    try {
      const res = await api('tables.php?action=qr&token=' + qrToken);
      if (res.success) {
        tableNumber = res.data.table_number;
      }
    } catch (e) {}
  } else if (tableParam) {
    tableNumber = tableParam.toUpperCase();
  }

  if (tableNumber) {
    const badge = document.getElementById('tableBadge');
    badge.textContent = 'Table ' + tableNumber;
    badge.style.display = '';
    document.getElementById('tableNumberInput').value = tableNumber;
  }

  await loadCategories();
  await loadAddons();
  await loadMenu();
  renderCart();
});

// ---- API helper ----
async function api(endpoint, options = {}) {
  const res = await fetch(API + '/' + endpoint, options);
  return res.json();
}

// ---- Categories ----
async function loadCategories() {
  try {
    const res = await api('menu.php?action=categories');
    categories = res.data || [];
    renderCategoryTabs();
  } catch (e) {}
}

function renderCategoryTabs() {
  const tabs = document.getElementById('categoryTabs');
  tabs.innerHTML = '';
  const all = document.createElement('button');
  all.className = 'cat-tab active';
  all.textContent = '🍽️ All';
  all.onclick = () => selectCategory(0, all);
  tabs.appendChild(all);

  categories.slice(1).forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'cat-tab';
    btn.textContent = (cat.icon || '') + ' ' + cat.name;
    btn.onclick = () => selectCategory(cat.id, btn);
    tabs.appendChild(btn);
  });
}

function selectCategory(id, el) {
  activeCategoryId = id;
  document.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  loadMenu();
}

// ---- Add-ons ----
async function loadAddons() {
  try {
    const res = await api('menu.php?action=addons');
    addons = res.data || [];
  } catch (e) {}
}

// ---- Menu ----
async function loadMenu(extra = {}) {
  const grid = document.getElementById('menuGrid');
  grid.innerHTML = renderSkeletons(6);

  const params = new URLSearchParams();
  params.set('action', 'list');
  if (activeCategoryId) params.set('category_id', activeCategoryId);
  if (activeFilter) params.set('filter', activeFilter);
  const search = document.getElementById('searchInput').value.trim();
  if (search) params.set('search', search);
  const calTarget = document.getElementById('calorieInput').value.trim();
  if (calTarget) { params.set('calorie_target', calTarget); params.set('calorie_range', '100'); }
  Object.entries(extra).forEach(([k, v]) => params.set(k, v));

  try {
    const res = await api('menu.php?' + params.toString());
    const items = res.data || [];
    if (items.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="icon">🥗</div><p>No dishes found</p><p style="font-size:0.8rem;margin-top:4px">Try a different filter or search</p></div>`;
    } else {
      grid.innerHTML = items.map(renderMenuCard).join('');
    }
  } catch (e) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="icon">⚠️</div><p>Could not load menu. Is the server running?</p></div>`;
  }
}

function renderMenuCard(item) {
  const tags = [];
  if (item.is_vegetarian == 1) tags.push('<span class="diet-tag veg">🥦 Veg</span>');
  if (item.is_vegan == 1) tags.push('<span class="diet-tag vegan">🌱 Vegan</span>');
  if (item.is_gluten_free == 1) tags.push('<span class="diet-tag gf">✨ GF</span>');
  if (item.is_low_calorie == 1) tags.push('<span class="diet-tag lc">🥬 Low Cal</span>');
  if (item.is_high_protein == 1) tags.push('<span class="diet-tag hp">💪 High Prot</span>');

  const imgContent = item.image_url
    ? `<img src="${item.image_url}" alt="${item.name}" loading="lazy">`
    : `<span style="font-size:3.5rem">${item.emoji || '🍽️'}</span>`;

  return `
  <div class="menu-card" onclick="openItemModal(${item.id})">
    <div class="card-image">
      ${imgContent}
      ${item.is_featured == 1 ? '<span class="badge-featured">⭐ Featured</span>' : ''}
    </div>
    <div class="card-body">
      ${tags.length ? `<div class="diet-tags">${tags.join('')}</div>` : ''}
      <div class="card-name">${item.name}</div>
      <div class="card-desc">${item.description || ''}</div>
      <div class="card-nutrition">
        ${item.calories > 0 ? `<span class="nutr-pill cal">🔥 ${item.calories} kcal</span>` : ''}
        ${item.protein > 0 ? `<span class="nutr-pill prot">💪 ${item.protein}g</span>` : ''}
      </div>
      <div class="card-footer">
        <span class="card-price">RM ${parseFloat(item.price).toFixed(2)}</span>
        <button class="btn-add" onclick="event.stopPropagation();quickAdd(${item.id})">+ Add</button>
      </div>
    </div>
  </div>`;
}

function renderSkeletons(n) {
  return Array(n).fill(`
  <div class="skeleton-card skeleton">
    <div class="skeleton-img"></div>
    <div class="skeleton-line"></div>
    <div class="skeleton-line short"></div>
    <div class="skeleton-line" style="width:80%"></div>
  </div>`).join('');
}

// ---- Filters ----
function setFilter(el, filter) {
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  activeFilter = filter;
  loadMenu();
}

function onSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadMenu, 350);
}

function searchByCalorie() {
  const val = document.getElementById('calorieInput').value;
  if (!val) return showToast('Enter a calorie target first');
  loadMenu();
}

function clearCalorie() {
  document.getElementById('calorieInput').value = '';
  loadMenu();
}

// ---- Item Modal ----
async function openItemModal(id) {
  try {
    const res = await api(`menu.php?action=item&id=${id}`);
    if (!res.success) return;
    currentItem = res.data;
    currentModalQty = 1;
    selectedAddons = [];

    const modal = document.getElementById('itemModal');
    // Image
    const imgEl = document.getElementById('modalImg');
    imgEl.innerHTML = currentItem.image_url
      ? `<img src="${currentItem.image_url}" alt="${currentItem.name}">`
      : `<span style="font-size:5rem">${currentItem.emoji || '🍽️'}</span>`;

    document.getElementById('modalTitle').textContent = currentItem.name;
    document.getElementById('modalDesc').textContent = currentItem.description || '';
    document.getElementById('modalPrice').textContent = `RM ${parseFloat(currentItem.price).toFixed(2)}`;

    // Diet tags
    const dietTags = [];
    if (currentItem.is_vegetarian == 1) dietTags.push('<span class="diet-tag veg">🥦 Vegetarian</span>');
    if (currentItem.is_vegan == 1) dietTags.push('<span class="diet-tag vegan">🌱 Vegan</span>');
    if (currentItem.is_gluten_free == 1) dietTags.push('<span class="diet-tag gf">✨ Gluten Free</span>');
    if (currentItem.is_low_calorie == 1) dietTags.push('<span class="diet-tag lc">🥬 Low Calorie</span>');
    if (currentItem.is_high_protein == 1) dietTags.push('<span class="diet-tag hp">💪 High Protein</span>');
    document.getElementById('modalDietTags').innerHTML = dietTags.join('');

    // Nutrition
    document.getElementById('nCal').textContent = currentItem.calories > 0 ? currentItem.calories + ' kcal' : '—';
    document.getElementById('nProt').textContent = currentItem.protein > 0 ? currentItem.protein + 'g' : '—';
    document.getElementById('nCarbs').textContent = currentItem.carbs > 0 ? currentItem.carbs + 'g' : '—';
    document.getElementById('nFat').textContent = currentItem.fat > 0 ? currentItem.fat + 'g' : '—';
    document.getElementById('nFiber').textContent = currentItem.fiber > 0 ? currentItem.fiber + 'g' : '—';
    document.getElementById('nSugar').textContent = currentItem.sugar > 0 ? currentItem.sugar + 'g' : '—';

    // Macro bars
    const total = parseFloat(currentItem.protein) + parseFloat(currentItem.carbs) + parseFloat(currentItem.fat);
    if (total > 0) {
      document.getElementById('nutrBars').innerHTML = `
        <div class="nutr-bar-row"><span class="nutr-bar-label">Protein</span><div class="nutr-bar"><div class="nutr-bar-fill prot" style="width:${(currentItem.protein/total*100).toFixed(0)}%"></div></div><span class="nutr-bar-val">${currentItem.protein}g</span></div>
        <div class="nutr-bar-row"><span class="nutr-bar-label">Carbs</span><div class="nutr-bar"><div class="nutr-bar-fill carbs" style="width:${(currentItem.carbs/total*100).toFixed(0)}%"></div></div><span class="nutr-bar-val">${currentItem.carbs}g</span></div>
        <div class="nutr-bar-row"><span class="nutr-bar-label">Fat</span><div class="nutr-bar"><div class="nutr-bar-fill fat" style="width:${(currentItem.fat/total*100).toFixed(0)}%"></div></div><span class="nutr-bar-val">${currentItem.fat}g</span></div>`;
    } else {
      document.getElementById('nutrBars').innerHTML = '';
    }

    // Add-ons
    const addonList = document.getElementById('addonList');
    addonList.innerHTML = addons.map(a => `
      <label class="addon-item">
        <input type="checkbox" value="${a.id}" data-price="${a.price}" data-name="${a.name}" data-cal="${a.calories}" onchange="toggleAddon(this)">
        <span class="addon-name">${a.name} ${a.calories > 0 ? `(+${a.calories} kcal)` : ''}</span>
        <span class="addon-price">+RM ${parseFloat(a.price).toFixed(2)}</span>
      </label>`).join('');

    document.getElementById('specialRequest').value = '';
    document.getElementById('modalQty').textContent = 1;
    updateModalPrice();

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  } catch (e) {
    showToast('Could not load item details', 'error');
  }
}

function closeItemModal(e) {
  if (!e || e.target === document.getElementById('itemModal')) {
    document.getElementById('itemModal').classList.remove('open');
    document.body.style.overflow = '';
    currentItem = null;
  }
}

function toggleAddon(checkbox) {
  const id = parseInt(checkbox.value);
  if (checkbox.checked) {
    selectedAddons.push({ id, name: checkbox.dataset.name, price: parseFloat(checkbox.dataset.price), calories: parseInt(checkbox.dataset.cal) });
  } else {
    selectedAddons = selectedAddons.filter(a => a.id !== id);
  }
  updateModalPrice();
}

function changeModalQty(delta) {
  currentModalQty = Math.max(1, currentModalQty + delta);
  document.getElementById('modalQty').textContent = currentModalQty;
  updateModalPrice();
}

function updateModalPrice() {
  if (!currentItem) return;
  const addonTotal = selectedAddons.reduce((s, a) => s + a.price, 0);
  const total = (parseFloat(currentItem.price) + addonTotal) * currentModalQty;
  document.getElementById('modalTotalPrice').textContent = 'RM ' + total.toFixed(2);
}

function addCurrentToCart() {
  if (!currentItem) return;
  const addonTotal = selectedAddons.reduce((s, a) => s + a.price, 0);
  const unitPrice = parseFloat(currentItem.price) + addonTotal;

  const cartItem = {
    menu_item_id: currentItem.id,
    name: currentItem.name,
    emoji: currentItem.emoji || '🍽️',
    unit_price: parseFloat(currentItem.price),
    addons: [...selectedAddons],
    addonTotal,
    unitPrice,
    quantity: currentModalQty,
    special_request: document.getElementById('specialRequest').value,
    calories: currentItem.calories,
    protein: currentItem.protein,
    carbs: currentItem.carbs,
    fat: currentItem.fat,
  };

  // Check if same item+addons exists
  const existing = cart.find(c => c.menu_item_id === cartItem.menu_item_id && JSON.stringify(c.addons) === JSON.stringify(cartItem.addons));
  if (existing) {
    existing.quantity += cartItem.quantity;
  } else {
    cart.push(cartItem);
  }

  saveCart();
  renderCart();
  closeItemModal();
  openCart();
  showToast(currentItem.name + ' added to cart!', 'success');
}

async function quickAdd(id) {
  try {
    const res = await api(`menu.php?action=item&id=${id}`);
    if (!res.success) return;
    const item = res.data;
    const existing = cart.find(c => c.menu_item_id === item.id && c.addons.length === 0);
    if (existing) {
      existing.quantity++;
    } else {
      cart.push({ menu_item_id: item.id, name: item.name, emoji: item.emoji || '🍽️', unit_price: parseFloat(item.price), addons: [], addonTotal: 0, unitPrice: parseFloat(item.price), quantity: 1, special_request: '', calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat });
    }
    saveCart();
    renderCart();
    showToast(item.name + ' added!', 'success');
  } catch (e) {}
}

// ---- Cart ----
function saveCart() {
  localStorage.setItem('nutra_cart', JSON.stringify(cart));
  const count = cart.reduce((s, c) => s + c.quantity, 0);
  const countEl = document.getElementById('cartCount');
  countEl.textContent = count;
  countEl.classList.toggle('visible', count > 0);
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const footer = document.getElementById('cartFooter');

  if (cart.length === 0) {
    container.innerHTML = `<div class="cart-empty-msg"><span class="icon">🛒</span><p>Your cart is empty</p><p style="font-size:0.8rem;margin-top:4px">Browse the menu and add items!</p></div>`;
    footer.style.display = 'none';
    return;
  }

  container.innerHTML = cart.map((item, idx) => `
    <div class="cart-item">
      <span class="cart-item-emoji">${item.emoji}</span>
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        ${item.addons.length > 0 ? `<div class="cart-item-addons">+ ${item.addons.map(a=>a.name).join(', ')}</div>` : ''}
        <div class="cart-item-price">RM ${(item.unitPrice * item.quantity).toFixed(2)}</div>
        <div class="cart-item-qty">
          <button class="qty-btn" onclick="changeQty(${idx}, -1)">−</button>
          <span class="qty-val">${item.quantity}</span>
          <button class="qty-btn" onclick="changeQty(${idx}, 1)">+</button>
          <button onclick="removeCartItem(${idx})" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:0.8rem;margin-left:8px">Remove</button>
        </div>
      </div>
    </div>`).join('');

  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const tax = subtotal * 0.1;
  const total = subtotal + tax;
  document.getElementById('cartSubtotal').textContent = 'RM ' + subtotal.toFixed(2);
  document.getElementById('cartTax').textContent = 'RM ' + tax.toFixed(2);
  document.getElementById('cartTotal').textContent = 'RM ' + total.toFixed(2);
  footer.style.display = '';
  saveCart();
}

function changeQty(idx, delta) {
  cart[idx].quantity = Math.max(1, cart[idx].quantity + delta);
  renderCart();
}

function removeCartItem(idx) {
  cart.splice(idx, 1);
  renderCart();
}

function openCart() {
  document.getElementById('cartSidebar').classList.add('open');
  document.getElementById('cartOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  document.getElementById('cartSidebar').classList.remove('open');
  document.getElementById('cartOverlay').classList.remove('open');
  document.body.style.overflow = '';
}

document.getElementById('cartBtn').onclick = openCart;

// ---- Order Modal ----
function openOrderModal() {
  if (cart.length === 0) return;
  closeCart();
  document.getElementById('orderModal').classList.add('open');
}

function closeOrderModal(e) {
  if (!e || e.target === document.getElementById('orderModal')) {
    document.getElementById('orderModal').classList.remove('open');
  }
}

async function submitOrder() {
  const name = document.getElementById('customerName').value.trim() || 'Guest';
  const tableNum = document.getElementById('tableNumberInput').value.trim() || tableNumber || 'Takeaway';
  const notes = document.getElementById('orderNotes').value.trim();

  const orderData = {
    table_number: tableNum,
    customer_name: name,
    notes,
    placed_by: 'customer',
    items: cart.map(c => ({
      menu_item_id: c.menu_item_id,
      quantity: c.quantity,
      addons: c.addons,
      special_request: c.special_request,
    })),
  };

  try {
    const res = await api('orders.php?action=place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });

    if (res.success) {
      document.getElementById('orderModal').classList.remove('open');
      document.getElementById('successOrderNum').textContent = res.order_number;
      document.getElementById('successModal').classList.add('open');
      cart = [];
      renderCart();
    } else {
      showToast(res.error || 'Order failed', 'error');
    }
  } catch (e) {
    showToast('Could not connect to server', 'error');
  }
}

function closeSuccess() {
  document.getElementById('successModal').classList.remove('open');
  document.body.style.overflow = '';
}

// ---- Utilities ----
function showToast(msg, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 2800);
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
