// ============================================================
// src/routes/poems.js
// ============================================================
// GET /api/poems            -> list/browse poems (non-personalised)
// GET /api/poems/:id        -> single poem by internal UUID
//
// This supports a simple "Browse" mode in the frontend,
// separate from the personalised /api/feed endpoint.
// ============================================================

const express = require('express');
const { query } = require('../config/db');

const router = express.Router();

const RASA_COLUMN_MAP = {
  hasya: 'hasya_score',
  bhakti: 'bhakti_score',
  shringar: 'shringar_score',
  veer: 'veer_score',
};

/**
 * GET /api/poems?rasa=veer&limit=10
 * Returns top poems for a given rasa, or a random sample if no
 * rasa filter is given. Public endpoint — no auth required,
 * since browsing doesn't need to be tied to a user.
 */
router.get('/', async (req, res) => {
  try {
    const { rasa, limit } = req.query;
    const safeLimit = Math.min(parseInt(limit, 10) || 20, 100);

    const rasaKey = rasa ? rasa.toLowerCase() : null;
    if (rasaKey && !RASA_COLUMN_MAP[rasaKey]) {
      return res.status(400).json({
        error: `Invalid rasa "${rasa}". Must be one of: ${Object.keys(RASA_COLUMN_MAP).join(', ')}`,
      });
    }

    let result;
    if (rasaKey) {
      // col is guaranteed to be one of the 4 hardcoded values in
      // RASA_COLUMN_MAP — safe to interpolate into ORDER BY.
      const col = RASA_COLUMN_MAP[rasaKey];
      result = await query(
        `SELECT id, poem_id_csv, content, hasya_score, bhakti_score,
                shringar_score, veer_score, predicted_rasa
         FROM poems
         ORDER BY ${col} DESC
         LIMIT $1`,
        [safeLimit]
      );
    } else {
      result = await query(
        `SELECT id, poem_id_csv, content, hasya_score, bhakti_score,
                shringar_score, veer_score, predicted_rasa
         FROM poems
         ORDER BY RANDOM()
         LIMIT $1`,
        [safeLimit]
      );
    }

    res.json({ poems: result.rows, count: result.rows.length });
  } catch (err) {
    console.error('[poems/list] error:', err);
    res.status(500).json({ error: 'Could not fetch poems.' });
  }
});

/**
 * GET /api/poems/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, poem_id_csv, content, hasya_score, bhakti_score,
              shringar_score, veer_score, predicted_rasa, show_count
       FROM poems WHERE id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Poem not found.' });
    }

    res.json({ poem: result.rows[0] });
  } catch (err) {
    console.error('[poems/get] error:', err);
    res.status(500).json({ error: 'Could not fetch poem.' });
  }
});

module.exports = router;
