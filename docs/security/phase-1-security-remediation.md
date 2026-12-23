# Phase 1 Security Remediation — Secure Voting Platform

Status: implemented on the working tree (not committed), 2026-12-23.
Scope: Phase 1 only (security and core stabilisation). No Phase 2 work was started.

Companion documents:
- [ballot-privacy-architecture.md](ballot-privacy-architecture.md): voting data model, threat model, migration, blockers.
- [phase-1-test-report.md](phase-1-test-report.md): commands, results, negative-control evidence.

---

## Update — session 4 (2026-12-23): H1 readiness, M4

- **H1 root cause (environment):** `mediapipe==0.10.7` requires `protobuf<4`. The shared interpreter had protobuf 5.29.6, pulled in by unrelated Google SDKs, so Face Mesh graph parsing failed.
  - Fix: pin `protobuf==3.20.3` in `ml-service/requirements.txt` and run the service in its own virtualenv.
  - Startup self-check: `/health` now reports `liveness_ready`; when not ready, `/verify-liveness-challenge` answers 503 and the backend passes on 503.
  - Verified in an isolated virtualenv: all 48 ML tests pass, including the 19 legacy liveness tests that were failing.
  - **Real-camera validation is still pending:** see `liveness-real-camera-validation.md`.
- **M4 root cause:** with `trust proxy = loopback`, `req.ip` was the CloudFront edge address, so viewers shared rate-limit buckets.
  - Fix: `buildTrustProxy()` trusts loopback plus CloudFront ranges from `TRUST_PROXY_CLOUDFRONT_RANGES_FILE` (AWS `ip-ranges.json` or a CIDR array).
  - Spoofable values (`true`, `*`, hop counts) and malformed entries fail startup.
  - Client-supplied `X-Forwarded-For` entries are ignored; requests that bypass CloudFront are keyed on their real source.
  - **Not fixed in active config:** nginx `limit_req` is still keyed on the edge address. A reviewed example is in `nginx/snippets/cloudfront-realip.conf.example`; production nginx was not modified, per instruction.

## Closure update — session 3 (2026-12-23)

Findings from the closure audit (`docs/ai-session-reports/2026-12-23-session-2.md`), implemented and tested:

| ID | Finding | Fix | Main files |
|---|---|---|---|
| C1 | Voter JWT issued before OTP | Login returns only a generic message + opaque `challengeId`; `POST /api/voter/verify-otp` is the only way to get a voter JWT (`otpVerified` claim, required by `authMiddleware`). Applies to already-voted/view-only voters. Old `POST /api/election/verify-otp` removed. | `services/otpVerification.js`, `controllers/voterAuthController.js`, `models/LoginChallenge.js`, `middleware/authMiddleware.js` |
| C2 | Public live tallies | Counts only after publication (public) or after voting ends (owner); owner list and analytics redacted while `ACTIVE` | `controllers/electionController.js` |
| H1 | No liveness | Server-issued random 4-step challenge (single use, 120 s, stored hashed); ML checks the actions in order, no unrequested turns, identity at start/each step/end; exact frame replays rejected; single-frame `/face/verify` refuses | `controllers/faceController.js`, `ml-service/liveness_challenge.py`, `ml-service/face_api.py`, `frontend/src/pages/VoterDashboard.jsx` |
| H2 | Similarity oracle | No distance, confidence or liveness internals in responses; ML text forwarded only if short and digit-free | `controllers/faceController.js` |
| H3 | Face service exposed | `X-Internal-Token` (`ML_SERVICE_TOKEN`, constant-time compare) on every endpoint except `/health`; no CORS; binds 127.0.0.1 by default (Flask and gunicorn); 12 MB body limit (413); nginx `/ml/` routes removed; backend fails closed (503) | `ml-service/face_api.py`, `gunicorn.conf.py`, `nginx/*.conf` |
| H4 | No revocation without Redis | Every JWT has a `jti`; logout writes the jti (never the token) to `revoked_tokens` (TTL index); lookup failure → 503; tokens without a jti → 401; passport session fallback removed | `config/jwt.js`, `models/RevokedToken.js`, `services/tokenRevocation.js`, `routes/authRoutes.js` |
| H5 | Login enumeration | One response shape for every case; same work on every path (lookups + one bcrypt hash); e-mail sent asynchronously; account lockout counted identically for decoys | `services/otpVerification.js`, `models/LoginAttemptCounter.js` |
| H6 | Weak face keys | Key must be exactly 64 hex characters (hex-decoded). The legacy SHA-256 derivation is used only to decrypt, after strict format checks and failed GCM authentication under the primary key. | `services/encryptionService.js`, `models/Voter.js` |
| H7 | Public reports | `/reports` static route removed; `reportPath` dropped from public and voter responses; UI uses the owner-only `/report` stream | `server.js`, `controllers/electionController.js`, `frontend/src/components/ElectionReports.jsx` |
| M1 | `live-stats` open | Owner, or a voter of that election only; others get 404 | `controllers/electionController.js` |
| M2 | Unsafe second encryption module | `backend/security/encryptionService.js` deleted (only a unit test imported it; no data used it) | — |
| M3 | Broken hardening suite | Rewritten: real fixtures and routes, exact assertions, isolated database | `test/security-hardening.test.js` |
| M5 | `.gitignore` ignored `config/` source | Only `config/*.local.*` and `config/*.secret.*` are ignored now | `backend/.gitignore` |
| M7 | Any Google account became a commissioner | `COMMISSIONER_EMAIL_ALLOWLIST` checked on every sign-in; a verified Google e-mail is required; an empty list admits nobody | `config/passport.js` |
| — | Async e-mail could crash the process | Synchronous throws and non-promise returns are now caught | `controllers/voterAuthController.js` |

