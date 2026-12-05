const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../lib/orders');
const dates = require('../lib/dates');
const ledger = require('../lib/ledger');

function datedOrders() {
  return {
    orders: [
      { id: 1, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 3, date: '28/12/2021' }
    ]
  };
}

function meeraDb() {
  return {
    customers: [{ id: 7, name: 'Meera', openingBalance: 0, totalBilled: 2432.01, totalSettled: 1200 }],
    nextSettlementId: 501,
    settlements: []
  };
}

test('CURRENT BEHAVIOUR: orders.list sorts DD/MM/YYYY dates newest first', () => {
  assert.deepEqual(orders.list(datedOrders()).map(order => order.id), [1, 2, 3]);
});

test('CURRENT BEHAVIOUR: orders.list from date picker value excludes earlier dates', () => {
  assert.deepEqual(orders.list(datedOrders(), { from: '2022-01-01' }).map(order => order.id), [1, 2]);
});

test('CURRENT BEHAVIOUR: orders.list to date picker value includes dates up to the selected day', () => {
  assert.deepEqual(orders.list(datedOrders(), { to: '2022-02-01' }).map(order => order.id), [2, 3]);
});

test('CURRENT BEHAVIOUR: dates.normalizeDateKey converts picker dates to DD/MM/YYYY text', () => {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '15/03/2022');
  assert.equal(dates.normalizeDateKey(' 15/03/2022 '), '15/03/2022');
  assert.equal(dates.normalizeDateKey(''), '');
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement with numeric 500 brings Meera balance to ₹732.01', () => {
  const db = meeraDb();
  const result = ledger.recordSettlement(db, 7, 500, 'cash');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement treats numeric string amounts as numbers', () => {
  const db = meeraDb();
  const result = ledger.recordSettlement(db, 7, '500', 'cash');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement rejects zero and negative amounts', () => {
  for (const amount of [0, -1]) {
    const db = meeraDb();
    const result = ledger.recordSettlement(db, 7, amount, 'cash');

    assert.equal(result.ok, false);
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.settlements.length, 0);
  }
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement rejects a non-numeric amount without changing the customer', () => {
  const db = meeraDb();
  const result = ledger.recordSettlement(db, 7, 'abc', 'cash');

  assert.equal(result.ok, false);
  assert.equal(db.customers[0].totalSettled, 1200);
  assert.equal(db.customers[0].balance, undefined);
  assert.equal(db.settlements.length, 0);
});

test('orders are sorted and date-filtered by real dates, and settlement amounts are validated as numbers', () => {
  const db = datedOrders();
  assert.deepEqual(orders.list(db).map(order => order.id), [1, 2, 3]);
  assert.deepEqual(orders.list(db, { from: '2022-01-01' }).map(order => order.id), [1, 2]);
  assert.deepEqual(orders.list(db, { to: '2022-02-01' }).map(order => order.id), [2, 3]);
  assert.deepEqual(orders.list(db, { from: '2022-01-01', to: '2022-02-01' }).map(order => order.id), [2]);

  const settlementDb = meeraDb();
  const settled = ledger.recordSettlement(settlementDb, 7, '500', 'cash');
  assert.equal(settled.ok, true);
  assert.equal(settled.customer.totalSettled, 1700);
  assert.equal(settled.customer.balance, 732.01);
  assert.equal(settled.settlement.amount, 500);
  assert.equal(typeof settled.settlement.amount, 'number');

  for (const amount of [0, -1, 'abc']) {
    const invalidDb = meeraDb();
    const rejected = ledger.recordSettlement(invalidDb, 7, amount, 'cash');
    assert.equal(rejected.ok, false);
    assert.equal(invalidDb.customers[0].totalSettled, 1200);
    assert.equal(invalidDb.customers[0].balance, undefined);
    assert.equal(invalidDb.settlements.length, 0);
  }
});
