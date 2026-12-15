const AppError = require('../utils/AppError');

function requireRole(...roles) {
  return function checkProjectRole(request, _response, next) {
    if (!request.membership || !roles.includes(request.membership.role)) {
      return next(new AppError('Insufficient project role', 403));
    }

    return next();
  };
}

module.exports = requireRole;