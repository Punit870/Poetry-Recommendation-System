// ============================================================
// src/routes/feed.js
// ============================================================
// GET /api/feed?session_id=<uuid>
//
// Returns 5 personalised poems and logs the impression so we
// can later measure whether shown poems get liked or skipped.
// ============================================================

const express = require('express');
const authMiddleware = require('../middleware/auth');
const { buildFeed, logFeed } = require('../services/feedService');

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const sessionId = req.query.session_id;
    if (!sessionId) {
      return res.status(400).json({ error: 'session_id query parameter is required.' });
    }

    const { poems, algorithmVersion } = await buildFeed(req.user.id);

    // Log impressions BEFORE responding so that even if the user
    // closes the tab immediately, we still know what was shown.
    await logFeed(req.user.id, sessionId, poems, algorithmVersion);

    // Shape the response for the frontend — only what it needs,
    // converting raw 0-1 scores to 0-100 for friendlier display
    // if you choose to show them in the UI.
    const responsePoems = poems.map((p) => ({
      poem_id: p.id,
      poem_id_csv: p.poem_id_csv,
      content: p.content,
      dominant_rasa: p.predicted_rasa,
      rasa_scores: {
        hasya: p.hasya_score,
        bhakti: p.bhakti_score,
        shringar: p.shringar_score,
        veer: p.veer_score,
      },
      is_exploration: p.is_exploration,
    }));

    res.json({
      poems: responsePoems,
      algorithm: algorithmVersion,
    });
  } catch (err) {
    console.error('[feed] error:', err);
    res.status(500).json({ error: 'Could not generate feed.' });
  }
});

module.exports = router;
