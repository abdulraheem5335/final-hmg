require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];

// Only hard-fail on missing secrets when actually running the server,
// not when a file is merely required by a test or lint pass.
function assertRequiredInProduction() {
  if (process.env.NODE_ENV === 'production') {
    const missing = required.filter((key) => !process.env[key]);
    if (missing.length) {
      throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
    }
  }
}

assertRequiredInProduction();

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),

  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hmg_by_salman',

  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-change-me-refresh-secret',
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',

  siteUrl: process.env.SITE_URL || 'http://localhost:5000',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5000').split(',').map((s) => s.trim()),

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  whatsappNumber: process.env.WHATSAPP_NUMBER || '',

  bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10),

  timezone: process.env.TZ_NAME || 'Asia/Karachi',
  currency: process.env.CURRENCY || 'PKR',
};
