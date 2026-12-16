"use strict";

const rateLimit = require("express-rate-limit");
const nodemailer = require("nodemailer");

module.exports = function(app, db, auth) {
    const base = "/api/admin/messages";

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
        typeof v === "string" && v.trim() &&
        v.trim().length <= max ? v.trim() : null;

    const emailOk = v =>
        typeof v === "string" &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

    const limiter = limit => rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        message: { error: "Limite temporario atingido." }
    });

    const validId = (req, res, next) => {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
            return res.status(400).json({
                error: "ID invalido."
            });
        }

        req.messageId = id;
        next();
    };

    const notFound = res => res.status(404).json({
        error: "Mensagem nao encontrada."
    });

    app.post("/api/contact", limiter(5), async (req, res) => {
        const data = req.body || {};
        const name = text(data.name, 100);
        const email = text(data.email, 254);
        const subject = text(data.subject, 150);
        const message = text(data.message, 5000);

        let whatsapp = typeof data.whatsapp === "string"
            ? data.whatsapp.replace(/\D/g, "") : "";

        if (whatsapp.startsWith("55") &&
            [12, 13].includes(whatsapp.length)) {
            whatsapp = whatsapp.slice(2);
        }

        if (!name || !emailOk(email) || !subject || !message ||
            !/^[1-9][0-9]\d{8,9}$/.test(whatsapp) ||
            Number(whatsapp.slice(0, 2)) < 11) {
            return res.status(400).json({
                error: "Preencha todos os campos corretamente."
            });
        }

        await run(
            `INSERT INTO contact_messages
             (name,email,whatsapp,subject,message)
             VALUES (?,?,?,?,?)`,
            [name,email,"55"+whatsapp,subject,message]
        );

        res.status(201).json({
            success: true,
            message: "Mensagem enviada com sucesso!"
        });
    });

    app.get(base, auth, async (req, res) => {
        const messages = await run(`
            SELECT m.*,
            (SELECT COUNT(*)::integer FROM contact_replies r
             WHERE r.message_id=m.id) AS reply_count,
            (SELECT MAX(sent_at) FROM contact_replies r
             WHERE r.message_id=m.id) AS last_reply_at
            FROM contact_messages m
            ORDER BY created_at DESC,id DESC LIMIT 200
        `);

        const counts = await run(`
            SELECT
            (SELECT COUNT(*)::integer FROM contact_messages) AS total,
            (SELECT COUNT(*)::integer FROM contact_messages
             WHERE is_read=0) AS unread,
            (SELECT COUNT(DISTINCT message_id)::integer
             FROM contact_replies) AS replied
        `);

        res.json({
            messages: messages.rows,
            ...counts.rows[0]
        });
    });

    app.get(base+"/:id", auth, validId, async (req,res) => {
        const result = await run(
            "SELECT * FROM contact_messages WHERE id=?",
            [req.messageId]
        );

        if (!result.rows.length) return notFound(res);

        const replies = await run(
            `SELECT * FROM contact_replies
             WHERE message_id=? ORDER BY sent_at,id`,
            [req.messageId]
        );

        res.json({
            message: result.rows[0],
            replies: replies.rows
        });
    });

    app.patch(base+"/:id/read", auth, validId, async (req,res) => {
        if (typeof req.body?.is_read !== "boolean") {
            return res.status(400).json({
                error: "Status invalido."
            });
        }

        const result = await run(
            "UPDATE contact_messages SET is_read=? WHERE id=?",
            [req.body.is_read ? 1 : 0, req.messageId]
        );

        if (!result.rowCount) return notFound(res);

        res.json({
            success: true,
            message: "Status atualizado."
        });
    });

    app.post(base+"/:id/reply", auth, validId, limiter(20),
        async (req,res) => {
            const reply = text(
                req.body?.reply ?? req.body?.message, 5000
            );

            if (!reply) {
                return res.status(400).json({
                    error: "Resposta invalida."
                });
            }

            const result = await run(
                "SELECT * FROM contact_messages WHERE id=?",
                [req.messageId]
            );

            const message = result.rows[0];

            if (!message) return notFound(res);

            if (!emailOk(message.email)) {
                return res.status(400).json({
                    error: "E-mail do cliente invalido."
                });
            }

            const {
                SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM
            } = process.env;

            if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
                return res.status(503).json({
                    error: "Envio de e-mail ainda nao configurado."
                });
            }

            const port = Number(process.env.SMTP_PORT || 587);

            if (!Number.isInteger(port) || port < 1 || port > 65535) {
                return res.status(503).json({
                    error: "Configuracao SMTP invalida."
                });
            }

            const transport = nodemailer.createTransport({
                host: SMTP_HOST,
                port,
                secure: port === 465,
                requireTLS: port !== 465,
                auth: { user: SMTP_USER, pass: SMTP_PASS },
                connectionTimeout: 10000,
                greetingTimeout: 10000,
                socketTimeout: 15000
            });

            const from = SMTP_FROM || SMTP_USER;

            try {
                await transport.sendMail({
                    from,
                    to: message.email,
                    replyTo: from,
                    subject: "Re: " + message.subject.replace(/[\r\n]/g," "),
                    text: reply + "\n\nASTA WEB STUDIO"
                });
            } catch {
                return res.status(502).json({
                    error: "Falha no envio do e-mail."
                });
            } finally {
                transport.close();
            }

            try {
                const saved = await executarTransacao([
                    {
                        sql: "INSERT INTO contact_replies (message_id,reply,recipient_email) VALUES (?,?,?) RETURNING id",
                        args: [req.messageId,reply,message.email]
                    },
                    {
                        sql: "UPDATE contact_messages SET is_read=1 WHERE id=?",
                        args: [req.messageId]
                    }
                ]);

                res.status(201).json({
                    success: true,
                    email_sent: true,
                    history_saved: true,
                    message: "Resposta enviada.",
                    reply_id: Number(saved[0].rows[0].id)
                });
            } catch {
                res.status(500).json({
                    error: "E-mail enviado, mas historico nao salvo. Nao reenvie sem verificar.",
                    email_sent: true,
                    history_saved: false
                });
            }
        }
    );

    app.delete(base+"/:id", auth, validId, async (req,res) => {
        const results = await executarTransacao([
            {
                sql: "DELETE FROM contact_replies WHERE message_id=?",
                args: [req.messageId]
            },
            {
                sql: "DELETE FROM contact_messages WHERE id=?",
                args: [req.messageId]
            }
        ]);

        if (!results[1].rowCount) return notFound(res);

        res.json({
            success: true,
            message: "Mensagem excluida."
        });
    });
};
