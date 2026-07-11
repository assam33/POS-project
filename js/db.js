// ===== API-backed data layer =====
// Talks to the Node/Express + SQLite backend in /server.
// Change API_BASE if your server runs on a different machine/IP
// (e.g. when multiple tills share one server on the shop's network).

const API_BASE = window.POS_API_BASE || 'http://localhost:3000/api';

async function api(path, options) {
  const res = await fetch(API_BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (!res.ok) throw new Error('API error: ' + path + ' → ' + res.status);
  return res.json();
}

const DB = {
  uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  },

  async checkConnection() {
    try { await api('/ping'); return true; }
    catch (e) { return false; }
  },

  // ---- settings ----
  async getSettings() { return api('/settings'); },
  async saveSettings(s) { return api('/settings', { method: 'PUT', body: JSON.stringify(s) }); },
  async nextInvoiceNo() {
    const r = await api('/settings/next-invoice', { method: 'POST' });
    return r.invoiceNo;
  },

  // ---- categories ----
  async getCategories() { return api('/categories'); },
  async addCategory(name) { return api('/categories', { method: 'POST', body: JSON.stringify({ name }) }); },
  async deleteCategory(name) { return api('/categories/' + encodeURIComponent(name), { method: 'DELETE' }); },

  // ---- products ----
  async getProducts() { return api('/products'); },
  async addProduct(p) { return api('/products', { method: 'POST', body: JSON.stringify(p) }); },
  async updateProduct(id, p) { return api('/products/' + id, { method: 'PUT', body: JSON.stringify(p) }); },
  async deleteProduct(id) { return api('/products/' + id, { method: 'DELETE' }); },

  // ---- customers ----
  async getCustomers() { return api('/customers'); },
  async addCustomer(c) { return api('/customers', { method: 'POST', body: JSON.stringify(c) }); },

  // ---- sales ----
  async getSales() { return api('/sales'); },
  async addSale(sale) { return api('/sales', { method: 'POST', body: JSON.stringify(sale) }); },

  // ---- held transactions ----
  async getHeld() { return api('/held'); },
  async addHeld(h) { return api('/held', { method: 'POST', body: JSON.stringify(h) }); },
  async deleteHeld(id) { return api('/held/' + id, { method: 'DELETE' }); }
};
