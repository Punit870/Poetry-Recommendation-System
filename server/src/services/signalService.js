// ============================================================
// src/services/signalService.js
// ============================================================
// Receives one signal from the frontend (like, skip, share,
// dwell, rating...), writes the permanent raw record to the
// interactions table, then calls profileService to update the
// user's rasa preference scores.
//
// This file deliberately does NOT decide whether a signal is
// "good" or "bad" data — every signal is written exactly as
// received. Data quality filtering belongs in Phase 2 analysis,
// not at collection time. Never lose raw signal.
// ============================================================

const { query } = require('../config/db');
const { updateProfile } = require('./profileService');

const VALID_SIGNAL_TYPES = new Set([
  'like', 'dislike', 'share', 'skip', 'save',
  'read_full', 'read_partial', 'auto_skip', 'rating',
]);

/**
 * Fetches a poem's four rasa scores in the { h, b, s, v } shape
 * that profileService expects.
 */
async function getPoemRasa(poemId) {
  const result = await query(
    `SELECT hasya_score AS h, bhakti_score AS b,
            shringar_score AS s, veer_score AS v
     FROM poems WHERE id = $1`,
    [poemId]
  );
  if (result.rows.length === 0) {
    throw new Error(`Poem ${poemId} not found.`);
  }
  return result.rows[0];
}

/**
 * Main entry point called from POST /api/interact.
 *
 * payload shape:
 * {
 *   poem_id, session_id, signal_type, signal_value,
 *   dwell_seconds, scroll_depth, session_position
 * }
 */
async function recordSignal(userId, payload) {
  const {
    poem_id: poemId,
    session_id: sessionId,
    signal_type: signalType,
    signal_value: signalValue,
    dwell_seconds: dwellSeconds,
    scroll_depth: scrollDepth,
    session_position: sessionPosition,
  } = payload;

  if (!VALID_SIGNAL_TYPES.has(signalType)) {
    const err = new Error(
      `Invalid signal_type "${signalType}". Must be one of: ${[...VALID_SIGNAL_TYPES].join(', ')}`
    );
    err.statusCode = 400;
    throw err;
  }
  if (!poemId || !sessionId) {
    const err = new Error('poem_id and session_id are required.');
    err.statusCode = 400;
    throw err;
  }

  // Verify the session belongs to this user before writing anything.
  // Without this check, any logged-in user could submit signals
  // using another user's session_id and corrupt their profile.
  const sessionCheck = await query(
    'SELECT id FROM sessions WHERE id = $1 AND user_id = $2',
    [sessionId, userId]
  );
  if (sessionCheck.rows.length === 0) {
    const err = new Error('session_id not found or does not belong to this user.');
    err.statusCode = 403;
    throw err;
  }

  const now = new Date();

  // 1. Write the permanent raw record — this never gets skipped,
  //    regardless of what happens in profile updating below.
  await query(
    `INSERT INTO interactions
       (user_id, poem_id, session_id, signal_type, signal_value,
        dwell_seconds, scroll_depth, session_position,
        hour_of_day, day_of_week)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      userId, poemId, sessionId, signalType, signalValue ?? null,
      dwellSeconds ?? null, scrollDepth ?? null, sessionPosition ?? null,
      now.getHours(), now.getDay(),
    ]
  );

  // 2. Update the running rasa profile.
  const poemRasa = await getPoemRasa(poemId);
  const updatedProfile = await updateProfile(userId, poemRasa, signalType, signalValue);

  return updatedProfile;
}

module.exports = { recordSignal, getPoemRasa, VALID_SIGNAL_TYPES };
