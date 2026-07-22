# Hindi Poetry Recommendation Backend — SETUP GUIDE

Phase 1 backend: data collection layer.  
Node / Express · PostgreSQL · Google Drive nightly export · Render · UptimeRobot.

---

## What This Backend Does

- Serves personalised poem feeds (3 exploit + 1 serendipity + 1 explore)
- Records every user signal: like, dislike, share, skip, save, dwell time, scroll depth, rating
- Updates each user's rasa preference profile (EMA) after every interaction
- Exports interaction data to Google Drive every night at midnight
- Stays alive on Render's free tier via UptimeRobot keep-alive pings

---

## Prerequisites

Install these on your machine before anything else.

| Tool | Version | Install |
|---|---|---|
| Node.js | 18 or higher | https://nodejs.org |
| npm | comes with Node | — |
| Git | any recent | https://git-scm.com |
| PostgreSQL | 14 or higher | https://www.postgresql.org/download |

Confirm they are installed:
```
node -v
npm -v
psql --version
```


---

## Step 1 — Clone and Install

```bash
git clone <your-repo-url>
cd poetry-backend
npm install
```

---

## Step 2 — Create a Local PostgreSQL Database

Open a terminal and connect to PostgreSQL as your superuser:

```bash
psql -U postgres
```

Inside the psql prompt, run:

```sql
CREATE DATABASE poetry_db;
CREATE USER poetry_user WITH PASSWORD 'choose_a_password';
GRANT ALL PRIVILEGES ON DATABASE poetry_db TO poetry_user;
\q
```

---

## Step 3 — Configure Environment Variables

Copy the template:

```bash
cp .env.example .env
```

Open `.env` and fill in these values:

```
DATABASE_URL=postgresql://poetry_user:choose_a_password@localhost:5432/poetry_db
DATABASE_SSL=false
JWT_SECRET=<generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
ALLOWED_ORIGINS=http://localhost:5173
```

Leave the Google Drive variables empty for now — you will fill them in Step 5.

---

## Step 4 — Run Migrations and Import Poems

**Run the schema migration** (creates all 7 tables):

```bash
npm run migrate
```

Expected output:
```
Found 1 migration file(s).
Running 001_initial_schema.sql ...
  -> 001_initial_schema.sql applied successfully.
All migrations applied. Your database schema is ready.
```

**Import your 1845 poems from the CSV:**

```bash
npm run import-poems
```

Expected output:
```
Reading ./data/poems_seed.csv ...
Parsed 1845 rows. Importing into PostgreSQL...
  ... processed 200 / 1845
  ... processed 400 / 1845
  ...
Done. Inserted 1845 new poems, skipped 0 already-imported poems.
Total poems now in database: 1845
```

This is safe to run again — it skips rows already imported.

**Verify the import worked:**

```bash
psql -U poetry_user -d poetry_db -c "SELECT predicted_rasa, COUNT(*) FROM poems GROUP BY predicted_rasa;"
```

Expected:
```
 predicted_rasa | count
----------------+-------
 Shringar       |   639
 Veer           |   603
 Bhakti         |   304
 Hasya          |   299
```

---

## Step 5 — Google Drive Setup (Nightly Export)

This enables the midnight CSV export. Skip this section if you want
to test locally without Google Drive first — the server runs fine
without it (it just logs an error when the cron job fires).

### 5a. Create a Google Cloud project

1. Go to https://console.cloud.google.com
2. Click "New Project", name it `poetry-backend`, click Create
3. Select the project from the top dropdown

### 5b. Enable the Google Drive API

1. Go to APIs & Services → Library
2. Search "Google Drive API"
3. Click it → click Enable

### 5c. Create a service account

1. Go to APIs & Services → Credentials
2. Click "Create Credentials" → "Service Account"
3. Name: `poetry-exporter`, click Create and Continue
4. Skip role assignment, click Done
5. Click the service account email you just created
6. Go to the Keys tab → Add Key → Create New Key → JSON
7. A JSON file downloads — **keep this file safe, never commit it**
8. Save the downloaded file as `google-service-account.json` in the
   project root (it is already in .gitignore)

