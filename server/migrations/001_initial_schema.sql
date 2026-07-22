-- ============================================================
-- MIGRATION 001 — INITIAL SCHEMA
-- ============================================================
-- This file creates every table needed for Phase 1.
-- It is run once via "npm run migrate" (see scripts/runMigrations.js).
-- Running it again is safe — every statement uses
-- IF NOT EXISTS / ON CONFLICT style guards.
-- ============================================================

-- Needed for gen_random_uuid() below.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ----------------------------------------------------------
-- TABLE 1: users
-- Every person who signs up to read poems.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(50) UNIQUE NOT NULL,
    email         VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    last_seen     TIMESTAMPTZ
);


-- ----------------------------------------------------------
-- TABLE 2: poems
-- Your existing CSV (poems_seed.csv) is imported into this
-- table ONCE via "npm run import-poems". After that this
-- table is never modified except for show_count increments.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS poems (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    poem_id_csv    INT UNIQUE NOT NULL,         -- original Poem_ID from your CSV (1-1845)
    content        TEXT NOT NULL,                -- full Hindi poem text
    hasya_score    FLOAT CHECK (hasya_score    BETWEEN 0 AND 1),
    bhakti_score   FLOAT CHECK (bhakti_score   BETWEEN 0 AND 1),
    shringar_score FLOAT CHECK (shringar_score BETWEEN 0 AND 1),
    veer_score     FLOAT CHECK (veer_score     BETWEEN 0 AND 1),
    predicted_rasa VARCHAR(20) NOT NULL,          -- 'Hasya' | 'Bhakti' | 'Shringar' | 'Veer'
    word_count     INT,                           -- computed at import time
    show_count     INT DEFAULT 0,                 -- incremented every time poem appears in a feed
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_poems_rasa      ON poems(predicted_rasa);
CREATE INDEX IF NOT EXISTS idx_poems_hasya     ON poems(hasya_score    DESC);
CREATE INDEX IF NOT EXISTS idx_poems_bhakti    ON poems(bhakti_score   DESC);
CREATE INDEX IF NOT EXISTS idx_poems_shringar  ON poems(shringar_score DESC);
CREATE INDEX IF NOT EXISTS idx_poems_veer      ON poems(veer_score     DESC);
CREATE INDEX IF NOT EXISTS idx_poems_showcount ON poems(show_count     ASC);


-- ----------------------------------------------------------
-- TABLE 3: sessions
-- One row per "app open". Created at /api/session/start,
-- closed at /api/session/end.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    started_at       TIMESTAMPTZ DEFAULT NOW(),
    ended_at         TIMESTAMPTZ,                 -- NULL while session is still active
    device_type      VARCHAR(20),                 -- 'mobile' | 'desktop' | 'tablet'
    hour_bucket      SMALLINT NOT NULL,            -- 0=night 1=morning 2=afternoon 3=evening
    total_poems_seen SMALLINT DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_time ON sessions(started_at);


-- ----------------------------------------------------------
-- TABLE 4: interactions
-- THE MOST IMPORTANT TABLE. Every like, dislike, share, skip,
-- dwell measurement, and rating becomes one row here.
-- This table is never deleted from. It is the raw material
-- for Phase 2 analysis and Phase 3 model training.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS interactions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    poem_id          UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
    session_id       UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    signal_type      VARCHAR(20) NOT NULL,
        -- allowed values (enforced in application code, see signalService.js):
        -- 'like', 'dislike', 'share', 'skip', 'save',
        -- 'read_full', 'read_partial', 'auto_skip', 'rating'
    signal_value     FLOAT,                        -- rating: 1.0-5.0 | others: NULL
    dwell_seconds    FLOAT,                         -- always sent, even for skips
    scroll_depth     FLOAT,                         -- 0.0 to 1.0
    session_position SMALLINT,                      -- 1st, 2nd, 3rd... poem in that feed
    hour_of_day      SMALLINT,                      -- 0-23, denormalised for fast GROUP BY
    day_of_week      SMALLINT,                      -- 0=Monday .. 6=Sunday
    created_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inter_user    ON interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_inter_poem    ON interactions(poem_id);
CREATE INDEX IF NOT EXISTS idx_inter_session ON interactions(session_id);
CREATE INDEX IF NOT EXISTS idx_inter_signal  ON interactions(signal_type);
CREATE INDEX IF NOT EXISTS idx_inter_hour    ON interactions(hour_of_day);
CREATE INDEX IF NOT EXISTS idx_inter_time    ON interactions(created_at);


-- ----------------------------------------------------------
-- TABLE 5: user_profiles
-- One row per user. Holds the running rasa preference score
-- (updated via EMA after every interaction — same math as the
-- Python UserProfile class, now living in profileService.js).
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,

    -- rasa preference scores, kept normalised to sum ≈ 1.0
    h_score           FLOAT DEFAULT 0.25,   -- Hasya
    b_score           FLOAT DEFAULT 0.25,   -- Bhakti
    s_score           FLOAT DEFAULT 0.25,   -- Shringar
    v_score           FLOAT DEFAULT 0.25,   -- Veer

    -- how many times each rasa has been meaningfully reinforced
    h_observations    INT DEFAULT 0,
    b_observations    INT DEFAULT 0,
    s_observations    INT DEFAULT 0,
    v_observations    INT DEFAULT 0,

    -- accumulated negative signal per rasa, decays over time
    h_aversion        FLOAT DEFAULT 0.0,
    b_aversion        FLOAT DEFAULT 0.0,
    s_aversion        FLOAT DEFAULT 0.0,
    v_aversion        FLOAT DEFAULT 0.0,

    interaction_count INT DEFAULT 0,
    last_updated      TIMESTAMPTZ DEFAULT NOW()
);


-- ----------------------------------------------------------
-- TABLE 6: feed_logs
-- Records exactly what was shown to whom, in what order,
-- and whether it was an "exploration" slot. Needed to measure
-- whether recommendations are actually working.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS feed_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id        UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    poem_id           UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
    feed_position     SMALLINT NOT NULL,            -- 1 through 5
    algorithm_version VARCHAR(20) NOT NULL DEFAULT 'rule_v1',
    is_exploration    BOOLEAN DEFAULT FALSE,
    shown_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedlog_user    ON feed_logs(user_id, shown_at);
CREATE INDEX IF NOT EXISTS idx_feedlog_poem    ON feed_logs(poem_id);
CREATE INDEX IF NOT EXISTS idx_feedlog_session ON feed_logs(session_id);


-- ----------------------------------------------------------
-- TABLE 7: export_log
-- Tracks every nightly Google Drive export so you can see
-- export history and debug failures without checking Drive.
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS export_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    export_date     DATE NOT NULL,
    filename        VARCHAR(100) NOT NULL,
    row_count       INT NOT NULL,
    drive_file_id   VARCHAR(100),
    status          VARCHAR(20) NOT NULL,   -- 'success' | 'failed'
    error_message   TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_export_log_date ON export_log(export_date);
