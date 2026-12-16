"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL nao configurada.");
}

const url = new URL(process.env.DATABASE_URL);

for (const key of [
    "sslmode",
    "sslcert",
    "sslkey",
    "sslrootcert",
    "ssl"
]) {
    url.searchParams.delete(key);
}

const ca = fs.readFileSync(
    path.join(__dirname, "../certs/supabase-ca.crt"),
    "utf8"
);

const pool = new Pool({
    connectionString: url.toString(),
    ssl: {
        ca,
        rejectUnauthorized: true
    },
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
    allowExitOnIdle: true
});

pool.on("error", (error) => {
    console.error(
        "[DATABASE] Pool error:",
        error.code || error.name
    );
});

async function query(text, params = []) {
    return pool.query(text, params);
}

async function transaction(callback) {
    const client = await pool.connect();
    let discard = false;

    try {
        await client.query("BEGIN");

        const result = await callback(client);

        await client.query("COMMIT");

        return result;

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discard = true;
        }

        throw error;

    } finally {
        client.release(discard);
    }
}

async function healthCheck() {
    await query("SELECT 1");
    return true;
}

async function close() {
    await pool.end();
}

module.exports = {
    query,
    transaction,
    healthCheck,
    close
};