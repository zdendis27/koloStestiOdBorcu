// Napodobuje Kolo stesti (skupinu A): overuje HMAC stejne jako ma dělat ona.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const crypto = require('crypto');
const app = express();
const seen = new Set(); // idempotence: order_id uz zpracovane

app.post('/api/webhooks/payment', express.raw({ type: '*/*' }), (req, res) => {
  const expected = crypto.createHmac('sha256', process.env.WEBHOOK_SECRET)
    .update(req.body).digest('hex');
  const got = String(req.headers['x-webhook-signature'] || '');
  const ok = got.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));

  if (!ok) {
    console.log('❌ spatny podpis', req.body.toString());
    return res.status(401).json({ received: false });
  }
  const data = JSON.parse(req.body.toString());
  if (seen.has(data.order_id)) console.log('↺ duplicitni webhook, kredity znovu nepricitam');
  else { seen.add(data.order_id); console.log('✅ podpis OK', data); }
  res.status(200).json({ received: true });
});

const port = process.env.MOCK_PORT || 3000;
app.listen(port, () => console.log(`Mock Kola stesti bezi na http://localhost:${port}`));
