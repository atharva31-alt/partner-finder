const jwt = require('jsonwebtoken');

module.exports = async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not authenticated' });
  try {
    const session = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.userId = session.id;
    if (typeof req.userId !== 'string' || !/^[a-f0-9]{24}$/i.test(req.userId))
      return res.status(401).json({ message: 'Invalid session.' });
    const user = await require('../models/User').findById(req.userId).select('revision');
    if (!user || user.revision !== session.revision)
      return res.status(401).json({ message: 'Sign in again.' });
    const { exceeded, reject } = require('../guard');
    if (req.method !== 'GET' && (await exceeded('write:' + req.userId, 60, 60))) return reject(res);
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
};
