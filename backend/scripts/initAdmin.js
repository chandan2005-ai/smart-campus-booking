require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function main() {
  const name = String(process.env.ADMIN_NAME || 'Campus Administrator').trim();
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Set a valid ADMIN_EMAIL in backend/.env before running this script.');
  if (password.length < 10 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters and include uppercase, lowercase, and a number.');
  }
  const [rows] = await pool.query('SELECT id, role FROM users WHERE email = ? LIMIT 1', [email]);
  if (rows.length && rows[0].role !== 'Admin') {
    throw new Error('That email already belongs to a Student or Faculty account. Choose a separate administrator email.');
  }
  const hash = await bcrypt.hash(password, 12);
  if (rows.length) {
    await pool.query(
      "UPDATE users SET name = ?, password_hash = ?, role = 'Admin', account_status = 'Approved', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [name, hash, rows[0].id]
    );
    await pool.query('DELETE FROM user_sessions WHERE user_id = ?', [rows[0].id]);
    console.log(`Administrator account updated for ${email}.`);
  } else {
    await pool.query(
      "INSERT INTO users (name, email, password_hash, role, account_status) VALUES (?, ?, ?, 'Admin', 'Approved')",
      [name, email, hash]
    );
    console.log(`Administrator account created for ${email}.`);
  }
}

main().catch((err) => {
  console.error(`Admin initialization failed: ${err.message}`);
  process.exitCode = 1;
}).finally(async () => { await pool.end(); });
