// ============================================================
// src/config/db.js
// ============================================================
// Creates ONE PostgreSQL connection pool, shared across the
// entire app. Every service file imports { query } from here
// instead of creating its own connection — this is what makes
// the database usable under concurrent requests.
// ============================================================

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Render's managed Postgres requires SSL in production.
  // Locally you usually don't need it — controlled by .env
  ssl: process.env.DATABASE_SSL === 'true'
    ? { rejectUnauthorized: false }
    : false,

  // Pool sizing — fine defaults for Phase 1 traffic levels.
  // Render free tier Postgres caps total connections fairly low,
  // so we keep this conservative rather than maxing it out.
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Surface pool-level errors (e.g. a connection dying in the
// background) instead of letting them crash the process silently.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

/**
 * Run a parameterised query against the pool.
 * Always use parameterised queries ($1, $2 ...) — never build
 * SQL strings by concatenating user input, that's a SQL
 * injection vulnerability.
 */
async function query(text, params) {
  const start = Date.now();
  const result = await pool.query(text, params);
  const duration = Date.now() - start;

  // Helpful while developing — comment out if too noisy.
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[db] ${duration}ms | ${text.slice(0, 80)}`);
  }

  return result;
}

module.exports = { pool, query };
