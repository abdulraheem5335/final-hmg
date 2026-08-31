const { cloudinary, isConfigured } = require('../config/cloudinary');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const ALLOWED_FOLDERS = new Set(['gallery', 'services', 'branches']);

function streamUpload(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer); // writes the buffer straight into the upload stream - no temp file
  });
}

const uploadImage = asyncHandler(async (req, res) => {
  if (!isConfigured) {
    throw ApiError.internal('Image uploads are not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.', {
      code: 'CLOUDINARY_NOT_CONFIGURED',
    });
  }
  if (!req.file) {
    throw ApiError.badRequest('No image file was provided.', { code: 'NO_FILE' });
  }

  const requestedFolder = typeof req.body.folder === 'string' ? req.body.folder : '';
  const folder = ALLOWED_FOLDERS.has(requestedFolder) ? requestedFolder : 'misc';

  const result = await streamUpload(req.file.buffer, {
    folder: `hmg-by-salman/${folder}`,
    resource_type: 'image',
    // Keeps originals reasonably sized and off Cloudinary's raw storage limits
    // without visibly degrading quality for web display.
    transformation: [{ width: 2000, height: 2000, crop: 'limit', quality: 'auto:good' }],
  });

  res.status(201).json({
    success: true,
    data: { url: result.secure_url, publicId: result.public_id },
  });
});

module.exports = { uploadImage };
