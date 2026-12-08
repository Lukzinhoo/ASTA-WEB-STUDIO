"use strict";

const { createClient } = require("@libsql/client");

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
    throw new Error("Credenciais do Turso nao configuradas.");
}

if (!url.startsWith("libsql://")) {
    throw new Error("URL do Turso invalida.");
}

const db = createClient({
    url,
    authToken
});

module.exports = db;
