
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const ALLOWED = ['.csv', '.xlsx', '.xls', '.txt', '.json', '.xml', '.tsv', '.zip'];
const maxBytes = () => Number(process.env.MAX_FILE_MB || 50) * 1024 * 1024;

const dirs = {
  original: path.join(__dirname, '..', '..', 'uploads', 'original'),
  cleaned: path.join(__dirname, '..', '..', 'uploads', 'cleaned'),
};

// Automatically create upload folders
fs.mkdirSync(dirs.original, { recursive: true });
fs.mkdirSync(dirs.cleaned, { recursive: true });

function makeUploader(subdir) {
  const dest = dirs[subdir];

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, dest),
      filename: (_req, file, cb) =>
        cb(null, crypto.randomBytes(12).toString('hex') + path.extname(file.originalname).toLowerCase()),
    }),
    limits: { fileSize: maxBytes() },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED.includes(ext)) return cb(new Error(`File type ${ext || '(none)'} is not allowed`));
      cb(null, true);
    },
  });
}

module.exports = {
  uploadOriginal: makeUploader('original'),
  uploadCleaned: makeUploader('cleaned'),
  dirs,
};
