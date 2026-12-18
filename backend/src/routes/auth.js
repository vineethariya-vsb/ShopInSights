const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { sign, requireAuth, wrap } = require('../middleware/auth');

// POST /api/auth/login  { email, password, role: 'admin' | 'company' }
router.post('/login', wrap(async (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
  const user = rows[0];
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok || (role && user.role !== role)) return res.status(401).json({ error: 'Invalid credentials' });

  if (user.role === 'company') {
    const [c] = await db.query('SELECT status FROM companies WHERE id = ?', [user.company_id]);
    if (!c[0] || c[0].status !== 'active') return res.status(403).json({ error: 'This company account is inactive' });
  }
  res.json({
    token: sign(user),
    user: { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.company_id },
  });
}));

// POST /api/auth/register  – company self sign-up
router.post('/register', wrap(async (req, res) => {
  const { companyName, contact, email, password } = req.body || {};
  if (!companyName || !contact || !email || !password)
    return res.status(400).json({ error: 'All fields are required' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const mail = String(email).toLowerCase().trim();
  const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [mail]);
  if (dup.length) return res.status(409).json({ error: 'An account with this email already exists' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [c] = await conn.query('INSERT INTO companies (name, email, contact) VALUES (?,?,?)', [companyName, mail, contact]);
    const hash = await bcrypt.hash(password, 10);
    await conn.query(
      "INSERT INTO users (name, email, password_hash, role, company_id) VALUES (?,?,?, 'company', ?)",
      [contact, mail, hash, c.insertId]
    );
    await conn.commit();
    res.status(201).json({ message: 'Account created. You can sign in now.' });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

// POST /api/auth/change-password
router.post('/change-password', requireAuth, wrap(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 8)
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const [rows] = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash)))
    return res.status(401).json({ error: 'Current password is incorrect' });
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), req.user.id]);
  res.json({ message: 'Password updated' });
}));

module.exports = router;
