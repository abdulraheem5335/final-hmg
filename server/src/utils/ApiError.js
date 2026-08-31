class ApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message - safe to show to the end user
   * @param {object} [options]
   * @param {string} [options.code] - machine-readable error code for the frontend
   * @param {any} [options.details] - extra structured info (e.g. validation issues)
   */
  constructor(statusCode, message, options = {}) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = options.code || 'ERROR';
    this.details = options.details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, options) {
    return new ApiError(400, message, options);
  }
  static unauthorized(message = 'You need to sign in to do that.', options) {
    return new ApiError(401, message, options);
  }
  static forbidden(message = "You don't have permission to do that.", options) {
    return new ApiError(403, message, options);
  }
  static notFound(message = 'We could not find what you were looking for.', options) {
    return new ApiError(404, message, options);
  }
  static conflict(message, options) {
    return new ApiError(409, message, options);
  }
  static tooMany(message = 'Too many requests. Please slow down and try again shortly.', options) {
    return new ApiError(429, message, options);
  }
  static internal(message = 'Something went wrong on our end.', options) {
    return new ApiError(500, message, options);
  }
}

module.exports = ApiError;
