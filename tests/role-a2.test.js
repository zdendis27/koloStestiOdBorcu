const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');

const dbFile = path.join(os.tmpdir(), `kolo-a2-${process.pid}.db`);
process.env.DB_FILE = dbFile;
process.env.WEBHOOK_SECRET = 'test-secret';
process.env.PAYMENT_GATEWAY_URL = 'http://127.0.0.1:4123';
process.env.APP_URL = 'http://localhost:3000';
const db = require('../src/db');
const { app } = require('../src/server');

const gateway = http.createServer((req, res) => {
  if (req.url === '/api/payments/init') {
    let body = ''; req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const request = JSON.parse(body);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ transaction_id: `tx-${request.order_id}`, payment_url: 'http://127.0.0.1:4123/pay' }));
    });
  } else { res.writeHead(404); res.end(); }
});
const appServer = app.listen(0);
gateway.listen(4123);
const baseUrl = () => `http://127.0.0.1:${appServer.address().port}`;
let cookie;

async function request(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(baseUrl() + pathname, { ...options, headers, redirect: 'manual' });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  return response;
}
async function json(response) { return response.json(); }
function signed(body) { return crypto.createHmac('sha256', 'test-secret').update(body).digest('hex'); }

test('A2 purchase, signed webhook, idempotence and access control', async () => {
  let response = await request('/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `a2user${process.pid}`, password: 'password' }) });
  assert.equal(response.status, 201);
  response = await request('/api/shop/purchase', { method: 'POST' });
  assert.equal(response.status, 201);
  const purchase = await json(response);
  const order = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(purchase.order_id);
  assert.equal(order.status, 'PENDING');
  const event = JSON.stringify({ event: 'payment.completed', transaction_id: order.transaction_id, order_id: order.order_id, status: 'PAID', paid_at: '2026-11-24T15:10:00Z' });
  const headers = { 'content-type': 'application/json', 'x-webhook-signature': signed(event) };
  response = await request('/api/webhooks/payment', { method: 'POST', headers, body: event });
  assert.equal(response.status, 200);
  assert.equal(db.prepare('SELECT balance FROM users WHERE id = ?').get(order.user_id).balance, 200);
  response = await request('/api/webhooks/payment', { method: 'POST', headers, body: event });
  assert.equal(response.status, 200);
  assert.equal(db.prepare('SELECT balance FROM users WHERE id = ?').get(order.user_id).balance, 200);
});

test('invalid signatures and malformed payloads are rejected', async () => {
  const body = '{}';
  let response = await request('/api/webhooks/payment', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  assert.equal(response.status, 401);
  response = await request('/api/webhooks/payment', { method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-signature': signed('{') }, body: '{' });
  assert.equal(response.status, 400);
});

after(() => {
  appServer.close(); gateway.close(); db.close();
  for (const suffix of ['', '-shm', '-wal']) { try { fs.unlinkSync(dbFile + suffix); } catch {} }
});
