"use strict";

function validarMissao(dados) {
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
        return { error: "Dados invalidos." };
    }

    const limites = {
        title: 150,
        category: 30,
        description: 5000,
        technologies: 500,
        image: 2000,
        website: 2000,
        github: 2000,
        status: 30
    };

    const missao = {};

    for (const [campo, limite] of Object.entries(limites)) {
        const valor = dados[campo] ?? "";

        if (typeof valor !== "string" || valor.length > limite) {
            return { error: `Campo ${campo} invalido.` };
        }

        missao[campo] = valor.trim();
    }

    if (!missao.title || !missao.description) {
        return { error: "Informe o nome e a descricao." };
    }

    if (!["web", "sistemas", "gamer"].includes(missao.category)) {
        return { error: "Categoria invalida." };
    }

    if (!["draft", "published"].includes(missao.status)) {
        return { error: "Status invalido." };
    }

    for (const campo of ["image", "website", "github"]) {
        const valor = missao[campo];

        if (!valor) continue;

        if (
            campo === "image" &&
            /^\/assets\/uploads\/[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(valor)
        ) {
            continue;
        }

        try {
            if (!["http:", "https:"].includes(new URL(valor).protocol)) {
                throw new Error();
            }
        } catch {
            return { error: `Link invalido: ${campo}` };
        }
    }

    return { missao };
}

function configurarProjetos(app, db, exigirAdmin) {

    async function executar({ sql, args = [] }) {
        let index = 0;

        const query = sql.replace(/\?/g, () => {
            return "$" + (++index);
        });

        if (index !== args.length) {
            throw new Error("Parametros SQL inconsistentes.");
        }

        return db.query(query, args);
    }

    const campos = [
        "title", "category", "description",
        "technologies", "image", "website",
        "github", "status"
    ];

    function idValido(valor) {
        const id = Number(valor);
        return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
    }

    app.get("/api/admin/overview", exigirAdmin, async (req, res) => {
        const projetos = await db.query(`
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published,
                SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts
            FROM missions
        `);

        const mensagens = await db.query(`
            SELECT COUNT(*) AS total
            FROM contact_messages
            WHERE is_read = 0
        `);

        const p = projetos.rows[0];

        res.json({
            total: Number(p.total || 0),
            published: Number(p.published || 0),
            drafts: Number(p.drafts || 0),
            messages: Number(mensagens.rows[0].total || 0)
        });
    });

    app.get("/api/admin/missions", exigirAdmin, async (req, res) => {
        const r = await db.query(`
            SELECT * FROM missions
            ORDER BY created_at DESC, id DESC
        `);

        res.json({ missions: r.rows });
    });

    app.get("/api/admin/missions/:id", exigirAdmin, async (req, res) => {
        const id = idValido(req.params.id);

        if (!id) {
            return res.status(400).json({ error: "ID invalido." });
        }

        const r = await executar({
            sql: "SELECT * FROM missions WHERE id = ?",
            args: [id]
        });

        if (!r.rows.length) {
            return res.status(404).json({ error: "Projeto nao encontrado." });
        }

        res.json({ mission: r.rows[0] });
    });

    app.post("/api/admin/missions", exigirAdmin, async (req, res) => {
        const resultado = validarMissao(req.body);

        if (resultado.error) {
            return res.status(400).json(resultado);
        }

        const r = await executar({
            sql: `INSERT INTO missions (${campos.join(", ")})
                  VALUES (${campos.map(() => "?").join(", ")})
                  RETURNING *`,
            args: campos.map(c => resultado.missao[c])
        });

        res.status(201).json({
            success: true,
            message: "Projeto cadastrado com sucesso!",
            mission: r.rows[0]
        });
    });

    app.put("/api/admin/missions/:id", exigirAdmin, async (req, res) => {
        const id = idValido(req.params.id);

        if (!id) {
            return res.status(400).json({ error: "ID invalido." });
        }

        const resultado = validarMissao(req.body);

        if (resultado.error) {
            return res.status(400).json(resultado);
        }

        const r = await executar({
            sql: `UPDATE missions SET
                  ${campos.map(c => `${c} = ?`).join(", ")},
                  updated_at = CURRENT_TIMESTAMP
                  WHERE id = ?
                  RETURNING *`,
            args: [...campos.map(c => resultado.missao[c]), id]
        });

        if (!r.rows.length) {
            return res.status(404).json({ error: "Projeto nao encontrado." });
        }

        res.json({
            success: true,
            message: "Projeto atualizado com sucesso!",
            mission: r.rows[0]
        });
    });

    app.delete("/api/admin/missions/:id", exigirAdmin, async (req, res) => {
        const id = idValido(req.params.id);

        if (!id) {
            return res.status(400).json({ error: "ID invalido." });
        }

        const r = await executar({
            sql: "DELETE FROM missions WHERE id = ?",
            args: [id]
        });

        if (!r.rowCount) {
            return res.status(404).json({ error: "Projeto nao encontrado." });
        }

        res.json({
            success: true,
            message: "Projeto excluido com sucesso!"
        });
    });
}

module.exports = configurarProjetos;
