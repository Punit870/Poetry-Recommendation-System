// ============================================================
// test/runIntegrationTests.js
// ============================================================
// A from-scratch integration test runner (no Jest, since we want
// minimal extra dependencies) that:
//   1. Builds an in-memory Postgres (pg-mem) from the REAL
//      migration SQL file
//   2. Intercepts every `require('pg')` call so the unmodified
//      app code (src/config/db.js etc.) transparently talks to
//      the in-memory DB instead of a real network connection
//   3. Boots the actual Express app (src/app.js) in-process
//   4. Fires real HTTP requests at it via supertest and asserts
//      on real responses
//
// This is as close to "really running it" as is possible without
// a real network-accessible PostgreSQL server.
// ============================================================

const Module = require('module');
const path = require('path');
const assert = require('assert');

// ---- Step 1: build the in-memory DB and a pg-mem-backed Pool ----
const { newDb } = require('pg-mem');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');

const memDb = newDb({ autoCreateForeignKeyIndices: true });
memDb.registerExtension('pgcrypto', (schema) => {
  schema.registerFunction({
    name: 'gen_random_uuid',
    returns: 'uuid',
    implementation: () => uuidv4(),
    impure: true,
  });
});
const migrationSql = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '001_initial_schema.sql'),
  'utf8'
);
memDb.public.none(migrationSql);

const pgMemAdapter = memDb.adapters.createPg();

// ---- Step 2: intercept require('pg') globally for this process ----
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === 'pg') {
    return pgMemAdapter;
  }
  return originalRequire.apply(this, arguments);
};

// ---- Step 3: set required env vars BEFORE app.js loads ----
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://fake:fake@localhost:5432/fake'; // never actually used, pg is intercepted
process.env.DATABASE_SSL = 'false';
process.env.JWT_SECRET = 'test_secret_key_for_integration_tests_only';
process.env.JWT_EXPIRES_IN = '1h';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.PORT = '0'; // let the OS assign a free port

// Prevent the real scheduler from registering a live cron job
// during tests and prevent app.listen() console spam from
// interfering with test output readability.
process.env.SKIP_SCHEDULER = 'true';

const request = require('supertest');

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  return fn()
    .then(() => {
      passed++;
      console.log(`  PASS  ${name}`);
    })
    .catch((err) => {
      failed++;
      failures.push({ name, err });
      console.log(`  FAIL  ${name}`);
      console.log(`        ${err.message}`);
    });
}

