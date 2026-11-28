const session = require("express-session");

class SQLiteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.readSession = db.prepare("SELECT data, expires_at FROM sessions WHERE sid = ?");
    this.writeSession = db.prepare(`
      INSERT INTO sessions (sid, expires_at, data)
      VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET
        expires_at = excluded.expires_at,
        data = excluded.data
    `);
    this.deleteSession = db.prepare("DELETE FROM sessions WHERE sid = ?");
  }

  get(sid, callback) {
    try {
      const row = this.readSession.get(sid);
      if (!row) return callback(null, null);
      if (row.expires_at <= Date.now()) {
        this.deleteSession.run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.data));
    } catch (error) {
      callback(error);
    }
  }

  set(sid, value, callback = () => {}) {
    try {
      const expiry = value.cookie?.expires
        ? new Date(value.cookie.expires).getTime()
        : Date.now() + 7 * 24 * 60 * 60 * 1000;
      this.writeSession.run(sid, expiry, JSON.stringify(value));
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  touch(sid, value, callback = () => {}) {
    try {
      const expiry = value.cookie?.expires
        ? new Date(value.cookie.expires).getTime()
        : Date.now() + 7 * 24 * 60 * 60 * 1000;
      this.db.prepare("UPDATE sessions SET expires_at = ? WHERE sid = ?").run(expiry, sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.deleteSession.run(sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }
}

module.exports = { SQLiteSessionStore };
