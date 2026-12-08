"use strict";

const { createClient } = require("@libsql/client");

async function main() {
    const db = createClient({ url: ":memory:" });

    try {
        const modules = [
            "auth-turso",
            "auth-routes-turso",
            "session-turso",
            "admin-missions-turso",
            "missions-turso",
            "settings-turso",
            "messages-turso",
            "images-turso"
        ];

        for (const name of modules) {
            require("./server/" + name);
            console.log("[OK] Modulo carregado:", name);
        }

        const Store = require("./server/session-turso");
        const store = new Store(db);

        await store.init();
        console.log("[OK] Tabela de sessoes");

        const images = require("./server/images-turso");

        await images.init(db);
        console.log("[OK] Tabelas de imagens");

        const result = await db.execute(`
            SELECT name FROM sqlite_master
            WHERE type = 'table'
            ORDER BY name
        `);

        console.table(result.rows);

        console.log("\n[OK] VALIDACAO DE CARREGAMENTO CONCLUIDA!");
        console.log("[OK] Nenhum dado real alterado.");

    } finally {
        db.close();
    }
}

main().catch(error => {
    console.error("[ERRO]", error.message);
    process.exitCode = 1;
});
