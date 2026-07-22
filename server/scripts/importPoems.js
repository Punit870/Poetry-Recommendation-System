// ============================================================
// scripts/importPoems.js
// ============================================================
// One-time import of your existing poem CSV into PostgreSQL.
//
// USAGE:
//     npm run import-poems
//
// This reads data/poems_seed.csv (already placed in this repo
// for you) and inserts every row into the poems table. Safe to
// run more than once — uses ON CONFLICT DO NOTHING keyed on
// poem_id_csv, so re-running just skips rows already imported.
//
// IF YOU UPDATE YOUR CSV LATER: this script only adds new rows,
// it does not update existing ones. If you need to refresh
// scores for poems already imported, either clear the poems
// table first or extend this script with an UPDATE branch.
// ============================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

const CSV_PATH = path.join(__dirname, '..', 'data', 'poems_seed.csv');

async function importPoems() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`CSV not found at ${CSV_PATH}`);
    console.error('Make sure data/poems_seed.csv exists before running this script.');
    process.exit(1);
  }

  console.log(`Reading ${CSV_PATH} ...`);
  let raw = fs.readFileSync(CSV_PATH, 'utf8');

  // Strip a UTF-8 byte-order-mark if present. Some spreadsheet
  // tools (Excel especially) save CSVs with a BOM at the very
  // start of the file. If left in place, it silently attaches
  // itself to the first column's name (e.g. "\uFEFFPoem_ID"
  // instead of "Poem_ID"), which makes every row.Poem_ID lookup
  // below return undefined. This one line prevents that entire
  // class of bug.
  if (raw.charCodeAt(0) === 0xFEFF) {
    raw = raw.slice(1);
  }

  const rows = parse(raw, {
    columns: true,
    skip_empty_lines: true,
  });

  console.log(`Parsed ${rows.length} rows. Importing into PostgreSQL...`);

  let inserted = 0;
  let skipped = 0;

  for (const row of rows) {
    // Expected CSV columns, matching your original file exactly:
    // Poem_ID, Poem, Hasya_Score, Bhakti_Score, Shringar_Score, Veer_Score, Predicted_Rasa
    const poemIdCsv = parseInt(row.Poem_ID, 10);
    const content = row.Poem;
    const hasya = parseFloat(row.Hasya_Score);
    const bhakti = parseFloat(row.Bhakti_Score);
    const shringar = parseFloat(row.Shringar_Score);
    const veer = parseFloat(row.Veer_Score);
    const predictedRasa = row.Predicted_Rasa;
    const wordCount = content.trim().split(/\s+/).length;

    const result = await pool.query(
      `INSERT INTO poems
         (poem_id_csv, content, hasya_score, bhakti_score,
          shringar_score, veer_score, predicted_rasa, word_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (poem_id_csv) DO NOTHING
       RETURNING id`,
      [poemIdCsv, content, hasya, bhakti, shringar, veer, predictedRasa, wordCount]
    );

    if (result.rows.length > 0) {
      inserted++;
    } else {
      skipped++;
    }

    if ((inserted + skipped) % 200 === 0) {
      console.log(`  ... processed ${inserted + skipped} / ${rows.length}`);
    }
  }

  console.log(`\nDone. Inserted ${inserted} new poems, skipped ${skipped} already-imported poems.`);

  const countCheck = await pool.query('SELECT COUNT(*) FROM poems');
  console.log(`Total poems now in database: ${countCheck.rows[0].count}`);

  await pool.end();
}

importPoems().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
