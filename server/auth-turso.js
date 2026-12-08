"use strict";

const crypto = require("node:crypto");

async function verificarSenha(senha, hashSalvo) {
    try {
        if (
            typeof senha !== "string" ||
            typeof hashSalvo !== "string" ||
            senha.length > 1024
        ) {
            return false;
        }

        const [tipo, salt, hash] = hashSalvo.split(":");

        if (tipo !== "scrypt") return false;

        const esperado = Buffer.from(hash, "hex");

        if (esperado.length !== 64) return false;

        const calculado = crypto.scryptSync(
            senha,
            Buffer.from(salt, "hex"),
            64
        );

        return crypto.timingSafeEqual(
            esperado,
            calculado
        );

    } catch {
        return false;
    }
}

async function buscarAdmin(db, username) {
    const resultado = await db.execute({
        sql: `SELECT id, username, password_hash
              FROM admins
              WHERE username = ?
              LIMIT 1`,
        args: [username.trim()]
    });

    return resultado.rows[0] || null;
}

async function exigirAdmin(req, res, next) {
    try {
        if (!req.session?.adminId) {
            return res.status(401).json({
                error: "Autenticacao necessaria."
            });
        }

        const db = require("./database-turso");

        const resultado = await db.execute({
            sql: `SELECT id, username
                  FROM admins WHERE id = ?`,
            args: [req.session.adminId]
        });

        const admin = resultado.rows[0];

        if (!admin) {
            return res.status(401).json({
                error: "Sessao invalida."
            });
        }

        req.admin = admin;

        return next();

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    verificarSenha,
    buscarAdmin,
    exigirAdmin
};
