// ============================================================
// scripts/manualExport.js
// ============================================================
// Lets you trigger a Google Drive export immediately, without
// waiting for the midnight cron job. Useful for:
//   - testing your Google Drive credentials are set up correctly
//   - pulling an export on demand for inspection
//
// USAGE:
//     npm run export-now
// ============================================================

require('dotenv').config();
const { runExport } = require('../src/services/exportService');

async function main() {
  console.log('Triggering manual export...');
  try {
    const result = await runExport();
    if (result.skipped) {
      console.log('No interactions found in the last 24 hours — nothing to export.');
    } else {
      console.log(`Success. Exported ${result.rowCount} rows. Drive file ID: ${result.driveFileId}`);
    }
  } catch (err) {
    console.error('Manual export failed:', err.message);
    process.exit(1);
  }
  process.exit(0);
}

main();
