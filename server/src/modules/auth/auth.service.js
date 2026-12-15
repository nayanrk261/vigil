const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('./user.model');
const AppError = require('../../utils/AppError');

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy', 12);

function createToken(userId) {
  if (!process.env.JWT_SECRET) {
    throw new AppError('Authentication is not configured', 500);
  }

  return jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
    algorithm: 'HS256',
  });
}

async function register({ email, password }) {
  const existingUser = await User.exists({ email });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let user;
  try {
    user = await User.create({ email, passwordHash });
  } catch (error) {
    // Handle a concurrent registration that wins the unique email index race.
    if (error.code === 11000) {
      throw new AppError('An account with this email already exists', 409);
    }
    throw error;
  }

  return {
    user: { id: user.id, email: user.email },
    token: createToken(user.id),
  };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = user
    ? await user.comparePassword(password)
    : await bcrypt.compare(password, DUMMY_PASSWORD_HASH);

  if (!passwordMatches) {
    throw new AppError('Invalid email or password', 401);
  }

  return {
    user: { id: user.id, email: user.email },
    token: createToken(user.id),
  };
}

module.exports = { register, login };