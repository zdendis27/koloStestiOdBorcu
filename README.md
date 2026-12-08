# Kolo štěstí + Simulovaná platební brána

Školní týmový projekt. Dvě samostatné služby, které spolu komunikují přes REST a podepsané webhooky.

| Služba | Složka | Port | Kdo |
|---|---|---|---|
| **Kolo štěstí** – registrace, kolo, historie, obchod s coiny | kořen repa (`src/`, `public/`) | 3000 | A1, A2 |
| **Platební brána** – transakce, platební stránka, webhooky, log | `gateway/` | 4000 | B1, B2 |

Podrobnosti: [docs/role-a2.md](docs/role-a2.md) (obchod a webhook na straně Kola), [gateway/README.md](gateway/README.md) (brána).

## Spuštění

Potřeba je Node.js 20+ (kvůli `fetch`). Obě služby mají vlastní `package.json` a běží každá ve svém terminálu.

**1. Kolo štěstí (port 3000)**
```bash
npm install
cp .env.example .env
npm start
```

**2. Platební brána (port 4000)**
```bash
cd gateway
npm install
cp .env.example .env
npm start
```

Na Windows použij místo `cp` příkaz `copy`. Při vývoji můžeš v obou složkách místo `npm start` spustit `npm run dev`, které server po každé změně kódu restartuje.

> **`WEBHOOK_SECRET` musí být v `./.env` i v `gateway/.env` stejný.** Jinak Kolo odmítne webhook s chybou 401 a coiny se nepřipíšou.

## Jak to celé funguje

1. Uživatel v Kole otevře `/shop` a klikne na **Zahájit simulovanou platbu**.
2. Kolo vytvoří objednávku `PENDING` a zavolá `POST http://localhost:4000/api/payments/init` s `{ order_id, user_id, amount, currency, credits_to_add, callback_url, return_url }`.
3. Brána vrátí `201 { transaction_id, payment_url }` a Kolo přesměruje uživatele na `payment_url`.
4. Na platební stránce uživatel klikne na **Zaplatit** (`PAID`), **Zrušit platbu** nebo **Simulovat chybu** (obojí `FAILED`).
5. Brána přesměruje uživatele zpět na `return_url` (`/shop?order=…`) a na pozadí pošle na `callback_url` webhook:
   - `POST`, hlavička `X-Webhook-Signature` = HMAC SHA-256 (hex) z raw JSON těla, klíčem je `WEBHOOK_SECRET`;
   - tělo: `{ event: "payment.completed", transaction_id, order_id, status, paid_at }`;
   - když Kolo neodpoví 200, brána to zkusí znovu po 5 s, nejvýš 3 pokusy.
6. Kolo ověří podpis a u stavu `PAID` připíše 100 coinů, každou objednávku jen jednou. Odpoví `200 { received: true }`.

Živý log webhooků je na **http://localhost:4000/logs**.

## Testovací scénář

1. Otevři http://localhost:3000 a zaregistruj se. Nový účet má 100 coinů.
2. Přejdi do **Obchod s coiny**, klikni na **Zahájit simulovanou platbu** a na stránce brány na **Zaplatit**.
3. Po návratu do obchodu má objednávka stav `PAID` a zůstatek je 200 coinů.
4. Zkus i **Zrušit platbu**: objednávka bude `FAILED` a coiny se nepřipíšou.
5. Na http://localhost:4000/logs je u každého webhooku HTTP 200 a výsledek OK.

Automatické testy:
```bash
npm test                 # Kolo: nákup, webhook, idempotence, přístupová práva
cd gateway && npm test   # brána: HMAC podpis proti referenční hodnotě
```
