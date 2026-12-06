// POUZE PRO TESTOVANI. Nahrazuje B1 (init + /pay/:id), aby sel otestovat
// cely tok s opravdovym Kolem stesti (skupina A) i bez hotove B1.
// V ostrem projektu to dela B1 - pouzij z toho jen volani sendWebhook().
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { sendWebhook } = require('../webhook');

db.exec(`CREATE TABLE IF NOT EXISTS stub_transactions (
  transaction_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, amount INTEGER,
  currency TEXT, callback_url TEXT NOT NULL, return_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CREATED')`);

const app = express();
app.use(express.json());
app.use(express.static(require('path').join(__dirname, '..', 'public')));

app.get('/api/webhook-logs', (req, res) =>
  res.json(db.prepare('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 100').all()));
app.get('/logs', (req, res) => res.sendFile(require('path').join(__dirname, '..', 'public', 'logs.html')));

// Kontrakt z dokumentu: POST /api/payments/init -> 201 { transaction_id, payment_url }
app.post('/api/payments/init', (req, res) => {
  const b = req.body || {};
  if (!b.order_id || !b.callback_url || !b.return_url) {
    return res.status(400).json({ error: 'chybi order_id, callback_url nebo return_url' });
  }
  const transaction_id = 'tx_' + crypto.randomBytes(5).toString('hex');
  db.prepare(`INSERT INTO stub_transactions (transaction_id, order_id, amount, currency, callback_url, return_url)
    VALUES (?, ?, ?, ?, ?, ?)`).run(transaction_id, b.order_id, b.amount, b.currency, b.callback_url, b.return_url);
  const base = process.env.GATEWAY_URL || `http://localhost:${process.env.PORT || 4000}`;
  res.status(201).json({ transaction_id, payment_url: `${base}/pay/${transaction_id}` });
});

app.get('/pay/:id', (req, res) => {
  const tx = db.prepare('SELECT * FROM stub_transactions WHERE transaction_id = ?').get(req.params.id);
  if (!tx) return res.status(404).send('Transakce neexistuje');
  res.send(`<!doctype html><meta charset="utf-8"><title>Platba</title>
<body style="font-family:system-ui;max-width:420px;margin:3rem auto">
<h2>Simulovaná platební brána</h2>
<p>Objednávka <b>${tx.order_id}</b><br>Částka: <b>${tx.amount} ${tx.currency}</b><br>Stav: ${tx.status}</p>
${tx.status === 'CREATED' ? ['pay:Zaplatit', 'cancel:Zrušit', 'error:Simulovat chybu'].map(s => {
    const [a, l] = s.split(':');
    return `<form method="post" action="/pay/${tx.transaction_id}/${a}" style="display:inline"><button>${l}</button></form>`;
  }).join(' ') : '<p>Transakce je již uzavřena.</p>'}
<p><a href="/logs">Log webhooků</a></p></body>`);
});

app.post('/pay/:id/:action', (req, res) => {
  const tx = db.prepare('SELECT * FROM stub_transactions WHERE transaction_id = ?').get(req.params.id);
  if (!tx) return res.status(404).send('Transakce neexistuje');
  const status = req.params.action === 'pay' ? 'PAID' : 'FAILED';
  // ochrana proti dvojkliku / opakovanemu odeslani: jen z CREATED
  const changed = db.prepare(`UPDATE stub_transactions SET status = ? WHERE transaction_id = ? AND status = 'CREATED'`)
    .run(status, tx.transaction_id);
  if (changed.changes === 1) sendWebhook(tx, status).catch(console.error); // BEZ await
  res.redirect(tx.return_url); // hned, retry bezi na pozadi
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Stub brana (B1+B2) na http://localhost:${port}  |  log: /logs`));
