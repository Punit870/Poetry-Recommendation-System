// ============================================================
// src/app.js
// ============================================================
// Entry point. Wires together middleware, routes, and the
// nightly export scheduler, then starts listening.
//
// Start locally with:  npm run dev   (auto-restarts on changes)
// Start in production: npm start     (used by Render)
// ============================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const sessionRoutes = require('./routes/sessions');
const feedRoutes = require('./routes/feed');
const interactionRoutes = require('./routes/interactions');
const poemRoutes = require('./routes/poems');
const profileRoutes = require('./routes/profile');
const healthRoutes = require('./routes/health');

const { startScheduler } = require('./services/scheduler');

const app = express();

// ----- CORS -----
// Only allow requests from the frontend URLs you've explicitly
// listed in ALLOWED_ORIGINS (comma separated). This stops
// random websites from calling your API directly from a browser.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (e.g. curl, mobile apps, Postman)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`Origin ${origin} not allowed by CORS.`));
  },
  credentials: true,
}));

// ----- Body parsing -----
app.use(express.json({ limit: '1mb' }));

// ----- Basic rate limiting -----
// Protects the API from accidental request loops in the
// frontend (e.g. a useEffect firing in a tight loop) and from
// abuse. Generous enough not to interfere with normal browsing.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120,            // 120 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});
app.use('/api/', apiLimiter);

// ----- Routes -----
app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/session', sessionRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/interact', interactionRoutes);
app.use('/api/poems', poemRoutes);
app.use('/api/profile', profileRoutes);

// ----- Root route (handy for "is my backend deployed" sanity checks) -----
app.get('/', (req, res) => {
  res.json({
    service: 'Hindi Poetry Recommendation Backend',
    status: 'running',
    phase: 'Phase 1 — data collection',
  });
});

// ----- 404 handler -----
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found.` });
});

// ----- Global error handler (catches anything thrown synchronously) -----
app.use((err, req, res, next) => {
  console.error('[unhandled error]', err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  console.log(`Allowed origins: ${allowedOrigins.join(', ') || '(none configured)'}`);

  // Start the nightly Google Drive export cron job.
  startScheduler();
});
