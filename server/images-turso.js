"use strict";

const express = require("express");
const crypto = require("node:crypto");

const MAX = 4 * 1024 * 1024;
const CHUNK = 256 * 1024;

function format(buffer) {
    if (!Buffer.isBuffer(buffer)) return null;

    if (buffer.length >= 8 &&
        buffer.subarray(0,8).equals(
            Buffer.from("89504e470d0a1a0a","hex")
        )) return ["png","image/png"];

    if (buffer.length >= 3 &&
        buffer[0] === 255 && buffer[1] === 216 &&
        buffer[2] === 255) return ["jpg","image/jpeg"];

    if (buffer.length >= 12 &&
        buffer.toString("ascii",0,4) === "RIFF" &&
        buffer.toString("ascii",8,12) === "WEBP")
        return ["webp","image/webp"];

    return null;
}

async function init(db) {
    await db.batch([
        `CREATE TABLE IF NOT EXISTS asta_images (
            name TEXT PRIMARY KEY,
            mime TEXT NOT NULL,
            size INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS asta_image_chunks (
            name TEXT NOT NULL,
            part INTEGER NOT NULL,
            data BLOB NOT NULL,
            PRIMARY KEY(name,part),
            FOREIGN KEY(name) REFERENCES asta_images(name)
            ON DELETE CASCADE
        )`
    ],"write");
}

async function save(db,name,buffer) {
    const type = format(buffer);

    if (!type || buffer.length > MAX ||
        !/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(name)) {
        throw new Error("Imagem invalida.");
    }

    const statements = [{
        sql: "INSERT INTO asta_images (name,mime,size) VALUES (?,?,?)",
        args: [name,type[1],buffer.length]
    }];

    for (let i=0;i<buffer.length;i+=CHUNK) {
        statements.push({
            sql: "INSERT INTO asta_image_chunks (name,part,data) VALUES (?,?,?)",
            args: [
                name,
                i/CHUNK,
                new Uint8Array(buffer.subarray(i,i+CHUNK))
            ]
        });
    }

    await db.batch(statements,"write");

    return "/assets/uploads/"+name;
}

function configure(app,db,auth) {
    let ready;

    function ensure() {
        if (!ready) {
            ready = init(db).catch(error => {
                ready = null;
                throw error;
            });
        }
        return ready;
    }

    app.post("/api/admin/upload-image",auth,
        express.raw({
            type: ["image/png","image/jpeg","image/webp"],
            limit: MAX
        }),
        async (req,res) => {
            const type = format(req.body);

            if (!type || req.body.length > MAX) {
                return res.status(400).json({
                    error: "Selecione uma imagem valida de ate 4 MB."
                });
            }

            await ensure();

            const name = crypto.randomUUID()+"."+type[0];
            const image = await save(db,name,req.body);

            res.status(201).json({ success:true,image });
        }
    );

    app.get("/assets/uploads/:name",async (req,res,next) => {
        const name = req.params.name;

        if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(name)) {
            return res.sendStatus(404);
        }

        await ensure();

        const result = await db.execute({
            sql: "SELECT mime,size FROM asta_images WHERE name=?",
            args: [name]
        });

        const meta = result.rows[0];

        if (!meta) return next();

        const chunks = await db.execute({
            sql: "SELECT data FROM asta_image_chunks WHERE name=? ORDER BY part",
            args: [name]
        });

        const buffer = Buffer.concat(
            chunks.rows.map(row => Buffer.from(row.data))
        );

        if (buffer.length !== Number(meta.size)) {
            throw new Error("Imagem incompleta.");
        }

        res.set({
            "Content-Type": meta.mime,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public,max-age=86400"
        });

        res.send(buffer);
    });
}

module.exports = { configure,init,save };