**New configuration:**
- `ML_SERVICE_TOKEN`: at least 32 characters, the same value on backend and ML service; required in production.
- `ML_BIND_HOST`: default `127.0.0.1`.
- `ML_MAX_REQUEST_BYTES`: optional request-size limit.
- `COMMISSIONER_EMAIL_ALLOWLIST`: comma-separated addresses.
- `FACE_ENCODING_ENCRYPTION_KEY`: now strictly 64 hex characters.

**Contract changes (frontend updated in the same change set):**
- Voter login is two steps.
- Voter tokens last 2 h; commissioner tokens 1 d.
- `batch-vote` no longer takes an OTP.
- `/face/verify` refuses; use `/face/liveness-challenge` then `/face/verify-with-liveness`.
- Existing JWTs (no `jti`) stop working after deployment, so everyone must log in again.

**Liveness limitations:**
- These are heuristics, not certified presentation-attack detection (ISO/IEC 30107-3).
- Real-time deepfakes, or a live accomplice following the instructions, are not defeated.
- Frame timing is controlled by the client.
- Only *exact* replays are hash-detected.
- The MediaPipe extraction could not run in the development environment (protobuf/MediaPipe graph parse error), so the end-to-end liveness decision on real video is **not verified**. The challenge logic is tested with synthetic observations.

## 0. Deploy blockers: read before deploying

1. **`FACE_ENCODING_ENCRYPTION_KEY` is now mandatory in production.** The server refuses to start without it, and face enrollment fails closed in every environment. The current `backend/.env` has `NODE_ENV=production` and **no key**, so this backend will not start until a key is added.
   - Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - Store it like any other secret, and back it up. Losing the key makes every stored template unreadable.
2. **Existing biometric data is very likely stored in plaintext.** No key was configured, and the old pre-save hook swallowed the "missing key" error and wrote the raw array. After setting the key, run `scripts/migrateEncryptFaceEmbeddings.js` (see §4).
3. **Existing votes still link voter to candidate** until `scripts/migrateLegacyVotes.js --apply` runs (see the ballot-privacy doc). Results stay correct before and after the migration.
4. **CORS is strict in production.** Only `CLIENT_URL` and `CORS_ALLOWED_ORIGINS` are allowed. A local frontend on `localhost:3000` against a backend running with `NODE_ENV=production` gets 403 unless you add `CORS_ALLOWED_ORIGINS=http://localhost:3000` or run with `NODE_ENV=development`.
5. **MongoDB must support transactions** (a replica set; Atlas qualifies). On a standalone server, voting now returns 503 instead of writing non-atomically.
6. **New files must be committed.** The new security config lives in `backend/security/securityConfig.js`, deliberately not in `backend/config/`: `backend/.gitignore` ignores `config/`, so a new file there would silently be left out of commits and the deploy would crash on `require`.

---

