const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');

const env = require('./config/env');
const apiRouter = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');
const { apiLimiter } = require('./middleware/rateLimit.middleware');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Helmet with a CSP relaxed just enough for a static, script-tag frontend
// with no build step (no bundler-generated nonces/hashes to manage).
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // cdnjs is whitelisted for GSAP/ScrollTrigger, loaded via <script src>
        // on the homepage. No 'unsafe-inline' — the one inline script this
        // site used to have (footer year) now lives in js/main.js instead.
        scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(cors({ origin: env.corsOrigins, credentials: true }));
app.use(compression());
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(mongoSanitize());

app.use('/api', apiLimiter, apiRouter);

// Public customer-facing site
app.use(express.static(path.join(__dirname, '..', '..', 'public')));
// Admin dashboard, namespaced under /admin so it is never mixed into the
// public site's routes or accidentally linked from customer pages.
app.use('/admin', express.static(path.join(__dirname, '..', '..', 'admin')));

app.use('/api', notFoundHandler);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
