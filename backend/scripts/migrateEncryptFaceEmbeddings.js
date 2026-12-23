/**
 * Encrypt legacy plaintext face embeddings (number[128]) in place, using the
 * existing AES-256-GCM format from services/encryptionService.js.
 *
 * Usage (dry run is the default and writes nothing):
 *   FACE_ENCODING_ENCRYPTION_KEY=... node scripts/migrateEncryptFaceEmbeddings.js --uri "<mongodb uri>"
 *   FACE_ENCODING_ENCRYPTION_KEY=... node scripts/migrateEncryptFaceEmbeddings.js --uri "<mongodb uri>" --apply
 *
 * The URI must be passed explicitly (MIGRATION_MONGO_URI or --uri); MONGO_URI
 * from .env is never used. The key must be the SAME key the backend uses.
 *
 * Each record is updated with a compare-and-set on the old plaintext value, and
 * every ciphertext is decrypted and compared before it is written, so a wrong
 * key or concurrent change cannot corrupt data. No embedding values are printed.
 */

const mongoose = require("mongoose");
const { encryptFaceEncoding, decryptFaceEncoding, assertEncryptionConfigured } = require("../services/encryptionService");

const parseArgs = () => {
    const args = process.argv.slice(2);
    const uriIndex = args.indexOf("--uri");
    return {
        uri: uriIndex >= 0 ? args[uriIndex + 1] : process.env.MIGRATION_MONGO_URI,
        apply: args.includes("--apply")
    };
};

const isPlaintextEmbedding = (v) =>
    Array.isArray(v) && v.length === 128 && v.every((n) => typeof n === "number" && Number.isFinite(n));

const run = async ({ uri, apply }) => {
    if (!uri) {
        throw new Error("Pass the target database explicitly: --uri <mongodb uri> (or MIGRATION_MONGO_URI)");
    }
    assertEncryptionConfigured();
    await mongoose.connect(uri);
    const voters = mongoose.connection.db.collection("voters");
    let found = 0;
    let encrypted = 0;
    let invalid = 0;
    try {
        // Raw driver access: bypasses the Voter post-init hook on purpose.
        const cursor = voters.find({ faceEmbedding: { $type: "array" } }, { projection: { faceEmbedding: 1 } });
        for await (const doc of cursor) {
            found++;
            if (!isPlaintextEmbedding(doc.faceEmbedding)) {
                invalid++;
                console.warn(`  voter ${doc._id}: stored embedding is not a valid 128-d vector; left unchanged`);
                continue;
            }
            if (!apply) continue;
            const ciphertext = encryptFaceEncoding(doc.faceEmbedding);
            const roundTrip = decryptFaceEncoding(ciphertext);
            if (roundTrip.length !== 128 || roundTrip.some((n, i) => n !== doc.faceEmbedding[i])) {
                throw new Error(`Round-trip verification failed for voter ${doc._id}; aborting`);
            }
            const res = await voters.updateOne(
                { _id: doc._id, faceEmbedding: doc.faceEmbedding },
                { $set: { faceEmbedding: ciphertext, faceEncodingEncrypted: true } }
            );
            if (res.modifiedCount === 1) encrypted++;
        }
        console.log(`Plaintext embeddings found: ${found}; invalid: ${invalid}; encrypted: ${encrypted}${apply ? "" : " (dry run)"}`);
        return { found, invalid, encrypted, applied: apply };
    } finally {
        await mongoose.disconnect();
    }
};

if (require.main === module) {
    run(parseArgs()).catch((err) => {
        console.error("Migration failed:", err.message);
        process.exit(1);
    });
}

module.exports = { run };
