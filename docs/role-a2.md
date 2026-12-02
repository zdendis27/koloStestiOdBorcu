# Role A2 – obchod a simulovaná platba

Role A2 vytváří objednávku na serveru, komunikuje se simulovanou bránou a zpracovává její podepsaný webhook. Cena je vždy 50 CZK a objednávka vždy přidává 100 coinů; hodnoty z prohlížeče se nepoužívají.

## Spuštění

```text
npm install
copy .env.example .env
npm start
```

Aplikace běží na portu 3000, obchod je na `/shop`. Brána skupiny B běží na portu 4000.

## Konfigurace

`APP_URL`, `PAYMENT_GATEWAY_URL`, `SESSION_SECRET` a `WEBHOOK_SECRET` jsou v `.env`. Tajný klíč nesmí být ve frontendu ani v Gitu. Výchozí databáze je `kolo.db`; testy používají samostatnou databázi přes `DB_FILE`.

## Endpointy

- `POST /api/shop/purchase` – vyžaduje session, vytvoří `PENDING` objednávku a odešle bráně přesný payload. Vrací `201` s `order_id`, `payment_url` a stavem.
- `GET /api/shop/orders` – vrací pouze objednávky přihlášeného uživatele.
- `GET /api/shop/orders/:orderId` – vrací jednu vlastní objednávku.
- `POST /api/webhooks/payment` – veřejný endpoint pro bránu; vyžaduje hexadecimální HMAC-SHA256 v `X-Webhook-Signature`.

Payload inicializace obsahuje `order_id`, `user_id`, `amount: 50`, `currency: "CZK"`, `credits_to_add: 100`, `callback_url` a `return_url`. Brána odpovídá `201` s `transaction_id` a `payment_url`.

Webhook musí obsahovat `event: "payment.completed"`, `transaction_id`, `order_id`, `status` (`PAID` nebo `FAILED`) a případně `paid_at`. Podpis se počítá z původních raw bajtů JSON pomocí `HMAC-SHA256(WEBHOOK_SECRET, raw_body)` a porovnává se přes `crypto.timingSafeEqual`.

## Idempotence a chyby

Webhook mění stav objednávky a připisuje coiny v jedné SQLite transakci. Aktualizace je podmíněná stavem `PENDING`, takže opakovaný nebo současně doručený webhook nemůže připsat coiny podruhé. `PAID` a `FAILED` jsou konečné stavy. Chybějící nebo neplatný podpis vrací `401`; neplatný JSON `400`; neznámá objednávka `404`; nesouhlasící transakce `400`. Nedostupná nebo chybná brána při nákupu vrací `502` a objednávka zůstává `PENDING`.

## Testování bez brány

Spusť `npm test`. Test používá dočasnou databázi a lokální mock inicializace brány. Ověřuje vytvoření `PENDING`, správný webhook `PAID`, přesně 100 coinů, opakovaný webhook, chybějící podpis a neplatný JSON.

## Dohody se skupinou B

Je nutné potvrdit sdílený `WEBHOOK_SECRET`, hexadecimální formát podpisu bez prefixu, přesné raw JSON podepisování, konečnost stavů `PAID`/`FAILED`, timeout inicializace 5 sekund a to, že brána používá uvedené názvy polí a callback URL.
