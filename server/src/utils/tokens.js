const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtAccessExpiry,
  });
}

function signRefreshToken(user) {
  return jwt.sign({ sub: user._id.toString(), type: 'refresh' }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiry,
  });
}

function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret);
}

const cookieOptions = {
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax',
  path: '/',
};

function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie('hmg_at', accessToken, { ...cookieOptions, maxAge: 15 * 60 * 1000 });
  res.cookie('hmg_rt', refreshToken, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
}

function clearAuthCookies(res) {
  res.clearCookie('hmg_at', cookieOptions);
  res.clearCookie('hmg_rt', cookieOptions);
}

module.exports = { signAccessToken, signRefreshToken, verifyRefreshToken, setAuthCookies, clearAuthCookies };
