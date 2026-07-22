// ============================================================
// src/routes/sessions.js
// ============================================================
// POST /api/session/start
// POST /api/session/end
//
// The frontend calls /start when the app loads (or when the
// user returns after being away), and /end when the tab closes
// or the user navigates away. See SETUP.md for the recommended
// frontend pattern using the page visibility API / beforeunload.
// ============================================================

const express = require('express');
const authMiddleware = require('../middleware/auth');
const { query } = require('../config/db');
const { getTimeBucket } = require('../utils/timeBuckets');

const router = express.Router();

/**
 * POST /api/session/start
 * body: { device_type }   e.g. "mobile" | "desktop" | "tablet"
 */
router.post('/start', authMiddleware, async (req, res) => {
  try {
    const { device_type: deviceType } = req.body;
    const hour = new Date().getHours();
    const bucket = getTimeBucket(hour);

    const result = await query(
      `INSERT INTO sessions (user_id, device_type, hour_bucket)
       VALUES ($1, $2, $3)
       RETURNING id, started_at, hour_bucket`,
      [req.user.id, deviceType || 'unknown', bucket]
    );

    await query('UPDATE users SET last_seen = NOW() WHERE id = $1', [req.user.id]);

    res.json({
      session_id: result.rows[0].id,
      hour_bucket: result.rows[0].hour_bucket,
      started_at: result.rows[0].started_at,
    });
  } catch (err) {
    console.error('[session/start] error:', err);
    res.status(500).json({ error: 'Could not start session.' });
  }
});

/**
 * POST /api/session/end
 * body: { session_id }
 */
router.post('/end', authMiddleware, async (req, res) => {
  try {
    const { session_id: sessionId } = req.body;
    if (!sessionId) {
      return res.status(400).json({ error: 'session_id is required.' });
    }

    await query(
      `UPDATE sessions SET ended_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [sessionId, req.user.id]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('[session/end] error:', err);
    res.status(500).json({ error: 'Could not end session.' });
  }
});

module.exports = router;
