// ===== NUTRA Admin JS =====
const API = 'api';
let adminData = null;
let currentPage = 'dashboard';
let menuItems = [];
let categories = [];
let kitchenRefreshTimer = null;
let anaDateFrom = today();
let anaDateTo = today();

function today() { return new Date().toISOString().split('T')[0]; }

async function api(endpoint, options = {}) {
  const res = await fetch(API + '/' + endpoint, options);
  return res.json();
}

// ---- AUTH ----
async function doLogin(e) {
  e.preventDefault();
  const username = document.getElementById('loginUser').value;
  const password = document.getElementById('loginPass').value;
  const errEl = document.getElementById('loginError');

  try {
    const res = await api('admin.php?action=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    if (res.success) {
      adminData = res.data;
      document.getElementById('loginScreen').style.display = 'none';
      document.getElementById('adminApp').style.display = 'flex';
      document.getElementById('adminName').textContent = adminData.full_name || adminData.username;
      document.getElementById('adminRole').textContent = adminData.role === 'super_admin' ? 'Super Admin' : 'Admin';
      document.getElementById('adminAvatar').textContent = (adminData.full_name || adminData.username)[0].toUpperCase();

      if (adminData.role === 'super_admin') {
        document.getElementById('superAdminNav').style.display = '';
        document.getElementById('membersNav').style.display = 'flex';
      }

      await loadCategories();
      navigate('dashboard');
    } else {
      errEl.style.display = 'block';
      errEl.textContent = res.error || 'Invalid credentials';
    }
  } catch (e) {
    errEl.style.display = 'block';
    errEl.textContent = 'Could not connect to server. Is XAMPP running?';
  }
}

async function doLogout() {
  await api('admin.php?action=logout');
  location.reload();
}

// ---- NAVIGATION ----
function navigate(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page' + page.charAt(0).toUpperCase() + page.slice(1)).classList.add('active');
  document.querySelector(`[data-page="${page}"]`)?.classList.add('active');
  document.getElementById('topbarTitle').textContent = {
    dashboard: 'Dashboard', tables: 'Tables', kitchen: 'Kitchen View',
    orders: 'Orders', menu: 'Menu Management', addons: 'Add-ons',
    analytics: 'Analytics', members: 'Members',
  }[page] || page;

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');

  // Stop kitchen refresh if leaving
  if (page !== 'kitchen') { clearInterval(kitchenRefreshTimer); kitchenRefreshTimer = null; }

  switch (page) {
    case 'dashboard': loadDashboard(); break;
    case 'tables': loadTables(); break;
    case 'kitchen': loadKitchen(); startKitchenRefresh(); break;
    case 'orders': loadOrders(); break;
    case 'menu': loadMenu(); break;
    case 'addons': loadAddons(); break;
    case 'analytics': loadAnalytics(); break;
    case 'members': loadMembers(); break;
  }
}

function refreshCurrentPage() { navigate(currentPage); }

