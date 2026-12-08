"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const db = require("./server/database-turso");
const images = require("./server/images-turso");

const hash = buffer =>
    crypto.createHash("sha256").update(buffer).digest("hex");

async function main() {
    await images.init(db);

    const folder = path.join(__dirname, "assets", "uploads");

    const files = fs.readdirSync(folder, {
        withFileTypes: true
    }).filter(file =>
        file.isFile() &&
        /^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(file.name)
    );

    let migrated = 0;
    let existing = 0;
    let verified = 0;

    for (const file of files) {
        const buffer = fs.readFileSync(
            path.join(folder, file.name)
        );

        const result = await db.execute({
            sql: "SELECT name FROM asta_images WHERE name=?",
            args: [file.name]
        });

        if (!result.rows.length) {
            await images.save(db, file.name, buffer);
            migrated++;
        } else {
            existing++;
        }

        const chunks = await db.execute({
            sql: `SELECT data FROM asta_image_chunks
                  WHERE name=? ORDER BY part`,
            args: [file.name]
        });

        const restored = Buffer.concat(
            chunks.rows.map(row => Buffer.from(row.data))
        );

        if (hash(buffer) !== hash(restored)) {
            throw new Error(
                "Imagem divergente: " + file.name
            );
        }

        verified++;

        console.log("[OK]", file.name);
    }

    console.log("\n========================================");
    console.log(" ASTA - MIGRACAO DE IMAGENS");
    console.log("========================================");
    console.log("Imagens encontradas:", files.length);
    console.log("Imagens migradas:", migrated);
    console.log("Imagens existentes:", existing);
    console.log("Imagens verificadas:", verified);
    console.log("========================================");
}

main()
    .catch(error => {
        console.error("[ERRO]", error.message);
        process.exitCode = 1;
    })
    .finally(() => db.close());