## 1. Findings and fixes

Each audit finding was reproduced before it was fixed. Findings marked ★ were not in the original audit and turned up during inspection.

### A1. CORS allowed any origin with credentials (Critical)
- **Root cause:** in `server.js`, the `origin` callback ended with `return callback(null, true)` for every origin. Any website could make credentialed requests and read the responses.
- **Fix:** new `security/securityConfig.js` builds the allow-list from `CLIENT_URL` plus `CORS_ALLOWED_ORIGINS` (normalised, deduplicated). Localhost origins are added only outside production.
  - Unknown origins get no `Access-Control-Allow-*` headers.
  - `rejectUntrustedOrigins` also answers them with 403, so simple cross-site POSTs never reach a handler.
  - Requests with no `Origin` header (health checks, server-to-server calls, same-origin GETs) pass through without CORS headers and still face normal authentication.
- **Files:** `server.js`, `security/securityConfig.js`.

### A2. Production session secret fallback (High)
- **Root cause:** `secret: process.env.SESSION_SECRET || 'fallback_secret_key'`.
- **Fix:**
  - `getSessionSecret()` throws in production when the secret is missing, shorter than 32 characters, or a known placeholder.
  - In development it uses a random per-process secret when none is set.
  - `assertJwtSecretStrength()` applies the same rule to `JWT_SECRET`.
  - Error messages never contain secret values.
- **Files:** `server.js`, `security/securityConfig.js`.

### A3. Face upload had no role or ownership check (Critical)
- **Root cause:**
  - The inline `/api/face/upload` handler (image path) only required authentication. Any voter could overwrite any voter's face template.
  - No face route checked roles. `/generate-encoding` returned raw embeddings to any authenticated user.
- **Fix:**
  - `routes/faceRoutes.js` now requires `voter` for verify, verify-with-liveness, enroll and status, and `commissioner` for upload and generate-encoding.
  - The image upload moved to `faceController.uploadFaceImage`. It and `uploadFaceEncoding` share `findVoterOwnedByCommissioner`: the voter must belong to an election whose `createdBy` is the caller. A foreign voter gets the same 404 as a missing one.
  - Upload now uses `voter.save()`, so the embedding is encrypted. The old `findByIdAndUpdate` bypassed the encryption hook.
  - `generate-encoding` no longer returns the embedding (contract change; there are no frontend callers).
- **Files:** `routes/faceRoutes.js`, `controllers/faceController.js`.

### A4. Excel import lacked an ownership check (High)
- **Root cause:** `uploadExcel` used `Election.findById(electionId)`.
- **Fix:**
  - The lookup is now `Election.findOne({ _id, createdBy: req.user.userId })`. A foreign election gets 404 before the file is parsed, so there are no writes and no e-mails.
  - A corrupt spreadsheet now returns 400 instead of 500.
  - Per-row logs no longer contain e-mail addresses or phone numbers.
- **Files:** `controllers/commissionerController.js`.

### A5. Rate limiting and lockout were not wired; OTP brute force was unbounded (Critical)
- **Root cause:**
  - `redisRateLimit.js` and `accountLockout.js` were imported by nothing.
  - `/api/election/verify-otp` allowed unlimited guesses at a 6-digit OTP over its 10-minute life.
  - Wiring the old limiter as-is would have caused an outage: in production without Redis it denied every request.
  - The old lockout helpers used read-modify-write, which concurrent requests bypass.
- **Fix:**
  - **Persistent OTP attempt counter** (`services/otpVerification.js`), shared by `/verify-otp`, `/vote` and `/batch-vote`:
    - Each comparison first **reserves an attempt atomically** (one `findOneAndUpdate` pipeline on the voter document).
    - At 5 failures the voter is locked for 15 minutes and the current OTP is invalidated.
    - Success resets the counter. Failures older than the window decay.
    - The bound holds under concurrency, across instances, without Redis, and across routes. Tests show at most 5 comparisons from 15 parallel guesses.
  - **Rate limiter** rewritten:
    - Redis mode does `INCR` first, then compares (race-free) and falls back to memory on errors.
    - Memory mode is the default: exact for the current single PM2 instance, but per-process if scaled.
    - Wired as follows:

      | Route | Limit |
      |---|---|
      | voter login | 100/15 min per IP (campus NAT) and 5/15 min per (e-mail, election code) |
      | OTP routes | 20/15 min per voter (one shared bucket) |
      | face verify / enroll | 10/15 min per voter |
      | commissioner face upload / generate | 300/15 min |

  - `app.set('trust proxy', TRUST_PROXY || 'loopback')`, so `req.ip` is the real client behind nginx and cannot be spoofed through `X-Forwarded-For` by direct clients.
  - ★ OTPs now come from `crypto.randomInt` instead of `Math.random`.
  - ★ Voter login returns one message for "not registered" and "wrong domain".
    - Limitation: a *successful* login still reveals registration, because it returns 200. Fixing that needs a flow change (§3).