// ---- DASHBOARD ----
async function loadDashboard() {
  try {
    const [summary, topItems, nutrition] = await Promise.all([
      api('analytics.php?action=summary&preset=today'),
      api('analytics.php?action=top_items&preset=today&limit=5'),
      api('analytics.php?action=nutrition&preset=today'),
    ]);

    const s = summary.data;
    document.getElementById('dashStats').innerHTML = `
      <div class="stat-card"><div class="stat-icon">💰</div><div class="stat-value">RM ${parseFloat(s.total_revenue||0).toFixed(2)}</div><div class="stat-label">Today's Revenue</div></div>
      <div class="stat-card"><div class="stat-icon">📦</div><div class="stat-value">${s.total_orders||0}</div><div class="stat-label">Orders Today</div></div>
      <div class="stat-card"><div class="stat-icon">🍽️</div><div class="stat-value">${s.total_items_sold||0}</div><div class="stat-label">Items Sold</div></div>
      <div class="stat-card"><div class="stat-icon">💵</div><div class="stat-value">RM ${parseFloat(s.avg_order_value||0).toFixed(2)}</div><div class="stat-label">Avg Order Value</div></div>`;

    // Top items bar chart
    const items = topItems.data || [];
    const maxQty = Math.max(...items.map(i => i.total_quantity), 1);
    document.getElementById('topItemsChart').innerHTML = items.length
      ? items.map(i => `<div class="bar-row">
          <span class="bar-label" title="${i.menu_item_name}">${i.menu_item_name}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(i.total_quantity/maxQty*100).toFixed(0)}%"></div></div>
          <span class="bar-val">${i.total_quantity}x</span></div>`).join('')
      : '<div style="color:var(--text-muted);font-size:0.85rem;padding:20px 0">No data yet</div>';

    // Nutrition donut
    const totals = nutrition.data?.totals;
    if (totals && totals.total_protein > 0) {
      const p = parseFloat(totals.total_protein), c = parseFloat(totals.total_carbs), f = parseFloat(totals.total_fat);
      const total = p + c + f;
      renderDonut('nutritionDonut', [
        { label: 'Protein', value: p, color: '#3b82f6' },
        { label: 'Carbs', value: c, color: '#f59e0b' },
        { label: 'Fat', value: f, color: '#ef4444' },
      ], total);
    } else {
      document.getElementById('nutritionDonut').innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:40px 0">No order data today</div>';
    }

    // Recent orders
    const recent = await api('analytics.php?action=orders_recent&preset=today&limit=10');
    renderRecentOrders('recentOrdersTable', recent.data || []);
  } catch (e) {
    showToast('Dashboard load failed', 'error');
  }
}

function renderRecentOrders(tbodyId, orders) {
  document.getElementById(tbodyId).innerHTML = orders.length
    ? orders.map(o => `<tr class="clickable" onclick="showOrderDetail(${o.id})">
        <td><strong>${o.order_number}</strong></td>
        <td>${o.table_number}</td>
        <td>${o.customer_name || '—'}</td>
        <td>${o.item_count} items</td>
        <td>RM ${parseFloat(o.total).toFixed(2)}</td>
        <td><span class="badge ${o.status}">${o.status}</span></td>
        <td>${formatTime(o.created_at)}</td></tr>`).join('')
    : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:30px">No orders</td></tr>';
}

// ---- TABLES ----
async function loadTables() {
  try {
    const res = await api('tables.php?action=list');
    const tables = res.data || [];
    document.getElementById('tablesGrid').innerHTML = tables.map(t => `
      <div class="table-card ${t.status}" onclick="showTableOptions(${t.id}, '${t.table_number}', '${t.status}')">
        <div class="table-num">${t.table_number}</div>
        <div class="table-cap">Capacity: ${t.capacity}</div>
        <span class="table-status ${t.status}">${t.status}</span>
        ${t.active_orders > 0 ? `<div style="margin-top:8px;font-size:0.75rem;color:var(--warning)">${t.active_orders} active order(s)</div>` : ''}
        ${t.pending_total > 0 ? `<div style="font-size:0.8rem;font-weight:700;color:var(--warning)">RM ${parseFloat(t.pending_total).toFixed(2)}</div>` : ''}
      </div>`).join('');
  } catch (e) { showToast('Failed to load tables', 'error'); }
}

