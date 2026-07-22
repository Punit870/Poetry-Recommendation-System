// ============================================================
// scripts/runMigrations.js
// ============================================================
// Runs every .sql file inside /migrations in alphabetical order.
// Safe to run multiple times — the SQL itself uses
// "IF NOT EXISTS" guards so re-running just does nothing new.
//
// USAGE:
//     npm run migrate
// ============================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function runMigrations() {
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort(); // 001_, 002_, ... run in order

  if (files.length === 0) {
    console.log('No migration files found in /migrations.');
    return;
  }

  console.log(`Found ${files.length} migration file(s).`);

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, 'utf8');

    console.log(`\nRunning ${file} ...`);
    try {
      await pool.query(sql);
      console.log(`  -> ${file} applied successfully.`);
    } catch (err) {
      console.error(`  -> FAILED on ${file}:`, err.message);
      process.exit(1);
    }
  }

  console.log('\nAll migrations applied. Your database schema is ready.');
  await pool.end();
}

runMigrations().catch((err) => {
  console.error('Migration runner crashed:', err);
  process.exit(1);
});
