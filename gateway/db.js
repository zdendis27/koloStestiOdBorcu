// Pokud B1 uz ma sdilenou DB, nahrad tento soubor jejich pripojenim
// a nech jen CREATE TABLE webhook_logs.
const Database = require('better-sqlite3');
const db = new Database(process.env.DB_FILE || require('path').join(__dirname, 'gateway.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS webhook_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    attempt INTEGER NOT NULL,
    sent_at TEXT NOT NULL,
    payload TEXT NOT NULL,
    status_code INTEGER,
    result TEXT NOT NULL
  )
`);

module.exports = db;
