const Database = require('better-sqlite3');                                         
const path = require('path');                                                       
                                                                                        
const db = new Database(path.join(__dirname, '..', 'kolo.db'));                     
db.pragma('journal_mode = WAL');                                                    
db.pragma('foreign_keys = ON');                                                     
                                                                                        
db.exec(`                                                                           
CREATE TABLE IF NOT EXISTS users (                                                  
    id            INTEGER PRIMARY KEY AUTOINCREMENT,                                  
    username      TEXT NOT NULL UNIQUE,                                               
    password_hash TEXT NOT NULL,                                                      
    balance       INTEGER NOT NULL DEFAULT 100 CHECK (balance >= 0),                  
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))                             
);                                                                                  
                                                                                        
CREATE TABLE IF NOT EXISTS spins (                                                  
    id         INTEGER PRIMARY KEY AUTOINCREMENT,                                     
    user_id    INTEGER NOT NULL REFERENCES users(id),                                 
    cost       INTEGER NOT NULL,                                                      
    prize      INTEGER NOT NULL,                                                      
    label      TEXT NOT NULL,                                                         
    created_at TEXT NOT NULL DEFAULT (datetime('now'))                                
);                                                                                  
                                                                                        
CREATE TABLE IF NOT EXISTS orders (                                                 
order_id      TEXT PRIMARY KEY,                                                  
user_id       INTEGER NOT NULL REFERENCES users(id),                             
credits       INTEGER NOT NULL,                                                  
amount        INTEGER NOT NULL,                                                  
currency      TEXT NOT NULL DEFAULT 'CZK',                                       
status         TEXT NOT NULL DEFAULT 'PENDING'                                    
                    CHECK (status IN ('PENDING','PAID','FAILED')),                     
transaction_id TEXT,                                                              
created_at     TEXT NOT NULL DEFAULT (datetime('now')),                           
paid_at        TEXT                                                               
);                                                                                  
`);                                                                                 
                                                                                        
module.exports = db;