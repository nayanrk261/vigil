const AppError = require('../utils/AppError');

function validate(schema) {
  return function validateRequest(request, _response, next) {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      const details = result.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      }));

      return next(new AppError('Request validation failed', 400, details));
    }

    request.body = result.data;
    return next();
  };
}

module.exports = validate;