- **Files:** `middleware/redisRateLimit.js`, `services/otpVerification.js`, `middleware/otpMiddleware.js`, `routes/electionRoutes.js`, `routes/voterAuthRoutes.js`, `controllers/voterAuthController.js`, `controllers/electionController.js` (`verifyOtpOnly`), `utils/otpGenerator.js`, `server.js`.

### A6. OTP middleware did not reject election mismatches (High)
- **Root cause:** when `{_id, electionId}` matched nothing, the middleware re-queried by `_id` alone and **continued**, validating the OTP for the wrong election. That fallback query also omitted `otpExpiry`, so expiry was skipped. It logged OTP values.
- **Fix:**
  - The voter must belong to the requested election. A mismatch returns 403 and stops processing; there is no fallback.
  - OTP values, hashes and request bodies are never logged.
- **Files:** `middleware/otpMiddleware.js`, `services/otpVerification.js`.

### B1. Encrypted face embeddings were never decrypted; plaintext was persisted (Critical)
Reproduced on a real replica set:
- **Without a key**, the pre-save hook caught the encryption error and saved the plaintext array, with `faceEncodingEncrypted: true`.
- **With a key**, `post('init')` checked `doc.faceEncodingEncrypted`. That field is `select: false`, so it was always undefined, decryption never ran, and the ML service received ciphertext. Face verification could not work.
- `findByIdAndUpdate` in the upload route skipped encryption entirely.

Fix in `models/Voter.js`:
- **Decryption follows the stored type:** a string is ciphertext; an array is legacy plaintext, flagged in `$locals`.
- **Decrypt exactly once per load.** The path is unmarked afterwards, so later saves never rewrite or re-encrypt it (verified byte-for-byte).
- **The pre-save hook fails the save** rather than persist plaintext. A string is accepted only if it decrypts under the current key; the old length-only `isEncrypted` accepted any long string.
- **Decryption failure** (wrong key, tampered data): the in-memory value becomes `null` and `$locals.faceEmbeddingUnavailable` is set. Stored ciphertext is left untouched. Verification returns a generic 500 and sends nothing to the ML service.
- **`toJSON` strips** OTP, embedding and lockout fields as defence in depth.

Also changed:
- The encryption service no longer logs error objects (a JSON parse error can echo decrypted bytes) and rejects truncated input.
- Production startup asserts that the key is configured.
- The ciphertext format is **unchanged** (base64 of salt, IV, tag and data). Existing ciphertext needs no migration.
- **Files:** `models/Voter.js`, `services/encryptionService.js`, `controllers/faceController.js`, `server.js`, `scripts/migrateEncryptFaceEmbeddings.js`.
- `security/encryptionService.js` (a second, unused implementation with a random fallback key) is not referenced by application code. It is left untouched; see Remaining work.

