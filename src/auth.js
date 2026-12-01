const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');

const router = express.Router();

// Middleware: pusti dal jen prihlasene
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Nepřihlášen' });
  }
  next();
}

// Registrace
router.post('/register', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Chybí username nebo password' });
  }
  if (username.trim().length < 3 || password.length < 6) {
    return res.status(400).json({ error: 'Jméno min. 3 znaky, heslo min. 6 znaků' });
  }

  const name = username.trim();
  const exists = db.prepare('SELECT 1 FROM users WHERE username = ?').get(name);
  if (exists) {
    return res.status(409).json({ error: 'Uživatel už existuje' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
    .run(name, hash);

  req.session.userId = Number(info.lastInsertRowid);
  res.status(201).json({ id: req.session.userId, username: name, balance: 100 });
});

// Prihlaseni
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(String(username || '').trim());

  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Špatné jméno nebo heslo' });
  }

  req.session.userId = user.id;
  res.json({ id: user.id, username: user.username, balance: user.balance });
});

// Odhlaseni
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// Kdo jsem + zustatek
router.get('/me', requireAuth, (req, res) => {
  const user = db
    .prepare('SELECT id, username, balance FROM users WHERE id = ?')
    .get(req.session.userId);
  res.json(user);
});

module.exports = { router, requireAuth };
