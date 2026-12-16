"use strict";

const crypto = require("node:crypto");
const db = require("./database-supabase");

function rateGuard(scope, limit, seconds) {

    return async function(req, res, next) {

        try {

            const ip =
                req.ip ||
                req.socket.remoteAddress ||
                "unknown";

            const key = crypto
                .createHmac("sha256", process.env.SESSION_SECRET)
                .update(scope + ":" + ip)
                .digest("hex");

            const result = await db.query(`
                INSERT INTO public.asta_rate_limits (
                    scope, key, hits, expires_at
                )
                VALUES (
                    $1, $2, 1,
                    NOW() + $3::integer * INTERVAL '1 second'
                )
                ON CONFLICT (scope, key)
                DO UPDATE SET
                    hits = CASE
                        WHEN asta_rate_limits.expires_at <= NOW()
                        THEN 1
                        ELSE LEAST(
                            asta_rate_limits.hits + 1,
                            1000000
                        )
                    END,
                    expires_at = CASE
                        WHEN asta_rate_limits.expires_at <= NOW()
                        THEN EXCLUDED.expires_at
                        ELSE asta_rate_limits.expires_at
                    END
                RETURNING hits,
                    GREATEST(
                        1,
                        CEIL(EXTRACT(EPOCH FROM expires_at - NOW()))
                    )::integer AS retry
            `, [scope, key, seconds]);

            const row = result.rows[0];

            if (crypto.randomInt(100) === 0) {
                await db.query(`
                    DELETE FROM public.asta_rate_limits
                    WHERE expires_at < NOW()
                `);
            }

            if (row.hits > limit) {

                res.set("Retry-After", String(row.retry));

                return res.status(429).json({
                    error: "Muitas requisicoes. Tente novamente mais tarde."
                });
            }

            return next();

        } catch (error) {
            return next(error);
        }
    };
}

module.exports = { rateGuard };