// Kontrola podepisovani proti referencni hodnote z dokumentace.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { sign } = require('./webhook');
const payload = '{"event":"payment.completed","transaction_id":"tx_998877","order_id":"ord_1054","status":"PAID","paid_at":"2026-11-24T15:10:00Z"}';
const expected = 'e5439d3fc462852255e12f1a0ccdd472082b6775043abfbfa57ab2b314ee74a8';
const got = sign(payload, 'kubaJeBorec');
console.log(got === expected ? '✅ podpis sedi' : `❌ nesedi: ${got}`);
process.exit(got === expected ? 0 : 1);
