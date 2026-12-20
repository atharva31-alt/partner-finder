require('dotenv').config();
const env = process.env;
if (
  !/^[0-3]$/.test(env.TRUST_PROXY_HOPS || '0') ||
  !/^mongodb(\+srv)?:\/\//.test(env.MONGO_URI || '') ||
  (env.NODE_ENV === 'production' &&
    (!env.CLIENT_URL ||
      env.CLIENT_URL.split(',').some(
        (s) => !/^https:\/\//.test(s.trim()) || new URL(s.trim()).origin !== s.trim(),
      ))) ||
  (env.JWT_SECRET?.trim().length || 0) < 32
)
  throw new Error('Set JWT_SECRET and MONGO_URI before starting.');
const mongoose = require('mongoose');
const app = require('./app');
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => app.listen(process.env.PORT || 5000, () => console.log('Partner-Finder API running')))
  .catch(() => {
    console.error('Database connection failed');
    process.exit(1);
  });
