# gateway/ – Platební brána, role B2 (webhooky)

Samostatná služba v podsložce repozitáře (port 4000). Má vlastní `package.json`,
takže se nekříží se souborem skupiny A v kořeni.

Odesílání podepsaných webhooků (HMAC SHA-256), retry (5 s, max 3 pokusy) a živý log.

## Spuštění
```bash
cd gateway
npm install
copy .env.example .env      # Windows (Mac/Linux: cp)  -> WEBHOOK_SECRET musí být stejný jako u A
npm test                    # kontrola podpisu
npm run stub                # brána na :4000, log na http://localhost:4000/logs
```

## Test s Kolem štěstí (A)
1. V kořeni repa: `.env` s `WEBHOOK_SECRET=kubaJeBorec`, `npm start` (port 3000).
2. V `gateway/`: `npm run stub` (port 4000).
3. `http://localhost:3000` → registrace → `/shop` → Zahájit platbu → Zaplatit.
4. Log webhooků: `http://localhost:4000/logs`.

## Napojení na B1
```js
const { sendWebhook } = require('./webhook');
// tx musí mít: transaction_id, order_id, callback_url (z init requestu)
sendWebhook(tx, status).catch(console.error); // BEZ await
res.redirect(tx.return_url);
```
Zaplatit = `PAID`, Zrušit i Chyba = `FAILED`. Webhook posílat jen jednou
(jen když je transakce ve stavu CREATED – viz `dev/stub-gateway.js`).

## Soubory
`webhook.js` (hlavní část B2) · `db.js` (tabulka webhook_logs) · `server.js` (log API + /logs) ·
`public/logs.html` · `mock-receiver.js` (falešné Kolo štěstí, port 3001) · `dev/stub-gateway.js` (náhrada B1 pro test)
