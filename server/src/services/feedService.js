// ============================================================
// src/services/feedService.js
// ============================================================
// Phase 1 recommendation logic. No ML here — just SQL ordered
// by rasa score, exactly as discussed: every 5-poem feed is
//   3 poems  -> exploit  (matches the user's dominant rasa)
//   1 poem   -> serendipity (matches their SECOND rasa - "a
//               little different" but not random)
//   1 poem   -> explore  (least-shown poem overall, for true
//               diversity / cold corpus coverage)
//
// This hardcodes the split rather than deriving it from a
// formula — we discussed earlier that leaving it implicit
// (exploit_count = feed_size * (1 - explore_prob)) doesn't
// reliably produce exactly this distribution. Hardcoding it
// here guarantees it.
// ============================================================

const { query } = require('../config/db');
const { getOrCreateProfile } = require('./profileService');

const RASA_COLUMN_MAP = {
  h: 'hasya_score',
  b: 'bhakti_score',
  s: 'shringar_score',
  v: 'veer_score',
};

/**
 * Returns the rasa keys ('h','b','s','v') sorted by score,
 * highest first. Used to find the dominant and second-favourite
 * rasa for a user.
 */
function rankRasas(profile) {
  return [
    { key: 'h', score: profile.h_score },
    { key: 'b', score: profile.b_score },
    { key: 's', score: profile.s_score },
    { key: 'v', score: profile.v_score },
  ].sort((a, b) => b.score - a.score);
}

/**
 * Poem ids the user has already seen recently, so we don't
 * repeat them within the same day. Pulled from feed_logs rather
 * than a Redis set — see SETUP.md for why Redis was dropped
 * for Phase 1.
 */
async function getRecentlySeenIds(userId) {
  const result = await query(
    `SELECT DISTINCT poem_id FROM feed_logs
     WHERE user_id = $1
       AND shown_at > NOW() - INTERVAL '24 hours'`,
    [userId]
  );
  return result.rows.map((r) => r.poem_id);
}

/**
 * Fetches top N poems for a given rasa column, excluding any
 * poem id already in excludeIds. Falls back to an empty
 * exclude list query if the seen-list has grown so large that
 * it would exclude the entire corpus (prevents an empty feed).
 */
// Whitelist of valid column names for ORDER BY.
// NEVER interpolate a user-supplied or externally-derived value
// into SQL without checking it against this list first.
const SAFE_RASA_COLUMNS = new Set([
  'hasya_score', 'bhakti_score', 'shringar_score', 'veer_score',
]);

async function topPoemsByRasa(rasaColumn, excludeIds, limit) {
  // Guard against SQL injection via the dynamic column name.
  // rasaColumn is derived from RASA_COLUMN_MAP internally, but
  // this check makes it safe even if the call site ever changes.
  if (!SAFE_RASA_COLUMNS.has(rasaColumn)) {
    throw new Error(`Invalid rasa column: ${rasaColumn}`);
  }

  const safeExclude = excludeIds.length > 0 ? excludeIds : ['00000000-0000-0000-0000-000000000000'];

  const result = await query(
    `SELECT id, poem_id_csv, content, hasya_score, bhakti_score,
            shringar_score, veer_score, predicted_rasa, show_count
     FROM poems
     WHERE id != ALL($1::uuid[])
     ORDER BY ${rasaColumn} DESC
     LIMIT $2`,
    [safeExclude, limit]
  );
  return result.rows;
}

/**
 * The single least-shown poems overall — used for the
 * exploration slot so the system doesn't always surface the
 * same handful of "easy" poems (your I12 popularity-debiasing
 * concern, handled here at the SQL level for Phase 1).
 */
async function leastShownPoems(excludeIds, limit) {
  const safeExclude = excludeIds.length > 0 ? excludeIds : ['00000000-0000-0000-0000-000000000000'];

  const result = await query(
    `SELECT id, poem_id_csv, content, hasya_score, bhakti_score,
            shringar_score, veer_score, predicted_rasa, show_count
     FROM poems
     WHERE id != ALL($1::uuid[])
     ORDER BY show_count ASC, RANDOM()
     LIMIT $2`,
    [safeExclude, limit]
  );
  return result.rows;
}

/**
 * Builds one complete 5-poem feed for a user.
 * Returns { poems, algorithmVersion } where each poem object
 * also carries an `is_exploration` flag for logging.
 */
async function buildFeed(userId) {
  const profile = await getOrCreateProfile(userId);
  const seenIds = await getRecentlySeenIds(userId);
  const ranked = rankRasas(profile);

  const dominantCol = RASA_COLUMN_MAP[ranked[0].key];
  const secondCol = RASA_COLUMN_MAP[ranked[1].key];

  // --- 3 exploit poems (dominant rasa) ---
  const exploit = await topPoemsByRasa(dominantCol, seenIds, 3);
  const usedIds = exploit.map((p) => p.id);

  // --- 1 serendipity poem (second-favourite rasa) ---
  const serendipity = await topPoemsByRasa(secondCol, [...seenIds, ...usedIds], 1);
  usedIds.push(...serendipity.map((p) => p.id));

  // --- 1 explore poem (least-shown overall, true diversity) ---
  const explore = await leastShownPoems([...seenIds, ...usedIds], 1);

  // Tag exploration flags before merging into one array.
  const tagged = [
    ...exploit.map((p) => ({ ...p, is_exploration: false, slot: 'exploit' })),
    ...serendipity.map((p) => ({ ...p, is_exploration: true, slot: 'serendipity' })),
    ...explore.map((p) => ({ ...p, is_exploration: true, slot: 'explore' })),
  ];

  // If the corpus is small or heavily filtered and we ended up
  // with fewer than 5 poems, top up with anything unseen so the
  // user is never shown an incomplete feed.
  if (tagged.length < 5) {
    const stillUsed = [...seenIds, ...tagged.map((p) => p.id)];
    const topUp = await topPoemsByRasa(dominantCol, stillUsed, 5 - tagged.length);
    tagged.push(...topUp.map((p) => ({ ...p, is_exploration: false, slot: 'topup' })));
  }

  return { poems: tagged, algorithmVersion: 'rule_v1' };
}

/**
 * Logs what was shown in feed_logs and increments each poem's
 * show_count. Called right after buildFeed() by the route
 * handler, once we know the session_id this feed belongs to.
 */
async function logFeed(userId, sessionId, poems, algorithmVersion) {
  for (let i = 0; i < poems.length; i++) {
    const poem = poems[i];
    await query(
      `INSERT INTO feed_logs
         (user_id, session_id, poem_id, feed_position, algorithm_version, is_exploration)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, sessionId, poem.id, i + 1, algorithmVersion, poem.is_exploration]
    );
    await query('UPDATE poems SET show_count = show_count + 1 WHERE id = $1', [poem.id]);
  }
}

module.exports = { buildFeed, logFeed, getRecentlySeenIds };
