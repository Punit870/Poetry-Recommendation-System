// ============================================================
// src/services/profileService.js
// ============================================================
// This is the JavaScript equivalent of the Python UserProfile
// class's EMA update logic (record_like, record_dislike, etc).
// It keeps each user's rasa preference scores
// (h_score, b_score, s_score, v_score) updated in PostgreSQL
// after every interaction.
//
// WHY THIS LIVES HERE AND NOT IN PYTHON:
// In Phase 1 there is no Python service running at all. This
// Node code IS the recommendation logic. It is intentionally
// simpler than the full two-tower model — that level of
// sophistication arrives in Phase 3 once there's real data to
// train on.
// ============================================================

const { query } = require('../config/db');
const cache = require('../utils/cache');
const { getTimeBucket, TIME_RASA_PRIOR } = require('../utils/timeBuckets');

// Mirrors SIGNAL_WEIGHTS from the Python code.
const SIGNAL_WEIGHTS = {
  share: 2.0,
  rating_5: 1.8,
  rating_4: 1.4,
  rating_3: 0.8,
  rating_2: 0.2,
  rating_1: -0.3,
  like: 1.0,
  read_full: 0.7,
  read_partial: 0.3,
  dislike: -1.0,
  skip: -0.6,
  auto_skip: -0.6,
  save: 1.2,
};

// Simple fixed EMA decay for Phase 1. The Python code's dynamic
// decay (based on interaction velocity) is a Phase 3 refinement
// once we can validate it against real usage patterns.
const EMA_DECAY = 0.95;

/**
 * Fetches a user's profile row, creating one seeded from the
 * current time-of-day prior if this is their first ever request.
 * Cached for 10 minutes per user to avoid hitting Postgres on
 * every single feed request.
 */
async function getOrCreateProfile(userId) {
  const cacheKey = `profile:${userId}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const existing = await query(
    'SELECT * FROM user_profiles WHERE user_id = $1',
    [userId]
  );

  if (existing.rows.length > 0) {
    cache.set(cacheKey, existing.rows[0], 600); // 10 min TTL
    return existing.rows[0];
  }

  // Cold start: seed from time-of-day prior, exactly like the
  // Python UserProfile.__init__ does (improvement I1).
  const bucket = getTimeBucket(new Date().getHours());
  const prior = TIME_RASA_PRIOR[bucket];

  const created = await query(
    `INSERT INTO user_profiles (user_id, h_score, b_score, s_score, v_score)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [userId, prior.h, prior.b, prior.s, prior.v]
  );

  cache.set(cacheKey, created.rows[0], 600);
  return created.rows[0];
}

/**
 * Core EMA push — moves the profile toward (positive weight) or
 * away from (negative weight) a poem's rasa vector.
 * This is the direct equivalent of _push_toward / _push_away
 * in the Python UserProfile class.
 */
function applyEma(profile, poemRasa, weight) {
  const scores = {
    h: profile.h_score,
    b: profile.b_score,
    s: profile.s_score,
    v: profile.v_score,
  };

  const dr = EMA_DECAY;

  if (weight >= 0) {
    // Push toward this poem's rasa
    scores.h = dr * scores.h + (1 - dr) * weight * poemRasa.h;
    scores.b = dr * scores.b + (1 - dr) * weight * poemRasa.b;
    scores.s = dr * scores.s + (1 - dr) * weight * poemRasa.s;
    scores.v = dr * scores.v + (1 - dr) * weight * poemRasa.v;
  } else {
    // Push away from this poem's rasa
    const absW = Math.abs(weight);
    scores.h = dr * scores.h - absW * 0.3 * poemRasa.h;
    scores.b = dr * scores.b - absW * 0.3 * poemRasa.b;
    scores.s = dr * scores.s - absW * 0.3 * poemRasa.s;
    scores.v = dr * scores.v - absW * 0.3 * poemRasa.v;
  }

  // Clip to avoid negative or zero scores, then renormalise to sum to 1
  for (const k of ['h', 'b', 's', 'v']) {
    scores[k] = Math.max(0.01, Math.min(1.0, scores[k]));
  }
  const total = scores.h + scores.b + scores.s + scores.v;
  for (const k of ['h', 'b', 's', 'v']) {
    scores[k] = scores[k] / total;
  }

  return scores;
}

