const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { uploadDir } = require('../middleware/permissionUpload');
const { requiredPermissionAuthority } = require('../utils/permissionPolicy');
const { inspectPermissionFile } = require('../utils/permissionFileValidation');

const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };

exports.getBookings = async (req, res, next) => {
  try {
    const status = ['Pending', 'Confirmed', 'Rejected', 'Cancelled'].includes(req.query.status) ? req.query.status : null;
    const role = ['Student', 'Faculty'].includes(req.query.role) ? req.query.role : null;
    const conditions = [];
    const values = [];
    if (status) { conditions.push('b.status = ?'); values.push(status); }
    if (role) { conditions.push('u.role = ?'); values.push(role); }
    const [rows] = await pool.query(
      `SELECT b.id, b.booking_date, b.start_time, b.end_time, b.purpose, b.status, b.rejection_reason, b.created_at,
              b.resource_type_at_booking, b.required_permission_authority AS expected_authority,
              r.id AS resource_id, r.name AS resource_name, r.category, r.resource_type,
              u.id AS user_id, u.name AS user_name, u.email AS user_email, u.role AS user_role,
              u.department, u.student_or_employee_id,
              d.id AS permission_document_id, d.user_id AS document_user_id,
              d.original_filename, d.storage_filename, d.file_format, d.mime_type,
              d.file_size, d.required_authority
         FROM bookings b
         JOIN resources r ON r.id = b.resource_id
         JOIN users u ON u.id = b.user_id
         LEFT JOIN booking_permission_documents d ON d.booking_id = b.id
        ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
        ORDER BY FIELD(b.status, 'Pending','Confirmed','Rejected','Cancelled'), b.created_at DESC
        LIMIT 1000`, values
    );
    // Verify pending attachments before displaying the Admin's Approve control.
    // This is an additional UI gate; approveBooking independently repeats the same checks.
    for (const row of rows) {
      if (row.status !== 'Pending') { row.permission_document_valid = null; continue; }
      const expected = requiredPermissionAuthority(row.user_role, row.resource_type_at_booking);
      if (expected !== row.expected_authority) {
        row.permission_document_valid = false;
        row.permission_document_issue = 'The booking permission-policy snapshot is inconsistent.';
        continue;
      }
      if (!expected) {
        row.permission_document_valid = row.user_role === 'Faculty' && row.resource_type_at_booking === 'AIB_DEPARTMENT' && !row.permission_document_id;
        if (!row.permission_document_valid) row.permission_document_issue = 'This booking does not match the Faculty AIB document exemption.';
        continue;
      }
      if (!row.permission_document_id || Number(row.document_user_id) !== Number(row.user_id) || row.required_authority !== expected) {
        row.permission_document_valid = false;
        row.permission_document_issue = `A matching ${expected} permission letter is missing.`;
        continue;
      }
      const filePath = path.join(uploadDir, path.basename(row.storage_filename || ''));
      if (!row.storage_filename || !fs.existsSync(filePath)) {
        row.permission_document_valid = false;
        row.permission_document_issue = 'The uploaded permission letter file is missing from secure storage.';
        continue;
      }
      try {
        const detected = await inspectPermissionFile({ path: filePath, originalname: row.original_filename });
        row.permission_document_valid = detected.format === row.file_format && detected.mime === row.mime_type && detected.size === Number(row.file_size);
        if (!row.permission_document_valid) row.permission_document_issue = 'The stored permission letter failed file integrity validation.';
      } catch {
        row.permission_document_valid = false;
        row.permission_document_issue = 'The stored permission letter is invalid or corrupted.';
      }
    }
    res.json(rows);
  } catch (err) { next(err); }
};

