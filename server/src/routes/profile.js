// ============================================================
// src/routes/profile.js
// ============================================================
// GET /api/profile
//
// Returns the logged-in user's current rasa preference profile.
// Useful for a "your taste" debug panel in the frontend, or
// later for a profile page showing the user their own patterns.
// ============================================================

const express = require('express');
const authMiddleware = require('../middleware/auth');
const { getOrCreateProfile } = require('../services/profileService');

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const profile = await getOrCreateProfile(req.user.id);
    res.json({ profile });
  } catch (err) {
    console.error('[profile] error:', err);
    res.status(500).json({ error: 'Could not fetch profile.' });
  }
});

module.exports = router;
