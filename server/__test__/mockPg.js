// ============================================================
// __test__/mockPg.js
// ============================================================
// A hand-written, intentionally narrow SQL engine that
// understands ONLY the exact queries issued by this project's
// services and routes. It is not a general SQL parser — it
// pattern-matches each query string used in src/ and src/services
// and operates on in-memory JS arrays that mirror the Postgres
// schema in migrations/001_initial_schema.sql.
//
// PURPOSE: let us run the real route/service code (unmodified)
// against something other than a live network call, so we catch
// wiring bugs — wrong column names, bad parameter order, missing
// awaits, broken joins — that static review alone would miss.
// ============================================================

const crypto = require('crypto');

function uuid() {
  return crypto.randomUUID();
}

// ---- In-memory tables ----
const db = {
  users: [],
  poems: [],
  sessions: [],
  interactions: [],
  user_profiles: [],
  feed_logs: [],
  export_log: [],
};

function resetDb() {
  db.users = [];
  db.poems = [];
  db.sessions = [];
  db.interactions = [];
  db.user_profiles = [];
  db.feed_logs = [];
  db.export_log = [];
}

function seedPoems(rows) {
  // rows: [{poem_id_csv, content, hasya, bhakti, shringar, veer, predicted_rasa}]
  for (const r of rows) {
    db.poems.push({
      id: uuid(),
      poem_id_csv: r.poem_id_csv,
      content: r.content,
      hasya_score: r.hasya,
      bhakti_score: r.bhakti,
      shringar_score: r.shringar,
      veer_score: r.veer,
      predicted_rasa: r.predicted_rasa,
      word_count: r.content.trim().split(/\s+/).length,
      show_count: 0,
      created_at: new Date(),
    });
  }
}

// Normalise whitespace so multi-line template-literal SQL can be
// matched against simple substring checks reliably.
function norm(sql) {
  return sql.replace(/\s+/g, ' ').trim();
}

