"use strict";

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("node:path");

const db = require("./database-supabase");
const SupabaseStore = require("./session-supabase");
const configurarAuth = require("./auth-routes-supabase");
const configurarProjetos = require("./admin-missions-supabase");
const configurarMissions = require("./missions-supabase");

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

const { rateGuard } = require("./security-supabase");

app.post("/api/auth/login", rateGuard("login", 10, 900));
app.post("/api/contact", rateGuard("contact", 5, 600));

const store = new SupabaseStore();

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

require("./settings-supabase")(app, db, exigirAdmin);
require("./messages-supabase")(app, db, exigirAdmin);
require("./images-supabase").configure(app, db, exigirAdmin);

app.post(
    "/api/admin/missions/:id/refresh-preview",
    exigirAdmin,
    (req, res) => {
        res.status(503).json({
            error: "Captura automatica temporariamente indisponivel. Utilize o upload manual de imagem."
        });
    }
);

configurarMissions(app);

app.get("/api/health", async (req, res) => {
    await db.healthCheck();

    res.json({
        status: "ok",
        database: "supabase"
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
        console.log("ASTA SUPABASE: http://localhost:3000");
    });
}

module.exports = app;


