const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function item(name, hsn, price, qty, gstRate) {
  return { name, sku: name.toUpperCase(), hsn, price, qty, gstRate };
}

const orders = [
  {
    name: 'CURRENT BEHAVIOUR: #1001 mixed 5% and 12% items without a coupon',
    order: { id: 1001, coupon: '', items: [item('Rice', '1006', 500, 1, 5), item('Ghee', '0405', 500, 1, 12)] },
    invoice: { subtotal: 1000, discount: 0, tax: 85, cgst: 42.5, sgst: 42.5, total: 1085, gst: [5, 12], lineTax: [25, 60] }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1002 applies SAVE10 before tax using checkout discount rules',
    order: { id: 1002, coupon: 'SAVE10', items: [item('Rice', '1006', 500, 1, 5), item('Ghee', '0405', 500, 1, 12)] },
    invoice: { subtotal: 1000, discount: 100, tax: 76.5, cgst: 38.25, sgst: 38.25, total: 976.5, gst: [5, 12], lineTax: [22.5, 54] }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1004 caps SAVE10 at ₹150 before tax',
    order: { id: 1004, coupon: 'SAVE10', items: [item('Rice', '1006', 1120, 1, 5), item('Ghee', '0405', 1120, 1, 12)] },
    invoice: { subtotal: 2240, discount: 150, tax: 177.65, cgst: 88.83, sgst: 88.82, total: 2267.65, gst: [5, 12], lineTax: [52.25, 125.4] }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1008 all 18% items without a coupon',
    order: { id: 1008, coupon: '', items: [item('Tea', '0902', 1000, 1, 18)] },
    invoice: { subtotal: 1000, discount: 0, tax: 180, cgst: 90, sgst: 90, total: 1180, gst: [18], lineTax: [180] }
  }
];

for (const scenario of orders) {
  test(scenario.name, () => {
    const actualInvoice = invoice.computeInvoiceFigures(scenario.order);
    const checkout = pricing.computeTotals(scenario.order.items, scenario.order.coupon);

    assert.deepEqual(
      { subtotal: actualInvoice.subtotal, discount: actualInvoice.discount, tax: actualInvoice.tax, cgst: actualInvoice.cgst, sgst: actualInvoice.sgst, total: actualInvoice.total },
      { subtotal: scenario.invoice.subtotal, discount: scenario.invoice.discount, tax: scenario.invoice.tax, cgst: scenario.invoice.cgst, sgst: scenario.invoice.sgst, total: scenario.invoice.total }
    );
    assert.deepEqual(actualInvoice.rows.map(row => row.gstPercent), scenario.invoice.gst);
    assert.deepEqual(actualInvoice.rows.map(row => row.lineTax), scenario.invoice.lineTax);
    assert.equal(checkout.subtotal, pricing.subtotal(scenario.order.items));
    assert.equal(checkout.discount, pricing.discount(checkout.subtotal, scenario.order.coupon));
  });
}

test('invoice matches checkout totals and post-discount GST for capped SAVE10', () => {
  const order = orders[2].order;
  const actualInvoice = invoice.computeInvoiceFigures(order);
  const checkout = pricing.computeTotals(order.items, order.coupon);

  assert.equal(actualInvoice.subtotal, checkout.subtotal);
  assert.equal(actualInvoice.discount, checkout.discount);
  assert.equal(actualInvoice.tax, checkout.tax);
  assert.equal(actualInvoice.total, checkout.total);
  assert.deepEqual(actualInvoice.rows.map(row => row.lineTax), checkout.lines.map(line => line.tax));
});