### 5d. Create a Google Drive folder

1. Go to https://drive.google.com
2. Create a new folder called `poetry-exports`
3. Right-click the folder → Share
4. In the share dialog, paste the service account email address
   (looks like `poetry-exporter@poetry-backend-xxxxx.iam.gserviceaccount.com`)
5. Give it "Editor" access, click Share
6. Open the folder and copy the folder ID from the URL:
   `https://drive.google.com/drive/folders/THIS_IS_THE_FOLDER_ID`

### 5e. Update .env

```
GOOGLE_SERVICE_ACCOUNT_PATH=./google-service-account.json
GOOGLE_DRIVE_FOLDER_ID=paste_the_folder_id_here
```

### 5f. Test the Drive export

```bash
npm run export-now
```

Expected output:
```
Triggering manual export...
No interactions found in the last 24 hours — nothing to export.
```
(No interactions yet is expected — this confirms credentials work.)

After you have real interaction data, this will output:
```
Uploaded interactions_2025-01-15.csv (4823 rows) to Drive. File ID: 1abc...
```

---

## Step 6 — Start the Server Locally

```bash
npm run dev
```

Expected output:
```
Server running on port 5000 (development)
Allowed origins: http://localhost:5173
[scheduler] Nightly export job registered (runs at 00:00 daily).
```

Test the health endpoint:
```bash
curl http://localhost:5000/health
```

Expected:
```json
{"status":"ok","timestamp":"...","database":"connected"}
```

---

## Step 7 — Quick API Test (Local)

**Register a user:**
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","email":"test@test.com","password":"password123"}'
```

Save the `token` from the response.

**Start a session:**
```bash
curl -X POST http://localhost:5000/api/session/start \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"device_type":"desktop"}'
```

Save the `session_id`.

**Get your feed:**
```bash
curl "http://localhost:5000/api/feed?session_id=YOUR_SESSION_ID" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

You should receive 5 poems.

**Record a like:**
```bash
curl -X POST http://localhost:5000/api/interact \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "poem_id": "UUID_FROM_FEED",
    "session_id": "YOUR_SESSION_ID",
    "signal_type": "like",
    "dwell_seconds": 35.5,
    "scroll_depth": 0.9,
    "session_position": 1
  }'
```

---

## Step 8 — Deploy to Render

### 8a. Push your code to GitHub

```bash
git init
git add .
git commit -m "Initial Phase 1 backend"
git remote add origin https://github.com/YOUR_USERNAME/poetry-backend.git
git push -u origin main
```

**Important:** Make sure `.gitignore` is working before pushing:
- `.env` should NOT be in git
- `google-service-account.json` should NOT be in git
- `node_modules/` should NOT be in git

Verify:
```bash
git status
```
None of those files should appear.

### 8b. Create a PostgreSQL database on Render

1. Go to https://dashboard.render.com
2. Click "New" → "PostgreSQL"
3. Name: `poetry-db`
4. Plan: Free
5. Click "Create Database"
6. Wait for it to provision (takes ~2 minutes)
7. Copy the **Internal Database URL** — you will need it in the next step

### 8c. Create a Web Service on Render

1. Click "New" → "Web Service"
2. Connect your GitHub account if not already connected
3. Select your `poetry-backend` repository
4. Fill in:
   - **Name**: `poetry-backend`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: Free

5. Click "Advanced" and add these environment variables one by one:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | paste the Internal Database URL from step 8b |
| `DATABASE_SSL` | `true` |
| `JWT_SECRET` | run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and paste the output |
| `ALLOWED_ORIGINS` | `http://localhost:5173` (update after deploying your frontend to Vercel) |
| `GOOGLE_DRIVE_FOLDER_ID` | your Drive folder ID from Step 5d |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | open `google-service-account.json` in a text editor, select ALL the content, paste it here as a single line |

