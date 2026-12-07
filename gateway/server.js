// Platební brána (skupina B): B1 = transakce + platební UI, B2 = webhooky + log
// Load variables from gateway/.env into process.env (must run before anything reads them)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const store = require('./store');
const db = require('./db');
const { sendWebhook } = require('./webhook');

const app = express();

// Fall back to 4000 if PORT is missing from .env
const PORT = process.env.PORT || 4000;
// Public address of the gateway, used to build payment_url
const BASE_URL = process.env.GATEWAY_URL || `http://localhost:${PORT}`;

// Parse incoming JSON request bodies into req.body
app.use(express.json());
// Static files (B2: logs.html)
app.use(express.static(path.join(__dirname, 'public')));

// Fields that Kolo štěstí must send, according to the API contract
const REQUIRED_FIELDS = [
  'order_id',
  'user_id',
  'amount',
  'currency',
  'credits_to_add',
  'callback_url',
  'return_url',
];

// Accept only absolute http(s) URLs (callback_url, return_url)
function isHttpUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

// Simple health check to verify the server is running
app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// Kolo štěstí calls this to start a payment
app.post('/api/payments/init', (req, res) => {
  const body = req.body || {};

  // Find fields that are missing from the request
  const missing = REQUIRED_FIELDS.filter((field) => body[field] === undefined || body[field] === null);
  if (missing.length > 0) {
    return res.status(400).json({ error: 'Missing fields', missing });
  }

  // Amount must be a positive number
  if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0) {
    return res.status(400).json({ error: 'Amount must be a positive number' });
  }

  // Credits must be a positive whole number
  if (!Number.isInteger(body.credits_to_add) || body.credits_to_add <= 0) {
    return res.status(400).json({ error: 'credits_to_add must be a positive integer' });
  }

  // Webhook target and redirect target must be real http(s) URLs
  if (!isHttpUrl(body.callback_url) || !isHttpUrl(body.return_url)) {
    return res.status(400).json({ error: 'callback_url and return_url must be http(s) URLs' });
  }

  // Store only the contract fields, ignore anything extra
  const transaction = store.createTransaction({
    order_id: String(body.order_id),
    user_id: body.user_id,
    amount: body.amount,
    currency: String(body.currency),
    credits_to_add: body.credits_to_add,
    callback_url: body.callback_url,
    return_url: body.return_url,
  });

  res.status(201).json({
    transaction_id: transaction.transaction_id,
    payment_url: `${BASE_URL}/pay/${transaction.transaction_id}`,
  });
});

// Escape text before inserting it into HTML (prevents XSS)
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Wrap page content in a minimal HTML layout
function renderPage(title, content) {
  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: sans-serif; max-width: 420px; margin: 60px auto; padding: 0 16px; text-align: center; }
    .amount { font-size: 2.5em; font-weight: bold; margin: 20px 0; }
    button { display: block; width: 100%; padding: 12px; margin: 8px 0; font-size: 1em; cursor: pointer; border: none; border-radius: 6px; }
    .pay { background: #2e7d32; color: white; }
    .cancel { background: #9e9e9e; color: white; }
    .error { background: #c62828; color: white; }
  </style>
</head>
<body>
  ${content}
</body>
</html>`;
}

// Payment page the user is redirected to from Kolo štěstí
app.get('/pay/:transactionId', (req, res) => {
  const transaction = store.getTransaction(req.params.transactionId);

  if (!transaction) {
    return res.status(404).send(renderPage('Platba nenalezena', '<h1>Platba nenalezena</h1>'));
  }

  // Do not allow paying the same transaction twice
  if (transaction.status !== 'PENDING') {
    return res.send(renderPage('Platba vyřízena', `
      <h1>Platba už byla vyřízena</h1>
      <p>Stav: <strong>${escapeHtml(transaction.status)}</strong></p>
      <p><a href="${escapeHtml(transaction.return_url)}">Zpět do obchodu</a></p>
    `));
  }

  const id = escapeHtml(transaction.transaction_id);

  res.send(renderPage('Platební brána', `
    <h1>Platební brána</h1>
    <p>Objednávka ${escapeHtml(transaction.order_id)}</p>
    <div class="amount">${escapeHtml(transaction.amount)} ${escapeHtml(transaction.currency)}</div>
    <p>${escapeHtml(transaction.credits_to_add)} coinů</p>

    <form method="POST" action="/pay/${id}/paid">
      <button class="pay">Zaplatit</button>
    </form>
    <form method="POST" action="/pay/${id}/cancel">
      <button class="cancel">Zrušit platbu</button>
    </form>
    <form method="POST" action="/pay/${id}/error">
      <button class="error">Simulovat chybu</button>
    </form>
  `));
});

// Map button actions to the statuses allowed by the API contract
const ACTION_TO_STATUS = {
  paid: 'PAID',
  cancel: 'FAILED',
  error: 'FAILED',
};

// Handle a click on one of the payment buttons
app.post('/pay/:transactionId/:action', (req, res) => {
  const { transactionId, action } = req.params;

  const newStatus = Object.hasOwn(ACTION_TO_STATUS, action) ? ACTION_TO_STATUS[action] : undefined;
  if (!newStatus) {
    return res.status(400).send(renderPage('Neplatná akce', '<h1>Neplatná akce</h1>'));
  }

  const transaction = store.getTransaction(transactionId);
  if (!transaction) {
    return res.status(404).send(renderPage('Platba nenalezena', '<h1>Platba nenalezena</h1>'));
  }

  // A transaction can be completed only once (double click -> no second webhook)
  if (transaction.status !== 'PENDING') {
    return res.redirect(transaction.return_url);
  }

  store.updateStatus(transactionId, newStatus);

  // B2: signed webhook with retries, in the background so the redirect is not kept waiting
  sendWebhook(transaction, newStatus).catch((err) => {
    console.error('Webhook failed:', err.message);
  });

  res.redirect(transaction.return_url);
});

// B2: live webhook log (table on /logs reads this every 2 s)
app.get('/api/webhook-logs', (req, res) => {
  res.json(db.prepare('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 100').all());
});

app.get('/logs', (req, res) => res.sendFile(path.join(__dirname, 'public', 'logs.html')));

app.listen(PORT, () => {
  console.log(`Payment gateway running on ${BASE_URL}  |  webhook log: ${BASE_URL}/logs`);
});
