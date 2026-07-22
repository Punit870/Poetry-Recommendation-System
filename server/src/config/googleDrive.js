// ============================================================
// src/config/googleDrive.js
// ============================================================
// Sets up an authenticated Google Drive client used by
// exportService.js to upload nightly CSV files.
//
// Supports TWO ways of providing credentials (see .env.example):
//   - GOOGLE_SERVICE_ACCOUNT_PATH  -> path to a local JSON key file
//   - GOOGLE_SERVICE_ACCOUNT_JSON  -> the JSON key file content,
//                                     pasted directly as an env var
//                                     (this is what you use on Render,
//                                     since Render has no persistent
//                                     file uploads for secrets)
// ============================================================

const fs = require('fs');
const { google } = require('googleapis');

function loadCredentials() {
  // Option B first: Render-style inline JSON env var.
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    } catch (err) {
      throw new Error(
        'GOOGLE_SERVICE_ACCOUNT_JSON is set but is not valid JSON. ' +
        'Make sure you pasted the ENTIRE file content, including the ' +
        'opening { and closing }.'
      );
    }
  }

  // Option A: local file path.
  if (process.env.GOOGLE_SERVICE_ACCOUNT_PATH) {
    const filePath = process.env.GOOGLE_SERVICE_ACCOUNT_PATH;
    if (!fs.existsSync(filePath)) {
      throw new Error(
        `GOOGLE_SERVICE_ACCOUNT_PATH points to "${filePath}" but that ` +
        'file does not exist. Did you download the service account ' +
        'key and save it there? See SETUP.md "Google Drive Setup".'
      );
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  throw new Error(
    'No Google credentials configured. Set either ' +
    'GOOGLE_SERVICE_ACCOUNT_PATH (local) or GOOGLE_SERVICE_ACCOUNT_JSON ' +
    '(Render) in your .env file. See SETUP.md "Google Drive Setup".'
  );
}

let driveClient = null;

/**
 * Returns a cached, authenticated Google Drive API client.
 * The client is created once and reused — creating a new auth
 * client on every export would be wasteful.
 */
function getDriveClient() {
  if (driveClient) return driveClient;

  const credentials = loadCredentials();

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });

  driveClient = google.drive({ version: 'v3', auth });
  return driveClient;
}

module.exports = { getDriveClient };
