"use strict";

const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { verificarSenha } = require("./auth-supabase");

const scrypt = promisify(crypto.scrypt);

module.exports = function(app, db, auth) {
    const base = "/api/admin/settings";

    const converterSQL = (sql, args = []) => {
        let index = 0;

        const query = sql.replace(/\?/g, () => {
            return "$" + (++index);
        });

        if (index !== args.length) {
            throw new Error("Parametros SQL inconsistentes.");
        }

        return query;
    };

    const run = (sql, args = []) =>
        db.query(converterSQL(sql, args), args);

    const executarTransacao = statements =>
        db.transaction(async client => {
            const results = [];

            for (const { sql, args = [] } of statements) {
                results.push(
                    await client.query(
                        converterSQL(sql, args),
                        args
                    )
                );
            }

            return results;
        });

    const text = (v, max) =>
        typeof v === "string" && v.length <= max
            ? v.trim() : null;

    const safeUrl = v => {
        if (!v) return true;
        try {
            return ["http:", "https:"].includes(
                new URL(v).protocol
            );
        } catch {
            return false;
        }
    };

    const ensure = id => run(
        "INSERT INTO admin_settings (admin_id) VALUES (?) ON CONFLICT (admin_id) DO NOTHING",
        [id]
    );

    app.get(base, auth, async (req, res) => {
        await ensure(req.admin.id);

        const result = await run(
            "SELECT * FROM admin_settings WHERE admin_id = ?",
            [req.admin.id]
        );

        const { admin_id, ...settings } = result.rows[0];

        res.json({
            settings: {
                ...settings,
                username: req.admin.username,
                notifications: Boolean(settings.notifications)
            }
        });
    });

    app.put(base + "/profile", auth, async (req, res) => {
        const username = text(req.body?.username, 100);
        const name = text(req.body?.display_name, 100);
        const avatar = text(req.body?.avatar, 300);

        if (!username || name === null || avatar === null ||
            (avatar && !/^\/assets\/uploads\/[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(avatar))) {
            return res.status(400).json({
                error: "Dados de perfil invalidos."
            });
        }

        try {
            await executarTransacao([
                {
                    sql: "UPDATE admins SET username = ? WHERE id = ?",
                    args: [username, req.admin.id]
                },
                {
                    sql: "INSERT INTO admin_settings (admin_id) VALUES (?) ON CONFLICT (admin_id) DO NOTHING",
                    args: [req.admin.id]
                },
                {
                    sql: "UPDATE admin_settings SET display_name = ?, avatar = ? WHERE admin_id = ?",
                    args: [name, avatar, req.admin.id]
                }
            ]);

            res.json({
                success: true,
                username,
                display_name: name,
                avatar
            });
        } catch (error) {
            if (error.code === "23505") {
                return res.status(409).json({
                    error: "Nome de usuario indisponivel."
                });
            }
            throw error;
        }
    });

    app.put(base + "/password", auth, async (req, res) => {
        const { current_password, new_password } = req.body || {};

        if (typeof current_password !== "string" ||
            current_password.length > 128 ||
            typeof new_password !== "string" ||
            new_password.length < 12 ||
            new_password.length > 128) {
            return res.status(400).json({
                error: "A nova senha deve ter entre 12 e 128 caracteres."
            });
        }

        const result = await run(
            "SELECT password_hash FROM admins WHERE id = ?",
            [req.admin.id]
        );

        const oldHash = result.rows[0]?.password_hash;

        if (!await verificarSenha(current_password, oldHash)) {
            return res.status(403).json({
                error: "Senha atual incorreta."
            });
        }

        const salt = crypto.randomBytes(32);
        const hash = await scrypt(new_password, salt, 64);
        const value = `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;

        const updated = await run(
            "UPDATE admins SET password_hash = ? WHERE id = ? AND password_hash = ?",
            [value, req.admin.id, oldHash]
        );

        if (!updated.rowCount) {
            return res.status(409).json({
                error: "Senha alterada em outra sessao."
            });
        }

        res.json({
            success: true,
            message: "Senha atualizada com sucesso."
        });
    });

    app.put(base + "/site", auth, async (req, res) => {
        const limits = {
            site_name: 100,
            contact_email: 254,
            whatsapp: 25,
            instagram: 500,
            github: 500
        };

        const fields = Object.fromEntries(
            Object.entries(limits).map(([k, max]) =>
                [k, text(req.body?.[k], max)]
            )
        );

        if (Object.values(fields).includes(null) ||
            !fields.site_name ||
            (fields.contact_email &&
             !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.contact_email)) ||
            !safeUrl(fields.instagram) ||
            !safeUrl(fields.github)) {
            return res.status(400).json({
                error: "Verifique as informacoes."
            });
        }

        await ensure(req.admin.id);

        await run(
            `UPDATE admin_settings SET
             site_name=?, contact_email=?, whatsapp=?,
             instagram=?, github=? WHERE admin_id=?`,
            [...Object.values(fields), req.admin.id]
        );

        res.json({ success: true });
    });

    app.put(base + "/preferences", auth, async (req, res) => {
        const { notifications, accent } = req.body || {};

        if (typeof notifications !== "boolean" ||
            !["red", "purple"].includes(accent)) {
            return res.status(400).json({
                error: "Preferencias invalidas."
            });
        }

        await ensure(req.admin.id);

        await run(
            "UPDATE admin_settings SET notifications=?, accent=? WHERE admin_id=?",
            [notifications ? 1 : 0, accent, req.admin.id]
        );

        res.json({ success: true });
    });
};
