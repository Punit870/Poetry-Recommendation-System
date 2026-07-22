// ============================================================
// src/services/scheduler.js
// ============================================================
// Registers the nightly export job using node-cron.
// Started once from app.js when the server boots.
//
// NOTE ON RELIABILITY: this only fires while the Node process
// is alive. The UptimeRobot keep-alive ping (see SETUP.md,
// "Keep-Alive Setup") is what ensures Render doesn't spin the
// server down and silently skip the midnight run.
// ============================================================

const cron = require('node-cron');
const { runExport } = require('./exportService');

function startScheduler() {
  // Warn early if Google Drive credentials are missing so you
  // find out at startup rather than silently at midnight.
  const hasCreds =
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_SERVICE_ACCOUNT_PATH;
  const hasFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  if (!hasCreds || !hasFolderId) {
    console.warn(
      '[scheduler] WARNING: Google Drive credentials not fully configured. ' +
      'Nightly export will be skipped until GOOGLE_SERVICE_ACCOUNT_JSON (or _PATH) ' +
      'and GOOGLE_DRIVE_FOLDER_ID are set. See SETUP.md "Google Drive Setup".'
    );
  }

  // Runs every day at 00:00 server time.
  // Cron format: minute hour day-of-month month day-of-week
  cron.schedule('0 0 * * *', async () => {
    if (!hasCreds || !hasFolderId) {
      console.log('[scheduler] Skipping export — Google Drive not configured.');
      return;
    }
    console.log('[scheduler] Running nightly export job...');
    try {
      await runExport();
      console.log('[scheduler] Nightly export completed.');
    } catch (err) {
      console.error('[scheduler] Nightly export failed:', err.message);
      // Intentionally not re-throwing — a failed export should
      // not crash the whole server. It is logged in export_log
      // (see exportService.js) for later inspection.
    }
  });

  console.log('[scheduler] Nightly export job registered (runs at 00:00 daily).');
}

module.exports = { startScheduler };
