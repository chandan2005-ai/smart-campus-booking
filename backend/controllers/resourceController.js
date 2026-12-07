const pool = require('../config/db');

// GET /api/resources  -> every resource plus today's Pending and Confirmed reservations
exports.getResources = async (req, res, next) => {
  try {
    const [resources] = await pool.query(
      'SELECT id, name, category, location, capacity, is_available, resource_type FROM resources ORDER BY category, name'
    );
    const [slots] = await pool.query(
      `SELECT resource_id, start_time, end_time
         FROM bookings
        WHERE booking_date = CURDATE() AND status IN ('Pending','Confirmed')
        ORDER BY start_time`
    );

    const byResource = {};
    slots.forEach((s) => {
      (byResource[s.resource_id] = byResource[s.resource_id] || []).push({
        start_time: s.start_time,
        end_time: s.end_time,
      });
    });

    res.json(
      resources.map((r) => ({
        ...r,
        is_available: Boolean(r.is_available),
        today_slots: byResource[r.id] || [],
      }))
    );
  } catch (err) {
    next(err);
  }
};

// GET /api/resources/:id/bookings?date=YYYY-MM-DD -> reserved Pending and Confirmed slots on that date
exports.getResourceBookings = async (req, res, next) => {
  try {
    const { date } = req.query;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
      return res.status(400).json({ message: 'Provide a date in YYYY-MM-DD format.' });
    }
    const [rows] = await pool.query(
      `SELECT start_time, end_time, purpose
         FROM bookings
        WHERE resource_id = ? AND booking_date = ? AND status IN ('Pending','Confirmed')
        ORDER BY start_time`,
      [req.params.id, date]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
};
