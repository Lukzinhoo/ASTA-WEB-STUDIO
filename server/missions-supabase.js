"use strict";

const db = require("./database-supabase");

function configurarMissions(app) {

    app.get("/api/missions", async (req, res, next) => {

        try {

            const result = await db.query(`
                SELECT
                    id,
                    title,
                    category,
                    description,
                    COALESCE(technologies, '') AS technologies,
                    COALESCE(image, '') AS image,
                    COALESCE(website, '') AS website,
                    COALESCE(github, '') AS github,
                    created_at
                FROM public.missions
                WHERE status = $1
                ORDER BY created_at DESC NULLS LAST, id DESC
            `, ["published"]);

            res.set("Cache-Control", "no-store");

            return res.json({
                missions: result.rows
            });

        } catch (error) {
            return next(error);
        }
    });
}

module.exports = configurarMissions;