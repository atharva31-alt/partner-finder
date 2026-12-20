require('express-async-errors');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();
const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim());
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/users', require('./routes/users'));
app.get('/api/health', (_, res) => res.json({ ok: true }));

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status === 413) return res.status(413).json({ message: 'Payload too large.' });
  if (err.status === 400 || err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError)
    return res.status(400).json({ message: 'Invalid request data.' });
  res.status(500).json({ message: 'Request failed.' });
});
module.exports = app;
