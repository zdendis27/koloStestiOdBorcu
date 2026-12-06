require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const db = require('./db');
const { sendWebhook } = require('./webhook');

const app = express();
app.use(express.json());
app.use(express.static(require('path').join(__dirname, 'public')));

// Zivy log pro tabulku na frontendu
app.get('/api/webhook-logs', (req, res) => {
  res.json(db.prepare('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 100').all());
});

app.get('/logs', (req, res) => res.sendFile(__dirname + '/public/logs.html'));

// DEV endpoint pro testovani B2 bez B1. V ostrem projektu ho nahradi
// handler tlacitek od B1, ktery zavola sendWebhook(tx, status).
app.post('/api/dev/send-webhook', (req, res) => {
  const { transaction_id, order_id, callback_url, status } = req.body || {};
  if (!transaction_id || !order_id || !callback_url || !['PAID', 'FAILED'].includes(status)) {
    return res.status(400).json({ error: 'chybi transaction_id, order_id, callback_url nebo status (PAID|FAILED)' });
  }
  sendWebhook({ transaction_id, order_id, callback_url }, status).catch(console.error); // bez await
  res.status(202).json({ queued: true });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Brana (B2) bezi na http://localhost:${port}  |  log: /logs`));
