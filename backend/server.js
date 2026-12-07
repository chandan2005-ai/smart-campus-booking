require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./config/db');

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = new Set(
  (process.env.FRONTEND_ORIGIN || 'http://localhost:5178,http://127.0.0.1:5178,http://192.168.56.1:5178')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return res.status(403).json({ message: 'Origin is not allowed.' });
  next();
});
app.use(cors({
  origin(origin, callback) { callback(null, !origin || allowedOrigins.has(origin)); },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Protection'],
}));
app.use(express.json({ limit: '32kb' }));

// Small in-process rate limiter for sensitive unauthenticated endpoints.
const attempts = new Map();
function rateLimit({ windowMs = 15 * 60 * 1000, max = 10 } = {}) {
  return (req, res, next) => {
    const key = `${req.path}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || now - entry.start > windowMs) entry = { start: now, count: 0 };
    entry.count += 1;
    attempts.set(key, entry);
    if (attempts.size > 5000) {
      for (const [k, value] of attempts) if (now - value.start > windowMs) attempts.delete(k);
    }
    if (entry.count > max) return res.status(429).json({ message: 'Too many attempts. Please try again later.' });
    next();
  };
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error('Health check database error:', err.message);
    res.status(500).json({ status: 'error', database: 'unavailable' });
  }
});

app.use('/api/auth/login', rateLimit({ max: 8 }));
app.use('/api/auth/register', rateLimit({ windowMs: 60 * 60 * 1000, max: 8 }));
app.use('/api/auth/forgot-password', rateLimit({ max: 4 }));
app.use('/api/auth/reset-password', rateLimit({ max: 6 }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/resources', require('./routes/resourceRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api', (req, res) => res.status(404).json({ message: 'Endpoint not found.' }));

app.use((err, req, res, next) => {
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'This record already exists.' });
  console.error('API error:', err.message);
  const status = err.status || 500;
  res.status(status).json({ message: err.status ? err.message : 'Something went wrong on the server. Check the backend log for details.' });
});

app.listen(PORT, async () => {
  console.log(`API running at http://localhost:${PORT}`);
  try {
    await pool.query('SELECT 1');
    console.log('MySQL connected');
  } catch (err) {
    console.error('MySQL connection failed:', err.message);
    console.error('Check backend/.env and confirm that MySQL is running and the schema has been applied.');
  }
});
