// ============================================================
// src/routes/health.js
// ============================================================
// GET /health
//
// This is the endpoint UptimeRobot pings every 5-10 minutes to
// stop Render's free tier from spinning the server down after
// 15 minutes of inactivity. See SETUP.md "Keep-Alive Setup" for
// exact UptimeRobot configuration steps.
// ============================================================

const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    // A trivial query confirms the database connection itself
    // is alive, not just the Node process.
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: 'connected',
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
    });
  }
});

module.exports = router;
