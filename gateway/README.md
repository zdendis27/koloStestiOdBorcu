# gateway/ – Simulovaná platební brána (skupina B)

Samostatná služba v podsložce repozitáře (port 4000). Má vlastní `package.json`,
takže se nekříží se souborem skupiny A v kořeni.

- **B1** – transakce + platební UI: `server.js`, `store.js`
- **B2** – podepsané webhooky (HMAC SHA-256), retry (5 s, max 3 pokusy), živý log: `webhook.js`, `db.js`, `public/logs.html`

## Spuštění
```bash
cd gateway
npm install
cp .env.example .env        # Windows: copy  -> WEBHOOK_SECRET musí být stejný jako u A
npm test                    # kontrola podpisu
npm run dev                 # brána na :4000 (nodemon), npm start bez nodemonu
```

## Endpointy
- `GET /health` → `{ ok: true }`
- `POST /api/payments/init` (volá Kolo) – body `{ order_id, user_id, amount, currency, credits_to_add, callback_url, return_url }`
  → `201 { transaction_id, payment_url }`; chybějící pole / neplatné hodnoty → `400`
- `GET /pay/:transactionId` – platební stránka (Zaplatit / Zrušit / Simulovat chybu), neexistující → `404`
- `POST /pay/:transactionId/(paid|cancel|error)` – `paid` → `PAID`, `cancel`/`error` → `FAILED`;
  jen ze stavu `PENDING` (webhook se pošle jen jednou), na pozadí pošle webhook a přesměruje na `return_url`
- `GET /logs` – živý log webhooků, data z `GET /api/webhook-logs`

Transakce jsou v paměti (po restartu zmizí), log webhooků je v SQLite (`gateway.db`).

## Test s Kolem štěstí (A)
1. V kořeni repa: `.env` se stejným `WEBHOOK_SECRET`, `npm start` (port 3000).
2. V `gateway/`: `npm run dev` (port 4000).
3. `http://localhost:3000` → registrace → `/shop` → Zahájit platbu → Zaplatit.
4. Log webhooků: `http://localhost:4000/logs`.

Bez Kola: `npm run mock` (falešné Kolo na :3001, ověřuje podpis) a `callback_url`
nastavit na `http://localhost:3001/api/webhooks/payment`.

## Soubory
`server.js` (B1: API + platební UI, log API) · `store.js` (B1: transakce v paměti) ·
`webhook.js` (B2) · `db.js` (tabulka webhook_logs) · `public/logs.html` ·
`mock-receiver.js` (falešné Kolo štěstí) · `dev/stub-gateway.js` (původní náhrada B1 pro test B2, už není potřeba)
