const crypto = require('crypto');
const db = require('./db');

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = Number(process.env.RETRY_DELAY_MS || 5000);

const insertLog = db.prepare(`
  INSERT INTO webhook_logs
  (transaction_id, order_id, attempt, sent_at, payload, status_code, result)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

function sign(rawBody, secret = process.env.WEBHOOK_SECRET) {
  if (!secret) throw new Error('WEBHOOK_SECRET neni nastaven (.env)');
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function buildPayload(tx, status) {
  return {
    event: 'payment.completed',
    transaction_id: tx.transaction_id,
    order_id: tx.order_id,
    status, // "PAID" | "FAILED"
    paid_at: status === 'PAID' ? new Date().toISOString() : null,
  };
}

async function attemptSend(tx, body, signature, attempt) {
  let statusCode = null;
  let result;
  try {
    const res = await fetch(tx.callback_url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
      },
      body, // presne ten string, ktery jsme podepsali
      signal: AbortSignal.timeout(5000),
    });
    statusCode = res.status;
    result = res.status === 200 ? 'OK' : `HTTP ${res.status}`;
  } catch (err) {
    result = err.cause?.code || err.name || 'ERROR';
  }
  insertLog.run(tx.transaction_id, tx.order_id, attempt,
    new Date().toISOString(), body, statusCode, result);
  return statusCode === 200;
}

// Volej BEZ await, at neblokujes redirect na return_url.
async function sendWebhook(tx, status) {
  const body = JSON.stringify(buildPayload(tx, status)); // vyrobit jednou
  const signature = sign(body);                          // podepsat presne tento string

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (await attemptSend(tx, body, signature, attempt)) return true;
    if (attempt < MAX_ATTEMPTS) {
      await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  return false;
}

module.exports = { sendWebhook, sign, buildPayload };
