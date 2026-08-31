const ApiError = require('../utils/ApiError');

/**
 * @param {import('zod').ZodSchema} schema
 * @param {'body'|'query'|'params'} [source='body']
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        ApiError.badRequest('Please check the highlighted fields and try again.', {
          code: 'VALIDATION_ERROR',
          details,
        })
      );
    }
    req[source] = result.data;
    next();
  };
}

module.exports = validate;
