const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const uploadDir = path.join(__dirname, '..', 'private_uploads', 'permission-letters');
fs.mkdirSync(uploadDir, { recursive: true, mode: 0o700 });

const maxUploadBytes = Number(process.env.PERMISSION_UPLOAD_MAX_BYTES) || 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, _file, callback) => callback(null, `${crypto.randomUUID()}.upload`),
});

const upload = multer({
  storage,
  limits: { fileSize: maxUploadBytes, files: 1 },
});

function permissionLetterUpload(req, res, next) {
  upload.single('permissionLetter')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? `Permission letters must be ${Math.round(maxUploadBytes / (1024 * 1024))} MB or smaller.`
      : err.code === 'LIMIT_UNEXPECTED_FILE'
        ? 'Upload exactly one permission letter.'
        : 'The permission letter could not be uploaded.';
    return res.status(400).json({ message });
  });
}

module.exports = { permissionLetterUpload, uploadDir };
