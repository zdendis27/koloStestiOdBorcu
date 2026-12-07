require('dotenv').config();
const express = require('express');
const path = require('path');
require('./db');

const app = express();
const session = require('express-session');
const { router: authRouter } = require('./auth');
const { router: spinRouter } = require('./spin');
const { router: shopRouter } = require('./shop');

app.use(session({
    secret: process.env.SESSION_SECRET || 'development-only-session-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 }
}));

app.use('/api/webhooks/payment', express.raw({ type: 'application/json', limit: '32kb' }));
app.use(express.json({ limit: '32kb' }));
app.use('/api', authRouter);
app.use('/api', spinRouter);
app.use('/api', shopRouter);
// extensions: '/shop' -> public/shop.html (return_url z brány vede na /shop)
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

function startServer(port = process.env.PORT || 3000) {
  return app.listen(port, () => console.log(`Server běží na http://localhost:${port}`));
}

if (require.main === module) startServer();

module.exports = { app, startServer };
