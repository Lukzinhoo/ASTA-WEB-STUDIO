"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");

process.env.NODE_ENV = "development";
delete process.env.VERCEL;

const db = require("./server/database-supabase");
const { hashSenha } = require("./server/auth-supabase");
const app = require("./server/app-supabase");

async function main() {

    let server;
    let id;
    let cookie;
    let base;

    const username = "test_" + crypto.randomUUID();

    const password =
        crypto.randomBytes(24).toString("hex");

    const newPassword =
        crypto.randomBytes(24).toString("hex");

    async function req(
        path,
        status,
        method = "GET",
        body,
        auth = false
    ) {

        const headers = {};

        if (body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        if (auth) {
            headers.Cookie = cookie;
        }

        const response = await fetch(base + path, {
            method,
            headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
            signal: AbortSignal.timeout(30000)
        });

        assert.equal(response.status, status, path);

        console.log("[OK]", path, status);

        return response;
    }

    async function login(pass) {

        const response = await req(
            "/api/auth/login",
            200,
            "POST",
            {
                username,
                password: pass
            }
        );

        const header = response.headers.get("set-cookie");

        assert.ok(header);
        assert.match(header, /HttpOnly/i);
        assert.match(header, /SameSite=Strict/i);

        cookie = header.split(";")[0];
    }

    try {

        const original = await db.query(`
            SELECT * FROM public.missions ORDER BY id
        `);

        const created = await db.query(`
            INSERT INTO public.admins (
                username,
                password_hash
            )
            VALUES ($1, $2)
            RETURNING id
        `, [
            username,
            await hashSenha(password)
        ]);

        id = created.rows[0].id;

        server = app.listen(0, "127.0.0.1");

        await new Promise((resolve, reject) => {
            server.once("listening", resolve);
            server.once("error", reject);
        });

        base = "http://127.0.0.1:" +
            server.address().port;

        await req("/api/health", 200);

        const portfolio = await req("/api/missions", 200);
        const projects = await portfolio.json();

        assert.ok(projects.missions.length >= 3);

        await req("/api/admin/settings", 401);
        await req("/api/admin/overview", 401);
        await req("/.env", 404);

        await login(password);

        const s = "/api/admin/settings";

        await req(s + "/profile", 200, "PUT", {
            username,
            display_name: "Teste ASTA",
            avatar: ""
        }, true);

        await req(s + "/site", 200, "PUT", {
            site_name: "ASTA TESTE",
            contact_email: "teste@example.invalid",
            whatsapp: "",
            instagram: "",
            github: ""
        }, true);

        await req(s + "/preferences", 200, "PUT", {
            notifications: false,
            accent: "purple"
        }, true);

        await req(s + "/password", 200, "PUT", {
            current_password: password,
            new_password: newPassword
        }, true);

        const settings = await req(
            s, 200, "GET", undefined, true
        );

        const data = (await settings.json()).settings;

        assert.equal(data.display_name, "Teste ASTA");
        assert.equal(data.site_name, "ASTA TESTE");
        assert.equal(data.accent, "purple");
        assert.equal(data.notifications, false);

        await req(
            "/api/auth/logout",
            200, "POST", {}, true
        );

        await req(
            "/api/auth/me",
            401, "GET", undefined, true
        );

        await req(
            "/api/auth/login",
            401, "POST",
            { username, password }
        );

        await login(newPassword);

        await req(
            "/api/auth/logout",
            200, "POST", {}, true
        );

        const forbidden = await fetch(
            base + "/api/contact",
            {
                method: "POST",
                headers: {
                    Origin: "https://example.invalid",
                    "Content-Type": "application/json"
                },
                body: "{}"
            }
        );

        assert.equal(forbidden.status, 403);

        const current = await db.query(`
            SELECT * FROM public.missions ORDER BY id
        `);

        assert.deepEqual(current.rows, original.rows);

        console.log("[OK] Projetos originais preservados.");
        console.log("[OK] Configuracoes administrativas aprovadas.");

    } finally {

        try {

            if (server) {
                await new Promise(resolve => {
                    server.close(resolve);
                });
            }

            if (id) {

                await db.transaction(async c => {

                    await c.query(`
                        DELETE FROM public.sessions
                        WHERE sess->>'adminId' = $1
                    `, [String(id)]);

                    await c.query(`
                        DELETE FROM public.admin_settings
                        WHERE admin_id = $1
                    `, [id]);

                    await c.query(`
                        DELETE FROM public.admins
                        WHERE id = $1
                    `, [id]);
                });

                console.log("[OK] Administrador temporario removido.");
            }

        } finally {
            await db.close();
        }
    }
}

main().catch(error => {
    console.error(error.code || error.name);
    process.exitCode = 1;
});