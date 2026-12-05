const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

test('CURRENT BEHAVIOUR: inventory.check accepts the last sellable unit and rejects quantities above it', () => {
  const products = [{ id: 1, name: 'Rice', stock: 1, reserved: 0 }];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);
});

test('CURRENT BEHAVIOUR: inventory.check accepts zero quantity when sellable stock is positive', () => {
  const products = [{ id: 1, name: 'Rice', stock: 1, reserved: 0 }];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 0 }]), { ok: true });
});

test('CURRENT BEHAVIOUR: inventory.check subtracts reservations and accepts the remaining unit', () => {
  const products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];

  assert.equal(inventory.getSellableStock(products[0]), 1);
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);
});

test('CURRENT BEHAVIOUR: cancelling a pending order restores physical stock and preserves reservations', () => {
  const product = { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 20, stock: 5, reserved: 2 };
  const item = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 1 };
  const db = {
    products: [product],
    orders: [{ id: 1001, status: 'pending', items: [item], paymentMode: 'cash', total: 20 }]
  };
  const before = { stock: product.stock, reserved: product.reserved };

  inventory.reserve(db.products, db.orders[0].items);
  const afterReserve = { stock: product.stock, reserved: product.reserved };
  const result = orders.cancel(db, 1001, 'Customer cancelled');
  const afterCancel = { stock: product.stock, reserved: product.reserved };

  assert.deepEqual(before, { stock: 5, reserved: 2 });
  assert.deepEqual(afterReserve, { stock: 4, reserved: 2 });
  assert.equal(result.ok, true);
  assert.deepEqual(afterCancel, { stock: 5, reserved: 2 });
});

test('inventory accepts exactly sellable stock and cancellation restores order stock only once', () => {
  const products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);

  const product = { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 20, stock: 5, reserved: 2 };
  const item = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 1 };
  const db = {
    products: [product],
    orders: [{ id: 1001, status: 'pending', items: [item], paymentMode: 'cash', total: 20 }]
  };

  inventory.reserve(db.products, db.orders[0].items);
  assert.equal(product.stock, 4);
  assert.equal(orders.cancel(db, 1001).ok, true);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 5, reserved: 2 });
  assert.equal(orders.cancel(db, 1001).ok, false);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 5, reserved: 2 });
});
