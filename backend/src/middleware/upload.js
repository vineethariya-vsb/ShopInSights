const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const ALLOWED = ['.csv', '.xlsx', '.xls', '.txt', '.json', '.xml', '.tsv', '.zip'];
const maxBytes = () => Number(process.env.MAX_FILE_MB || 50) * 1024 * 1024;

function makeUploader(subdir) {
  const dest = path.join(__dirname, '..', '..', 'uploads', subdir);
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
  dirs: {
    original: path.join(__dirname, '..', '..', 'uploads', 'original'),
    cleaned: path.join(__dirname, '..', '..', 'uploads', 'cleaned'),
  },
};
