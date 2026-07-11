// ===== App state =====
const state = {
  cart: [],
  activeCategory: null,
  selectedRow: null,
  billDiscount: 0,
  customer: null,
  billNote: '',
  products: [],
  categories: [],
  settings: { shopName: 'My Shop', currency: 'SAR', vatRate: 15, invoiceCounter: 1, lockPin: '1234' }
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function fmt(n) {
  return (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

// ===== Shift tracking (kept locally per-till; sales themselves live in SQL) =====
function getShift() {
  try { return JSON.parse(localStorage.getItem('pos_shift')); }
  catch (e) { return null; }
}
function startNewShift() {
  const shift = { openedAt: new Date().toISOString() };
  localStorage.setItem('pos_shift', JSON.stringify(shift));
  return shift;
}

// ===== Init =====
async function init() {
  renderClock();
  setInterval(renderClock, 1000 * 15);
  bindGlobalEvents();

  const connected = await DB.checkConnection();
  if (!connected) {
    showConnectionError();
    return;
  }
  if (!getShift()) startNewShift();

  await refreshCore();
  state.activeCategory = state.categories[0] || null;
  renderCategories();
  renderProducts();
  renderCart();
  renderStatusBar();
}

function showConnectionError() {
  document.body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;text-align:center;padding:20px">
      <div>
        <h2 style="color:#C0392B">Can't reach the POS server</h2>
        <p>Make sure the backend is running: open a terminal in the <code>server</code> folder and run<br>
        <code>npm install</code> then <code>npm start</code>.</p>
        <p style="color:#8A7568;font-size:13px">Expected API at: ${window.POS_API_BASE || 'http://localhost:3000/api'}</p>
        <button onclick="location.reload()" style="margin-top:14px;padding:10px 20px;border-radius:8px;border:none;background:#6B1C2E;color:#fff;font-weight:600">Retry</button>
      </div>
    </div>`;
}

async function refreshCore() {
  const [settings, categories, products] = await Promise.all([
    DB.getSettings(), DB.getCategories(), DB.getProducts()
  ]);
  state.settings = settings;
  state.categories = categories;
  state.products = products;
}

function renderClock() {
  const now = new Date();
  $('#clock').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: '2-digit', month: 'short' }) +
    '  ' + now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function renderStatusBar() {
  const s = state.settings;
  $('#statusInvoice').textContent = 'Next Invoice: INV-' + String(s.invoiceCounter || 1).padStart(4, '0');
  $('#statusShop').textContent = s.shopName || 'My Shop';
}

// ===== Categories & Products =====
function renderCategories() {
  const rail = $('#catRail');
  rail.innerHTML = '';
  state.categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'cat-btn' + (cat === state.activeCategory ? ' active' : '');
    btn.textContent = cat;
    btn.onclick = () => { state.activeCategory = cat; renderCategories(); renderProducts(); };
    rail.appendChild(btn);
  });
}

function renderProducts(filterText) {
  const grid = $('#productGrid');
  grid.innerHTML = '';
  let products = state.products;
  if (filterText) {
    const f = filterText.toLowerCase();
    products = products.filter(p => p.name.toLowerCase().includes(f) || (p.sku || '').includes(f));
  } else if (state.activeCategory) {
    products = products.filter(p => p.category === state.activeCategory);
  }
  if (products.length === 0) {
    grid.innerHTML = '<div class="empty-state">No items in this category yet.<br>Add items from Back Office → Products.</div>';
    return;
  }
  products.forEach(p => {
    const card = document.createElement('button');
    card.className = 'product-card';
    card.innerHTML = `<div class="pname">${escapeHtml(p.name)}</div><div class="pprice">${state.settings.currency} ${fmt(p.price)}</div>`;
    card.onclick = () => addToCart(p);
    grid.appendChild(card);
  });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ===== Cart =====
function addToCart(product) {
  const existing = state.cart.find(r => r.productId === product.id);
  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      id: DB.uid(),
      productId: product.id,
      name: product.name,
      sku: product.sku,
      originalPrice: product.price,
      price: product.price,
      discountType: 'amount',
      discountValue: 0,
      qty: 1
    });
  }
  renderCart();
}

function effectivePrice(row) {
  if (row.discountType === 'percent') {
    return Math.max(0, row.originalPrice - (row.originalPrice * row.discountValue / 100));
  }
  return Math.max(0, row.originalPrice - row.discountValue);
}

function applyRowDiscount(row, type, value) {
  row.discountType = type;
  row.discountValue = Math.max(0, value || 0);
  row.price = effectivePrice(row);
}

function clearRowDiscount(row) {
  row.discountType = 'amount';
  row.discountValue = 0;
  row.price = row.originalPrice;
}

function renderCart() {
  const list = $('#cartList');
  list.innerHTML = '';
  if (state.cart.length === 0) {
    list.innerHTML = '<div class="cart-empty">Cart is empty.<br>Tap an item to add it.</div>';
  } else {
    state.cart.forEach(row => {
      const el = document.createElement('div');
      el.className = 'cart-row' + (state.selectedRow === row.id ? ' selected' : '');
      const hasDiscount = row.discountValue > 0;
      const rateHtml = hasDiscount
        ? `<span style="text-decoration:line-through;color:var(--muted);font-size:10.5px">${fmt(row.originalPrice)}</span> ${fmt(row.price)}`
        : fmt(row.price);
      el.innerHTML = `
        <div><div class="rname">${escapeHtml(row.name)}</div><div class="rsub">${row.sku || ''} · ${rateHtml}${hasDiscount ? ' <span style="color:var(--green);font-weight:700">● Disc</span>' : ''}</div></div>
        <div class="rqty">${row.qty}</div>
        <div class="rtot">${fmt(row.price)}</div>
        <div class="rtot">${fmt(row.price * row.qty)}</div>
        <div class="rdel">✕</div>
      `;
      el.querySelector('.rdel').onclick = (e) => { e.stopPropagation(); removeRow(row.id); };
      el.onclick = () => { state.selectedRow = row.id; renderCart(); };
      list.appendChild(el);
    });
  }
  renderTotals();
}

function removeRow(id) {
  state.cart = state.cart.filter(r => r.id !== id);
  if (state.selectedRow === id) state.selectedRow = null;
  renderCart();
}

function getSelectedRow() {
  return state.cart.find(r => r.id === state.selectedRow);
}

function calcTotals() {
  const subtotal = state.cart.reduce((sum, r) => sum + r.price * r.qty, 0);
  const discounted = Math.max(0, subtotal - state.billDiscount);
  const vatRate = state.settings.vatRate || 0;
  const vat = discounted * (vatRate / 100);
  const total = discounted + vat;
  const qty = state.cart.reduce((s, r) => s + r.qty, 0);
  return { subtotal, discounted, vat, total, qty, vatRate };
}

function renderTotals() {
  const t = calcTotals();
  const cur = state.settings.currency;
  $('#sumQty').textContent = t.qty;
  $('#sumSubtotal').textContent = fmt(t.subtotal);
  $('#sumDiscount').textContent = fmt(state.billDiscount);
  $('#sumVat').textContent = fmt(t.vat) + ` (${t.vatRate}%)`;
  $('#sumTotal').textContent = cur + ' ' + fmt(t.total);
}

// ===== Function bar actions =====
function bindGlobalEvents() {
  $('#searchInput').addEventListener('input', (e) => renderProducts(e.target.value));

  $('#btnNewTrans').onclick = () => {
    if (state.cart.length && !confirm('Start a new transaction? Current cart will be cleared.')) return;
    state.cart = []; state.billDiscount = 0; state.customer = null; state.billNote = '';
    state.selectedRow = null;
    renderCart();
    toast('New transaction started');
  };

  $('#btnHoldTrans').onclick = async () => {
    if (!state.cart.length) return toast('Cart is empty');
    await DB.addHeld({ items: state.cart, discount: state.billDiscount });
    state.cart = []; state.billDiscount = 0; state.selectedRow = null;
    renderCart();
    toast('Transaction held');
  };

  $('#btnLoadTrans').onclick = openHeldModal;

  $('#btnDeleteItem').onclick = () => {
    const sel = getSelectedRow();
    if (!sel) return toast('Select an item in the cart first');
    removeRow(sel.id);
  };

  $('#btnChangeQty').onclick = () => {
    const sel = getSelectedRow();
    if (!sel) return toast('Select an item in the cart first');
    openQtyModal(sel);
  };

  $('#btnItemDisc').onclick = () => {
    const sel = getSelectedRow();
    if (!sel) return toast('Select an item in the cart first');
    openItemDiscModal(sel);
  };

  $('#btnBillDisc').onclick = () => {
    const val = prompt('Flat discount amount on bill:', state.billDiscount || 0);
    if (val === null) return;
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0) { state.billDiscount = num; renderCart(); }
  };

  $('#btnBackOffice').onclick = openBackOffice;
  $('#btnSalesList').onclick = openSalesList;
  $('#btnLock').onclick = openLockScreen;
  $('#btnCloseShift').onclick = openCloseShift;
  $('#btnBillReprint').onclick = openReprintPicker;
  $('#btnOpenDrawer').onclick = () => toast('Cash drawer signal sent');
  $('#btnAddCustomer').onclick = openCustomerModal;
  $('#btnBillNote').onclick = () => {
    const val = prompt('Bill note:', state.billNote || '');
    if (val !== null) state.billNote = val;
  };

  $('#payCash').onclick = () => openPayment('Cash');
  $('#payCard').onclick = () => openPayment('Card');

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F1') { e.preventDefault(); openPayment('Cash'); }
    if (e.key === 'F2') { e.preventDefault(); openPayment('Card'); }
    if (e.key === 'F3') { e.preventDefault(); openReprintPicker(); }
    if (e.key === 'F4') { e.preventDefault(); $('#btnOpenDrawer').click(); }
    if (e.key === 'F5') { e.preventDefault(); openHeldModal(); }
    if (e.key === 'Escape') { closeAllModals(); }
  });

  $$('.overlay').forEach(ov => {
    ov.addEventListener('click', (e) => { if (e.target === ov) closeAllModals(); });
  });
}

function closeAllModals() {
  $$('.overlay').forEach(o => o.classList.add('hidden'));
}

// ===== Qty modal =====
function openQtyModal(row) {
  const ov = $('#qtyOverlay');
  ov.classList.remove('hidden');
  $('#qtyValue').textContent = row.qty;
  ov._val = row.qty;
  ov._row = row;
}
function qtyPad(action) {
  const ov = $('#qtyOverlay');
  if (action === 'clear') ov._val = 0;
  else if (action === 'back') ov._val = Math.floor(ov._val / 10);
  else ov._val = ov._val * 10 + action;
  $('#qtyValue').textContent = ov._val;
}
function qtyConfirm() {
  const ov = $('#qtyOverlay');
  const q = Math.max(0, ov._val);
  if (q === 0) removeRow(ov._row.id);
  else ov._row.qty = q;
  renderCart();
  ov.classList.add('hidden');
}

// ===== Item discount modal =====
function openItemDiscModal(row) {
  const ov = $('#itemDiscOverlay');
  ov._row = row;
  $('#idiscItemName').textContent = row.name;
  $('#idiscOriginal').textContent = fmt(row.originalPrice);
  $('#idiscType').value = row.discountType || 'amount';
  $('#idiscValue').value = row.discountValue || '';
  $('#idiscRemoveBtn').style.display = row.discountValue > 0 ? 'block' : 'none';
  updateIdiscPreview();
  ov.classList.remove('hidden');
}
function updateIdiscPreview() {
  const ov = $('#itemDiscOverlay');
  const row = ov._row;
  const type = $('#idiscType').value;
  const value = parseFloat($('#idiscValue').value) || 0;
  const preview = type === 'percent'
    ? Math.max(0, row.originalPrice - (row.originalPrice * value / 100))
    : Math.max(0, row.originalPrice - value);
  $('#idiscPreview').textContent = fmt(preview);
}
function applyItemDiscModal() {
  const ov = $('#itemDiscOverlay');
  const row = ov._row;
  const type = $('#idiscType').value;
  const value = parseFloat($('#idiscValue').value) || 0;
  applyRowDiscount(row, type, value);
  renderCart();
  closeAllModals();
  toast('Discount applied to ' + row.name);
}
function removeItemDiscModal() {
  const ov = $('#itemDiscOverlay');
  const row = ov._row;
  clearRowDiscount(row);
  renderCart();
  closeAllModals();
  toast('Discount removed from ' + row.name);
}

// ===== Held transactions =====
async function openHeldModal() {
  const list = await DB.getHeld();
  const body = $('#heldBody');
  body.innerHTML = '';
  if (!list.length) {
    body.innerHTML = '<p style="color:var(--muted)">No held transactions.</p>';
  } else {
    list.forEach(h => {
      const total = h.items.reduce((s, r) => s + r.price * r.qty, 0);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)';
      row.innerHTML = `<div><strong>${new Date(h.time).toLocaleString()}</strong><br><span style="color:var(--muted);font-size:12px">${h.items.length} items · ${fmt(total)}</span></div>`;
      const btnWrap = document.createElement('div');
      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn gold'; loadBtn.textContent = 'Load';
      loadBtn.onclick = async () => {
        state.cart = h.items; state.billDiscount = h.discount || 0;
        await DB.deleteHeld(h.id);
        renderCart(); closeAllModals();
      };
      const delBtn = document.createElement('button');
      delBtn.className = 'btn danger'; delBtn.textContent = 'Delete'; delBtn.style.marginLeft = '8px';
      delBtn.onclick = async () => { await DB.deleteHeld(h.id); openHeldModal(); };
      btnWrap.appendChild(loadBtn); btnWrap.appendChild(delBtn);
      row.appendChild(btnWrap);
      body.appendChild(row);
    });
  }
  $('#heldOverlay').classList.remove('hidden');
}

// ===== Customer =====
function openCustomerModal() {
  $('#custOverlay').classList.remove('hidden');
  $('#custName').value = state.customer?.name || '';
  $('#custPhone').value = state.customer?.phone || '';
}
async function saveCustomer() {
  const name = $('#custName').value.trim();
  const phone = $('#custPhone').value.trim();
  if (!name) return toast('Enter a customer name');
  state.customer = { name, phone };
  await DB.addCustomer({ name, phone });
  closeAllModals();
  toast('Customer added: ' + name);
}

// ===== Payment =====
function openPayment(method) {
  if (!state.cart.length) return toast('Cart is empty');
  const t = calcTotals();
  const ov = $('#payOverlay');
  ov.classList.remove('hidden');
  ov._method = method;
  $('#payMethodLabel').textContent = method;
  $('#payTotalLabel').textContent = state.settings.currency + ' ' + fmt(t.total);
  $('#cashReceived').value = method === 'Cash' ? '' : fmt(t.total);
  $('#cashReceived').readOnly = method !== 'Cash';
  $('#changeDue').textContent = fmt(0);
  $('#cashReceived').oninput = () => {
    const recv = parseFloat($('#cashReceived').value) || 0;
    $('#changeDue').textContent = fmt(Math.max(0, recv - t.total));
  };
}

async function confirmPayment() {
  const ov = $('#payOverlay');
  const method = ov._method;
  const t = calcTotals();
  const recv = parseFloat($('#cashReceived').value) || 0;
  if (method === 'Cash' && recv < t.total - 0.004) return toast('Cash received is less than total');

  const invoiceNo = await DB.nextInvoiceNo();
  const sale = {
    id: DB.uid(),
    invoiceNo,
    date: new Date().toISOString(),
    items: state.cart.map(r => ({ name: r.name, sku: r.sku, qty: r.qty, price: r.price, total: r.price * r.qty })),
    subtotal: t.subtotal,
    discount: state.billDiscount,
    vat: t.vat,
    vatRate: t.vatRate,
    total: t.total,
    paymentMethod: method,
    cashReceived: method === 'Cash' ? recv : t.total,
    change: method === 'Cash' ? Math.max(0, recv - t.total) : 0,
    customer: state.customer,
    note: state.billNote
  };
  await DB.addSale(sale);
  printReceipt(sale);

  state.cart = []; state.billDiscount = 0; state.customer = null; state.billNote = '';
  state.selectedRow = null;
  renderCart();
  state.settings = await DB.getSettings();
  renderStatusBar();
  closeAllModals();
  toast('Payment complete — ' + sale.invoiceNo);
}

// ===== Receipt printing =====
function printReceipt(sale) {
  const s = state.settings;
  const el = $('#receipt');
  const lines = sale.items.map(i => `
    <tr>
      <td colspan="3">${escapeHtml(i.name)}</td>
    </tr>
    <tr>
      <td>${i.qty} x ${fmt(i.price)}</td><td></td><td style="text-align:right">${fmt(i.total)}</td>
    </tr>`).join('');

  el.innerHTML = `
    <div class="center"><strong>${escapeHtml(s.shopName || '')}</strong></div>
    <div class="center">${escapeHtml(s.address || '')}</div>
    <div class="center">${escapeHtml(s.phone || '')}</div>
    <hr>
    <div>Invoice: ${sale.invoiceNo}</div>
    <div>Date: ${new Date(sale.date).toLocaleString()}</div>
    ${sale.customer ? `<div>Customer: ${escapeHtml(sale.customer.name)}</div>` : ''}
    <hr>
    <table>${lines}</table>
    <hr>
    <table>
      <tr><td>Subtotal</td><td style="text-align:right">${fmt(sale.subtotal)}</td></tr>
      ${sale.discount ? `<tr><td>Discount</td><td style="text-align:right">-${fmt(sale.discount)}</td></tr>` : ''}
      <tr><td>VAT (${sale.vatRate}%)</td><td style="text-align:right">${fmt(sale.vat)}</td></tr>
      <tr><td><strong>Total</strong></td><td style="text-align:right"><strong>${s.currency} ${fmt(sale.total)}</strong></td></tr>
      <tr><td>${sale.paymentMethod}</td><td style="text-align:right">${fmt(sale.cashReceived)}</td></tr>
      ${sale.paymentMethod === 'Cash' ? `<tr><td>Change</td><td style="text-align:right">${fmt(sale.change)}</td></tr>` : ''}
    </table>
    <hr>
    ${sale.note ? `<div>Note: ${escapeHtml(sale.note)}</div>` : ''}
    <div class="center">Thank you! Please visit again.</div>
  `;
  $('#receiptOverlay').classList.remove('hidden');
  setTimeout(() => { window.print(); }, 150);
}

function closeReceipt() { $('#receiptOverlay').classList.add('hidden'); }

// ===== Reprint picker =====
async function openReprintPicker() {
  const sales = (await DB.getSales()).slice(0, 30);
  const body = $('#reprintBody');
  body.innerHTML = '';
  if (!sales.length) body.innerHTML = '<p style="color:var(--muted)">No sales yet.</p>';
  sales.forEach(s => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--line);font-size:13px';
    row.innerHTML = `<div>${s.invoiceNo}<br><span style="color:var(--muted);font-size:11px">${new Date(s.date).toLocaleString()}</span></div><div>${state.settings.currency} ${fmt(s.total)}</div>`;
    const btn = document.createElement('button');
    btn.className = 'btn gold'; btn.textContent = 'Print'; btn.style.marginLeft = '10px';
    btn.onclick = () => printReceipt(s);
    row.appendChild(btn);
    body.appendChild(row);
  });
  $('#reprintOverlay').classList.remove('hidden');
}

// ===== Sales list =====
async function openSalesList() {
  const sales = await DB.getSales();
  const body = $('#salesListBody');
  const today = new Date().toDateString();
  const todaySales = sales.filter(s => new Date(s.date).toDateString() === today);
  const todayTotal = todaySales.reduce((s, x) => s + x.total, 0);

  $('#salesKpis').innerHTML = `
    <div class="kpi"><div class="val">${todaySales.length}</div><div class="lbl">Bills Today</div></div>
    <div class="kpi"><div class="val">${fmt(todayTotal)}</div><div class="lbl">Sales Today</div></div>
    <div class="kpi"><div class="val">${sales.length}</div><div class="lbl">All-Time Bills</div></div>
  `;

  body.innerHTML = '';
  const table = document.createElement('table');
  table.className = 'data';
  table.innerHTML = `<thead><tr><th>Invoice</th><th>Date</th><th>Items</th><th>Payment</th><th>Total</th></tr></thead>`;
  const tbody = document.createElement('tbody');
  sales.slice(0, 100).forEach(s => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${s.invoiceNo}</td><td>${new Date(s.date).toLocaleString()}</td><td>${s.items.length}</td><td>${s.paymentMethod}</td><td>${fmt(s.total)}</td>`;
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  const wrap = document.createElement('div');
  wrap.className = 'table-wrap';
  wrap.appendChild(table);
  body.appendChild(wrap);

  $('#salesListOverlay').classList.remove('hidden');
}

// ===== Close shift =====
async function openCloseShift() {
  const shift = getShift() || startNewShift();
  const sales = (await DB.getSales()).filter(s => new Date(s.date) >= new Date(shift.openedAt));
  const cash = sales.filter(s => s.paymentMethod === 'Cash').reduce((s, x) => s + x.total, 0);
  const card = sales.filter(s => s.paymentMethod === 'Card').reduce((s, x) => s + x.total, 0);
  $('#closeShiftBody').innerHTML = `
    <div class="kpi-row">
      <div class="kpi"><div class="val">${sales.length}</div><div class="lbl">Bills</div></div>
      <div class="kpi"><div class="val">${fmt(cash)}</div><div class="lbl">Cash Sales</div></div>
      <div class="kpi"><div class="val">${fmt(card)}</div><div class="lbl">Card Sales</div></div>
    </div>
    <p style="color:var(--muted);font-size:12px">Shift opened: ${new Date(shift.openedAt).toLocaleString()}</p>
  `;
  $('#closeShiftOverlay').classList.remove('hidden');
}
function confirmCloseShift() {
  startNewShift();
  closeAllModals();
  toast('Shift closed. New shift started.');
}

// ===== Lock screen =====
function openLockScreen() {
  $('#lockScreen').classList.remove('hidden');
  $('#lockPin').value = '';
  $('#lockPin').focus();
}
function tryUnlock() {
  const pin = $('#lockPin').value;
  if (pin === (state.settings.lockPin || '1234')) {
    $('#lockScreen').classList.add('hidden');
  } else {
    toast('Incorrect PIN');
  }
}

// ===== Back Office =====
let boTab = 'products';
function openBackOffice() {
  $('#boOverlay').classList.remove('hidden');
  renderBackOfficeTabs();
}
function renderBackOfficeTabs() {
  $('#boTabs').innerHTML = `
    <div class="tab ${boTab === 'products' ? 'active' : ''}" data-tab="products">Products</div>
    <div class="tab ${boTab === 'categories' ? 'active' : ''}" data-tab="categories">Categories</div>
    <div class="tab ${boTab === 'settings' ? 'active' : ''}" data-tab="settings">Shop Settings</div>
  `;
  $$('#boTabs .tab').forEach(t => t.onclick = () => { boTab = t.dataset.tab; renderBackOfficeTabs(); renderBackOfficeBody(); });
  renderBackOfficeBody();
}

function renderBackOfficeBody() {
  const body = $('#boBody');
  if (boTab === 'products') {
    const cats = state.categories;
    body.innerHTML = `
      <div class="field-row">
        <div class="field"><label>Item name</label><input id="npName" placeholder="e.g. Ras Malai"></div>
        <div class="field"><label>Price</label><input id="npPrice" type="number" step="0.01" placeholder="0.00"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Category</label>
          <select id="npCat">${cats.map(c => `<option>${escapeHtml(c)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>SKU / Barcode (optional)</label><input id="npSku" placeholder="Auto if blank"></div>
      </div>
      <button class="btn primary block" id="npAdd">Add Item</button>
      <div class="table-wrap" style="margin-top:16px">
        <table class="data">
          <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>SKU</th><th></th></tr></thead>
          <tbody id="prodTbody"></tbody>
        </table>
      </div>
    `;
    const tbody = $('#prodTbody');
    state.products.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.category)}</td><td>${fmt(p.price)}</td><td>${p.sku || ''}</td><td></td>`;
      const td = tr.lastElementChild;
      const editBtn = document.createElement('button');
      editBtn.className = 'mini-btn'; editBtn.textContent = 'Edit';
      editBtn.onclick = () => editProduct(p.id);
      const delBtn = document.createElement('button');
      delBtn.className = 'mini-btn danger'; delBtn.textContent = 'Delete';
      delBtn.onclick = async () => {
        if (!confirm('Delete ' + p.name + '?')) return;
        await DB.deleteProduct(p.id);
        state.products = await DB.getProducts();
        renderBackOfficeBody(); renderProducts();
      };
      td.appendChild(editBtn); td.appendChild(delBtn);
      tbody.appendChild(tr);
    });
    $('#npAdd').onclick = async () => {
      const name = $('#npName').value.trim();
      const price = parseFloat($('#npPrice').value);
      const category = $('#npCat').value;
      const sku = $('#npSku').value.trim() || String(1000 + state.products.length + 1);
      if (!name || isNaN(price)) return toast('Enter item name and price');
      await DB.addProduct({ name, price, category, sku });
      state.products = await DB.getProducts();
      renderBackOfficeBody(); renderProducts();
      toast('Item added');
    };
  }

  if (boTab === 'categories') {
    body.innerHTML = `
      <div class="field-row">
        <div class="field" style="flex:2"><label>New category name</label><input id="ncName" placeholder="e.g. Cold Desserts"></div>
      </div>
      <button class="btn primary block" id="ncAdd">Add Category</button>
      <div class="table-wrap" style="margin-top:16px">
        <table class="data"><thead><tr><th>Category</th><th></th></tr></thead><tbody id="catTbody"></tbody></table>
      </div>
    `;
    const tbody = $('#catTbody');
    state.categories.forEach(c => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${escapeHtml(c)}</td><td></td>`;
      const delBtn = document.createElement('button');
      delBtn.className = 'mini-btn danger'; delBtn.textContent = 'Delete';
      delBtn.onclick = async () => {
        if (!confirm('Delete category "' + c + '"? Items keep their category name.')) return;
        await DB.deleteCategory(c);
        state.categories = await DB.getCategories();
        renderBackOfficeBody(); renderCategories(); renderProducts();
      };
      tr.lastElementChild.appendChild(delBtn);
      tbody.appendChild(tr);
    });
    $('#ncAdd').onclick = async () => {
      const name = $('#ncName').value.trim();
      if (!name) return;
      if (state.categories.includes(name)) return toast('Category already exists');
      await DB.addCategory(name);
      state.categories = await DB.getCategories();
      renderBackOfficeBody(); renderCategories();
      toast('Category added');
    };
  }

  if (boTab === 'settings') {
    const s = state.settings;
    body.innerHTML = `
      <div class="field"><label>Shop name</label><input id="stName" value="${escapeHtml(s.shopName || '')}"></div>
      <div class="field-row">
        <div class="field"><label>Phone</label><input id="stPhone" value="${escapeHtml(s.phone || '')}"></div>
        <div class="field"><label>Currency</label><input id="stCurrency" value="${escapeHtml(s.currency || '')}"></div>
      </div>
      <div class="field"><label>Address</label><input id="stAddress" value="${escapeHtml(s.address || '')}"></div>
      <div class="field-row">
        <div class="field"><label>VAT rate (%)</label><input id="stVat" type="number" step="0.01" value="${s.vatRate}"></div>
        <div class="field"><label>Lock screen PIN</label><input id="stPin" value="${escapeHtml(s.lockPin || '')}"></div>
      </div>
      <button class="btn primary block" id="stSave">Save Settings</button>
      <hr style="margin:20px 0;border:none;border-top:1px solid var(--line)">
      <p style="font-size:12px;color:var(--muted)">Data is stored in the SQL database on your server (<code>server/pos.db</code>). Back up that file regularly.</p>
    `;
    $('#stSave').onclick = async () => {
      const updated = {
        ...s,
        shopName: $('#stName').value,
        phone: $('#stPhone').value,
        currency: $('#stCurrency').value,
        address: $('#stAddress').value,
        vatRate: parseFloat($('#stVat').value) || 0,
        lockPin: $('#stPin').value || '1234'
      };
      state.settings = await DB.saveSettings(updated);
      renderStatusBar(); renderProducts(); renderTotals();
      toast('Settings saved');
    };
  }
}

async function editProduct(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  const name = prompt('Item name:', p.name); if (name === null) return;
  const price = prompt('Price:', p.price); if (price === null) return;
  const updated = { ...p, name, price: parseFloat(price) || p.price };
  await DB.updateProduct(id, updated);
  state.products = await DB.getProducts();
  renderBackOfficeBody(); renderProducts();
}

document.addEventListener('DOMContentLoaded', init);
