const jwt = require('jsonwebtoken');

module.exports = function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not authenticated' });
  try {
    req.userId = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }).id;
    if (typeof req.userId !== 'string' || !/^[a-f0-9]{24}$/i.test(req.userId))
      return res.status(401).json({ message: 'Invalid session.' });
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
};
