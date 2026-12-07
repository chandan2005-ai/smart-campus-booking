const pool = require('../config/db');
const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };

exports.dashboard = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT
        COALESCE(SUM(role = 'Student'), 0) AS total_students,
        COALESCE(SUM(role = 'Faculty'), 0) AS total_faculty,
        COALESCE(SUM(account_status = 'Pending' AND role IN ('Student','Faculty')), 0) AS pending_approvals,
        COALESCE(SUM(account_status = 'Approved'), 0) AS approved_accounts,
        COALESCE(SUM(account_status = 'Rejected'), 0) AS rejected_accounts,
        COALESCE(SUM(account_status = 'Suspended'), 0) AS suspended_accounts
       FROM users WHERE role IN ('Student','Faculty')`
    );
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.getUsers = async (req, res, next) => {
  try {
    const { role, status, search } = req.query;
    const conditions = ["role IN ('Student','Faculty')"];
    const values = [];
    if (['Student', 'Faculty'].includes(role)) { conditions.push('role = ?'); values.push(role); }
    if (['Pending', 'Approved', 'Rejected', 'Suspended'].includes(status)) { conditions.push('account_status = ?'); values.push(status); }
    if (search && String(search).trim()) {
      conditions.push('(name LIKE ? OR email LIKE ? OR student_or_employee_id LIKE ?)');
      const q = `%${String(search).trim().slice(0, 100)}%`;
      values.push(q, q, q);
    }
    const [rows] = await pool.query(
      `SELECT id, name, email, role, account_status, student_or_employee_id,
              department, year_of_study, designation, rejection_reason, created_at, updated_at
         FROM users WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 500`,
      values
    );
    res.json(rows);
  } catch (err) { next(err); }
};

exports.getUser = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, email, role, account_status, student_or_employee_id,
              department, year_of_study, designation, rejection_reason, created_at, updated_at
         FROM users WHERE id = ? AND role IN ('Student','Faculty') LIMIT 1`,
      [req.params.id]
    );
    if (!rows.length) fail(404, 'Account not found.');
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.updateStatus = async (req, res, next) => {
  const { status, reason } = req.body || {};
  const allowed = ['Pending', 'Approved', 'Rejected', 'Suspended'];
  let conn;
  try {
    if (!allowed.includes(status)) fail(400, 'Choose a valid account status.');
    if (status === 'Rejected' && String(reason || '').trim().length > 500) fail(400, 'Rejection reason must be 500 characters or fewer.');
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [users] = await conn.query(
      "SELECT id, role, account_status FROM users WHERE id = ? AND role IN ('Student','Faculty') FOR UPDATE",
      [req.params.id]
    );
    if (!users.length) fail(404, 'Student or Faculty account not found.');
    const previous = users[0].account_status;
    if (previous === status) {
      await conn.commit();
      return res.json({ message: `Account is already ${status}.`, status });
    }
    await conn.query(
      `UPDATE users SET account_status = ?, rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [status, status === 'Rejected' ? String(reason || '').trim() || null : null, req.params.id]
    );
    await conn.query(
      `INSERT INTO account_approval_history (account_id, admin_id, previous_status, new_status, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [req.params.id, req.auth.id, previous, status, status === 'Rejected' ? String(reason || '').trim() || null : null]
    );
    // Revoke all existing sessions on any status transition. A fresh login is required after approval.
    await conn.query('DELETE FROM user_sessions WHERE user_id = ?', [req.params.id]);
    await conn.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [req.params.id]);
    await conn.commit();
    res.json({ message: `Account status updated to ${status}.`, status });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally { if (conn) conn.release(); }
};

exports.approvalHistory = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT h.id, h.account_id, u.name AS account_name, u.email AS account_email,
              u.role AS account_role, h.admin_id, a.name AS admin_name,
              h.previous_status, h.new_status, h.reason, h.created_at
         FROM account_approval_history h
         JOIN users u ON u.id = h.account_id
         JOIN users a ON a.id = h.admin_id
        ORDER BY h.created_at DESC LIMIT 300`
    );
    res.json(rows);
  } catch (err) { next(err); }
};
