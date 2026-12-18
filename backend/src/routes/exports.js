// Data exports for both portals: /api/export/:dataset?format=csv|xlsx
//   admin   → files, companies, requirements, reviews (everything)
//   company → files, requirements, reviews (own data only)
const router = require('express').Router();
const ExcelJS = require('exceljs');
const db = require('../config/db');
const { requireAuth, wrap } = require('../middleware/auth');

router.use(requireAuth);

const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 19).replace('T', ' ') : '');
const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

const DATASETS = {
  files: {
    adminOnly: false,
    columns: [
      ['File ID', 'id'], ['File Name', 'name'], ['Company', 'company'], ['Size', 'size'], ['Status', 'status'],
      ['Uploaded', 'uploaded'], ['Requirements', 'requirements'], ['Cleaned File', 'cleaned'], ['Delivered', 'delivered'],
    ],
    async rows(user) {
      const admin = user.role === 'admin';
      const [r] = await db.query(
        `SELECT f.id, f.original_name, c.name AS company, f.size_bytes, f.status, f.uploaded_at, f.requirements,
                cf.original_name AS cleaned, cf.delivered_at
         FROM files f JOIN companies c ON c.id = f.company_id
         LEFT JOIN cleaned_files cf ON cf.id = (SELECT MAX(id) FROM cleaned_files WHERE file_id = f.id)
         ${admin ? '' : 'WHERE f.company_id = ?'} ORDER BY f.uploaded_at DESC`,
        admin ? [] : [user.companyId]);
      return r.map((x) => ({
        id: x.id, name: x.original_name, company: x.company, size: fmtSize(x.size_bytes), status: x.status,
        uploaded: fmtDate(x.uploaded_at), requirements: x.requirements || '', cleaned: x.cleaned || '', delivered: fmtDate(x.delivered_at),
      }));
    },
  },
  companies: {
    adminOnly: true,
    columns: [['ID', 'id'], ['Company', 'name'], ['Email', 'email'], ['Contact', 'contact'], ['Status', 'status'], ['Files', 'files'], ['Joined', 'joined']],
    async rows() {
      const [r] = await db.query(
        `SELECT c.*, COUNT(f.id) AS files FROM companies c LEFT JOIN files f ON f.company_id = c.id GROUP BY c.id ORDER BY c.created_at DESC`);
      return r.map((x) => ({ id: x.id, name: x.name, email: x.email, contact: x.contact, status: x.status, files: x.files, joined: fmtDate(x.created_at) }));
    },
  },
  requirements: {
    adminOnly: false,
    columns: [['ID', 'id'], ['Title', 'title'], ['Description', 'description'], ['File', 'file'], ['Company', 'company'], ['Status', 'status'], ['Created', 'created']],
    async rows(user) {
      const admin = user.role === 'admin';
      const [r] = await db.query(
        `SELECT r.*, f.original_name AS file, c.name AS company FROM requirements r
         JOIN files f ON f.id = r.file_id JOIN companies c ON c.id = r.company_id
         ${admin ? '' : 'WHERE r.company_id = ?'} ORDER BY r.created_at DESC`,
        admin ? [] : [user.companyId]);
      return r.map((x) => ({ id: x.id, title: x.title, description: x.description, file: x.file, company: x.company, status: x.status, created: fmtDate(x.created_at) }));
    },
  },
  reviews: {
    adminOnly: false,
    columns: [['ID', 'id'], ['Company', 'company'], ['File', 'file'], ['Rating', 'rating'], ['Comment', 'comment'], ['Date', 'date']],
    async rows(user) {
      const admin = user.role === 'admin';
      const [r] = await db.query(
        `SELECT rv.*, f.original_name AS file, c.name AS company FROM reviews rv
         JOIN files f ON f.id = rv.file_id JOIN companies c ON c.id = rv.company_id
         ${admin ? '' : 'WHERE rv.company_id = ?'} ORDER BY rv.created_at DESC`,
        admin ? [] : [user.companyId]);
      return r.map((x) => ({ id: x.id, company: x.company, file: x.file, rating: x.rating, comment: x.comment || '', date: fmtDate(x.created_at) }));
    },
  },
};

// CSV cell escaping, plus protection against spreadsheet formula injection (=, +, -, @)
function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get('/:dataset', wrap(async (req, res) => {
  const ds = DATASETS[req.params.dataset];
  if (!ds || (ds.adminOnly && req.user.role !== 'admin')) return res.status(404).json({ error: 'Unknown dataset' });
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const rows = await ds.rows(req.user);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `shopinsights-${req.params.dataset}-${stamp}.${format}`;

  if (format === 'csv') {
    const lines = [ds.columns.map(([h]) => csvCell(h)).join(',')];
    rows.forEach((r) => lines.push(ds.columns.map(([, k]) => csvCell(r[k])).join(',')));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send('﻿' + lines.join('\r\n')); // BOM so Excel reads UTF-8 correctly
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ShopInsights';
  const ws = wb.addWorksheet(req.params.dataset);
  ws.columns = ds.columns.map(([header, key]) => ({ header, key, width: Math.max(14, header.length + 6) }));
  // Excel cells: store as plain text values (exceljs never evaluates strings as formulas)
  rows.forEach((r) => ws.addRow(r));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: { row: 1, column: ds.columns.length } };

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}));

module.exports = router;
