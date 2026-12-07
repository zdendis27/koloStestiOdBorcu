const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const { requireAuth } = require('./auth');

const router = express.Router();
const CREDITS = 100;
const AMOUNT = 50;
const CURRENCY = 'CZK';
const gatewayUrl = process.env.PAYMENT_GATEWAY_URL || 'http://localhost:4000';
const appUrl = process.env.APP_URL || 'http://localhost:3000';
const webhookSecret = process.env.WEBHOOK_SECRET || 'development-webhook-secret';
if (!process.env.WEBHOOK_SECRET) {
  console.warn('VAROVÁNÍ: WEBHOOK_SECRET není v .env – webhooky z brány nebudou mít platný podpis (401).');
}

function newOrderId() { return `ord_${crypto.randomUUID()}`; }

function isValidSignature(rawBody, signature) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const actualBytes = Buffer.from(signature, 'hex');
  const expectedBytes = Buffer.from(expected, 'hex');
  return actualBytes.length === expectedBytes.length && crypto.timingSafeEqual(actualBytes, expectedBytes);
}

router.get('/shop/orders', requireAuth, (req, res) => {
  const orders = db.prepare(`SELECT order_id, credits, amount, currency, status, transaction_id, created_at, paid_at
    FROM orders WHERE user_id = ? ORDER BY created_at DESC`).all(req.session.userId);
  res.json(orders);
});

router.get('/shop/orders/:orderId', requireAuth, (req, res) => {
  const order = db.prepare(`SELECT order_id, credits, amount, currency, status, transaction_id, created_at, paid_at
    FROM orders WHERE order_id = ? AND user_id = ?`).get(req.params.orderId, req.session.userId);
  if (!order) return res.status(404).json({ error: 'Objednávka nebyla nalezena' });
  res.json(order);
});

router.post('/shop/purchase', requireAuth, async (req, res) => {
  const orderId = newOrderId();
  db.prepare(`INSERT INTO orders (order_id, user_id, credits, amount, currency, status)
    VALUES (?, ?, ?, ?, ?, 'PENDING')`).run(orderId, req.session.userId, CREDITS, AMOUNT, CURRENCY);
  const payload = {
    order_id: orderId,
    user_id: req.session.userId,
    amount: AMOUNT,
    currency: CURRENCY,
    credits_to_add: CREDITS,
    callback_url: `${appUrl}/api/webhooks/payment`,
    return_url: `${appUrl}/shop?order=${encodeURIComponent(orderId)}`,
  };
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const gatewayResponse = await fetch(`${gatewayUrl}/api/payments/init`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
    const result = await gatewayResponse.json().catch(() => null);
    if (!gatewayResponse.ok || !result || typeof result.transaction_id !== 'string' || typeof result.payment_url !== 'string') {
      return res.status(502).json({ error: 'Platební brána vrátila neplatnou odpověď', order_id: orderId });
    }
    db.prepare('UPDATE orders SET transaction_id = ? WHERE order_id = ? AND status = ?').run(result.transaction_id, orderId, 'PENDING');
    return res.status(201).json({ order_id: orderId, payment_url: result.payment_url, status: 'PENDING' });
  } catch {
    return res.status(502).json({ error: 'Platební brána není dostupná', order_id: orderId, status: 'PENDING' });
  }
});

router.post('/webhooks/payment', (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!isValidSignature(rawBody, req.get('X-Webhook-Signature'))) return res.status(401).json({ error: 'Neplatný podpis webhooku' });
  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); } catch { return res.status(400).json({ error: 'Neplatný JSON payload' }); }
  if (event.event !== 'payment.completed' || !['PAID', 'FAILED'].includes(event.status) ||
      typeof event.order_id !== 'string' || typeof event.transaction_id !== 'string') {
    return res.status(400).json({ error: 'Neplatný webhook payload' });
  }
  const outcome = db.transaction(() => {
    const order = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(event.order_id);
    if (!order) return 'missing';
    if (order.transaction_id !== event.transaction_id) return 'mismatch';
    if (order.status !== 'PENDING') return 'already-final';
    const changed = db.prepare(`UPDATE orders SET status = ?, paid_at = CASE WHEN ? = 'PAID' THEN COALESCE(?, datetime('now')) ELSE NULL END
      WHERE order_id = ? AND status = 'PENDING'`).run(event.status, event.status, event.paid_at, event.order_id);
    if (changed.changes !== 1) return 'already-final';
    if (event.status === 'PAID') db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(order.credits, order.user_id);
    return 'processed';
  })();
  if (outcome === 'missing') return res.status(404).json({ error: 'Objednávka nebyla nalezena' });
  if (outcome === 'mismatch') return res.status(400).json({ error: 'Nesouhlasí transaction_id' });
  res.status(200).json({ received: true });
});

module.exports = { router, isValidSignature };
