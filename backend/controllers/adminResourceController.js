const pool = require('../config/db');
const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };

exports.createResource = async (req, res, next) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const category = String(body.category || '').trim();
  const location = String(body.location || '').trim();
  const resourceType = body.resource_type;
  const capacity = Number(body.capacity);
  try {
    if (!name || name.length > 100) fail(400, 'Resource name is required and must be 100 characters or fewer.');
    if (!category || category.length > 100) fail(400, 'Enter a valid resource category.');
    if (!location || location.length > 150 || location.toLowerCase() === 'to be configured') fail(400, 'Enter the actual campus location for this resource.');
    if (!['AIB_DEPARTMENT', 'SHARED_CAMPUS'].includes(resourceType)) fail(400, 'Choose AIB Department Room or Shared Campus Facility classification.');
    if (!Number.isInteger(capacity) || capacity < 0 || capacity > 100000) fail(400, 'Enter a valid capacity (use 0 when not yet configured).');
    const [result] = await pool.query(
      `INSERT INTO resources (name, category, location, capacity, is_available, resource_type)
       VALUES (?, ?, ?, ?, ?, ?)`, [name, category, location, capacity, capacity > 0, resourceType]
    );
    res.status(201).json({ message: 'Campus resource added.', id: result.insertId });
  } catch (err) { next(err); }
};


exports.updateResource = async (req, res, next) => {
  const { resource_type, is_available, location, capacity, category } = req.body || {};
  try {
    if (!['AIB_DEPARTMENT', 'SHARED_CAMPUS'].includes(resource_type)) fail(400, 'Choose a valid resource classification.');
    if (typeof is_available !== 'boolean') fail(400, 'Availability must be true or false.');
    const normalizedLocation = String(location || '').trim();
    const normalizedCategory = String(category || '').trim();
    const cap = Number(capacity);
    if (!normalizedLocation || normalizedLocation.length > 150) fail(400, 'Enter a valid location.');
    if (!normalizedCategory || normalizedCategory.length > 100) fail(400, 'Enter a valid category.');
    if (!Number.isInteger(cap) || cap < 0 || cap > 100000) fail(400, 'Enter a valid capacity.');
    if (is_available && (cap < 1 || normalizedLocation.toLowerCase() === 'to be configured')) {
      fail(400, 'Enter the actual campus location and a capacity greater than zero before making this resource available.');
    }
    const [existing] = await pool.query('SELECT id FROM resources WHERE id = ? LIMIT 1', [req.params.id]);
    if (!existing.length) fail(404, 'Resource not found.');
    await pool.query(
      `UPDATE resources SET resource_type = ?, is_available = ?, location = ?, capacity = ?, category = ? WHERE id = ?`,
      [resource_type, is_available, normalizedLocation, cap, normalizedCategory, req.params.id]
    );
    res.json({ message: 'Resource settings updated.' });
  } catch (err) { next(err); }
};