function showTableOptions(id, num, status) {
  const newStatus = status === 'free' ? 'occupied' : 'free';
  if (confirm(`Change ${num} status to "${newStatus}"?`)) {
    api(`tables.php?action=update&id=${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, capacity: 4 }),
    }).then(() => { loadTables(); showToast('Table updated'); });
  }
}

function openAddTableModal() { document.getElementById('tableModal').classList.add('open'); }

async function addTable() {
  const num = document.getElementById('newTableNum').value.trim().toUpperCase();
  const cap = document.getElementById('newTableCap').value;
  if (!num) return;
  await api('tables.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table_number: num, capacity: cap }) });
  document.getElementById('tableModal').classList.remove('open');
  loadTables();
  showToast('Table added');
}

// ---- KITCHEN ----
async function loadKitchen() {
  try {
    const res = await api('orders.php?action=kitchen');
    const orders = res.data || [];
    const grid = document.getElementById('kitchenGrid');
    if (orders.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:60px">🎉 No pending orders!</div>';
      return;
    }
    grid.innerHTML = orders.map(o => {
      const elapsed = Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000);
      return `<div class="kitchen-card ${o.status}">
        <div class="kitchen-card-header">
          <span class="kitchen-order-num">${o.order_number}</span>
          <span class="badge ${o.status}">${o.status}</span>
          <span class="kitchen-timer ${elapsed > 15 ? 'urgent' : ''}">${elapsed}m ago</span>
        </div>
        <div class="kitchen-table">🪑 ${o.table_number} ${o.customer_name ? '· ' + o.customer_name : ''}</div>
        <div class="kitchen-items">${(o.items || []).map(i => `
          <div class="kitchen-item">
            <span class="kitchen-item-name">${i.menu_item_name}${i.special_request ? ` <span style="color:var(--warning);font-size:0.75rem">(${i.special_request})</span>` : ''}</span>
            <span class="kitchen-item-qty">${i.quantity}</span>
          </div>`).join('')}</div>
        <div class="kitchen-actions">
          ${o.status === 'pending' ? `<button class="btn-kitchen start" onclick="updateOrderStatus(${o.id}, 'preparing')">🔵 Start</button>` : ''}
          ${o.status === 'preparing' ? `<button class="btn-kitchen done" onclick="updateOrderStatus(${o.id}, 'ready')">✅ Ready</button>` : ''}
          <button class="btn-kitchen cancel" onclick="updateOrderStatus(${o.id}, 'cancelled')">✕ Cancel</button>
        </div>
      </div>`;
    }).join('');
  } catch (e) { showToast('Kitchen load failed', 'error'); }
}

function startKitchenRefresh() {
  kitchenRefreshTimer = setInterval(loadKitchen, 15000);
}

async function updateOrderStatus(id, status) {
  await api(`orders.php?id=${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  showToast('Order ' + status);
  if (currentPage === 'kitchen') loadKitchen();
  else if (currentPage === 'orders') loadOrders();
}

// ---- ORDERS ----
async function loadOrders() {
  const date = document.getElementById('ordersDate').value;
  const status = document.getElementById('ordersStatus').value;
  let url = 'orders.php?action=list&limit=50';
  if (date) url += '&date=' + date;
  if (status) url += '&status=' + status;

  try {
    const res = await api(url);
    const orders = res.data || [];
    document.getElementById('ordersTable').innerHTML = orders.length
      ? orders.map(o => `<tr>
          <td><strong>${o.order_number}</strong></td>
          <td>${o.table_number}</td>
          <td>${o.customer_name || '—'}</td>
          <td>RM ${parseFloat(o.total).toFixed(2)}</td>
          <td><span class="badge ${o.status}">${o.status}</span></td>
          <td><span class="badge ${o.payment_status}">${o.payment_status}</span></td>
          <td>${formatTime(o.created_at)}</td>
          <td>
            <button class="btn btn-sm btn-secondary" onclick="showOrderDetail(${o.id})">View</button>
            ${o.status !== 'served' && o.status !== 'cancelled' ? `<button class="btn btn-xs btn-primary" onclick="updateOrderStatus(${o.id},'served')">Mark Served</button>` : ''}
          </td></tr>`).join('')
      : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:30px">No orders found</td></tr>';
  } catch (e) { showToast('Orders load failed', 'error'); }
}

async function showOrderDetail(id) {
  try {
    const res = await api(`orders.php?action=detail&id=${id}`);
    if (!res.success) return;
    const o = res.data;
    document.getElementById('orderDetailTitle').textContent = 'Order: ' + o.order_number;
    document.getElementById('orderDetailContent').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;font-size:0.85rem">
        <div><span style="color:var(--text-muted)">Table:</span> <strong>${o.table_number}</strong></div>
        <div><span style="color:var(--text-muted)">Customer:</span> <strong>${o.customer_name || '—'}</strong></div>
        <div><span style="color:var(--text-muted)">Placed:</span> ${o.placed_by}</div>
        <div><span style="color:var(--text-muted)">Payment:</span> <span class="badge ${o.payment_status}">${o.payment_status}</span></div>
      </div>
      <div class="status-selector">
        ${['pending','preparing','ready','served','cancelled'].map(s => `<button class="status-btn ${o.status===s?'active':''}" onclick="updateOrderStatus(${o.id},'${s}');document.getElementById('orderDetailModal').classList.remove('open')">${s}</button>`).join('')}
      </div>
      <div class="order-detail-items">
        ${(o.items || []).map(i => `<div class="order-detail-item">
          <div><strong>${i.menu_item_name}</strong> × ${i.quantity}
            ${i.special_request ? `<div style="font-size:0.75rem;color:var(--warning)">Note: ${i.special_request}</div>` : ''}
          </div>
          <span>RM ${parseFloat(i.subtotal).toFixed(2)}</span>
        </div>`).join('')}
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:4px">Subtotal: RM ${parseFloat(o.subtotal).toFixed(2)} | Tax: RM ${parseFloat(o.tax).toFixed(2)}</div>
      <div class="order-detail-total"><span>Total</span><span>RM ${parseFloat(o.total).toFixed(2)}</span></div>
      ${o.notes ? `<div style="margin-top:10px;padding:10px;background:var(--surface2);border-radius:8px;font-size:0.85rem">📝 ${o.notes}</div>` : ''}`;
    document.getElementById('orderDetailModal').classList.add('open');
  } catch (e) { showToast('Could not load order', 'error'); }
}

// ---- MENU ----
async function loadCategories() {
  const res = await api('menu.php?action=categories');
  categories = res.data || [];
  // Populate category filter
  const sel = document.getElementById('menuCatFilter');
  if (sel) {
    sel.innerHTML = '<option value="">All Categories</option>' + categories.slice(1).map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  }
  const miCat = document.getElementById('miCategory');
  if (miCat) {
    miCat.innerHTML = categories.slice(1).map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  }
}

async function loadMenu() {
  try {
    const res = await api('menu.php?action=list');
    menuItems = res.data || [];
    renderMenuTable(menuItems);
  } catch (e) { showToast('Menu load failed', 'error'); }
}

function filterMenuTable() {
  const search = document.getElementById('menuSearch').value.toLowerCase();
  const catId = document.getElementById('menuCatFilter').value;
  const filtered = menuItems.filter(m =>
    (!search || m.name.toLowerCase().includes(search) || (m.description || '').toLowerCase().includes(search)) &&
    (!catId || m.category_id == catId)
  );
  renderMenuTable(filtered);
}

function renderMenuTable(items) {
  document.getElementById('menuTable').innerHTML = items.length
    ? items.map(m => `<tr>
        <td><span style="font-size:1.2rem;margin-right:8px">${m.emoji||'🍽️'}</span><strong>${m.name}</strong></td>
        <td>${m.category_name || '—'}</td>
        <td>RM ${parseFloat(m.price).toFixed(2)}</td>
        <td>${m.calories > 0 ? m.calories + ' kcal' : '—'}</td>
        <td>${m.protein > 0 ? m.protein + 'g' : '—'}</td>
        <td><span class="badge ${m.is_available==1?'ready':'cancelled'}">${m.is_available==1?'Available':'Unavailable'}</span></td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="editMenuItem(${m.id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteMenuItem(${m.id}, '${m.name.replace(/'/g,"\\'")}')">Delete</button>
        </td></tr>`).join('')
    : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:30px">No items</td></tr>';
}

function openMenuModal(item = null) {
  document.getElementById('menuModalTitle').textContent = item ? 'Edit Menu Item' : 'Add Menu Item';
  document.getElementById('menuItemId').value = item?.id || '';
  document.getElementById('miName').value = item?.name || '';
  document.getElementById('miCategory').value = item?.category_id || '';
  document.getElementById('miPrice').value = item?.price || '';
  document.getElementById('miEmoji').value = item?.emoji || '🍽️';
  document.getElementById('miImage').value = item?.image_url || '';
  document.getElementById('miDesc').value = item?.description || '';
  document.getElementById('miTags').value = item?.tags || '';
  document.getElementById('miCal').value = item?.calories || '';
  document.getElementById('miProtein').value = item?.protein || '';
  document.getElementById('miCarbs').value = item?.carbs || '';
  document.getElementById('miFat').value = item?.fat || '';
  document.getElementById('miFiber').value = item?.fiber || '';
  document.getElementById('miSugar').value = item?.sugar || '';
  document.getElementById('miVeg').checked = item?.is_vegetarian == 1;
  document.getElementById('miVegan').checked = item?.is_vegan == 1;
  document.getElementById('miGf').checked = item?.is_gluten_free == 1;
  document.getElementById('miLc').checked = item?.is_low_calorie == 1;
  document.getElementById('miHp').checked = item?.is_high_protein == 1;
  document.getElementById('miAvail').checked = item ? item.is_available == 1 : true;
  document.getElementById('miFeatured').checked = item?.is_featured == 1;

  // Reload categories in modal
  const miCat = document.getElementById('miCategory');
  miCat.innerHTML = categories.slice(1).map(c => `<option value="${c.id}" ${item?.category_id==c.id?'selected':''}>${c.icon} ${c.name}</option>`).join('');

  document.getElementById('menuModal').classList.add('open');
}

function closeMenuModal() { document.getElementById('menuModal').classList.remove('open'); }

function editMenuItem(id) {
  const item = menuItems.find(m => m.id == id);
  if (item) openMenuModal(item);
}

async function deleteMenuItem(id, name) {
  if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
  await api(`menu.php?id=${id}`, { method: 'DELETE' });
  showToast('Item deleted');
  loadMenu();
}

async function saveMenuItem() {
  const id = document.getElementById('menuItemId').value;
  const data = {
    name: document.getElementById('miName').value,
    category_id: document.getElementById('miCategory').value,
    price: document.getElementById('miPrice').value,
    emoji: document.getElementById('miEmoji').value,
    image_url: document.getElementById('miImage').value,
    description: document.getElementById('miDesc').value,
    tags: document.getElementById('miTags').value,
    calories: document.getElementById('miCal').value,
    protein: document.getElementById('miProtein').value,
    carbs: document.getElementById('miCarbs').value,
    fat: document.getElementById('miFat').value,
    fiber: document.getElementById('miFiber').value,
    sugar: document.getElementById('miSugar').value,
    is_vegetarian: document.getElementById('miVeg').checked ? 1 : 0,
    is_vegan: document.getElementById('miVegan').checked ? 1 : 0,
    is_gluten_free: document.getElementById('miGf').checked ? 1 : 0,
    is_low_calorie: document.getElementById('miLc').checked ? 1 : 0,
    is_high_protein: document.getElementById('miHp').checked ? 1 : 0,
    is_available: document.getElementById('miAvail').checked ? 1 : 0,
    is_featured: document.getElementById('miFeatured').checked ? 1 : 0,
  };

  if (!data.name || !data.price) return showToast('Name and price required', 'error');

  const endpoint = id ? `menu.php?id=${id}` : 'menu.php';
  const method = id ? 'PUT' : 'POST';
  await api(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  closeMenuModal();
  loadMenu();
  showToast(id ? 'Item updated' : 'Item created');
}

async function autoFillNutrition() {
  const name = document.getElementById('miName').value;
  const desc = document.getElementById('miDesc').value;
  if (!name) return showToast('Enter item name first', 'error');

  const btn = document.getElementById('aiFillBtn');
  btn.disabled = true;
  btn.textContent = '🤖 Asking AI...';

  try {
    const res = await api('ai.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'nutrition_fill', food_name: name, description: desc }),
    });

    if (res.success && res.data) {
      const d = res.data;
      document.getElementById('miCal').value = d.calories || '';
      document.getElementById('miProtein').value = d.protein || '';
      document.getElementById('miCarbs').value = d.carbs || '';
      document.getElementById('miFat').value = d.fat || '';
      document.getElementById('miFiber').value = d.fiber || '';
      document.getElementById('miSugar').value = d.sugar || '';
      if (d.is_vegetarian) document.getElementById('miVeg').checked = true;
      if (d.is_vegan) document.getElementById('miVegan').checked = true;
      if (d.is_gluten_free) document.getElementById('miGf').checked = true;
      if (d.is_low_calorie) document.getElementById('miLc').checked = true;
      if (d.is_high_protein) document.getElementById('miHp').checked = true;
      showToast('Nutrition filled by AI ✓', 'success');
    } else {
      showToast(res.error || 'AI fill failed', 'error');
    }
  } catch (e) {
    showToast('AI request failed', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '🤖 AI Auto-Fill';
  }
}

// ---- ADD-ONS ----
async function loadAddons() {
  const res = await api('admin.php?action=addon_crud');
  const addons = res.data || [];
  document.getElementById('addonsTable').innerHTML = addons.map(a => `<tr>
    <td><strong>${a.name}</strong></td>
    <td>RM ${parseFloat(a.price).toFixed(2)}</td>
    <td>${a.calories} kcal</td>
    <td><span class="badge ${a.is_active==1?'ready':'cancelled'}">${a.is_active==1?'Active':'Inactive'}</span></td>
    <td>
      <button class="btn btn-sm btn-secondary" onclick="editAddon(${a.id},'${a.name.replace(/'/g,"\\'")}',${a.price},${a.calories})">Edit</button>
      <button class="btn btn-sm btn-danger" onclick="deleteAddon(${a.id})">Del</button>
    </td></tr>`).join('');
}

function openAddonModal() {
  document.getElementById('addonId').value = '';
  document.getElementById('addonName').value = '';
  document.getElementById('addonPrice').value = '';
  document.getElementById('addonCal').value = '';
  document.getElementById('addonModalTitle').textContent = 'Add Add-on';
  document.getElementById('addonModal').classList.add('open');
}

function editAddon(id, name, price, cal) {
  document.getElementById('addonId').value = id;
  document.getElementById('addonName').value = name;
  document.getElementById('addonPrice').value = price;
  document.getElementById('addonCal').value = cal;
  document.getElementById('addonModalTitle').textContent = 'Edit Add-on';
  document.getElementById('addonModal').classList.add('open');
}

async function saveAddon() {
  const id = document.getElementById('addonId').value;
  const data = { name: document.getElementById('addonName').value, price: document.getElementById('addonPrice').value, calories: document.getElementById('addonCal').value, is_active: 1 };
  if (!data.name) return;
  const endpoint = id ? `admin.php?action=addon_crud&id=${id}` : 'admin.php?action=addon_crud';
  const method = id ? 'PUT' : 'POST';
  await api(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  document.getElementById('addonModal').classList.remove('open');
  loadAddons();
  showToast('Add-on saved');
}

async function deleteAddon(id) {
  if (!confirm('Delete this add-on?')) return;
  await api(`admin.php?action=addon_crud&id=${id}`, { method: 'DELETE' });
  loadAddons();
  showToast('Add-on deleted');
}

// ---- ANALYTICS ----
function setDatePreset(preset, el) {
  document.querySelectorAll('.date-preset').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  const now = new Date();
  if (preset === 'today') {
    anaDateFrom = anaDateTo = today();
  } else if (preset === 'week') {
    const d = new Date(); d.setDate(d.getDate() - d.getDay() + 1);
    anaDateFrom = d.toISOString().split('T')[0]; anaDateTo = today();
  } else if (preset === 'month') {
    anaDateFrom = today().slice(0,7) + '-01'; anaDateTo = today();
  }
  document.getElementById('anaFrom').value = anaDateFrom;
  document.getElementById('anaTo').value = anaDateTo;
  loadAnalytics();
}

async function loadAnalytics() {
  anaDateFrom = document.getElementById('anaFrom').value || today();
  anaDateTo = document.getElementById('anaTo').value || today();
  const qs = `date_from=${anaDateFrom}&date_to=${anaDateTo}`;

  try {
    const [summary, topItems, nutrition, categories, recent] = await Promise.all([
      api(`analytics.php?action=summary&${qs}`),
      api(`analytics.php?action=top_items&${qs}&limit=8`),
      api(`analytics.php?action=nutrition&${qs}`),
      api(`analytics.php?action=category_performance&${qs}`),
      api(`analytics.php?action=orders_recent&${qs}&limit=15`),
    ]);

    const s = summary.data;
    document.getElementById('anaStats').innerHTML = `
      <div class="stat-card"><div class="stat-icon">💰</div><div class="stat-value">RM ${parseFloat(s.total_revenue||0).toFixed(2)}</div><div class="stat-label">Total Revenue</div></div>
      <div class="stat-card"><div class="stat-icon">📦</div><div class="stat-value">${s.total_orders||0}</div><div class="stat-label">Total Orders</div></div>
      <div class="stat-card"><div class="stat-icon">💵</div><div class="stat-value">RM ${parseFloat(s.avg_order_value||0).toFixed(2)}</div><div class="stat-label">Avg Order Value</div></div>
      <div class="stat-card"><div class="stat-icon">🍽️</div><div class="stat-value">${s.total_items_sold||0}</div><div class="stat-label">Items Sold</div></div>`;

    // Top items
    const items = topItems.data || [];
    const maxRev = Math.max(...items.map(i => parseFloat(i.total_revenue)), 1);
    document.getElementById('anaTopItems').innerHTML = items.map(i => `<div class="bar-row">
      <span class="bar-label" title="${i.menu_item_name}">${i.menu_item_name}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(parseFloat(i.total_revenue)/maxRev*100).toFixed(0)}%"></div></div>
      <span class="bar-val">RM ${parseFloat(i.total_revenue).toFixed(0)}</span></div>`).join('') || '<div style="color:var(--text-muted)">No data</div>';

    // Calorie ranges
    const ranges = nutrition.data?.calorie_ranges || [];
    const maxRange = Math.max(...ranges.map(r => r.total_qty), 1);
    document.getElementById('anaCalRanges').innerHTML = ranges.map(r => `<div class="bar-row">
      <span class="bar-label">${r.calorie_range}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(r.total_qty/maxRange*100).toFixed(0)}%;background:#f59e0b"></div></div>
      <span class="bar-val">${r.total_qty}</span></div>`).join('') || '<div style="color:var(--text-muted)">No data</div>';

    // Macros
    const tot = nutrition.data?.totals;
    if (tot) {
      const p = parseFloat(tot.total_protein||0), c = parseFloat(tot.total_carbs||0), f = parseFloat(tot.total_fat||0);
      const total = p + c + f;
      document.getElementById('anaMacros').innerHTML = total > 0 ? `
        <div class="bar-chart">
          <div class="bar-row"><span class="bar-label">Protein</span><div class="bar-track"><div class="bar-fill" style="width:${(p/total*100).toFixed(0)}%;background:#3b82f6"></div></div><span class="bar-val">${p.toFixed(0)}g</span></div>
          <div class="bar-row"><span class="bar-label">Carbs</span><div class="bar-track"><div class="bar-fill" style="width:${(c/total*100).toFixed(0)}%;background:#f59e0b"></div></div><span class="bar-val">${c.toFixed(0)}g</span></div>
          <div class="bar-row"><span class="bar-label">Fat</span><div class="bar-track"><div class="bar-fill" style="width:${(f/total*100).toFixed(0)}%;background:#ef4444"></div></div><span class="bar-val">${f.toFixed(0)}g</span></div>
        </div>
        <div style="margin-top:12px;font-size:0.8rem;color:var(--text-muted)">Total calories sold: ${parseFloat(tot.total_calories||0).toFixed(0)} kcal</div>` : '<div style="color:var(--text-muted)">No data</div>';
    }

    // Category performance
    const cats = categories.data || [];
    const maxCat = Math.max(...cats.map(c => parseFloat(c.total_revenue)), 1);
    document.getElementById('anaCatPerf').innerHTML = cats.map(c => `<div class="bar-row">
      <span class="bar-label">${c.icon||''} ${c.category||'Other'}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(parseFloat(c.total_revenue)/maxCat*100).toFixed(0)}%;background:#8b5cf6"></div></div>
      <span class="bar-val">RM ${parseFloat(c.total_revenue).toFixed(0)}</span></div>`).join('') || '<div style="color:var(--text-muted)">No data</div>';

    // Recent orders table
    renderRecentOrders('anaOrdersTable', recent.data || []);
  } catch (e) { showToast('Analytics load failed', 'error'); }
}

function exportReport() {
  // Simple CSV export
  api(`analytics.php?action=orders_recent&date_from=${anaDateFrom}&date_to=${anaDateTo}&limit=1000`).then(res => {
    const orders = res.data || [];
    const csv = ['Order#,Table,Customer,Total,Status,Date'].concat(
      orders.map(o => `${o.order_number},${o.table_number},${o.customer_name||''},${o.total},${o.status},${o.created_at}`)
    ).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nutra_report_${anaDateFrom}_${anaDateTo}.csv`;
    a.click();
    showToast('Report exported');
  });
}

