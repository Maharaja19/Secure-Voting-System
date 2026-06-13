const test = require("node:test");
const assert = require("node:assert/strict");

const {
  sanitizeMiddleware,
  sanitizeObject,
  RAW_FIELDS
} = require("../middleware/sanitizeMiddleware");

// Build a base64 payload that is guaranteed to contain characters from the
// base64 alphabet that validator.escape() would otherwise rewrite ("/" -> &#x2F;).
const buildBase64Image = () => {
  const bytes = [0xff, 0xd8, 0xff]; // JPEG SOI marker so it looks like a real image
  for (let i = 0; i < 256; i++) bytes.push(i);
  bytes.push(0xff, 0xd9); // JPEG EOI marker
  const base64 = Buffer.from(bytes).toString("base64");
  return { bytes: Buffer.from(bytes), base64 };
};

test("base64 image must contain characters escape() would corrupt", () => {
  const { base64 } = buildBase64Image();
  // Sanity check: the test payload actually exercises the bug class.
  assert.ok(base64.includes("/"), "expected base64 to contain '/'");
});

test("sanitizeObject preserves raw base64 in capturedImage exactly", () => {
  const { base64 } = buildBase64Image();
  const out = sanitizeObject({ capturedImage: base64 });
  assert.equal(out.capturedImage, base64);
  assert.ok(!out.capturedImage.includes("&#x2F;"), "capturedImage was HTML-escaped");
});

test("sanitizeObject preserves a data-URL image field exactly", () => {
  const { base64 } = buildBase64Image();
  const dataUrl = `data:image/jpeg;base64,${base64}`;
  const out = sanitizeObject({ image: dataUrl });
  assert.equal(out.image, dataUrl);
});

test("preserved base64 still decodes to the identical image bytes", () => {
  const { base64, bytes } = buildBase64Image();
  const out = sanitizeObject({ capturedImage: base64 });
  const decoded = Buffer.from(out.capturedImage, "base64");
  assert.deepEqual(decoded, bytes);
  // Still a valid JPEG envelope after the round-trip.
  assert.equal(decoded[0], 0xff);
  assert.equal(decoded[1], 0xd8);
});

test("sanitizeObject preserves faceEncoding numeric arrays", () => {
  const encoding = [0.123, -0.987, 1, 0, 42.5];
  const out = sanitizeObject({ faceEncoding: encoding });
  assert.deepEqual(out.faceEncoding, encoding);
});

// ---- XSS protection must remain intact for every non-image field ----

test("sanitizeObject still HTML-escapes ordinary string fields (XSS)", () => {
  const out = sanitizeObject({
    name: "<script>alert('xss')</script>",
    email: "a&b@x.com"
  });
  assert.equal(out.name, "&lt;script&gt;alert(&#x27;xss&#x27;)&lt;&#x2F;script&gt;");
  assert.equal(out.email, "a&amp;b@x.com");
});

test("escaping is NOT globally disabled: non-image field with '/' is still escaped", () => {
  const out = sanitizeObject({ bio: "path/to/thing" });
  assert.equal(out.bio, "path&#x2F;to&#x2F;thing");
});

test("only exact raw field names are exempt (capturedImageNote is still escaped)", () => {
  const out = sanitizeObject({ capturedImageNote: "<b>/x</b>" });
  assert.ok(out.capturedImageNote.includes("&lt;b&gt;"));
  assert.ok(out.capturedImageNote.includes("&#x2F;"));
});

test("nested raw fields are also preserved", () => {
  const { base64 } = buildBase64Image();
  const out = sanitizeObject({ payload: { image: base64, label: "a/b" } });
  assert.equal(out.payload.image, base64);
  assert.equal(out.payload.label, "a&#x2F;b");
});

test("RAW_FIELDS exposes the documented image field names", () => {
  assert.ok(RAW_FIELDS.has("capturedImage"));
  assert.ok(RAW_FIELDS.has("image"));
});

test("middleware mutates req.body in place and calls next once", () => {
  const { base64 } = buildBase64Image();
  const req = {
    path: "/api/face/verify",
    body: { capturedImage: base64, name: "<i>x</i>" }
  };
  let calls = 0;
  sanitizeMiddleware(req, {}, () => { calls += 1; });
  assert.equal(calls, 1);
  assert.equal(req.body.capturedImage, base64);
  assert.equal(req.body.name, "&lt;i&gt;x&lt;&#x2F;i&gt;");
});

test("google oauth path bypasses sanitization entirely", () => {
  const req = { path: "/api/auth/google/callback", body: { name: "<i>x</i>" } };
  let called = false;
  sanitizeMiddleware(req, {}, () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.body.name, "<i>x</i>");
});
