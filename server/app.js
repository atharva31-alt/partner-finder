require('express-async-errors');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();
const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim());
app.disable('x-powered-by');
app.set('query parser', 'simple');
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(require('helmet')());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.headers.origin && !origins.includes(req.headers.origin))
    return res.status(403).json({ message: 'Origin denied.' });
  next();
});
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));

app.use('/api', require('./guard').guard);
app.use('/api/social', require('./routes/social'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/users', require('./routes/users'));
app.get('/api/health', (_, res) => res.json({ ok: true }));

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status === 413) return res.status(413).json({ message: 'Payload too large.' });
  if (
    err.status === 400 ||
    err instanceof mongoose.Error.ValidationError ||
    err instanceof mongoose.Error.CastError
  )
    return res.status(400).json({ message: 'Invalid request data.' });
  res.status(500).json({ message: 'Request failed.' });
});
module.exports = app;
