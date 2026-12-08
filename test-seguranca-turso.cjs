"use strict";

const { createClient } = require("@libsql/client");
const assert = require("node:assert/strict");

async function main() {
    const db = createClient({ url: ":memory:" });

    const databasePath = require.resolve("./server/database-turso");

    require.cache[databasePath] = {
        id: databasePath,
        filename: databasePath,
        loaded: true,
        exports: db
    };

    process.env.SESSION_SECRET =
        require("node:crypto").randomBytes(48).toString("hex");

    process.env.NODE_ENV = "test";

    const app = require("./server/app-turso");

    const server = app.listen(0, "127.0.0.1");

    await new Promise(resolve =>
        server.once("listening", resolve)
    );

    const base = `http://127.0.0.1:${server.address().port}`;

    let passed = 0;

    async function test(name, route, expected, options = {}) {
        const response = await fetch(base + route, options);

        assert.equal(response.status, expected, name);

        passed++;

        console.log("[OK]", name, response.status);
    }

    try {
        await test("Pagina inicial", "/", 200);

        await test("Banco de dados", "/api/health", 200);

        await test("Sessao protegida", "/api/auth/me", 401);

        await test("Painel protegido", "/api/admin/overview", 401);

        await test("Projetos protegidos", "/api/admin/missions", 401);

        await test("Configuracoes protegidas", "/api/admin/settings", 401);

        await test("Mensagens protegidas", "/api/admin/messages", 401);

        await test("Upload protegido", "/api/admin/upload-image", 401, {
            method: "POST"
        });

        await test("Contato invalido", "/api/contact", 400, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}"
        });

        await test("Login invalido", "/api/auth/login", 400, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}"
        });

        await test("Origem externa bloqueada", "/api/contact", 403, {
            method: "POST",
            headers: {
                "Origin": "https://site-externo.example",
                "Content-Type": "application/json"
            },
            body: "{}"
        });

        await test("API inexistente", "/api/inexistente", 404);

        await test("Arquivo ENV protegido", "/.env", 404);

        await test("Codigo servidor protegido", "/server/app-turso.js", 404);

        await test("Package protegido", "/package.json", 404);

        console.log("\n========================================");
        console.log(" ASTA - TESTES DE SEGURANCA");
        console.log("========================================");
        console.log("Testes aprovados:", passed);
        console.log("Nenhum dado real alterado.");
        console.log("========================================");

    } finally {
        server.close();
        db.close();
    }
}

main().catch(error => {
    console.error("[ERRO]", error.message);
    process.exitCode = 1;
});
