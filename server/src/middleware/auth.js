const jwt = require('jsonwebtoken');
const User = require('../modules/auth/user.model');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const requireAuth = asyncHandler(async (request, _response, next) => {
  const authorization = request.get('authorization');
  const [scheme, token] = authorization?.split(' ') || [];

  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Authentication required', 401);
  }

  if (!process.env.JWT_SECRET) {
    throw new AppError('Authentication is not configured', 500);
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch (_error) {
    throw new AppError('Invalid or expired token', 401);
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError('Invalid or expired token', 401);
  }

  request.user = user;
  next();
});

module.exports = requireAuth;