// ---- MEMBERS ----
async function loadMembers() {
  const res = await api('admin.php?action=members_list');
  const members = res.data || [];
  document.getElementById('membersTable').innerHTML = members.map(m => `<tr>
    <td><strong>${m.full_name}</strong></td>
    <td>${m.username}</td>
    <td>${m.email}</td>
    <td><span class="tier-badge ${m.membership_tier}">${m.membership_tier}</span></td>
    <td>🔥 ${m.check_in_streak} days</td>
    <td>⭐ ${m.points}</td>
    <td>${new Date(m.created_at).toLocaleDateString()}</td></tr>`).join('');
}

// ---- UTILS ----
function renderDonut(containerId, data, total) {
  const r = 50, cx = 60, cy = 60, circumference = 2 * Math.PI * r;
  let offset = 0;
  const segments = data.map(d => {
    const pct = total > 0 ? d.value / total : 0;
    const dash = pct * circumference;
    const gap = circumference - dash;
    const seg = { ...d, offset, dash, gap };
    offset += dash;
    return seg;
  });

  const container = document.getElementById(containerId);
  container.innerHTML = `<div class="donut-wrap">
    <svg class="donut-svg" width="120" height="120" viewBox="0 0 120 120">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface2)" stroke-width="18"/>
      ${segments.map(s => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="18"
        stroke-dasharray="${s.dash} ${s.gap}" stroke-dashoffset="${-s.offset}" transform="rotate(-90 ${cx} ${cy})"/>`).join('')}
      <text x="${cx}" y="${cy+5}" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">${total.toFixed(0)}g</text>
    </svg>
    <div class="donut-legend">${data.map(d => `<div class="legend-item"><div class="legend-dot" style="background:${d.color}"></div><span>${d.label}: ${d.value.toFixed(1)}g</span></div>`).join('')}</div>
  </div>`;
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 2800);
}

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('open'); });
});

// Set today's date on orders page
document.getElementById('ordersDate').value = today();
document.getElementById('anaFrom').value = today();
document.getElementById('anaTo').value = today();
