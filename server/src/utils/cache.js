// ============================================================
// src/utils/cache.js
// ============================================================
// A tiny in-process cache backed by a JavaScript Map.
// This replaces Redis for Phase 1 — at this scale (hundreds of
// users, not millions) an in-memory cache on the Node process
// itself is fast enough and removes an entire service to manage.
//
// LIMITATION (documented on purpose): this cache lives in RAM,
// so it resets whenever the server restarts or redeploys. That
// is fine for Phase 1 — worst case, a user's first request after
// a redeploy is a few milliseconds slower while it re-reads from
// PostgreSQL. Nothing breaks.
//
// If you outgrow this in Phase 3, swap this file's internals for
// an Upstash Redis client without changing any call sites — every
// other file just calls cache.get/set/del.
// ============================================================

const store = new Map();

/**
 * Get a cached value if it exists and has not expired.
 * Returns undefined on miss or expiry (matching Map semantics).
 */
function get(key) {
  const entry = store.get(key);
  if (!entry) return undefined;

  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return undefined;
  }
  return entry.value;
}

/**
 * Store a value with a time-to-live in seconds.
 */
function set(key, value, ttlSeconds = 600) {
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

/**
 * Remove a single key (used after a profile update so the
 * next read picks up fresh data instead of a stale cached copy).
 */
function del(key) {
  store.delete(key);
}

/**
 * Periodic cleanup so the Map doesn't grow unbounded with
 * expired entries nobody ever re-requested. Runs every 5 minutes.
 */
// .unref() means this timer won't keep the process alive if
// everything else has finished — allows graceful shutdown.
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now > entry.expiresAt) store.delete(key);
  }
}, 5 * 60 * 1000);
cleanupInterval.unref();

module.exports = { get, set, del };
