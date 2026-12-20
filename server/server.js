require('dotenv').config();
if (!process.env.JWT_SECRET?.trim() || !process.env.MONGO_URI)
  throw new Error('Set JWT_SECRET and MONGO_URI before starting.');
const mongoose = require('mongoose');
const app = require('./app');
mongoose.connect(process.env.MONGO_URI)
  .then(() => app.listen(process.env.PORT || 5000, () => console.log('Partner-Finder API running')))
  .catch(() => { console.error('Database connection failed'); process.exit(1); });
