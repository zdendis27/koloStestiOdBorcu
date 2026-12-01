require('dotenv').config();
const express = require('express');
const path = require('path');
require('./db');

const app = express();
app.use(express.json());
const session = require('express-session');
const { router: authRouter } = require('./auth');
const { router: spinRouter } = require('./spin');

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 }
}));

app.use('/api', authRouter);
app.use('/api', spinRouter);
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server běží na http://localhost:${PORT}`));