const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, wrap } = require('../middleware/auth');

router.get('/', requireAuth, wrap(async (req, res) => {
  const admin = req.user.role === 'admin';
  const cid = req.user.companyId;
  const scope = admin ? '' : 'WHERE company_id = ?';
  const args = admin ? [] : [cid];

  const [[files]] = await db.query(
    `SELECT COUNT(*) AS total,
            SUM(status IN ('pending','processing')) AS inProgress,
            SUM(status IN ('completed','reviewed')) AS completed
     FROM files ${scope}`, args);
  const [[rev]] = await db.query(`SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews ${scope}`, args);

  const out = {
    totalFiles: Number(files.total || 0),
    inProgress: Number(files.inProgress || 0),
    completed: Number(files.completed || 0),
    avgRating: rev.avg ? Number(Number(rev.avg).toFixed(1)) : null,
    reviewCount: Number(rev.n || 0),
  };
  if (admin) {
    const [[c]] = await db.query('SELECT COUNT(*) AS n FROM companies');
    out.totalCompanies = Number(c.n);
  }
  res.json(out);
}));

module.exports = router;
