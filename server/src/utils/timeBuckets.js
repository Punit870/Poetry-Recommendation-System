// ============================================================
// src/utils/timeBuckets.js
// ============================================================
// Mirrors the get_time_bucket() function from your Python
// recommendation code, so Phase 1 data collection uses the
// EXACT same time buckets that Phase 3's two-tower model will
// expect. Keeping this identical across phases matters — if
// Phase 1 used different bucket boundaries, your collected
// data wouldn't line up with the model's assumptions later.
//
//   0 = night      (21:00 - 04:59)
//   1 = morning     (05:00 - 11:59)
//   2 = afternoon   (12:00 - 16:59)
//   3 = evening     (17:00 - 20:59)
// ============================================================

function getTimeBucket(hour) {
  if (hour >= 5 && hour < 12) return 1;   // morning
  if (hour >= 12 && hour < 17) return 2;  // afternoon
  if (hour >= 17 && hour < 21) return 3;  // evening
  return 0;                                // night
}

const BUCKET_NAMES = {
  0: 'night',
  1: 'morning',
  2: 'afternoon',
  3: 'evening',
};

/**
 * The same TIME_RASA_PRIOR values from your Python code.
 * Used in Phase 1 to seed a brand-new user's profile so their
 * very first feed isn't a flat, generic 25/25/25/25 guess.
 *
 * IMPORTANT: Phase 2 analysis should validate whether these
 * numbers actually match your real users' behaviour. They are
 * currently assumptions carried over from the original design,
 * not yet confirmed by data.
 */
const TIME_RASA_PRIOR = {
  0: { h: 0.10, b: 0.40, s: 0.35, v: 0.15 }, // night
  1: { h: 0.25, b: 0.15, s: 0.20, v: 0.40 }, // morning
  2: { h: 0.25, b: 0.25, s: 0.25, v: 0.25 }, // afternoon
  3: { h: 0.15, b: 0.30, s: 0.40, v: 0.15 }, // evening
};

module.exports = { getTimeBucket, BUCKET_NAMES, TIME_RASA_PRIOR };