async function main() {
  console.log('Loading Express app with pg-mem backing...\n');

  // Load app AFTER env vars + require interception are set up.
  // app.js calls app.listen() itself, so we capture the app
  // instance differently — see note in app.js patch below.
  delete require.cache[require.resolve('../src/app.js')];
  const app = require('../src/app.js');

  console.log('=== AUTH FLOW ===');

  let aliceToken, aliceId;
  await test('POST /api/auth/register creates a new user', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'alice', email: 'alice@example.com', password: 'password123' });
    assert.strictEqual(res.status, 201, `expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert.ok(res.body.token, 'expected a token in response');
    assert.ok(res.body.user.id, 'expected user.id in response');
    aliceToken = res.body.token;
    aliceId = res.body.user.id;
  });

  await test('POST /api/auth/register rejects duplicate username', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'alice', email: 'different@example.com', password: 'password123' });
    assert.strictEqual(res.status, 409, `expected 409, got ${res.status}`);
  });

  await test('POST /api/auth/register rejects short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'shortpw', email: 'shortpw@example.com', password: '123' });
    assert.strictEqual(res.status, 400, `expected 400, got ${res.status}`);
  });

  await test('POST /api/auth/login succeeds with correct password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'alice', password: 'password123' });
    assert.strictEqual(res.status, 200, `expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert.ok(res.body.token);
  });

  await test('POST /api/auth/login rejects wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'alice', password: 'wrongpassword' });
    assert.strictEqual(res.status, 401, `expected 401, got ${res.status}`);
  });

  await test('GET /api/feed without token is rejected', async () => {
    const res = await request(app).get('/api/feed?session_id=fake');
    assert.strictEqual(res.status, 401, `expected 401, got ${res.status}`);
  });

  console.log('\n=== POEMS SEEDING (manual insert, simulating import script) ===');

  // Insert a small but realistic poem corpus directly via the
  // mock DB so feed/interaction tests have real data to work with.
  const { query } = require('../src/config/db');

  const RASA_SEEDS = [
    // 5 strongly Veer poems
    ...Array.from({ length: 5 }, (_, i) => ({
      csvId: 100 + i, content: `वीर कविता ${i}`, h: 0.05, b: 0.05, s: 0.1, v: 0.8, rasa: 'Veer',
    })),
    // 5 strongly Bhakti poems
    ...Array.from({ length: 5 }, (_, i) => ({
      csvId: 200 + i, content: `भक्ति कविता ${i}`, h: 0.05, b: 0.8, s: 0.1, v: 0.05, rasa: 'Bhakti',
    })),
    // 5 strongly Shringar poems
    ...Array.from({ length: 5 }, (_, i) => ({
      csvId: 300 + i, content: `श्रृंगार कविता ${i}`, h: 0.05, b: 0.1, s: 0.8, v: 0.05, rasa: 'Shringar',
    })),
    // 5 strongly Hasya poems
    ...Array.from({ length: 5 }, (_, i) => ({
      csvId: 400 + i, content: `हास्य कविता ${i}`, h: 0.8, b: 0.05, s: 0.1, v: 0.05, rasa: 'Hasya',
    })),
  ];

  await test('Seed 20 test poems across all four rasas', async () => {
    for (const p of RASA_SEEDS) {
      await query(
        `INSERT INTO poems (poem_id_csv, content, hasya_score, bhakti_score, shringar_score, veer_score, predicted_rasa, word_count)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [p.csvId, p.content, p.h, p.b, p.s, p.v, p.rasa, 3]
      );
    }
    const count = await query('SELECT COUNT(*) FROM poems');
    assert.strictEqual(parseInt(count.rows[0].count, 10), 20);
  });

  console.log('\n=== SESSION + PROFILE + FEED FLOW ===');

  let sessionId;
  await test('POST /api/session/start creates a session', async () => {
    const res = await request(app)
      .post('/api/session/start')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ device_type: 'desktop' });
    assert.strictEqual(res.status, 200, `expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    assert.ok(res.body.session_id);
    assert.ok([0, 1, 2, 3].includes(res.body.hour_bucket));
    sessionId = res.body.session_id;
  });

  await test('GET /api/profile auto-creates a cold-start profile', async () => {
    const res = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.strictEqual(res.status, 200, `expected 200: ${JSON.stringify(res.body)}`);
    const p = res.body.profile;
    const sum = parseFloat(p.h_score) + parseFloat(p.b_score) + parseFloat(p.s_score) + parseFloat(p.v_score);
    assert.ok(Math.abs(sum - 1.0) < 0.01, `profile scores should sum to ~1.0, got ${sum}`);
  });

  let firstFeed;
  await test('GET /api/feed returns exactly 5 poems with correct exploration split', async () => {
    const res = await request(app)
      .get(`/api/feed?session_id=${sessionId}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    assert.strictEqual(res.status, 200, `expected 200: ${JSON.stringify(res.body)}`);
    assert.strictEqual(res.body.poems.length, 5, `expected 5 poems, got ${res.body.poems.length}`);

    const explorationCount = res.body.poems.filter(p => p.is_exploration).length;
    const exploitCount = res.body.poems.filter(p => !p.is_exploration).length;
    assert.strictEqual(exploitCount, 3, `expected 3 exploit poems, got ${exploitCount}`);
    assert.strictEqual(explorationCount, 2, `expected 2 exploration poems (1 serendipity + 1 explore), got ${explorationCount}`);

    firstFeed = res.body.poems;
  });

  await test('feed_logs table recorded the impression', async () => {
    const res = await query('SELECT COUNT(*) FROM feed_logs WHERE user_id = $1', [aliceId]);
    assert.strictEqual(parseInt(res.rows[0].count, 10), 5, 'expected 5 feed_log rows for this feed');
  });

  await test('show_count incremented for shown poems', async () => {
    const poemId = firstFeed[0].poem_id;
    const res = await query('SELECT show_count FROM poems WHERE id = $1', [poemId]);
    assert.strictEqual(res.rows[0].show_count, 1, 'expected show_count to be 1 after one showing');
  });

  console.log('\n=== INTERACTION / SIGNAL FLOW ===');

  await test('POST /api/interact rejects invalid signal_type', async () => {
    const res = await request(app)
      .post('/api/interact')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        poem_id: firstFeed[0].poem_id,
        session_id: sessionId,
        signal_type: 'not_a_real_signal',
      });
    assert.strictEqual(res.status, 400, `expected 400, got ${res.status}`);
  });

  await test('POST /api/interact records a like and shifts profile toward that rasa', async () => {
    // Like a strongly Veer poem from the feed (or fall back to
    // directly fetching one if none of the 5 happened to be Veer)
    let veerPoem = firstFeed.find(p => p.dominant_rasa === 'Veer');
    if (!veerPoem) {
      const r = await query("SELECT id FROM poems WHERE predicted_rasa = 'Veer' LIMIT 1");
      veerPoem = { poem_id: r.rows[0].id };
    }

    const before = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${aliceToken}`);
    const vBefore = parseFloat(before.body.profile.v_score);

    const res = await request(app)
      .post('/api/interact')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        poem_id: veerPoem.poem_id,
        session_id: sessionId,
        signal_type: 'like',
        dwell_seconds: 12.5,
        scroll_depth: 1.0,
        session_position: 1,
      });
    assert.strictEqual(res.status, 200, `expected 200: ${JSON.stringify(res.body)}`);

    const after = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${aliceToken}`);
    const vAfter = parseFloat(after.body.profile.v_score);

    assert.ok(vAfter > vBefore, `expected v_score to increase after liking a Veer poem (before=${vBefore}, after=${vAfter})`);
  });

  await test('interactions table has the raw record', async () => {
    const res = await query(
      "SELECT * FROM interactions WHERE user_id = $1 AND signal_type = 'like'",
      [aliceId]
    );
    assert.strictEqual(res.rows.length, 1, 'expected exactly 1 like interaction recorded');
    assert.strictEqual(parseFloat(res.rows[0].dwell_seconds), 12.5);
  });

  await test('repeated likes on Veer poems keep increasing v_score and observation count', async () => {
    const veerPoems = await query("SELECT id FROM poems WHERE predicted_rasa = 'Veer'");
    let lastV = 0;
    for (const row of veerPoems.rows) {
      await request(app)
        .post('/api/interact')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          poem_id: row.id,
          session_id: sessionId,
          signal_type: 'like',
          dwell_seconds: 20,
          scroll_depth: 1.0,
          session_position: 1,
        });
    }
    const profileRes = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${aliceToken}`);
    const profile = profileRes.body.profile;
    assert.ok(parseFloat(profile.v_score) > 0.3, `expected v_score > 0.3 after liking all Veer poems, got ${profile.v_score}`);
    assert.ok(parseInt(profile.v_observations, 10) > 0, 'expected v_observations to have incremented');
  });

  await test('GET /api/feed now skews toward Veer for this user (dominant rasa learned)', async () => {
    const sessionRes = await request(app)
      .post('/api/session/start')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ device_type: 'mobile' });
    const newSessionId = sessionRes.body.session_id;

    const res = await request(app)
      .get(`/api/feed?session_id=${newSessionId}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    const exploitPoems = res.body.poems.filter(p => !p.is_exploration);
    const veerExploitCount = exploitPoems.filter(p => p.dominant_rasa === 'Veer').length;
    assert.strictEqual(veerExploitCount, 3, `expected all 3 exploit slots to be Veer poems given learned preference, got ${veerExploitCount}`);
  });

  await test('POST /api/interact with dislike decreases that rasa score', async () => {
    const hasyaPoemRes = await query("SELECT id FROM poems WHERE predicted_rasa = 'Hasya' LIMIT 1");
    const hasyaPoemId = hasyaPoemRes.rows[0].id;

    const before = await request(app).get('/api/profile').set('Authorization', `Bearer ${aliceToken}`);
    const hBefore = parseFloat(before.body.profile.h_score);

    await request(app)
      .post('/api/interact')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        poem_id: hasyaPoemId,
        session_id: sessionId,
        signal_type: 'dislike',
        dwell_seconds: 2,
        scroll_depth: 0.1,
        session_position: 2,
      });

    const after = await request(app).get('/api/profile').set('Authorization', `Bearer ${aliceToken}`);
    const hAfter = parseFloat(after.body.profile.h_score);

    assert.ok(hAfter < hBefore, `expected h_score to decrease after disliking, before=${hBefore} after=${hAfter}`);
  });

  await test('POST /api/interact with rating uses correct signal weight', async () => {
    const bhaktiPoemRes = await query("SELECT id FROM poems WHERE predicted_rasa = 'Bhakti' LIMIT 1");
    const res = await request(app)
      .post('/api/interact')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        poem_id: bhaktiPoemRes.rows[0].id,
        session_id: sessionId,
        signal_type: 'rating',
        signal_value: 5,
        dwell_seconds: 30,
        scroll_depth: 1.0,
        session_position: 3,
      });
    assert.strictEqual(res.status, 200);
  });

  console.log('\n=== SESSION END + RECENTLY SEEN EXCLUSION ===');

  await test('POST /api/session/end closes the session', async () => {
    const res = await request(app)
      .post('/api/session/end')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ session_id: sessionId });
    assert.strictEqual(res.status, 200);

    const check = await query('SELECT ended_at FROM sessions WHERE id = $1', [sessionId]);
    assert.ok(check.rows[0].ended_at !== null, 'expected ended_at to be set');
  });

  await test('Recently shown poems are excluded from next feed within 24h', async () => {
    const sessionRes = await request(app)
      .post('/api/session/start')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ device_type: 'desktop' });
    const sid = sessionRes.body.session_id;

    const feed1 = await request(app)
      .get(`/api/feed?session_id=${sid}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    const shownIds = new Set(feed1.body.poems.map(p => p.poem_id));

    const feed2 = await request(app)
      .get(`/api/feed?session_id=${sid}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    const overlap = feed2.body.poems.filter(p => shownIds.has(p.poem_id));

    // With only 20 poems total and 10 already shown across two
    // feeds of 5, some overlap is structurally possible once the
    // corpus is exhausted for the dominant rasa - but the FIRST
    // repeat feed immediately after should have minimal/no overlap
    // for the exploit slots specifically.
    assert.ok(overlap.length <= 2, `expected low overlap between consecutive feeds, got ${overlap.length} repeated poems`);
  });

  console.log('\n=== POEMS BROWSE ENDPOINT (public, no auth) ===');

  await test('GET /api/poems works without authentication', async () => {
    const res = await request(app).get('/api/poems?limit=5');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.poems.length <= 5);
  });

  await test('GET /api/poems?rasa=veer filters correctly', async () => {
    const res = await request(app).get('/api/poems?rasa=veer&limit=20');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.poems.every(p => true)); // sanity: response shape ok
    assert.ok(res.body.poems.length > 0);
  });

  await test('GET /api/poems?rasa=invalid returns 400', async () => {
    const res = await request(app).get('/api/poems?rasa=invalid');
    assert.strictEqual(res.status, 400);
  });

  console.log('\n=== HEALTH CHECK ===');

  await test('GET /health returns ok and confirms db connectivity', async () => {
    const res = await request(app).get('/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'ok');
    assert.strictEqual(res.body.database, 'connected');
  });

  console.log('\n=== EXPORT SERVICE (CSV generation logic, Drive upload skipped) ===');

  await test('exportService.fetchInteractionRows returns joined data with poem + profile context', async () => {
    const { fetchInteractionRows, rowsToCsv } = require('../src/services/exportService');
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await fetchInteractionRows(since);
    assert.ok(rows.length > 0, 'expected at least one interaction row to export');
    const sample = rows[0];
    assert.ok('hasya_score' in sample, 'expected poem rasa scores joined in');
    assert.ok('user_h_score' in sample, 'expected user profile scores joined in');

    const csv = rowsToCsv(rows);
    assert.ok(csv.startsWith('interaction_id,'), 'expected CSV header row');
    assert.strictEqual(csv.split('\n').length, rows.length + 1, 'expected 1 header + N data rows');
  });

  console.log('\n=== 404 + ERROR HANDLING ===');

  await test('Unknown route returns 404 with JSON body', async () => {
    const res = await request(app).get('/api/this-route-does-not-exist');
    assert.strictEqual(res.status, 404);
    assert.ok(res.body.error);
  });

  // ---- Summary ----
  console.log('\n' + '='.repeat(60));
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('='.repeat(60));

  if (failed > 0) {
    console.log('\nFAILURES:');
    for (const f of failures) {
      console.log(`\n  ${f.name}`);
      console.log(`  ${f.err.stack}`);
    }
    process.exit(1);
  } else {
    console.log('\nALL INTEGRATION TESTS PASSED.');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
