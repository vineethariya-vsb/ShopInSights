const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, wrap } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const admin = req.user.role === 'admin';
  const [rows] = await db.query(
    `SELECT r.id, r.title, r.description, r.status, r.created_at AS createdAt,
            r.file_id AS fileId, f.original_name AS fileName, c.name AS companyName
     FROM requirements r
     JOIN files f ON f.id = r.file_id
     JOIN companies c ON c.id = r.company_id
     ${admin ? '' : 'WHERE r.company_id = ?'}
     ORDER BY r.created_at DESC`,
    admin ? [] : [req.user.companyId]
  );
  res.json(rows);
}));

router.put('/:id/status', requireRole('admin'), wrap(async (req, res) => {
  const { status } = req.body || {};
  if (!['pending', 'in_progress', 'completed'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const [r] = await db.query('UPDATE requirements SET status = ? WHERE id = ?', [status, Number(req.params.id)]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Not found' });
  res.json({ message: 'Updated' });
}));

module.exports = router;