async function query(text, params = []) {
  const sql = norm(text);

  // ---------- users ----------
  if (sql.startsWith('SELECT id FROM users WHERE username = $1 OR email = $2')) {
    const [username, email] = params;
    const rows = db.users.filter(u => u.username === username || u.email === email)
      .map(u => ({ id: u.id }));
    return { rows };
  }

  if (sql.startsWith('INSERT INTO users (username, email, password_hash)')) {
    const [username, email, password_hash] = params;
    const row = {
      id: uuid(), username, email, password_hash,
      created_at: new Date(), last_seen: null,
    };
    db.users.push(row);
    return { rows: [{ id: row.id, username: row.username, email: row.email, created_at: row.created_at }] };
  }

  if (sql.startsWith('SELECT id, username, email, password_hash FROM users WHERE username = $1')) {
    const [username] = params;
    const row = db.users.find(u => u.username === username);
    return { rows: row ? [row] : [] };
  }

  if (sql.startsWith('UPDATE users SET last_seen = NOW() WHERE id = $1')) {
    const [id] = params;
    const u = db.users.find(u => u.id === id);
    if (u) u.last_seen = new Date();
    return { rows: [] };
  }

  // ---------- sessions ----------
  if (sql.startsWith('INSERT INTO sessions (user_id, device_type, hour_bucket)')) {
    const [user_id, device_type, hour_bucket] = params;
    const row = {
      id: uuid(), user_id, device_type, hour_bucket,
      started_at: new Date(), ended_at: null, total_poems_seen: 0,
    };
    db.sessions.push(row);
    return { rows: [{ id: row.id, started_at: row.started_at, hour_bucket: row.hour_bucket }] };
  }

  if (sql.startsWith('UPDATE sessions SET ended_at = NOW() WHERE id = $1 AND user_id = $2')) {
    const [id, user_id] = params;
    const s = db.sessions.find(s => s.id === id && s.user_id === user_id);
    if (s) s.ended_at = new Date();
    return { rows: [] };
  }

  // ---------- user_profiles ----------
  if (sql.startsWith('SELECT * FROM user_profiles WHERE user_id = $1')) {
    const [user_id] = params;
    const row = db.user_profiles.find(p => p.user_id === user_id);
    return { rows: row ? [row] : [] };
  }

  if (sql.startsWith('INSERT INTO user_profiles (user_id, h_score, b_score, s_score, v_score)')) {
    const [user_id, h_score, b_score, s_score, v_score] = params;
    const row = {
      user_id, h_score, b_score, s_score, v_score,
      h_observations: 0, b_observations: 0, s_observations: 0, v_observations: 0,
      h_aversion: 0, b_aversion: 0, s_aversion: 0, v_aversion: 0,
      interaction_count: 0, last_updated: new Date(),
    };
    db.user_profiles.push(row);
    return { rows: [row] };
  }

  if (sql.startsWith('UPDATE user_profiles SET')) {
    const [
      h_score, b_score, s_score, v_score,
      h_obs_inc, b_obs_inc, s_obs_inc, v_obs_inc,
      h_avers_inc, b_avers_inc, s_avers_inc, v_avers_inc,
      user_id,
    ] = params;
    const row = db.user_profiles.find(p => p.user_id === user_id);
    if (!row) return { rows: [] };
    row.h_score = h_score; row.b_score = b_score; row.s_score = s_score; row.v_score = v_score;
    row.h_observations += h_obs_inc; row.b_observations += b_obs_inc;
    row.s_observations += s_obs_inc; row.v_observations += v_obs_inc;
    row.h_aversion = Math.min(2.0, row.h_aversion + h_avers_inc);
    row.b_aversion = Math.min(2.0, row.b_aversion + b_avers_inc);
    row.s_aversion = Math.min(2.0, row.s_aversion + s_avers_inc);
    row.v_aversion = Math.min(2.0, row.v_aversion + v_avers_inc);
    row.interaction_count += 1;
    row.last_updated = new Date();
    return { rows: [row] };
  }

  // ---------- poems ----------
  if (sql.startsWith('SELECT hasya_score AS h, bhakti_score AS b')) {
    const [id] = params;
    const p = db.poems.find(p => p.id === id);
    if (!p) return { rows: [] };
    return { rows: [{ h: p.hasya_score, b: p.bhakti_score, s: p.shringar_score, v: p.veer_score }] };
  }

  if (sql.startsWith('SELECT id, poem_id_csv, content, hasya_score, bhakti_score,') &&
      sql.includes('FROM poems') && sql.includes('WHERE id != ALL($1::uuid[])') &&
      sql.includes('ORDER BY') && sql.includes('DESC') && !sql.includes('show_count')) {
    // topPoemsByRasa — figure out which column from the SQL text itself
    const [excludeIds, limit] = params;
    const colMatch = sql.match(/ORDER BY (\w+_score) DESC/);
    const col = colMatch[1];
    const rows = db.poems
      .filter(p => !excludeIds.includes(p.id))
      .sort((a, b) => b[col] - a[col])
      .slice(0, limit);
    return { rows };
  }

  if (sql.startsWith('SELECT id, poem_id_csv, content, hasya_score, bhakti_score,') &&
      sql.includes('ORDER BY show_count ASC, RANDOM()')) {
    // leastShownPoems
    const [excludeIds, limit] = params;
    const rows = db.poems
      .filter(p => !excludeIds.includes(p.id))
      .sort((a, b) => a.show_count - b.show_count)
      .slice(0, limit);
    return { rows };
  }

  if (sql.startsWith('UPDATE poems SET show_count = show_count + 1 WHERE id = $1')) {
    const [id] = params;
    const p = db.poems.find(p => p.id === id);
    if (p) p.show_count += 1;
    return { rows: [] };
  }

  if (sql.startsWith('SELECT id, poem_id_csv, content, hasya_score, bhakti_score,') &&
      sql.includes('FROM poems WHERE id = $1')) {
    const [id] = params;
    const p = db.poems.find(p => p.id === id);
    return { rows: p ? [p] : [] };
  }

  // ---------- feed_logs ----------
  if (sql.startsWith('SELECT DISTINCT poem_id FROM feed_logs')) {
    const [user_id] = params;
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const ids = [...new Set(
      db.feed_logs
        .filter(f => f.user_id === user_id && f.shown_at.getTime() > cutoff)
        .map(f => f.poem_id)
    )];
    return { rows: ids.map(poem_id => ({ poem_id })) };
  }

  if (sql.startsWith('INSERT INTO feed_logs')) {
    const [user_id, session_id, poem_id, feed_position, algorithm_version, is_exploration] = params;
    db.feed_logs.push({
      id: uuid(), user_id, session_id, poem_id, feed_position,
      algorithm_version, is_exploration, shown_at: new Date(),
    });
    return { rows: [] };
  }

  // ---------- interactions ----------
  if (sql.startsWith('INSERT INTO interactions')) {
    const [
      user_id, poem_id, session_id, signal_type, signal_value,
      dwell_seconds, scroll_depth, session_position, hour_of_day, day_of_week,
    ] = params;
    db.interactions.push({
      id: uuid(), user_id, poem_id, session_id, signal_type, signal_value,
      dwell_seconds, scroll_depth, session_position, hour_of_day, day_of_week,
      created_at: new Date(),
    });
    return { rows: [] };
  }

  // ---------- health check ----------
  if (sql === 'SELECT 1') {
    return { rows: [{ '?column?': 1 }] };
  }

  throw new Error(`mockPg: no handler for query:\n${sql}\nparams: ${JSON.stringify(params)}`);
}

const fakePool = {
  query,
  on: () => {}, // pool.on('error', ...) no-op
};

module.exports = { fakePool, db, resetDb, seedPoems, uuid };