/**
 * Determines which rasa "counts" as observed for confidence
 * tracking — a poem is only a meaningful signal for a rasa if
 * its score for that rasa is reasonably dominant (> 0.25),
 * matching the Python code's `strong_mask = poem_rasa > 0.25`.
 */
function getObservationIncrements(poemRasa) {
  // Each meaningful interaction counts as exactly 1 observation
  // per rasa that is dominant in the poem (score > 0.25).
  // Using the raw signal weight here (e.g. 2.0 for share) was a
  // bug — it made observation_count non-integer and inconsistent,
  // which breaks the confidence formula in Phase 3:
  //   confidence = 1 / (1 + exp(-observations / 5))
  // A share and a like should both count as 1 observation.
  const inc = { h: 0, b: 0, s: 0, v: 0 };
  for (const k of ['h', 'b', 's', 'v']) {
    if (poemRasa[k] > 0.25) inc[k] = 1;
  }
  return inc;
}

/**
 * Main entry point called from the /api/interact route.
 * Takes the raw signal, computes the new profile state, and
 * writes it back to PostgreSQL.
 *
 * poemRasa must look like: { h: 0.x, b: 0.x, s: 0.x, v: 0.x }
 * (the poem's four rasa scores, fetched by the caller)
 */
async function updateProfile(userId, poemRasa, signalType, signalValue) {
  const profile = await getOrCreateProfile(userId);

  // Resolve the weight for this signal.
  let weightKey = signalType;
  if (signalType === 'rating' && signalValue != null) {
    weightKey = `rating_${Math.round(signalValue)}`;
  }
  const weight = SIGNAL_WEIGHTS[weightKey] ?? 0;

  // Skip profile updates entirely for neutral/zero-weight signals
  // (e.g. a "neutral" dwell that's neither long enough to count as
  // read_full nor short enough to count as auto_skip).
  if (weight === 0) return profile;

  const newScores = applyEma(profile, poemRasa, weight);
  const obsInc = getObservationIncrements(poemRasa);

  // Aversion handling for negative signals — mirrors the Python
  // _push_away aversion accumulation (improvement I5).
  let aversionUpdate = { h: 0, b: 0, s: 0, v: 0 };
  if (weight < 0) {
    for (const k of ['h', 'b', 's', 'v']) {
      aversionUpdate[k] = Math.abs(weight) * 0.5 * poemRasa[k];
    }
  }

  const updated = await query(
    `UPDATE user_profiles SET
       h_score = $1, b_score = $2, s_score = $3, v_score = $4,
       h_observations = h_observations + $5,
       b_observations = b_observations + $6,
       s_observations = s_observations + $7,
       v_observations = v_observations + $8,
       h_aversion = LEAST(2.0, h_aversion + $9),
       b_aversion = LEAST(2.0, b_aversion + $10),
       s_aversion = LEAST(2.0, s_aversion + $11),
       v_aversion = LEAST(2.0, v_aversion + $12),
       interaction_count = interaction_count + 1,
       last_updated = NOW()
     WHERE user_id = $13
     RETURNING *`,
    [
      newScores.h, newScores.b, newScores.s, newScores.v,
      obsInc.h, obsInc.b, obsInc.s, obsInc.v,
      aversionUpdate.h, aversionUpdate.b, aversionUpdate.s, aversionUpdate.v,
      userId,
    ]
  );

  // Invalidate cache so the next feed request reads fresh data.
  cache.del(`profile:${userId}`);

  // updated.rows[0] is undefined if the WHERE matched nothing
  // (shouldn't happen since getOrCreateProfile runs first, but
  // guard anyway — returning the pre-update profile is safe here).
  return updated.rows[0] ?? profile;
}

module.exports = { getOrCreateProfile, updateProfile, SIGNAL_WEIGHTS };
