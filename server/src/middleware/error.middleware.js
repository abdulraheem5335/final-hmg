const env = require('../config/env');
const ApiError = require('../utils/ApiError');

function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`No route matches ${req.method} ${req.originalUrl}.`, { code: 'ROUTE_NOT_FOUND' }));
}

// Express identifies error-handling middleware by arity - keep all 4 params.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let error = err;

  // Translate common non-ApiError failures into friendly, specific messages
  // instead of ever surfacing a bare "Something went wrong."
  if (!(error instanceof ApiError)) {
    if (err.name === 'MulterError') {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'That image is too large (max 5MB).' : 'The image upload failed.';
      error = ApiError.badRequest(message, { code: `MULTER_${err.code}` });
    } else if (err.name === 'ValidationError') {
      // Mongoose validation error
      const details = Object.values(err.errors || {}).map((e) => e.message);
      error = ApiError.badRequest('Some of the information provided is invalid.', {
        code: 'VALIDATION_ERROR',
        details,
      });
    } else if (err.name === 'CastError') {
      error = ApiError.badRequest('That ID looks malformed.', { code: 'INVALID_ID' });
    } else if (err.code === 11000) {
      const field = Object.keys(err.keyValue || {})[0] || 'value';
      error = ApiError.conflict(`That ${field} is already in use.`, { code: 'DUPLICATE_KEY', details: err.keyValue });
    } else {
      error = ApiError.internal(
        "We couldn't complete that request. Please try again, or contact HMG on WhatsApp if it keeps happening.",
        { code: 'INTERNAL_ERROR' }
      );
    }
  }

  if (!error.isOperational || error.statusCode >= 500) {
    console.error('[error]', err);
  }

  const body = {
    success: false,
    error: {
      message: error.message,
      code: error.code || 'ERROR',
    },
  };
  if (error.details) body.error.details = error.details;
  if (env.nodeEnv !== 'production' && error.statusCode >= 500) {
    body.error.stack = err.stack;
  }

  res.status(error.statusCode || 500).json(body);
}

module.exports = { notFoundHandler, errorHandler };
