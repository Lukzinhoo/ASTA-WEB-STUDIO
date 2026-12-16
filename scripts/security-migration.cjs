"use strict";

const db = require("../server/database-supabase");

async function main() {
    try {
        await db.transaction(async c => {

            await c.query(`
                CREATE TABLE IF NOT EXISTS public.asta_rate_limits (
                    scope TEXT NOT NULL,
                    key TEXT NOT NULL,
                    hits INTEGER NOT NULL CHECK(hits > 0),
                    expires_at TIMESTAMPTZ NOT NULL,
                    PRIMARY KEY(scope, key)
                )
            `);

            await c.query(`
                CREATE INDEX IF NOT EXISTS
                asta_rate_limits_expire_idx
                ON public.asta_rate_limits(expires_at)
            `);

            await c.query(`
                ALTER TABLE public.asta_rate_limits
                ENABLE ROW LEVEL SECURITY
            `);

            await c.query(`
                REVOKE ALL ON public.asta_rate_limits
                FROM PUBLIC, anon, authenticated
            `);

            const result = await c.query(`
                SELECT relname, relrowsecurity
                FROM pg_class
                JOIN pg_namespace n
                    ON n.oid = relnamespace
                WHERE n.nspname = 'public'
                AND relname IN (
                    'admins',
                    'admin_settings',
                    'missions',
                    'contact_messages',
                    'contact_replies',
                    'sessions',
                    'asta_rate_limits'
                )
            `);

            if (
                result.rows.length !== 7 ||
                result.rows.some(x => !x.relrowsecurity)
            ) {
                throw new Error("RLS invalido");
            }
        });

        console.log("[OK] RLS verificado.");
        console.log("[OK] Tabela de limites configurada.");

    } finally {
        await db.close();
    }
}

main().catch(error => {
    console.error(error.code || error.name);
    process.exitCode = 1;
});