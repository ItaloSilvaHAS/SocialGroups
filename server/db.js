const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

function createDatabase() {
  const filename = path.resolve(
    process.env.DATABASE_FILE || path.join(__dirname, "..", ".data", "socialgroups.sqlite")
  );
  fs.mkdirSync(path.dirname(filename), { recursive: true });

  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'ong')),
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      birth_date TEXT,
      cnpj TEXT,
      about TEXT NOT NULL DEFAULT '',
      mission TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS causes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ong_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      needs TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      donation_url TEXT,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ong_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT,
      location TEXT NOT NULL,
      location_url TEXT,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS volunteer_signups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cause_id INTEGER REFERENCES causes(id) ON DELETE CASCADE,
      event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK ((cause_id IS NOT NULL AND event_id IS NULL) OR
             (cause_id IS NULL AND event_id IS NOT NULL)),
      UNIQUE (user_id, cause_id),
      UNIQUE (user_id, event_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      data TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_causes_public
      ON causes(status, category, created_at);
    CREATE INDEX IF NOT EXISTS idx_events_public
      ON events(status, start_at);
    CREATE INDEX IF NOT EXISTS idx_signups_user
      ON volunteer_signups(user_id, created_at);
  `);
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());

  return { db, filename };
}

module.exports = { createDatabase };