### C1. Sensitive logging (High)
Removed or restricted:
- `mongoose.set("debug", true)`: now only when `MONGOOSE_DEBUG=true` and not in production.
- Change-stream logging of `fullDocument` and updated values: now logs operation, document id and field *names* only.
- `config/db.js` printing the full `MONGO_URI` **including credentials**. ★
- OTP values and request bodies in the OTP middleware.
- Vote logs pairing voter id with candidate.
- Election model debug hooks that printed update payloads (a vote's `$inc` path names the chosen candidate).
- E-mail addresses in lockout, Excel and voter-controller logs.
- Error objects with `error.message` echoed in face API 500 responses.

Tests capture all console output during OTP failure, mismatch and success, and during the OTP e-mail flow, with debug logging forced on. They assert that no OTP, OTP hash or candidate choice appears.

### C2. Authentication review
| Item | Finding | Phase 1 action |
|---|---|---|
| JWT in OAuth redirect URL | Token and user were in the **query string**: visible to CloudFront and nginx logs, browser history and `Referer` | Token is now in the URL **fragment**, which is never sent to servers. The frontend reads it and immediately calls `history.replaceState`. `Cache-Control: no-store` and `Referrer-Policy: no-referrer` are set on the redirect. The frontend also accepts the query string so a rolling deploy works. |
| Redirect target from Host/Referer | `getClientUrl` and `getCallbackUrl` trusted `Host` and `Referer` | That heuristic now applies only outside production; production uses env configuration exclusively |
| Persistent passport session | The OAuth callback created a session cookie that `authMiddleware` accepts as commissioner auth; it survived frontend logout | The callback now uses `session: false`; the app authenticates with the JWT |
| Logout | The frontend never called `/api/auth/logout` | `AuthContext.logout()` calls it on a best-effort basis, then clears local state |
| Token validation | `jwt.verify` had no algorithm pinning | Pinned to `HS256`. Lifetime kept at 1 day (the `.env` value of `JWT_EXPIRES_IN` is still ignored, unchanged) |
| Token revocation | Works only when Redis is enabled; otherwise logout cannot invalidate a token before it expires | **Not changed**, by the instruction not to add an incomplete revocation mechanism. Documented below. |
| ★ Face session expiry | `otpMiddleware` did not load `faceVerificationExpiry` (`select: false`), so an expired face session never blocked voting | The field is now loaded and enforced (test included) |

### D. Voting integrity and ballot privacy
See [ballot-privacy-architecture.md](ballot-privacy-architecture.md). In summary:
- **Votes are now two records:**
  - `VoterParticipation` (voter, election, post; unique index).
  - `AnonymousBallot` (election, post, candidate; random UUID `_id`; no timestamps; clustered collection).
- **One mandatory transaction** covers participations, ballots, tally counters and voter flags. There is **no non-transactional fallback**: a standalone MongoDB returns 503.
- **Batches are all-or-nothing.** Any invalid entry rejects the whole batch with no writes.
- **Tally counters are now inside the transaction.** ★ The original code passed `{ session }` as a fourth argument to `Election.updateOne`, which Mongoose 8 ignores. Counters therefore incremented **outside** the transaction and survived aborts (reproduced).
- ★ The counter-update guard checks `matchedCount` with `$elemMatch`. `modifiedCount` is always 1 because `Election` has timestamps.
- **Vote events** carry no voter id and no candidate.
- ★ **Pre-existing results bug fixed:** `getResults` and `getPublishedResults` spread Mongoose subdocuments, so `postName` and candidate names never reached voters' results page.
- **Ballot secrecy against operators and DB administrators is NOT established** (oplog, backups, and the backend process itself). See the blockers in the architecture doc.

---

## 2. Configuration changes

| Variable | Status | Notes |
|---|---|---|
| `FACE_ENCODING_ENCRYPTION_KEY` | **new, required** | Production refuses to start without it; it must be stable |
| `SESSION_SECRET`, `JWT_SECRET` | stricter | At least 32 characters and not a placeholder (production) |
| `CLIENT_URL` | now the CORS allow-list | Production frontend origin |
| `CORS_ALLOWED_ORIGINS` | new, optional | Comma-separated extra origins |
| `TRUST_PROXY` | new, optional | Default `loopback`; verify it against the CloudFront → nginx → node chain |
| `MONGOOSE_DEBUG` | now honoured | Ignored in production |
| MongoDB topology | requirement | Replica set or Atlas; needs clustered-collection support (MongoDB 5.3 or later) |

Both `backend/.env.example` and `deployment/production.env.example` are updated with placeholders only.

## 3. Remaining limitations (summary)
Full list by severity: [phase-1-test-report.md §6](phase-1-test-report.md).
- Ballot secrecy against privileged insiders is not established.
- Voter JWTs are issued at login, before OTP verification (e-mail plus a shared election code is enough). This allows face self-enrollment on another voter's account and access to voter read endpoints. The fix needs a coordinated flow change: issue a pre-auth token, then the full token after the OTP.
- Without Redis there is no server-side token revocation. Tokens live in `localStorage`, so XSS could steal them.
- Without Redis, rate limits are per process.
