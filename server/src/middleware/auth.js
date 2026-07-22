// ============================================================
// src/middleware/auth.js
// ============================================================
// Verifies the JWT sent by the React frontend in the
// Authorization header and attaches the decoded user info to
// req.user so every downstream route handler knows who is
// making the request.
//
// Usage in a route file:
//     const authMiddleware = require('../middleware/auth');
//     router.get('/feed', authMiddleware, (req, res) => { ... });
//
// Frontend must send:
//     Authorization: Bearer <token>
// ============================================================

const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header.' });
  }

  const token = header.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // decoded looks like: { id: 'uuid', username: 'foo', iat: ..., exp: ... }
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
}

module.exports = authMiddleware;
