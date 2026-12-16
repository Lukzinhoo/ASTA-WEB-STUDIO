"use strict";

const session = require("express-session");
const db = require("./database-supabase");

const DEFAULT_TTL = 4 * 60 * 60 * 1000;

class SupabaseSessionStore extends session.Store {

    constructor(options = {}) {
        super();
        this.ttl = options.ttl || DEFAULT_TTL;
    }

    getExpiration(sess) {
        const expires = sess.cookie?.expires;

        const date = expires
            ? new Date(expires)
            : new Date(Date.now() + this.ttl);

        if (!Number.isFinite(date.getTime())) {
            throw new Error("Expiracao de sessao invalida.");
        }

        return date.toISOString();
    }

    get(sid, callback) {
        db.query(`
            SELECT sess
            FROM public.sessions
            WHERE sid = $1
              AND expire > (NOW() AT TIME ZONE 'UTC')
        `, [sid])
        .then(
            result => callback(
                null,
                result.rows[0]?.sess || null
            ),
            error => callback(error)
        );
    }

    set(sid, sess, callback = () => {}) {
        Promise.resolve()
        .then(() => db.query(`
            INSERT INTO public.sessions (
                sid,
                sess,
                expire
            )
            VALUES (
                $1,
                $2::json,
                $3::timestamptz AT TIME ZONE 'UTC'
            )
            ON CONFLICT (sid)
            DO UPDATE SET
                sess = EXCLUDED.sess,
                expire = EXCLUDED.expire
        `, [
            sid,
            JSON.stringify(sess),
            this.getExpiration(sess)
        ]))
        .then(
            () => callback(null),
            error => callback(error)
        );
    }

    destroy(sid, callback = () => {}) {
        db.query(`
            DELETE FROM public.sessions
            WHERE sid = $1
        `, [sid])
        .then(
            () => callback(null),
            error => callback(error)
        );
    }

    touch(sid, sess, callback = () => {}) {
        Promise.resolve()
        .then(() => db.query(`
            UPDATE public.sessions
            SET expire =
                $2::timestamptz AT TIME ZONE 'UTC'
            WHERE sid = $1
              AND expire > (NOW() AT TIME ZONE 'UTC')
        `, [
            sid,
            this.getExpiration(sess)
        ]))
        .then(
            () => callback(null),
            error => callback(error)
        );
    }
}

module.exports = SupabaseSessionStore;