exports.downloadPermissionDocument = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT d.original_filename, d.storage_filename, d.mime_type
         FROM booking_permission_documents d
        WHERE d.booking_id = ? LIMIT 1`, [req.params.id]
    );
    if (!rows.length) fail(404, 'No permission letter is attached to this booking.');
    const filePath = path.join(uploadDir, path.basename(rows[0].storage_filename));
    if (!fs.existsSync(filePath)) fail(404, 'The stored permission letter is unavailable.');
    res.setHeader('Content-Type', rows[0].mime_type);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(rows[0].original_filename)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(filePath);
  } catch (err) { next(err); }
};

exports.approveBooking = async (req, res, next) => {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT b.id, b.user_id, b.resource_id, b.booking_date, b.start_time, b.end_time, b.status,
              b.resource_type_at_booking, b.required_permission_authority,
              u.role AS user_role, r.name AS resource_name, r.resource_type, r.is_available
         FROM bookings b JOIN users u ON u.id = b.user_id JOIN resources r ON r.id = b.resource_id
        WHERE b.id = ? FOR UPDATE`, [req.params.id]
    );
    if (!rows.length) fail(404, 'Booking request not found.');
    const booking = rows[0];
    if (booking.status !== 'Pending') fail(409, 'Only Pending booking requests can be approved.');
    if (Number(booking.user_id) === Number(req.auth.id)) fail(403, 'An Admin cannot approve their own booking.');

    if (!booking.is_available) fail(400, 'This resource is currently unavailable. The booking cannot be approved.');
    const expected = requiredPermissionAuthority(booking.user_role, booking.resource_type_at_booking);
    if (expected !== booking.required_permission_authority) fail(400, 'The booking permission policy snapshot is inconsistent. Approval is blocked.');
    if (expected) {
      const [docs] = await conn.query(
        `SELECT id, user_id, required_authority, storage_filename, original_filename, file_format, file_size, mime_type FROM booking_permission_documents WHERE booking_id = ? FOR UPDATE`,
        [booking.id]
      );
      if (!docs.length) fail(400, `${expected} permission letter is missing. This booking cannot be approved.`);
      if (Number(docs[0].user_id) !== Number(booking.user_id)) fail(400, 'The uploaded permission letter is not linked to the booking owner.');
      if (docs[0].required_authority !== expected) fail(400, `The attached permission letter does not satisfy the required ${expected} authority.`);
      const filePath = path.join(uploadDir, path.basename(docs[0].storage_filename));
      if (!fs.existsSync(filePath)) fail(400, 'The permission letter file is unavailable. Approval is blocked.');
      const detected = await inspectPermissionFile({ path: filePath, originalname: docs[0].original_filename });
      if (detected.format !== docs[0].file_format || detected.mime !== docs[0].mime_type || detected.size !== Number(docs[0].file_size)) {
        fail(400, 'The stored permission letter failed its integrity check. Approval is blocked.');
      }
    }

    const [conflicts] = await conn.query(
      `SELECT id FROM bookings
        WHERE resource_id = ? AND booking_date = ? AND id <> ?
          AND status IN ('Pending','Confirmed') AND start_time < ? AND end_time > ?
        LIMIT 1 FOR UPDATE`,
      [booking.resource_id, booking.booking_date, booking.id, booking.end_time, booking.start_time]
    );
    if (conflicts.length) fail(409, 'Another pending or confirmed booking conflicts with this time slot. Resolve the conflict before approval.');

    await conn.query("UPDATE bookings SET status = 'Confirmed' WHERE id = ? AND status = 'Pending'", [booking.id]);
    await conn.query(
      `INSERT INTO booking_approval_history (booking_id, admin_id, previous_status, new_status, reason)
       VALUES (?, ?, 'Pending', 'Confirmed', NULL)`, [booking.id, req.auth.id]
    );
    await conn.commit();
    res.json({ message: `Booking #${booking.id} for ${booking.resource_name} has been approved.`, status: 'Confirmed' });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally { if (conn) conn.release(); }
};

exports.rejectBooking = async (req, res, next) => {
  const reason = String((req.body || {}).reason || '').trim();
  let conn;
  try {
    if (!reason) fail(400, 'Provide a rejection reason before rejecting this booking.');
    if (reason.length > 500) fail(400, 'Rejection reason must be 500 characters or fewer.');
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id, user_id, status FROM bookings WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!rows.length) fail(404, 'Booking request not found.');
    if (rows[0].status !== 'Pending') fail(409, 'Only Pending booking requests can be rejected.');
    if (Number(rows[0].user_id) === Number(req.auth.id)) fail(403, 'An Admin cannot reject their own booking.');
    await conn.query("UPDATE bookings SET status = 'Rejected', rejection_reason = ? WHERE id = ?", [reason, req.params.id]);
    await conn.query(
      `INSERT INTO booking_approval_history (booking_id, admin_id, previous_status, new_status, reason)
       VALUES (?, ?, 'Pending', 'Rejected', ?)`, [req.params.id, req.auth.id, reason]
    );
    await conn.commit();
    res.json({ message: `Booking #${req.params.id} has been rejected.`, status: 'Rejected' });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally { if (conn) conn.release(); }
};

exports.approvalHistory = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT h.id, h.booking_id, h.previous_status, h.new_status, h.reason, h.created_at,
              a.name AS admin_name, u.name AS user_name, r.name AS resource_name
         FROM booking_approval_history h
         JOIN users a ON a.id = h.admin_id
         JOIN bookings b ON b.id = h.booking_id
         JOIN users u ON u.id = b.user_id
         JOIN resources r ON r.id = b.resource_id
        ORDER BY h.created_at DESC LIMIT 500`
    );
    res.json(rows);
  } catch (err) { next(err); }
};