6. Click "Create Web Service"
7. Watch the build logs — it should say "Build successful" then "Server running on port ..."

### 8d. Run migrations on Render

After your service is deployed, you need to run migrations against
the production database once.

Option A — Render Shell (easiest):
1. In your Render service dashboard, click "Shell"
2. Type: `npm run migrate`
3. Then: `npm run import-poems`

Option B — locally with production DATABASE_URL:
```bash
DATABASE_URL="paste_render_internal_url" DATABASE_SSL=true npm run migrate
DATABASE_URL="paste_render_internal_url" DATABASE_SSL=true npm run import-poems
```

### 8e. Confirm deployment

Visit `https://your-service-name.onrender.com/health`

Expected:
```json
{"status":"ok","timestamp":"...","database":"connected"}
```

---

## Step 9 — Keep-Alive Setup (UptimeRobot)

Render's free tier spins your server down after 15 minutes of no
traffic. This causes a 30-second cold start on the next request and
would silently skip the midnight export. UptimeRobot pings the
server every 5 minutes for free, preventing this entirely.

1. Go to https://uptimerobot.com and create a free account
2. Click "Add New Monitor"
3. Fill in:
   - **Monitor Type**: HTTP(s)
   - **Friendly Name**: `Poetry Backend`
   - **URL**: `https://your-service-name.onrender.com/health`
   - **Monitoring Interval**: 5 minutes
4. Click "Create Monitor"

That's it. UptimeRobot will ping your server every 5 minutes and
alert you by email if it ever goes down. Your server stays warm.

---

## Step 10 — Connect Your Frontend

Once your React frontend is deployed on Vercel, add its URL to the
`ALLOWED_ORIGINS` environment variable on Render:

1. Go to your Render web service
2. Environment tab
3. Change `ALLOWED_ORIGINS` to:
   `http://localhost:5173,https://your-frontend.vercel.app`
4. Click Save — Render redeploys automatically

In your React project, set:
```
VITE_API_URL=https://your-service-name.onrender.com
```

---

## Project File Reference

```
poetry-backend/
├── data/
│   └── poems_seed.csv          your 1845 poems — imported once, never modified
├── migrations/
│   └── 001_initial_schema.sql  all 7 tables — run via npm run migrate
├── scripts/
│   ├── runMigrations.js        runs .sql files in /migrations
│   ├── importPoems.js          reads poems_seed.csv, inserts into poems table
│   └── manualExport.js         triggers a Google Drive export right now
├── src/
│   ├── app.js                  Express entry point, registers all routes
│   ├── config/
│   │   ├── db.js               PostgreSQL connection pool
│   │   └── googleDrive.js      Google Drive API client
│   ├── middleware/
│   │   └── auth.js             JWT verification for protected routes
│   ├── routes/
│   │   ├── auth.js             POST /api/auth/register  POST /api/auth/login
│   │   ├── sessions.js         POST /api/session/start  POST /api/session/end
│   │   ├── feed.js             GET  /api/feed
│   │   ├── interactions.js     POST /api/interact
│   │   ├── poems.js            GET  /api/poems  GET /api/poems/:id
│   │   ├── profile.js          GET  /api/profile
│   │   └── health.js           GET  /health  (UptimeRobot pings this)
│   ├── services/
│   │   ├── profileService.js   EMA rasa profile update logic
│   │   ├── feedService.js      3+1+1 rule-based feed builder
│   │   ├── signalService.js    validates and records user signals
│   │   ├── exportService.js    builds CSV and uploads to Google Drive
│   │   └── scheduler.js        registers the nightly midnight cron job
│   └── utils/
│       ├── cache.js            in-process Map cache (replaces Redis for Phase 1)
│       └── timeBuckets.js      hour → bucket (0-3) + TIME_RASA_PRIOR values
├── .env.example                template — copy to .env and fill in values
├── .gitignore                  ensures .env and key files are never committed
└── package.json
```

