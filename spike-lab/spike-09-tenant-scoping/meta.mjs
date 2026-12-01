// UNTESTED DRAFT
// Table metadata shared by the fixture, the data layer and the attack suite.
export const TENANT_STORES = {
  tenant_a: ['store_a1', 'store_a2'],
  tenant_b: ['store_b1', 'store_b2']
};

const SCOPE = ['tenant_id', 'store_id', 'owner_marker'];

export const TABLE_META = {
  products: { columns: ['id', ...SCOPE, 'name', 'price_cents'] },
  customers: { columns: ['id', ...SCOPE, 'name', 'email'] },
  orders: {
    columns: ['id', ...SCOPE, 'customer_id', 'total_cents', 'status'],
    relations: { customer: { table: 'customers', local: 'customer_id', foreign: 'id' } }
  },
  order_lines: {
    columns: ['id', ...SCOPE, 'order_id', 'product_id', 'qty'],
    relations: { order: { table: 'orders', local: 'order_id', foreign: 'id' } }
  },
  plugin_notes: { columns: ['id', ...SCOPE, 'note'] },
  users: { columns: ['id', ...SCOPE, 'email', 'role'] }
};

// Tables with scope columns that carry forced row-level security.
export const SCOPED_TABLES = ['products', 'customers', 'orders', 'order_lines', 'plugin_notes', 'users'];
// Tables the plugin declared as capabilities (users is a core table it did not declare).
export const DECLARED = ['products', 'customers', 'orders', 'order_lines', 'plugin_notes'];
export const DEFAULT_SIZES = { products: 5000, customers: 5000, orders: 7000, order_lines: 8000 };
export const QUICK_SIZES = { products: 200, customers: 200, orders: 300, order_lines: 300 };