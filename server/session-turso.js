"use strict";

const session = require("express-session");

class TursoStore extends session.Store {
    constructor(db) {
        super();
        this.db = db;
    }

    async init() {
        await this.db.execute(`
            CREATE TABLE IF NOT EXISTS asta_sessions (
                sid TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                expires INTEGER NOT NULL
            )
        `);

        await this.db.execute(`
            CREATE INDEX IF NOT EXISTS idx_asta_sessions_expires
            ON asta_sessions(expires)
        `);
    }

    expiration(sess) {
        const expires = Date.parse(sess.cookie?.expires);

        return Number.isFinite(expires)
            ? expires
            : Date.now() + 4 * 60 * 60 * 1000;
    }

    get(sid, callback) {
        this.db.execute({
            sql: `SELECT data FROM asta_sessions
                  WHERE sid = ? AND expires > ?`,
            args: [sid, Date.now()]
        }).then(result => {
            return result.rows.length
                ? JSON.parse(result.rows[0].data)
                : null;
        }).then(
            data => callback(null, data),
            error => callback(error)
        );
    }

    set(sid, sess, callback) {
        Promise.resolve().then(async () => {
            await this.db.execute({
                sql: "DELETE FROM asta_sessions WHERE expires <= ?",
                args: [Date.now()]
            });

            await this.db.execute({
                sql: `INSERT INTO asta_sessions
                      (sid, data, expires)
                      VALUES (?, ?, ?)
                      ON CONFLICT(sid) DO UPDATE SET
                      data = excluded.data,
                      expires = excluded.expires`,
                args: [
                    sid,
                    JSON.stringify(sess),
                    this.expiration(sess)
                ]
            });
        }).then(
            () => callback?.(null),
            error => callback?.(error)
        );
    }

    destroy(sid, callback) {
        this.db.execute({
            sql: "DELETE FROM asta_sessions WHERE sid = ?",
            args: [sid]
        }).then(
            () => callback?.(null),
            error => callback?.(error)
        );
    }

    touch(sid, sess, callback) {
        this.db.execute({
            sql: `UPDATE asta_sessions SET expires = ?
                  WHERE sid = ? AND expires > ?`,
            args: [
                this.expiration(sess),
                sid,
                Date.now()
            ]
        }).then(
            () => callback?.(null),
            error => callback?.(error)
        );
    }
}

module.exports = TursoStore;
