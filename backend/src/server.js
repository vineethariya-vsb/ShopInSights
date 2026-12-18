require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const multer = require('multer');

if (!process.env.JWT_SECRET) {
  console.error('✖ JWT_SECRET is missing. Copy .env.example to .env and set it.');
  process.exit(1);
}

const app = express();
const origins = (process.env.CORS_ORIGIN || '*').split(',').map((s) => s.trim());
app.use(cors({ origin: origins.includes('*') ? true : origins }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/companies', require('./routes/companies'));
app.use('/api/files', require('./routes/files'));
app.use('/api/requirements', require('./routes/requirements'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/export', require('./routes/exports'));
app.use('/api/chat', require('./routes/chat'));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// central error handler
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `File is too large (max ${process.env.MAX_FILE_MB || 50} MB)` : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That record already exists' });
  if (/is not allowed$/.test(err.message || '')) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`ShopInsights API running on http://localhost:${port}`));
