"use strict";

async function listarProjetos(req, res, next) {
    try {
        const db = require("./database-turso");

        const resultado = await db.execute(`
            SELECT
                id,
                title,
                category,
                description,
                technologies,
                image,
                website,
                github,
                created_at
            FROM missions
            WHERE status = 'published'
            ORDER BY created_at DESC, id DESC
        `);

        return res.json({
            missions: resultado.rows
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = { listarProjetos };
