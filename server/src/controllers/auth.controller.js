const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signAccessToken, signRefreshToken, verifyRefreshToken, setAuthCookies, clearAuthCookies } = require('../utils/tokens');

const MAX_FAILED_ATTEMPTS = 8;
const LOCK_MINUTES = 15;

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash +failedLoginAttempts +lockedUntil');
  if (!user) {
    throw ApiError.unauthorized('That email and password combination is incorrect.', { code: 'INVALID_CREDENTIALS' });
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw ApiError.unauthorized(
      'This account is temporarily locked after several failed sign-in attempts. Please try again shortly.',
      { code: 'ACCOUNT_LOCKED' }
    );
  }

  if (!user.isActive) {
    throw ApiError.unauthorized('This account is no longer active.', { code: 'ACCOUNT_INACTIVE' });
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
      user.failedLoginAttempts = 0;
    }
    await user.save();
    throw ApiError.unauthorized('That email and password combination is incorrect.', { code: 'INVALID_CREDENTIALS' });
  }

  user.failedLoginAttempts = 0;
  user.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  if (user.branch) await user.populate('branch', 'name slug');

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setAuthCookies(res, { accessToken, refreshToken });

  res.json({ success: true, data: { user: user.toSafeJSON(), accessToken } });
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  res.json({ success: true, data: { message: 'Signed out.' } });
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies && req.cookies.hmg_rt;
  if (!token) throw ApiError.unauthorized('Please sign in again.', { code: 'NO_REFRESH_TOKEN' });

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.', { code: 'REFRESH_INVALID' });
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('This account is no longer active.', { code: 'ACCOUNT_INACTIVE' });
  }
  if (user.branch) await user.populate('branch', 'name slug');

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setAuthCookies(res, { accessToken, refreshToken });

  res.json({ success: true, data: { user: user.toSafeJSON(), accessToken } });
});

const me = asyncHandler(async (req, res) => {
  if (req.user.branch) await req.user.populate('branch', 'name slug');
  res.json({ success: true, data: { user: req.user.toSafeJSON() } });
});

module.exports = { login, logout, refresh, me };
