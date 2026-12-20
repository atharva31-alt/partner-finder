require('dotenv').config();
require('./config').validate(process.env);
const mongoose = require('mongoose');
const app = require('./app');
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => app.listen(process.env.PORT || 5000, () => console.log('Partner-Finder API running')))
  .catch(() => {
    console.error('Database connection failed');
    process.exit(1);
  });
