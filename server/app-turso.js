"use strict";

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("node:path");

const db = require("./database-turso");
const TursoStore = require("./session-turso");
const configurarAuth = require("./auth-routes-turso");
const configurarProjetos = require("./admin-missions-turso");
const { listarProjetos } = require("./missions-turso");

const app = express();
const ROOT = path.resolve(__dirname, "..");
const production = process.env.NODE_ENV === "production" ||
                   process.env.VERCEL === "1";

const secret = process.env.SESSION_SECRET;

if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET invalido.");
}

app.disable("x-powered-by");

if (production) {
    app.set("trust proxy", 1);
}

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

app.use(express.json({ limit: "32kb" }));

app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");

    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        return next();
    }

    const origin = req.get("origin");

    if (!origin) return next();

    const allowed = production
        ? [
            "https://astawebstudio.online",
            "https://www.astawebstudio.online",
            "https://asta-web-studio.vercel.app",
            ...[
                process.env.VERCEL_URL,
                process.env.VERCEL_BRANCH_URL
            ].filter(Boolean).map(host => "https://" + host)
        ]
        : ["http://localhost:3000", "http://127.0.0.1:3000"];

    if (!allowed.includes(origin)) {
        return res.status(403).json({
            error: "Origem nao autorizada."
        });
    }

    next();
});

const store = new TursoStore(db);
let initialization;

app.use("/api", async (req, res, next) => {
    try {
        if (!initialization) {
            initialization = store.init().catch(error => {
                initialization = null;
                throw error;
            });
        }

        await initialization;
        next();
    } catch (error) {
        next(error);
    }
});

app.use("/api", session({
    name: "asta.sid",
    secret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: production,
        maxAge: 4 * 60 * 60 * 1000
    }
}));

const exigirAdmin = configurarAuth(app, db, production);

configurarProjetos(app, db, exigirAdmin);

require("./settings-turso")(app, db, exigirAdmin);
require("./messages-turso")(app, db, exigirAdmin);
require("./images-turso").configure(app, db, exigirAdmin);

app.post(
    "/api/admin/missions/:id/refresh-preview",
    exigirAdmin,
    (req, res) => {
        res.status(503).json({
            error: "Captura automatica temporariamente indisponivel. Utilize o upload manual de imagem."
        });
    }
);

app.get("/api/missions", listarProjetos);

app.get("/api/health", async (req, res) => {
    await db.execute("SELECT 1");

    res.json({
        status: "ok",
        database: "turso"
    });
});

app.use("/api", (req, res) => {
    res.status(404).json({
        error: "Rota nao encontrada."
    });
});

for (const folder of ["css", "js", "assets"]) {
    app.use("/" + folder, express.static(
        path.join(ROOT, folder),
        { dotfiles: "deny" }
    ));
}


// SEO - ARQUIVOS PUBLICOS

app.get("/robots.txt", (req, res) => {
    res.type("text/plain");
    res.sendFile(path.join(ROOT, "robots.txt"));
});

app.get("/sitemap.xml", (req, res) => {
    res.type("application/xml");
    res.sendFile(path.join(ROOT, "sitemap.xml"));
});

app.get("/", (req, res) => {
    res.sendFile(path.join(ROOT, "index.html"));
});

for (const page of ["index.html", "admin.html", "projeto.html"]) {
    app.get("/" + page, (req, res) => {
        res.sendFile(path.join(ROOT, page));
    });
}

app.use((error, req, res, next) => {
    console.error("[ASTA]", error.code || error.name);

    if (res.headersSent) return next(error);

    const status = [400, 413, 415].includes(error.status)
        ? error.status
        : 500;

    res.status(status).json({
        error: status === 500
            ? "Erro interno do servidor."
            : "Requisicao invalida."
    });
});

if (require.main === module) {
    app.listen(3000, "127.0.0.1", () => {
        console.log("ASTA TURSO: http://localhost:3000");
    });
}

module.exports = app;


