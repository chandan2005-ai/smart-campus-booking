const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const { requiredPermissionAuthority } = require('../utils/permissionPolicy');
const { uploadDir } = require('../middleware/permissionUpload');
const { inspectPermissionFile } = require('../utils/permissionFileValidation');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };
const toTime = (t) => (t.length === 5 ? `${t}:00` : t);
const short = (t) => String(t).slice(0, 5);

function todayString() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function isRealDate(value) {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}


async function removeUploadedFile(file) {
  if (file?.path) await fs.unlink(file.path).catch(() => {});
}

// Admin sees all bookings; Students and Faculty only see their own records.

exports.getBookings = async (req, res, next) => {
  try {
    const isAdmin = req.auth.role === 'Admin';
    const [rows] = await pool.query(
      `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.purpose, b.status, b.rejection_reason, b.created_at,
              r.id AS resource_id, r.name AS resource_name, r.category, r.resource_type,
              u.id AS user_id, u.name AS user_name, u.email AS user_email, u.role AS user_role,
              d.id AS permission_document_id, d.original_filename, d.file_format,
              d.required_authority AS permission_authority,
              b.required_permission_authority AS required_authority
         FROM bookings b
         JOIN resources r ON r.id = b.resource_id
         JOIN users u ON u.id = b.user_id
         LEFT JOIN booking_permission_documents d ON d.booking_id = b.id
        ${isAdmin ? '' : 'WHERE b.user_id = ?'}
        ORDER BY b.booking_date DESC, b.start_time DESC, b.id DESC`,
      isAdmin ? [] : [req.auth.id]
    );
    res.json(rows);
  } catch (err) { next(err); }
};

exports.createBooking = async (req, res, next) => {
  const { resource_id, booking_date, start_time, end_time, purpose } = req.body || {};
  let conn;
  try {
    if (!resource_id || !booking_date || !start_time || !end_time || !String(purpose || '').trim()) {
      fail(400, 'Complete the resource, date, time, and purpose fields before submitting.');
    }
    if (!Number.isInteger(Number(resource_id)) || Number(resource_id) < 1) fail(400, 'Choose a valid resource.');
    if (!DATE_RE.test(booking_date) || !isRealDate(booking_date)) fail(400, 'Enter a valid date.');
    if (!TIME_RE.test(start_time) || !TIME_RE.test(end_time)) fail(400, 'Enter valid start and end times.');
    if (booking_date < todayString()) fail(400, 'You can only book today or a future date.');

    const start = toTime(start_time);
    const end = toTime(end_time);
    if (end <= start) fail(400, 'End time must be later than start time.');
    if (String(purpose).trim().length > 255) fail(400, 'Purpose must be 255 characters or fewer.');

    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [resRows] = await conn.query(
      'SELECT id, name, is_available, resource_type FROM resources WHERE id = ? FOR UPDATE',
      [Number(resource_id)]
    );
    if (!resRows.length) fail(404, 'That resource does not exist.');
    const resource = resRows[0];
    if (!resource.is_available) fail(400, `${resource.name} is currently unavailable for booking.`);

    const [userRows] = await conn.query(
      "SELECT id, role FROM users WHERE id = ? AND account_status = 'Approved' FOR UPDATE",
      [req.auth.id]
    );
    if (!userRows.length) fail(403, 'Your account is not approved to make bookings.');
    if (!['Student', 'Faculty'].includes(userRows[0].role)) fail(403, 'Only Students and Faculty may book resources.');

    const requiredAuthority = requiredPermissionAuthority(userRows[0].role, resource.resource_type);
    let document = null;
    if (requiredAuthority) {
      if (!req.file) fail(400, `${requiredAuthority} permission letter is required for this booking.`);
      document = await inspectPermissionFile(req.file);
    } else if (req.file) {
      fail(400, 'A permission letter is not required for Faculty bookings of AIB department rooms.');
    }

    const [clash] = await conn.query(
      `SELECT start_time, end_time FROM bookings
        WHERE resource_id = ? AND booking_date = ? AND status IN ('Pending', 'Confirmed')
          AND start_time < ? AND end_time > ?
        LIMIT 1 FOR UPDATE`,
      [Number(resource_id), booking_date, end, start]
    );
    if (clash.length) {
      fail(409, `${resource.name} is already reserved from ${short(clash[0].start_time)} to ${short(clash[0].end_time)} on that date. Pick a different time.`);
    }

    const [result] = await conn.query(
      `INSERT INTO bookings
         (user_id, resource_id, booking_date, start_time, end_time, purpose, status, resource_type_at_booking, required_permission_authority)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
      [req.auth.id, Number(resource_id), booking_date, start, end, String(purpose).trim(), resource.resource_type, requiredAuthority]
    );
    if (document && req.file) {
      await conn.query(
        `INSERT INTO booking_permission_documents
           (booking_id, user_id, original_filename, storage_filename, file_format, mime_type, file_size, required_authority)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [result.insertId, req.auth.id, String(req.file.originalname || 'permission-letter').split(/[\\/]/).pop().slice(0, 255), req.file.filename,
          document.format, document.mime, document.size, requiredAuthority]
      );
    }
    await conn.commit();
    res.status(201).json({
      message: 'Booking request submitted successfully and is awaiting Admin approval.',
      booking: { id: result.insertId, resource_name: resource.name, booking_date, start_time: start, end_time: end, status: 'Pending', required_authority: requiredAuthority },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    await removeUploadedFile(req.file);
    next(err);
  } finally { if (conn) conn.release(); }
};

exports.cancelBooking = async (req, res, next) => {
  try {
    const isAdmin = req.auth.role === 'Admin';
    const [result] = await pool.query(
      `UPDATE bookings SET status = 'Cancelled'
        WHERE id = ? AND status IN ('Pending','Confirmed') ${isAdmin ? '' : 'AND user_id = ?'}`,
      isAdmin ? [req.params.id] : [req.params.id, req.auth.id]
    );
    if (result.affectedRows === 0) fail(404, 'Booking not found, already closed, or you do not own this booking.');
    res.json({ message: 'Booking cancelled.' });
  } catch (err) { next(err); }
};


exports.downloadOwnPermissionDocument = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT d.original_filename, d.storage_filename, d.mime_type, b.user_id
         FROM booking_permission_documents d
         JOIN bookings b ON b.id = d.booking_id
        WHERE d.booking_id = ? LIMIT 1`, [req.params.id]
    );
    if (!rows.length) fail(404, 'No permission letter is attached to this booking.');
    if (req.auth.role !== 'Admin' && Number(rows[0].user_id) !== Number(req.auth.id)) {
      fail(403, 'You are not authorized to access this permission letter.');
    }
    const filePath = path.join(uploadDir, path.basename(rows[0].storage_filename));
    const exists = await fs.stat(filePath).then(() => true).catch(() => false);
    if (!exists) fail(404, 'The stored permission letter is unavailable.');
    res.setHeader('Content-Type', rows[0].mime_type);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(rows[0].original_filename)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(filePath);
  } catch (err) { next(err); }
};
