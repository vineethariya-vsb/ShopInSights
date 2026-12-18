const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { requireAuth, requireRole, wrap } = require('../middleware/auth');
const { uploadOriginal, uploadCleaned, dirs } = require('../middleware/upload');

router.use(requireAuth);

const isAdmin = (req) => req.user.role === 'admin';
const safeUnlink = (p) => fs.unlink(p, () => {});

// Base query: each file + company name + latest cleaned delivery (if any)
const SELECT_FILES = `
  SELECT
    f.id,
    f.company_id AS companyId,
    c.name AS companyName,
    f.original_name AS name,
    f.size_bytes AS sizeBytes,
    f.status,
    f.requirements,
    f.uploaded_at AS uploadedAt,
    cf.id AS cleanedId,
    cf.original_name AS cleanedName,
    cf.size_bytes AS cleanedSize,
    cf.notes AS cleanedNotes,
    cf.delivered_at AS deliveredAt
  FROM files f
  JOIN companies c ON c.id = f.company_id
  LEFT JOIN (
    SELECT file_id, MAX(id) AS latest_id
    FROM cleaned_files
    GROUP BY file_id
  ) latest_cf ON latest_cf.file_id = f.id
  LEFT JOIN cleaned_files cf ON cf.id = latest_cf.latest_id
`;

async function loadFile(req, id) {
  const [rows] = await db.query(`${SELECT_FILES} WHERE f.id = ?`, [id]);
  const file = rows[0];
  if (!file) return null;
  if (!isAdmin(req) && file.companyId !== req.user.companyId) return null; // hide others' files
  return file;
}

// GET /api/files
router.get('/', wrap(async (req, res) => {
  const where = isAdmin(req) ? '' : 'WHERE f.company_id = ?';
  const [rows] = await db.query(`${SELECT_FILES} ${where} ORDER BY f.uploaded_at DESC`, isAdmin(req) ? [] : [req.user.companyId]);
  res.json(rows);
}));

// POST /api/files  (company) – multipart: file, requirements
router.post('/', requireRole('company'), uploadOriginal.array('files', 10), wrap(async (req, res) => {
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'Please choose at least one file' });
  const text = (req.body.requirements || '').trim();
  const created = [];
  for (const f of req.files) {
    const [r] = await db.query(
      'INSERT INTO files (company_id, original_name, stored_name, size_bytes, requirements) VALUES (?,?,?,?,?)',
      [req.user.companyId, f.originalname, f.filename, f.size, text || null]
    );
    if (text) {
      await db.query(
        'INSERT INTO requirements (file_id, company_id, title, description) VALUES (?,?,?,?)',
        [r.insertId, req.user.companyId, `Cleaning request – ${f.originalname}`, text]
      );
    }
    created.push(r.insertId);
  }
  res.status(201).json({ ids: created });
}));

// GET /api/files/:id/download  – the original upload (admin or owner)
router.get('/:id/download', wrap(async (req, res) => {
  const file = await loadFile(req, Number(req.params.id));
  if (!file) return res.status(404).json({ error: 'File not found' });
  const [rows] = await db.query('SELECT stored_name FROM files WHERE id = ?', [file.id]);
  const p = path.join(dirs.original, rows[0].stored_name);
  if (!fs.existsSync(p)) return res.status(404).json({ error: 'File is missing on the server' });
  res.download(p, file.name);
}));

// POST /api/files/:id/deliver  (admin) – re-upload the cleaned file back to the company
router.post('/:id/deliver', requireRole('admin'), uploadCleaned.single('file'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await db.query('SELECT id FROM files WHERE id = ?', [id]);
  if (!rows.length) {
    if (req.file) safeUnlink(req.file.path);
    return res.status(404).json({ error: 'File not found' });
  }
  if (!req.file) return res.status(400).json({ error: 'Please attach the cleaned file' });

  await db.query(
    'INSERT INTO cleaned_files (file_id, original_name, stored_name, size_bytes, notes, delivered_by) VALUES (?,?,?,?,?,?)',
    [id, req.file.originalname, req.file.filename, req.file.size, (req.body.notes || '').trim() || null, req.user.id]
  );
  await db.query("UPDATE files SET status = 'completed' WHERE id = ? AND status <> 'reviewed'", [id]);
  await db.query("UPDATE requirements SET status = 'completed' WHERE file_id = ?", [id]);
  res.status(201).json({ message: 'Cleaned file delivered to the company' });
}));

// GET /api/files/:id/cleaned  – download the delivered cleaned file (admin or owner)
router.get('/:id/cleaned', wrap(async (req, res) => {
  const file = await loadFile(req, Number(req.params.id));
  if (!file || !file.cleanedId) return res.status(404).json({ error: 'No cleaned file delivered yet' });
  const [rows] = await db.query('SELECT stored_name, original_name FROM cleaned_files WHERE id = ?', [file.cleanedId]);
  const p = path.join(dirs.cleaned, rows[0].stored_name);
  if (!fs.existsSync(p)) return res.status(404).json({ error: 'File is missing on the server' });
  res.download(p, rows[0].original_name);
}));

// PUT /api/files/:id  (admin) – rename / change status
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const { name, status } = req.body || {};
  const allowed = ['pending', 'processing', 'completed', 'reviewed'];
  if (!name || !allowed.includes(status)) return res.status(400).json({ error: 'Valid name and status required' });
  const [r] = await db.query('UPDATE files SET original_name = ?, status = ? WHERE id = ?', [name, status, Number(req.params.id)]);
  if (!r.affectedRows) return res.status(404).json({ error: 'File not found' });
  res.json({ message: 'Updated' });
}));

// DELETE /api/files/:id  (admin) – also removes stored files from disk
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [orig] = await db.query('SELECT stored_name FROM files WHERE id = ?', [id]);
  const [cleaned] = await db.query('SELECT stored_name FROM cleaned_files WHERE file_id = ?', [id]);
  await db.query('DELETE FROM files WHERE id = ?', [id]);
  orig.forEach((o) => safeUnlink(path.join(dirs.original, o.stored_name)));
  cleaned.forEach((c) => safeUnlink(path.join(dirs.cleaned, c.stored_name)));
  res.json({ message: 'Deleted' });
}));

module.exports = router;
