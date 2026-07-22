// ============================================================
// src/services/exportService.js
// ============================================================
// Generates a daily snapshot of interaction data, formatted for
// Phase 3 model training, and uploads it to Google Drive.
//
// IMPORTANT CONTEXT (matches earlier discussion in this project):
// PostgreSQL remains the live source of truth at all times. This
// export is a convenience snapshot for manual inspection and as
// a backup — NOT the primary way Phase 3 will read training data.
// In Phase 3, Python should query PostgreSQL directly with
// pd.read_sql() for the freshest data. This nightly Drive export
// exists so you (a human) can open a CSV and look at it, and as
// an extra safety copy of your data outside the database.
// ============================================================

const { query } = require('../config/db');
const { getDriveClient } = require('../config/googleDrive');
const { Readable } = require('stream');

/**
 * Pulls every interaction since the given start date, joined
 * with the poem's rasa scores and the user's profile snapshot
 * AT THE TIME the row is exported (i.e. current profile state,
 * not a true point-in-time snapshot — documented limitation,
 * acceptable for Phase 1/2 inspection purposes).
 */
async function fetchInteractionRows(sinceDate) {
  const result = await query(
    `SELECT
       i.id                AS interaction_id,
       i.user_id,
       i.poem_id,
       p.poem_id_csv,
       i.session_id,
       i.signal_type,
       i.signal_value,
       i.dwell_seconds,
       i.scroll_depth,
       i.session_position,
       i.hour_of_day,
       i.day_of_week,
       i.created_at,
       p.hasya_score,
       p.bhakti_score,
       p.shringar_score,
       p.veer_score,
       p.predicted_rasa,
       up.h_score          AS user_h_score,
       up.b_score          AS user_b_score,
       up.s_score          AS user_s_score,
       up.v_score          AS user_v_score
     FROM interactions i
     JOIN poems p          ON i.poem_id = p.id
     LEFT JOIN user_profiles up ON i.user_id = up.user_id
     WHERE i.created_at >= $1
     ORDER BY i.created_at ASC`,
    [sinceDate]
  );
  return result.rows;
}

/**
 * Converts an array of row objects into CSV text.
 * Handles commas/quotes/newlines inside Hindi poem-adjacent
 * text fields safely (none of these columns contain poem text
 * itself, but signal_type etc. are still escaped defensively).
 */
function rowsToCsv(rows) {
  if (rows.length === 0) return '';

  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(','));
  }
  return lines.join('\n');
}

/**
 * Uploads CSV text to the configured Google Drive folder.
 * Returns the new file's Drive ID.
 */
async function uploadToDrive(csvContent, filename) {
  const drive = getDriveClient();

  // googleapis expects a readable stream for media uploads,
  // not a raw string — wrap it.
  const bodyStream = Readable.from([csvContent]);

  const response = await drive.files.create({
    requestBody: {
      name: filename,
      parents: [process.env.GOOGLE_DRIVE_FOLDER_ID],
    },
    media: {
      mimeType: 'text/csv',
      body: bodyStream,
    },
    fields: 'id',
  });

  return response.data.id;
}

/**
 * Full export pipeline: query -> CSV -> upload -> log result.
 * Exports interactions from the last 24 hours by default (this
 * is what the nightly cron job calls). Pass a custom sinceDate
 * for manual/backfill exports.
 */
async function runExport(sinceDate = null) {
  // Guarantee since is always a real Date object regardless of
  // what the caller passes. new Date(aDate) is a no-op clone.
  const since = sinceDate instanceof Date
    ? sinceDate
    : new Date(Date.now() - 24 * 60 * 60 * 1000);
  const exportDate = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const filename = `interactions_${exportDate}.csv`;

  try {
    const rows = await fetchInteractionRows(since);

    if (rows.length === 0) {
      console.log(`[export] No interactions found since ${since.toISOString()}. Skipping upload.`);
      await query(
        `INSERT INTO export_log (export_date, filename, row_count, status)
         VALUES ($1, $2, 0, 'success')`,
        [exportDate, filename]
      );
      return { skipped: true, rowCount: 0 };
    }

    const csv = rowsToCsv(rows);
    const driveFileId = await uploadToDrive(csv, filename);

    await query(
      `INSERT INTO export_log (export_date, filename, row_count, drive_file_id, status)
       VALUES ($1, $2, $3, $4, 'success')`,
      [exportDate, filename, rows.length, driveFileId]
    );

    console.log(`[export] Uploaded ${filename} (${rows.length} rows) to Drive. File ID: ${driveFileId}`);
    return { skipped: false, rowCount: rows.length, driveFileId };

  } catch (err) {
    console.error('[export] Export failed:', err.message);
    await query(
      `INSERT INTO export_log (export_date, filename, row_count, status, error_message)
       VALUES ($1, $2, 0, 'failed', $3)`,
      [exportDate, filename, err.message]
    );
    throw err;
  }
}

module.exports = { runExport, fetchInteractionRows, rowsToCsv };
