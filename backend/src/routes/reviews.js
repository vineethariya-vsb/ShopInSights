const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, wrap } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const admin = req.user.role === 'admin';
  const [rows] = await db.query(
    `SELECT rv.id, rv.rating, rv.comment, rv.created_at AS createdAt, rv.file_id AS fileId,
            f.original_name AS fileName, c.name AS companyName
     FROM reviews rv
     JOIN files f ON f.id = rv.file_id
     JOIN companies c ON c.id = rv.company_id
     ${admin ? '' : 'WHERE rv.company_id = ?'}
     ORDER BY rv.created_at DESC`,
    admin ? [] : [req.user.companyId]
  );
  res.json(rows);
}));

// Company rates a file once its cleaned version has been delivered
router.post('/', requireRole('company'), wrap(async (req, res) => {
  const { fileId, rating, comment } = req.body || {};
  const r = Number(rating);
  if (!fileId || !(r >= 1 && r <= 5)) return res.status(400).json({ error: 'A rating from 1 to 5 is required' });

  const [files] = await db.query('SELECT id, status FROM files WHERE id = ? AND company_id = ?', [Number(fileId), req.user.companyId]);
  if (!files.length) return res.status(404).json({ error: 'File not found' });
  if (!['completed', 'reviewed'].includes(files[0].status))
    return res.status(400).json({ error: 'You can rate a file after the cleaned version is delivered' });

  await db.query(
    `INSERT INTO reviews (file_id, company_id, rating, comment) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`,
    [files[0].id, req.user.companyId, r, (comment || '').trim() || null]
  );
  await db.query("UPDATE files SET status = 'reviewed' WHERE id = ?", [files[0].id]);
  res.status(201).json({ message: 'Thanks for your review!' });
}));

module.exports = router;
