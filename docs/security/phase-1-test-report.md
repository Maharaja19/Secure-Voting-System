# Phase 1 Test Report

Date: 2026-12-23. Every number below comes from an actual run. Logs were captured during the session.

## Session 6: reproducible ML environment (latest run)

`mediapipe==0.10.7` is no longer on PyPI; the pins below replace it.

| Package | Pin |
|---|---|
| mediapipe | 0.10.21 |
| protobuf | 4.25.8 |
| OpenCV | `opencv-contrib-python==4.11.0.86` only; `opencv-python` removed |
| dlib | 20.0.1 |

The full transitive set is in `ml-service/constraints.txt`.

Results:
- Fresh `ml-service/.venv` (Windows, CPython 3.11.9):
  - `pip check` reports no broken requirements.
  - ML pytest: 48/48.
- `npm run test:phase1`: 480 passed, 0 failed, 0 skipped. RESULT: PASS (6m05s).
- Linux cp311 x86_64 wheels exist for every pin except dlib and face-recognition-models, which are source-only. Checked by download, not by running on Linux.

The environment guard test now checks:
- protobuf against the range mediapipe declares;
- that exactly one OpenCV distribution is installed;
- Face Mesh initialization.

## Session 5: unified automated runner

Command: `npm run test:phase1` from the repository root (`scripts/phase1/run-phase1-tests.js`). CI: `.github/workflows/phase1-security-tests.yml`, not yet run on GitHub.

| Step | Passed | Failed | Skipped |
|---|---|---|---|
| Syntax (backend JS via `vm.Script`, ML `py_compile`) | 110 | 0 | 0 |
| Backend unit | 68 | 0 | 0 |
| Backend integration (throwaway replica set, unique DB) | 41 | 0 | 0 |
| security + security-hardening | 29 | 0 | 0 |
| Phase 1 regression (excludes proxy and ML live tests, which run as their own steps) | 131 | 0 | 0 |
| Proxy / CloudFront | 17 | 0 | 0 |
| ML pytest (pinned venv) | 48 | 0 | 0 |
| Live backend ↔ ML round trip (`liveness_ready=true`) | 3 | 0 | 0 |
| Frontend build | 1 | 0 | 0 |
| Frontend ESLint, compared with `scripts/phase1/eslint-baseline.json` | 32 files | 0 | 0 |

Total: 480 passed, 0 failed, 0 skipped. Wall time 2m43s.

New tests are in `backend/test/phase1/regression-gaps.test.js` (8):
- OTP challenge expiry: the correct code is refused with the same message as a wrong code.
- Migrations, dry run and refusal paths only:
  - no `--uri` (both scripts);
  - missing, short or non-hex key;
  - dry run writes nothing and prints no embedding values or IDs;
  - a standalone target is refused;
  - no `MONGO_URI` or dotenv fallback.

Any skipped test fails its step. ESLint has 19 pre-existing errors and fails only if they increase.

The first run had a flaky cold-start hook timeout (5 s); the runner now uses `--testTimeout=30000`. No assertions were changed.

## Session 4 results (H1 readiness, M4)

| Suite | Result |
|---|---|
| unit / integration / security / hardening | 68/68 · 41/41 · 5/5 · 24/24 |
| `test:phase1` | **141 passed, 3 skipped** (the skipped are the opt-in live-ML tests) |
| new `proxy-ip.test.js` (M4) | **17/17**: root cause reproduced; viewer IP used; spoofed X-Forwarded-For ignored; bypass keyed on the real source; separate buckets per viewer; startup rejects `true`, `*` and hop counts |
| ML pytest in a **fixed virtualenv** (protobuf 3.20.3) | **48/48** (legacy `test_liveness_detection.py` 19/19, was 1/19) |
| ML pytest in the **broken shared interpreter** | the new guard `test_runtime_dependencies_are_compatible` fails, as intended |
| Live ML round trip (fixed venv, `liveness_ready: true`) | **3/3**, with real MediaPipe extraction on synthetic face-free frames |

**Synthetic vs. real:** every liveness result so far uses synthetic observations or face-free frames. There has been **no real-camera validation**; the procedure is in `liveness-real-camera-validation.md`.

## Session 3 results (closure remediation), latest run

The same disposable MongoDB setup was used: replica set on 27999, standalone on 27998. No production data was touched and no migration was run.

