const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

const { sanitizeMiddleware } = require("../middleware/sanitizeMiddleware");

// End-to-end transport test for C2.
//
// This boots the REAL sanitizeMiddleware inside an Express app and forwards an
// image to a stand-in "face service" over real HTTP, mirroring how the backend
// forwards `capturedImage` / `image` to the Python service. It proves the base64
// image survives sanitization and is byte-for-byte decodable downstream.
//
// The real Python service uses the dlib-based `face_recognition` library to do
// the actual match; that native dependency cannot be built in CI, so the match
// step is stubbed. The bug fixed by C2 lives entirely in the Node transport
// layer (base64 corruption), which this exercises faithfully end-to-end.

const buildBase64Image = () => {
  const bytes = [0xff, 0xd8, 0xff];
  for (let i = 0; i < 256; i++) bytes.push(i);
  bytes.push(0xff, 0xd9);
  const buf = Buffer.from(bytes);
  return { buf, base64: buf.toString("base64") };
};

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });

// Stub face service: decodes the base64 image and validates it, just like the
// Python service does before running recognition.
const startFaceService = () =>
  new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const body = await readJson(req);
      const b64 = req.url === "/encode-face" ? body.image : body.capturedImage;

      const raw = typeof b64 === "string" && b64.includes(",")
        ? b64.split(",")[1]
        : b64;

      let decoded;
      try {
        decoded = Buffer.from(raw, "base64");
      } catch {
        decoded = null;
      }

      const looksLikeJpeg =
        decoded && decoded.length > 2 && decoded[0] === 0xff && decoded[1] === 0xd8;

      res.setHeader("Content-Type", "application/json");
      if (!decoded || !looksLikeJpeg) {
        res.statusCode = 400;
        res.end(JSON.stringify({ verified: false, message: "Invalid image format" }));
        return;
      }

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          verified: true,
          message: "Face verified successfully",
          decodedHex: decoded.toString("hex")
        })
      );
    });
    server.listen(0, () => resolve(server));
  });

// Backend app wired with the REAL sanitize middleware, forwarding to the face service.
const startBackend = (faceServiceUrl) =>
  new Promise((resolve) => {
    const app = express();
    app.use(express.json({ limit: "10mb" }));
    app.use(sanitizeMiddleware);

    app.post("/api/face/verify", async (req, res) => {
      const r = await fetch(`${faceServiceUrl}/verify-face`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capturedImage: req.body.capturedImage,
          storedEncoding: new Array(128).fill(0.1)
        })
      });
      res.status(r.status).json(await r.json());
    });

    app.post("/api/face/generate-encoding", async (req, res) => {
      const r = await fetch(`${faceServiceUrl}/encode-face`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: req.body.image })
      });
      res.status(r.status).json(await r.json());
    });

    const server = app.listen(0, () => resolve(server));
  });

let faceService;
let backend;
let baseUrl;

test.before(async () => {
  faceService = await startFaceService();
  const facePort = faceService.address().port;
  backend = await startBackend(`http://127.0.0.1:${facePort}`);
  baseUrl = `http://127.0.0.1:${backend.address().port}`;
});

test.after(async () => {
  await new Promise((r) => backend.close(r));
  await new Promise((r) => faceService.close(r));
});

test("E2E: /api/face/verify forwards an intact, decodable image", async () => {
  const { base64, buf } = buildBase64Image();
  const res = await fetch(`${baseUrl}/api/face/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ capturedImage: base64 })
  });
  const json = await res.json();

  assert.equal(res.status, 200);
  assert.equal(json.verified, true);
  // The image the face service decoded equals the original bytes.
  assert.equal(json.decodedHex, buf.toString("hex"));
});

test("E2E: /api/face/verify accepts a full data-URL image", async () => {
  const { base64 } = buildBase64Image();
  const res = await fetch(`${baseUrl}/api/face/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ capturedImage: `data:image/jpeg;base64,${base64}` })
  });
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.verified, true);
});

test("E2E: /api/face/generate-encoding forwards an intact image", async () => {
  const { base64, buf } = buildBase64Image();
  const res = await fetch(`${baseUrl}/api/face/generate-encoding`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: base64 })
  });
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.verified, true);
  assert.equal(json.decodedHex, buf.toString("hex"));
});
