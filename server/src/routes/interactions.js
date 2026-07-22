// ============================================================
// src/routes/interactions.js
// ============================================================
// POST /api/interact
//
// The single endpoint the frontend calls for EVERY signal type:
// like, dislike, share, skip, save, read_full, read_partial,
// auto_skip, rating. One endpoint, one signal_type field, kept
// simple on purpose so the frontend has one function to call.
// ============================================================

const express = require('express');
const authMiddleware = require('../middleware/auth');
const { recordSignal } = require('../services/signalService');

const router = express.Router();

router.post('/', authMiddleware, async (req, res) => {
  try {
    const updatedProfile = await recordSignal(req.user.id, req.body);
    res.json({ ok: true, profile: updatedProfile });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    if (statusCode === 500) {
      console.error('[interact] error:', err);
    }
    res.status(statusCode).json({ error: err.message || 'Could not record interaction.' });
  }
});

module.exports = router;