---

## API Endpoints Quick Reference

All `/api/*` endpoints require `Authorization: Bearer <token>` header
except `/api/poems` (public browse) and `/health`.

| Method | Path | Body / Params | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | `{username, email, password}` | Create account |
| POST | `/api/auth/login` | `{username, password}` | Get token |
| POST | `/api/session/start` | `{device_type}` | Start session, get session_id |
| POST | `/api/session/end` | `{session_id}` | Close session |
| GET | `/api/feed` | `?session_id=uuid` | Get 5 personalised poems |
| POST | `/api/interact` | see below | Record any signal |
| GET | `/api/poems` | `?rasa=veer&limit=10` | Browse poems |
| GET | `/api/poems/:id` | — | Single poem |
| GET | `/api/profile` | — | Your rasa profile |
| GET | `/health` | — | Server + DB health check |

**POST /api/interact body:**
```json
{
  "poem_id": "uuid",
  "session_id": "uuid",
  "signal_type": "like",
  "signal_value": null,
  "dwell_seconds": 42.3,
  "scroll_depth": 0.85,
  "session_position": 2
}
```

Valid `signal_type` values:
`like` `dislike` `share` `skip` `save` `read_full` `read_partial` `auto_skip` `rating`

For `rating`, set `signal_value` to 1–5. For all others, `signal_value` is null.

---

## Common Errors and Fixes

**`ECONNREFUSED 127.0.0.1:5432`**
PostgreSQL is not running locally. Start it:
- Mac (Homebrew): `brew services start postgresql`
- Linux: `sudo service postgresql start`
- Windows: Start PostgreSQL from Services or pgAdmin

**`password authentication failed for user "poetry_user"`**
The password in your `DATABASE_URL` does not match what you set in
psql. Re-run the CREATE USER command or use your postgres superuser.

**`relation "users" does not exist`**
Migrations haven't been run yet. Run: `npm run migrate`

**`no poems in feed response`**
Poems haven't been imported yet. Run: `npm run import-poems`

**`Google credentials not configured`**
Either `GOOGLE_SERVICE_ACCOUNT_PATH` or `GOOGLE_SERVICE_ACCOUNT_JSON`
must be set. The server still starts and serves requests — only the
nightly export fails. Set the variable when you are ready for exports.

**`Origin X not allowed by CORS`**
Add your frontend URL to `ALLOWED_ORIGINS` in `.env` (local) or in
Render environment variables (production). Comma-separate multiple URLs.

**Render deploy shows "Build failed"**
Check the build logs. Most common cause: a missing environment variable.
Make sure all variables from `.env.example` are set in Render.

---

## What Comes Next (Phase 2 and 3)

Once you have real users and interaction data:

**Phase 2 — Statistical analysis**
Connect to the Render database from your local machine and run
analytical queries in Python:
```python
import pandas as pd, psycopg2
conn = psycopg2.connect("your_render_external_db_url")
df = pd.read_sql("SELECT * FROM interactions", conn)
# Validate TIME_RASA_PRIOR assumptions, measure real signal weights
```

**Phase 3 — Two-tower model training**
When you have 25,000+ interaction rows:
```python
df = pd.read_sql("""
    SELECT i.*, p.hasya_score, p.bhakti_score, p.shringar_score, p.veer_score,
           up.h_score as user_h, up.b_score as user_b,
           up.s_score as user_s, up.v_score as user_v
    FROM interactions i
    JOIN poems p ON i.poem_id = p.id
    JOIN user_profiles up ON i.user_id = up.user_id
""", conn)
# Feed df into your existing Python two-tower training code
```

Add a Python FastAPI `ml-service/` folder at that point.
Node's `feedService.js` will call it via HTTP and fall back to
`rule_v1` if it is unavailable.
