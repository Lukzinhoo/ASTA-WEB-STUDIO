"use strict";

const { createClient } = require("@libsql/client");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");

async function main() {
    const db = createClient({ url: ":memory:" });

    let server;

    try {
        await db.batch([
            `CREATE TABLE admins (
                id INTEGER PRIMARY KEY,
                username TEXT UNIQUE,
                password_hash TEXT NOT NULL
            )`,
            `CREATE TABLE admin_settings (
                admin_id INTEGER PRIMARY KEY,
                display_name TEXT DEFAULT '',
                avatar TEXT DEFAULT '',
                site_name TEXT DEFAULT 'ASTA WEB STUDIO',
                contact_email TEXT DEFAULT '',
                whatsapp TEXT DEFAULT '',
                instagram TEXT DEFAULT '',
                github TEXT DEFAULT '',
                notifications INTEGER DEFAULT 1,
                accent TEXT DEFAULT 'red'
            )`,
            `CREATE TABLE contact_messages (
                id INTEGER PRIMARY KEY,
                name TEXT,
                email TEXT,
                whatsapp TEXT,
                subject TEXT,
                message TEXT,
                is_read INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE contact_replies (
                id INTEGER PRIMARY KEY,
                message_id INTEGER,
                reply TEXT,
                recipient_email TEXT,
                sent_at TEXT DEFAULT CURRENT_TIMESTAMP
            )`,
            `CREATE TABLE missions (
                id INTEGER PRIMARY KEY,
                title TEXT,
                category TEXT,
                description TEXT,
                technologies TEXT,
                image TEXT,
                website TEXT,
                github TEXT,
                status TEXT DEFAULT 'draft',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )`
        ], "write");

        const password = crypto.randomBytes(24).toString("hex");
        const salt = crypto.randomBytes(32);
        const hash = crypto.scryptSync(password,salt,64);

        await db.execute({
            sql: "INSERT INTO admins VALUES (1,?,?)",
            args: [
                "admin-teste",
                `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`
            ]
        });

        const dbPath = require.resolve("./server/database-turso");

        require.cache[dbPath] = {
            id: dbPath,
            filename: dbPath,
            loaded: true,
            exports: db
        };

        process.env.SESSION_SECRET =
            crypto.randomBytes(48).toString("hex");

        process.env.NODE_ENV = "test";
        delete process.env.VERCEL;

        const app = require("./server/app-turso");

        server = app.listen(0,"127.0.0.1");

        await new Promise(resolve =>
            server.once("listening",resolve)
        );

        const base =
            `http://127.0.0.1:${server.address().port}`;

        let cookie = "";
        let passed = 0;

        async function test(name,route,status,method="GET",body) {
            const headers = {};

            if (cookie) headers.Cookie = cookie;

            if (body !== undefined) {
                headers["Content-Type"] = "application/json";
            }

            const response = await fetch(base+route,{
                method,
                headers,
                body: body === undefined
                    ? undefined : JSON.stringify(body)
            });

            assert.equal(response.status,status,name);

            const session = response.headers.get("set-cookie");

            if (session) cookie = session.split(";")[0];

            const data = await response.json();

            passed++;
            console.log("[OK]",name,response.status);

            return data;
        }

        await test("Login incorreto","/api/auth/login",401,"POST",{
            username:"admin-teste",
            password:"incorreta"
        });

        await test("Login correto","/api/auth/login",200,"POST",{
            username:"admin-teste",
            password
        });

        await test("Sessao autenticada","/api/auth/me",200);

        await test("Painel administrativo","/api/admin/overview",200);

        await test("Projetos publicos","/api/missions",200);

        await test("Listar projetos","/api/admin/missions",200);

        await test("Carregar configuracoes","/api/admin/settings",200);

        await test("Atualizar perfil","/api/admin/settings/profile",200,"PUT",{
            username:"admin-teste",
            display_name:"Administrador Teste",
            avatar:""
        });

        await test("Salvar preferencias","/api/admin/settings/preferences",200,"PUT",{
            notifications:false,
            accent:"purple"
        });

        const settings = await test(
            "Verificar preferencias",
            "/api/admin/settings",200
        );

        assert.equal(settings.settings.accent,"purple");
        assert.equal(settings.settings.notifications,false);

        await test("Salvar informacoes do site","/api/admin/settings/site",200,"PUT",{
            site_name:"ASTA TESTE",
            contact_email:"teste@example.com",
            whatsapp:"",
            instagram:"",
            github:""
        });

        await test("Receber contato","/api/contact",201,"POST",{
            name:"Cliente Teste",
            email:"cliente@example.com",
            whatsapp:"81999999999",
            subject:"Teste",
            message:"Mensagem de teste."
        });

        const messages = await test(
            "Listar mensagens",
            "/api/admin/messages",200
        );

        assert.equal(messages.total,1);

        const id = messages.messages[0].id;

        await test("Visualizar mensagem",
            `/api/admin/messages/${id}`,200);

        await test("Marcar como lida",
            `/api/admin/messages/${id}/read`,200,"PATCH",{
                is_read:true
            });

        await test("Excluir mensagem",
            `/api/admin/messages/${id}`,200,"DELETE");

        const png = Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=",
            "base64"
        );

        const upload = await fetch(base+"/api/admin/upload-image",{
            method:"POST",
            headers:{
                Cookie:cookie,
                "Content-Type":"image/png"
            },
            body:png
        });

        assert.equal(upload.status,201);

        const uploaded = await upload.json();

        passed++;
        console.log("[OK] Upload autenticado 201");

        const image = await fetch(base+uploaded.image);

        assert.equal(image.status,200);

        const restored = Buffer.from(await image.arrayBuffer());

        assert.deepEqual(restored,png);

        passed++;
        console.log("[OK] Imagem recuperada sem divergencias");

        await test("Logout","/api/auth/logout",200,"POST");

        await test("Sessao encerrada","/api/auth/me",401);

        console.log("\n========================================");
        console.log(" ASTA - TESTES FUNCIONAIS");
        console.log("========================================");
        console.log("Testes aprovados:",passed);
        console.log("Nenhum dado real alterado.");
        console.log("========================================");

    } finally {
        if (server) {
            await new Promise(resolve => server.close(resolve));
        }
        db.close();
    }
}

main().catch(error => {
    console.error("[ERRO]",error.message);
    process.exitCode = 1;
});
