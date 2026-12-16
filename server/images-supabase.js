"use strict";

const express = require("express");
const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

const MAX = 4 * 1024 * 1024;
const BUCKET = "asta-uploads";

const validName = name =>
    typeof name === "string" &&
    /^[a-f0-9-]{1,100}\.(png|jpg|jpeg|webp)$/i.test(name);

function createStorage() {

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;

    if (!url || !key) {
        throw new Error("Storage nao configurado.");
    }

    return createClient(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    }).storage;
}

function format(buffer) {

    if (!Buffer.isBuffer(buffer)) return null;

    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
            Buffer.from("89504e470d0a1a0a", "hex")
        )
    ) {
        return ["png", "image/png"];
    }

    if (
        buffer.length >= 3 &&
        buffer[0] === 255 &&
        buffer[1] === 216 &&
        buffer[2] === 255
    ) {
        return ["jpg", "image/jpeg"];
    }

    if (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return ["webp", "image/webp"];
    }

    return null;
}

async function save(storage, name, buffer) {

    const type = format(buffer);

    if (
        !type ||
        buffer.length > MAX ||
        !validName(name)
    ) {
        throw new Error("Imagem invalida.");
    }

    const extension = name.split(".").pop().toLowerCase();

    if (
        extension !== type[0] &&
        !(extension === "jpeg" && type[0] === "jpg")
    ) {
        throw new Error("Extensao incompativel.");
    }

    const { error } = await storage
        .from(BUCKET)
        .upload(name, buffer, {
            contentType: type[1],
            cacheControl: "86400",
            upsert: false
        });

    if (error) {
        throw new Error("Falha no armazenamento da imagem.");
    }

    return "/assets/uploads/" + name;
}

function configure(
    app,
    db,
    auth,
    storage = createStorage()
) {

    app.post(
        "/api/admin/upload-image",
        auth,

        express.raw({
            type: [
                "image/png",
                "image/jpeg",
                "image/webp"
            ],
            limit: MAX
        }),

        async (req, res, next) => {

            try {

                const type = format(req.body);

                if (
                    !type ||
                    req.body.length > MAX ||
                    !req.is(type[1])
                ) {
                    return res.status(400).json({
                        error: "Selecione uma imagem valida de ate 4 MB."
                    });
                }

                const name =
                    crypto.randomUUID() + "." + type[0];

                const image = await save(
                    storage,
                    name,
                    req.body
                );

                res.status(201).json({
                    success: true,
                    image
                });

            } catch (error) {
                next(error);
            }
        }
    );

    app.get(
        "/assets/uploads/:name",

        (req, res) => {

            const name = req.params.name;

            if (!validName(name)) {
                return res.sendStatus(404);
            }

            const { data } = storage
                .from(BUCKET)
                .getPublicUrl(name);

            res.set(
                "Cache-Control",
                "public,max-age=300"
            );

            return res.redirect(302, data.publicUrl);
        }
    );
}

module.exports = {
    configure,
    createStorage,
    save,
    format,
    validName,
    MAX,
    BUCKET
};