| Suite | Result |
|---|---|
| Syntax check (`node --check`, all backend JS) | 0 failures |
| `npm test` (unit) | **68/68** |
| `test/integration` | **41/41** (migrated to OTP-first tokens; email now mocked) |
| `test/security.test.js` | **5/5** |
| `test/security-hardening.test.js` (repaired) | **24/24** (was 10 pass / 12 fail) |
| `npm run test:phase1` (9 suites; ML round trip opt-in) | **123 passed, 2 skipped** (the skipped tests are the live-ML ones, run separately below) |
| Live ML round trip (real Flask, `ML_SERVICE_TOKEN`) | **3/3**. The service listened on 127.0.0.1 only, and a request without the token got 401. |
| `pytest tests/test_liveness_challenge.py` (new) | **27/27** |
| `pytest tests/test_liveness_detection.py` (pre-existing) | 1 pass / 18 fail. Environment problem: MediaPipe 0.10.7 with protobuf 5.29.6 cannot parse its graph. The module is unchanged by this session. |
| Frontend `npm run build` | success |
| Frontend eslint (changed files) | 6 errors / 2 warnings, all on untouched lines (pre-existing) |

New suites:
- `exposure` (C2/H7/M1)
- `revocation-allowlist` (H4, allow-list)
- `liveness` (H1/H2/H3: replay of a challenge, of frames, and of a static photo; expiry; cross-voter use; fail-closed)
- `test_liveness_challenge.py` (wrong order, other challenge's recording, "do every movement" video, held pose, static photo, token auth, no CORS, 413)

`authz-otp` was rewritten for OTP-first. It checks:
- identical responses (including decoys and already-voted voters);
- login timing;
- per-account lockout identical for decoys;
- at most 5 comparisons from 15 parallel guesses;
- operator-injection input.

**Not verified:**
- Liveness on real camera video: MediaPipe could not run here, and no real faces were used.
- Behaviour with Redis enabled.
- The real CloudFront → nginx chain.

**Remaining issues after session 3** (replaces the list in §6):
- **Critical (operational):** production data not yet migrated (plaintext embeddings, linked legacy votes); production key, `ML_SERVICE_TOKEN` and allow-list not configured.
- **High:**
  - Cryptographic ballot secrecy against insiders is not established.
  - Liveness has not been validated on real video and is not certified PAD.
- **Medium:**
  - JWTs in `localStorage`.
  - Per-process rate limits without Redis, and CloudFront edge-IP keying (`TRUST_PROXY`).
  - The MediaPipe environment.
  - Unused nginx `ml_service` upstream definitions (harmless).
- **Low:**
  - Concurrent `/face/enroll` race.
  - Unlinked legacy `FaceVerification.jsx` page (single-frame; now refused by the API).
  - Pre-existing lint errors.
  - `ml-service/venv` lacks Flask.

## 1. Test environment
- **Transactions:** a disposable **single-node replica set**, `mongod` 8.2 on `127.0.0.1:27999`. Its data directory was temporary and outside the repository.
- **Fail-closed checks:** a disposable **standalone** `mongod` on `127.0.0.1:27998`.
- **Database safety:**
  - Phase 1 tests refuse non-local hosts.
  - Each test file uses its own `svp_phase1_test_*` database and drops only that database.
  - No production or Atlas data was read or modified.
  - The legacy suites use their pre-existing default (`127.0.0.1:27017/voting-test`, a local replica set).
- **Email:** mocked in all new tests. The real `.env` contains SMTP credentials, so nothing was allowed to send.
- **ML service:** mocked with synthetic 128-d embeddings, plus one opt-in round trip against the real Flask service using a synthetic, face-free image. No real biometric data was used anywhere.

Run the Phase 1 suite with:
```
# start a disposable replica set first, e.g.
mongod --replSet rs0 --port 27999 --dbpath <tmp> ; then rs.initiate() once
# optional: a standalone server on 27998 for the fail-closed test
cd backend && npm run test:phase1
# optional live ML check:  ML_SERVICE_URL=http://127.0.0.1:5001 npx jest test/phase1/ml-roundtrip.test.js
```

## 2. Results

| Suite | Before Phase 1 | After Phase 1 |
|---|---|---|
| `npm test` (unit, 6 suites) | 64/64 pass | **64/64 pass** |
| `test/integration` (3 suites) | 42/42 pass | **42/42 pass** |
| `test/security.test.js` | 5/5 pass | **5/5 pass** |
| `test/security-hardening.test.js` | 8 pass / **14 fail** | 10 pass / **12 fail** (no new failures; see §4) |
| `test/base64-sanitization.test.js` (root) | "must contain at least one test" | unchanged (pre-existing; the real tests are in `test/unit`) |
| **`npm run test:phase1`** (new, 6 suites) | n/a | **79 pass, 2 skipped, 0 fail** |
| Phase 1 ML round trip, live Flask service | n/a | **2/2 pass** |
| Syntax check (`node --check`, all backend JS) | n/a | **0 failures** |
| Frontend `npm run build` | n/a | **success** |
| Frontend eslint (2 changed files) | n/a | 1 error and 1 warning, both pre-existing (unused `School` import; context export pattern) |

Phase 1 suites:

| File | Tests | Covers |
|---|---|---|
| `config-startup.test.js` | 15 | A1 CORS (allowed, unknown, `null`, look-alike origins, preflight, no-Origin); A2 secret policy; **real `node server.js` in production mode** refusing to start without a session secret, with the old fallback secret, or without the biometric key; valid config starts, serves health, enforces CORS and prints no secrets |
| `authz-otp.test.js` | 27 | A3 face role and ownership matrix; A4 Excel ownership; A6 mismatch (403, nothing recorded); A5 lockout (5 failures), cross-route bypass, **15 parallel guesses → at most 5 comparisons**, reset, window expiry, login rate limit, uniform login errors, CSPRNG OTP; C1 log capture |
| `biometric-encryption.test.js` | 15 | B2 items 1–7: encrypt; persist as ciphertext; retrieve with the verification query; correct decryption; tampered, truncated and wrong-key rejection; missing key → save refused with **no plaintext stored**; no embedding or ciphertext in any API response; decrypt-once (stored bytes unchanged after unrelated saves); legacy plaintext migration |
| `voting-integrity.test.js` | 19 | Duplicates; stale-flag duplicate blocked by the index; **all-or-nothing batches** (4 invalid variants); **rollback of counters inside the transaction**; **15 concurrent submissions by one voter → exactly 1 succeeds**; **25 concurrent voters → ballots = counters = expected**; ballot shape; clustered or random physical order; event payloads; lifecycle; face-session expiry; results plus legacy-vote migration |
| `voting-standalone-failclosed.test.js` | 2 | Standalone MongoDB → **503, zero writes** (single and batch) |
| `ml-roundtrip.test.js` | 2 (opt-in) | Real ML service: face-free image → 400, nothing stored; verification path with an encrypted-at-rest template |

## 3. Negative control: do the tests detect the original vulnerabilities?
The Phase 1 suites (excluding config and startup, which require the new module) were run against **unmodified `HEAD` code** in a temporary git worktree, with only the new additive modules copied in so imports resolve.

Result: **40 of 61 tests FAILED on the original code.** The failures cover every finding:
- Voter can overwrite faces; commissioner B can enroll A's voter.
- Foreign Excel import succeeds.
- OTP guessing is unbounded; the mismatch is not rejected.
- OTP-adjacent logging; plaintext persisted without a key.
- Ciphertext sent to the ML service (*"legitimate voter verification still works"* fails on the original).
- Partial batches; identity in vote events; expired face session not enforced.

The 21 tests that passed on both versions check invariants that held before as well (e.g. unauthenticated → 401, lifecycle windows).

Bugs reproduced directly on the replica set *before* fixing (script output):
```
NO KEY: stored type = PLAINTEXT ARRAY flag= true
WITH KEY: stored type = string
verify query: faceEncoding type = string | isModified after load = false
after ABORTED txn, candidate votes = 1 (expected 0 if session applied)
```

## 4. Changes to pre-existing tests (each is directly tied to a Phase 1 change)
- `test/unit/middleware.test.js` (otpMiddleware): the mock now also stubs the atomic attempt reservation (`findOneAndUpdate`) and `updateOne`. Added an assertion that the lookup is scoped to voter **and** election.
- `test/unit/controllers.test.js` (uploadFaceEncoding): the fixture `userId: 'commissioner-id-123'` became a real ObjectId (JWT ids always are; the ownership check rejects anything else). Added an assertion that ownership is checked against `createdBy`.
- `test/integration/face-liveness-integration.test.js`:
  - It now sets a synthetic `FACE_ENCODING_ENCRYPTION_KEY`. It used to store embeddings with no key, which silently wrote plaintext; that now fails closed.
  - `generate-encoding` is called with the commissioner token, since it is a commissioner-only endpoint per `ARCHITECTURE.md`.

The 12 remaining `security-hardening` failures are **pre-existing** and were left untouched:
- 8 fail on an `Election` fixture missing required fields (cascading `undefined._id`).
- 4 encryption tests run with no key configured.
- 1 token-revocation test needs Redis.
- Two rate-limit tests that failed before now pass.

## 5. Not verified / limits of this testing
- No real face images, so actual template **matching** by the ML service was not exercised end to end. The backend sends the decrypted 128-float array; this is asserted on the outgoing request.
- No Redis instance; only Redis-mode logic paths were reviewed. Memory mode was tested.
- Not load-tested beyond the concurrency tests above.
- The real `CloudFront → nginx → node` proxy chain (`TRUST_PROXY`) was not tested.
- No frontend automated tests exist in the repository. Only the build and a code review of the two changed files were done.

## 6. Remaining issues by severity

**Critical**
1. **Ballot secrecy is not established against privileged insiders:** the backend operator, DBAs, oplog and backups. See `ballot-privacy-architecture.md` §7.
2. **Production data has not been remediated** until operators run the migrations. Legacy `votes` records still link voter to choice. Face embeddings are probably plaintext (no key was ever configured). Backups taken earlier keep both.

**High**
3. Voter JWTs are issued at login, before the OTP is verified (e-mail plus a shared election code is enough). This allows face **self-enrollment on another voter's account**, blocking the real voter, and access to voter read endpoints. Fix: a pre-auth token, then the full token after the OTP. This is a coordinated frontend and backend change.
4. There is no token revocation without Redis. JWTs (1 day) sit in `localStorage`, so XSS could steal them. Consider httpOnly cookies with CSRF protection, shorter lifetimes, or Mongo-backed revocation.
5. The ML service has no authentication and binds `0.0.0.0:5001` (`face_api.py`). Bind it to localhost or a private network and add a shared secret.
6. A successful voter login (200) still reveals registration.

**Medium**
7. `GET /api/election/:id/live-stats` has no role or ownership check. Any authenticated user can read live turnout for any election. (Pre-existing.)
8. Rate limits are per process without Redis. Login per-IP limits depend on the `TRUST_PROXY` configuration.
9. The OAuth token still passes through the browser URL fragment, briefly. A one-time code exchange (POST) is the robust replacement.
10. `backend/.gitignore` ignores `config/`, a trap for new source files.
11. `security/encryptionService.js` (unused) generates a random key when `ENCRYPTION_KEY` is unset. Delete it or make it fail closed before anyone uses it.
12. The pre-existing `security-hardening` suite is broken (12 failures). It should be repaired or retired.
13. Real-time counter polling during an election can reveal choices through timing.

**Low**
14. `enrollFace` has a check-then-write race between concurrent self-enrollments.
15. `scripts/castSampleVotes.js` still writes legacy `Vote` records. Dev-only; don't run it against real databases.
16. Pre-existing frontend lint error. `ml-service/venv` is missing Flask (the service ran with system Python).
17. The Election model's "forensic" debug hooks are noisy (development only; payload values removed).

## 7. Database impact
- **New collections:**
  - `voter_participations`, with indexes `{voterId, electionId, post}` unique and `{electionId}`.
  - `anonymous_ballots`, **clustered** on `_id` (MongoDB 5.3 or later), with index `{electionId, post, candidate}`.
  - Both are created at startup by `ensureVotingCollections()`.
- **Changed:**
  - `votes` is now legacy and read-only.
  - `voters`: new values in the existing fields `failedLoginAttempts`, `accountLocked`, `accountLockedUntil` and `lastFailedLogin`. They are now used for OTP lockout; there are no schema changes.
- **Migrations (operator-run, dry run by default, explicit `--uri`):** `scripts/migrateEncryptFaceEmbeddings.js` and `scripts/migrateLegacyVotes.js`.
- **Backward compatibility:**
  - Existing ciphertext format is unchanged.
  - Legacy plaintext embeddings remain readable.
  - Results count legacy votes until they are migrated.
- **Rollback:** code rollback is safe **before** `migrateLegacyVotes --apply`. After it, the old code cannot count migrated ballots. Re-linking is impossible by design, so roll forward instead. The embedding migration can be rolled back (the old code reads ciphertext poorly, but the data is intact). Keep the key.
