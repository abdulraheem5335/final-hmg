const multer = require('multer');
const ApiError = require('../utils/ApiError');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

// memoryStorage keeps the file only as an in-memory Buffer (req.file.buffer) -
// it is never written to the server's filesystem. The buffer is streamed
// straight to Cloudinary in the controller and then garbage-collected.
const storage = multer.memoryStorage();

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(ApiError.badRequest('Only JPEG, PNG, WEBP, or GIF images are allowed.', { code: 'INVALID_FILE_TYPE' }));
    return;
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
});

module.exports = { upload, MAX_FILE_SIZE_BYTES };
