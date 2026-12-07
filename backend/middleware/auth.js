const crypto = require('crypto');
const pool = require('../config/db');

const COOKIE_NAME = 'sc_session';

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const item of raw.split(';')) {
    const index = item.indexOf('=');
    if (index < 0) continue;
    if (item.slice(0, index).trim() === name) {
      try { return decodeURIComponent(item.slice(index + 1).trim()); } catch { return ''; }
    }
  }
  return '';
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieOptions(maxAgeSeconds) {
  const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

function setSessionCookie(res, token, maxAgeSeconds) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; ${cookieOptions(maxAgeSeconds)}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`);
}

async function requireAuth(req, res, next) {
  try {
    const token = readCookie(req, COOKIE_NAME);
    if (!token || token.length < 32) return res.status(401).json({ message: 'Please log in to continue.' });
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.account_status,
              s.id AS session_id, s.expires_at
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP
        LIMIT 1`,
      [tokenHash(token)]
    );
    if (!rows.length || rows[0].account_status !== 'Approved') {
      clearSessionCookie(res);
      return res.status(401).json({ message: 'Your session is invalid or your account is no longer approved. Please log in again.' });
    }
    req.auth = {
      id: rows[0].id,
      name: rows[0].name,
      email: rows[0].email,
      role: rows[0].role,
      account_status: rows[0].account_status,
      sessionId: rows[0].session_id,
    };
    req.sessionTokenHash = tokenHash(token);
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ message: 'Please log in to continue.' });
    if (!roles.includes(req.auth.role)) return res.status(403).json({ message: 'You do not have permission to access this resource.' });
    next();
  };
}

function protectMutation(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (req.headers['x-csrf-protection'] !== '1') {
    return res.status(403).json({ message: 'Request could not be verified. Refresh the page and try again.' });
  }
  next();
}

module.exports = {
  COOKIE_NAME,
  tokenHash,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireRole,
  protectMutation,
};
