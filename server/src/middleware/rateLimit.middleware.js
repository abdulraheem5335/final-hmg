const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: 'Too many login attempts. Please wait a few minutes and try again.', code: 'RATE_LIMITED' },
  },
});

const bookingCreateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      message: "You've made several booking attempts in a short time. Please wait a bit, or message us on WhatsApp directly.",
      code: 'RATE_LIMITED',
    },
  },
});

const bookingLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      message: 'Too many lookup attempts. Please wait a few minutes and try again, or message us on WhatsApp.',
      code: 'RATE_LIMITED',
    },
  },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = { authLimiter, bookingCreateLimiter, bookingLookupLimiter, apiLimiter };
