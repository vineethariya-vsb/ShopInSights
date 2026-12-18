const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAuth, requireRole, wrap } = require('../middleware/auth');

router.use(requireAuth, requireRole('admin'));

router.get('/', wrap(async (_req, res) => {
  const [rows] = await db.query(`
    SELECT c.*, COUNT(f.id) AS files
    FROM companies c LEFT JOIN files f ON f.company_id = c.id
    GROUP BY c.id ORDER BY c.created_at DESC`);
  res.json(rows);
}));

// Creates the company AND its login (admin gives the company a starting password)
router.post('/', wrap(async (req, res) => {
  const { name, email, contact, password } = req.body || {};
  if (!name || !email || !contact || !password || password.length < 8)
    return res.status(400).json({ error: 'Name, email, contact and a password (8+ chars) are required' });
  const mail = email.toLowerCase().trim();
  const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [mail]);
  if (dup.length) return res.status(409).json({ error: 'Email already in use' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [c] = await conn.query('INSERT INTO companies (name, email, contact) VALUES (?,?,?)', [name, mail, contact]);
    await conn.query(
      "INSERT INTO users (name, email, password_hash, role, company_id) VALUES (?,?,?, 'company', ?)",
      [contact, mail, await bcrypt.hash(password, 10), c.insertId]
    );
    await conn.commit();
    res.status(201).json({ id: c.insertId });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));

router.put('/:id', wrap(async (req, res) => {
  const { name, email, contact, status, password } = req.body || {};
  const id = Number(req.params.id);
  const mail = email.toLowerCase().trim();
  const [r] = await db.query(
    'UPDATE companies SET name=?, email=?, contact=?, status=? WHERE id=?',
    [name, mail, contact, status === 'inactive' ? 'inactive' : 'active', id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'Company not found' });
  await db.query('UPDATE users SET email=?, name=? WHERE company_id=?', [mail, contact, id]);
  if (password) {
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    await db.query('UPDATE users SET password_hash=? WHERE company_id=?', [await bcrypt.hash(password, 10), id]);
  }
  res.json({ message: 'Updated' });
}));

router.delete('/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM companies WHERE id = ?', [Number(req.params.id)]); // cascades to users/files/etc.
  res.json({ message: 'Deleted' });
}));

module.exports = router;
