const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const pool = require('../config/db');
const { tokenHash, setSessionCookie, clearSessionCookie } = require('../middleware/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 10 && password.length <= 72
    && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    account_status: user.account_status,
    student_or_employee_id: user.student_or_employee_id || null,
    department: user.department || null,
    year_of_study: user.year_of_study || null,
    designation: user.designation || null,
  };
}

exports.register = async (req, res, next) => {
  try {
    const {
      role, name, student_or_employee_id, email, department,
      year_of_study, designation, password, confirm_password,
    } = req.body || {};
    if (!['Student', 'Faculty'].includes(role)) fail(400, 'Choose Student or Faculty. Admin registration is not available.');
    if (!String(name || '').trim() || !String(student_or_employee_id || '').trim()
      || !String(email || '').trim() || !String(department || '').trim() || !password || !confirm_password) {
      fail(400, 'Please complete all required fields.');
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedId = String(student_or_employee_id).trim().toUpperCase();
    if (!EMAIL_RE.test(normalizedEmail)) fail(400, 'Enter a valid college email address.');
    if (String(name).trim().length > 100 || normalizedEmail.length > 150 || normalizedId.length > 60) fail(400, 'One or more fields are too long.');
    if (String(department).trim().length > 100) fail(400, 'Department must be 100 characters or fewer.');
    if (String(designation || '').trim().length > 100) fail(400, 'Designation must be 100 characters or fewer.');
    if (role === 'Student' && !String(year_of_study || '').trim()) fail(400, 'Select your year of study.');
    if (role === 'Faculty' && !String(designation || '').trim()) fail(400, 'Enter your designation.');
    if (!validatePassword(password)) fail(400, 'Password must be at least 10 characters and include uppercase, lowercase, and a number.');
    if (password !== confirm_password) fail(400, 'Passwords do not match.');

    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users
        (name, email, password_hash, role, account_status, student_or_employee_id,
         department, year_of_study, designation)
       VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?, ?)`,
      [String(name).trim(), normalizedEmail, passwordHash, role, normalizedId,
        String(department).trim(), role === 'Student' ? String(year_of_study).trim() : null,
        role === 'Faculty' ? String(designation).trim() : null]
    );
    res.status(201).json({ message: 'Registration submitted successfully. Your account is pending Admin approval.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That email address or Student/Employee ID is already registered.' });
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { identifier, password, role, remember_me } = req.body || {};
    if (!String(identifier || '').trim() || !password || String(password).length > 72 || !['Admin', 'Student', 'Faculty'].includes(role)) {
      fail(400, 'Enter your email/ID, password, and select a role.');
    }
    const normalized = String(identifier).trim().toLowerCase();
    const [rows] = await pool.query(
      `SELECT id, name, email, password_hash, role, account_status,
              student_or_employee_id, department, year_of_study, designation
         FROM users
        WHERE LOWER(email) = ? OR UPPER(student_or_employee_id) = UPPER(?)
        LIMIT 1`,
      [normalized, String(identifier).trim()]
    );
    const user = rows[0];
    const hash = user && user.password_hash ? user.password_hash : '$2a$12$C6UzMDM.H6dfI/f/IKcEe.1o2xR3u3f1UjH2wz9vP7VYfP0vPpXrK';
    const passwordMatches = await bcrypt.compare(String(password), hash).catch(() => false);
    if (!user || !user.password_hash || !passwordMatches || user.role !== role) {
      fail(401, 'Invalid credentials or selected role.');
    }
    if (user.account_status !== 'Approved') {
      if (user.account_status === 'Pending') fail(403, 'Your account is awaiting Admin approval.');
      if (user.account_status === 'Rejected') fail(403, 'Your account registration was rejected. Contact the campus administrator.');
      fail(403, 'Your account is suspended. Contact the campus administrator.');
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const ttlSeconds = remember_me ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await pool.query(
      'INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [user.id, tokenHash(rawToken), expiresAt]
    );
    setSessionCookie(res, rawToken, ttlSeconds);
    res.json({ message: 'Login successful.', user: publicUser(user) });
  } catch (err) {
    next(err);
  }
};

exports.me = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, email, role, account_status, student_or_employee_id,
              department, year_of_study, designation, created_at
         FROM users WHERE id = ? LIMIT 1`, [req.auth.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Profile not found.' });
    res.json({ user: rows[0] });
  } catch (err) { next(err); }
};

exports.logout = async (req, res, next) => {
  try {
    if (req.sessionTokenHash) await pool.query('DELETE FROM user_sessions WHERE token_hash = ?', [req.sessionTokenHash]);
    clearSessionCookie(res);
    res.json({ message: 'You have been logged out.' });
  } catch (err) { next(err); }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const email = String((req.body || {}).email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) fail(400, 'Enter a valid email address.');
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
      return res.status(503).json({ message: 'Password recovery email is not configured. Please contact the campus administrator.' });
    }
    const [rows] = await pool.query(
      'SELECT id, name, email FROM users WHERE email = ? AND account_status = \'Approved\' LIMIT 1',
      [email]
    );
    if (rows.length) {
      const token = crypto.randomBytes(32).toString('hex');
      const expires = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [rows[0].id]);
      await pool.query('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [rows[0].id, tokenHash(token), expires]);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      });
      const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      const resetUrl = `${baseUrl.replace(/\/$/, '')}/?reset=${encodeURIComponent(token)}`;
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: rows[0].email,
        subject: 'Smart Campus account password reset',
        text: `Hello ${rows[0].name},\n\nUse this one-time link to reset your password within 30 minutes:\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
      });
    }
    res.json({ message: 'If an approved account exists for that email, a password reset link has been sent.' });
  } catch (err) { next(err); }
};

exports.resetPassword = async (req, res, next) => {
  const { token, password, confirm_password } = req.body || {};
  let conn;
  try {
    if (!token || typeof token !== 'string' || token.length !== 64) fail(400, 'The reset link is invalid or expired.');
    if (!validatePassword(password)) fail(400, 'Password must be at least 10 characters and include uppercase, lowercase, and a number.');
    if (password !== confirm_password) fail(400, 'Passwords do not match.');

    const passwordHash = await bcrypt.hash(password, 12);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT t.id, t.user_id FROM password_reset_tokens t
         JOIN users u ON u.id = t.user_id AND u.account_status = 'Approved'
        WHERE t.token_hash = ? AND t.expires_at > CURRENT_TIMESTAMP LIMIT 1 FOR UPDATE`,
      [tokenHash(token)]
    );
    if (!rows.length) fail(400, 'The reset link is invalid or expired.');
    const [updated] = await conn.query(
      "UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND account_status = 'Approved'",
      [passwordHash, rows[0].user_id]
    );
    if (!updated.affectedRows) fail(400, 'The reset link is invalid or expired.');
    await conn.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [rows[0].user_id]);
    await conn.query('DELETE FROM user_sessions WHERE user_id = ?', [rows[0].user_id]);
    await conn.commit();
    clearSessionCookie(res);
    res.json({ message: 'Password reset successfully. Please log in with your new password.' });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally { if (conn) conn.release(); }
};
