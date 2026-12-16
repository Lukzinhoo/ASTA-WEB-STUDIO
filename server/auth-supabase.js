"use strict";

const crypto = require("node:crypto");
const { promisify } = require("node:util");
const db = require("./database-supabase");

const scrypt = promisify(crypto.scrypt);

async function hashSenha(password) {
    if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128
    ) {
        throw new Error(
            "A senha deve possuir entre 12 e 128 caracteres."
        );
    }

    const salt = crypto.randomBytes(16).toString("hex");

    const hash = await scrypt(password, Buffer.from(salt, "hex"), 64);

    return `scrypt:${salt}:${hash.toString("hex")}`;
}

async function verificarSenha(password, storedHash) {
    if (
        typeof password !== "string" ||
        password.length > 128 ||
        typeof storedHash !== "string"
    ) {
        return false;
    }

    const parts = storedHash.split(":");

    if (parts.length !== 3) {
        return false;
    }

    const [algorithm, salt, hash] = parts;

    if (
        algorithm !== "scrypt" ||
        !/^[a-f0-9]{32,128}$/i.test(salt) ||
        !/^[a-f0-9]{128}$/i.test(hash)
    ) {
        return false;
    }

    const expected = Buffer.from(hash, "hex");
    const actual = await scrypt(password, Buffer.from(salt, "hex"), 64);

    return crypto.timingSafeEqual(actual, expected);
}

async function buscarAdmin(username) {
    if (
        typeof username !== "string" ||
        !username.trim() ||
        username.length > 100
    ) {
        return null;
    }

    const result = await db.query(`
        SELECT id, username, password_hash
        FROM public.admins
        WHERE username = $1
        LIMIT 1
    `, [username.trim()]);

    return result.rows[0] || null;
}

async function exigirAdmin(req, res, next) {
    try {
        const adminId = req.session?.adminId;

        if (
            !Number.isSafeInteger(adminId) ||
            adminId <= 0
        ) {
            return res.status(401).json({
                error: "Nao autorizado."
            });
        }

        const result = await db.query(`
            SELECT id, username
            FROM public.admins
            WHERE id = $1
            LIMIT 1
        `, [adminId]);

        const admin = result.rows[0];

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
    hashSenha,
    verificarSenha,
    buscarAdmin,
    exigirAdmin
};