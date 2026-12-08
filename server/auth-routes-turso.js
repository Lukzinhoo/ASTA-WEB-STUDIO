"use strict";

const express = require("express");
const rateLimit = require("express-rate-limit");

const {
    verificarSenha,
    buscarAdmin
} = require("./auth-turso");

function configurarAuth(app, db, secureCookies = true) {

    const limitarLogin = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: "draft-7",
        legacyHeaders: false
    });

    async function exigirAdmin(req, res, next) {
        try {
            if (!req.session?.adminId) {
                return res.status(401).json({
                    error: "Autenticacao necessaria."
                });
            }

            const resultado = await db.execute({
                sql: "SELECT id, username FROM admins WHERE id = ?",
                args: [req.session.adminId]
            });

            if (!resultado.rows.length) {
                return res.status(401).json({
                    error: "Sessao invalida."
                });
            }

            req.admin = resultado.rows[0];

            next();

        } catch (error) {
            next(error);
        }
    }

    app.use("/api/auth", (req, res, next) => {
        res.set("Cache-Control", "no-store");
        next();
    });

    app.post("/api/auth/login", limitarLogin, async (req, res, next) => {
        try {
            const { username, password } = req.body || {};

            if (
                typeof username !== "string" ||
                typeof password !== "string" ||
                !username.trim() ||
                !password ||
                username.length > 100 ||
                password.length > 1024
            ) {
                return res.status(400).json({
                    error: "Informe usuario e senha validos."
                });
            }

            const admin = await buscarAdmin(db, username);

            if (
                !admin ||
                !(await verificarSenha(password, admin.password_hash))
            ) {
                return res.status(401).json({
                    error: "Usuario ou senha incorretos."
                });
            }

            req.session.regenerate(error => {
                if (error) return next(error);

                req.session.adminId = admin.id;

                req.session.save(error => {
                    if (error) return next(error);

                    res.json({
                        success: true,
                        username: admin.username
                    });
                });
            });

        } catch (error) {
            next(error);
        }
    });

    app.get("/api/auth/me", exigirAdmin, (req, res) => {
        res.json({
            authenticated: true,
            username: req.admin.username
        });
    });

    app.post("/api/auth/logout", (req, res, next) => {
        req.session.destroy(error => {
            if (error) return next(error);

            res.clearCookie("asta.sid", {
                path: "/",
                httpOnly: true,
                sameSite: "strict",
                secure: secureCookies
            });

            res.json({ success: true });
        });
    });

    return exigirAdmin;
}

module.exports = configurarAuth;
