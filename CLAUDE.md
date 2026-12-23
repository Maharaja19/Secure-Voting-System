# CLAUDE.md — Secure Voting Platform

Permanent instructions for AI-assisted work on this repository. Read this file first in every session.

## 1. Project

**Goal:** a secure, AI-assisted, multi-organization Election Management SaaS.

| Area | Stack |
|---|---|
| Frontend | React + Vite (`frontend/`) |
| Backend | Node.js + Express (`backend/`) |
| Database | MongoDB + Mongoose (Atlas in production; replica set required) |
| Auth | JWT, Google OAuth (commissioners), email OTP (voters) |
| Face verification | Python Flask, OpenCV, face_recognition/dlib, MediaPipe (`ml-service/`) |
| Face template encryption | AES-256-GCM (`backend/services/encryptionService.js`) |
| Testing | Jest, Supertest, ESLint, Pytest |

## 2. Status and roadmap

| Phase | Name | Status |
|---|---|---|
| 1 | Security & Core Stabilization | **Code remediation (sessions 0–3), H1 liveness readiness + M4 CloudFront client IP (4), unified test runner + CI workflow (5), reproducible ML venv (6), pre-commit review + CI/git hygiene (7). All 480 automated checks pass locally; committed on branch `feature/phase1-security-stabilization` (not merged into `main`); first CI run pending; production prerequisites and real-camera validation pending — not closed** |
| 2 | Functional Completion & Quality | Not started |
| 3 | AI Engineering & Integration | Not started |
| 4 | AI Governance & SaaS Architecture | Not started |
| 5 | Deployment & Product Release | Not started |

**Never describe the project as production-ready.**

### Production blockers
- Face-embedding encryption migration has not been run.
- Legacy vote migration has not been run.
- Production CORS configuration (`CLIENT_URL`, `CORS_ALLOWED_ORIGINS`, `TRUST_PROXY`) still needs verification.
- A production `FACE_ENCODING_ENCRYPTION_KEY` (exactly 64 hex chars) must be generated and securely backed up. The local `backend/.env` currently has `NODE_ENV=production` and **no key**, so the backend refuses to start. Existing Atlas embeddings are probably plaintext.
- New required production settings: `ML_SERVICE_TOKEN` (same value on backend and ML service, ≥32 chars), `COMMISSIONER_EMAIL_ALLOWLIST` (empty = no commissioner can sign in).
- Liveness: run the ML service in its own venv (`ml-service/.venv`, Python 3.11, `requirements.txt` + `constraints.txt`: mediapipe 0.10.21, protobuf 4.25.8, single OpenCV `opencv-contrib-python`); `/health` must show `liveness_ready: true`. Real-camera validation pending: `docs/security/liveness-real-camera-validation.md` (also needed because MediaPipe moved 0.10.7 → 0.10.21).

### Known remaining security issues
- Ballot privacy is improved, but cryptographic secrecy against privileged insiders is **not** established.
- Liveness is challenge-response heuristics (not certified PAD); real-time deepfakes / live accomplices are not defeated.
- Rate limits are per-process without Redis. Behind CloudFront set `TRUST_PROXY_CLOUDFRONT_RANGES_FILE` (backend); nginx `limit_req` is still keyed on edge IPs until `nginx/snippets/cloudfront-realip.conf.example` is applied.
- Voter JWTs live in `localStorage` (XSS exfiltration risk until a cookie-based session in a later phase).
- See `docs/security/phase-1-test-report.md` for the full list by severity.

### Source of truth
- `docs/security/phase-1-security-remediation.md`: fixes, configuration, deploy blockers.
- `docs/security/ballot-privacy-architecture.md`: voting data model, threat model, migration, blockers.
- `docs/security/phase-1-test-report.md`: test results and remaining issues by severity.
- `docs/ai-session-reports/`: per-session history (the latest report gives the current state).

## 3. Phase 1 controls — preserve, never weaken

| Control | Location |
|---|---|
| CORS allow-list; production secret validation | `backend/security/securityConfig.js`, `backend/server.js` |
| Commissioner role + election ownership checks | `routes/faceRoutes.js`, `controllers/faceController.js`, `controllers/commissionerController.js` |
| OTP-first login: generic login response + challenge; JWT only after OTP (`otpVerified` claim) | `services/otpVerification.js`, `controllers/voterAuthController.js` |
| DB-backed OTP lockout per account (5 failures → 15 min, atomic, identical for decoys) | `models/LoginAttemptCounter.js`, `models/LoginChallenge.js` |
| Election-bound voter session (token electionId must match; 403) | `middleware/otpMiddleware.js` |
| JWT `jti` + MongoDB denylist (no Redis), fail closed (503) | `config/jwt.js`, `services/tokenRevocation.js`, `middleware/authMiddleware.js` |
| Live tallies hidden until voting ends (owner) / publication (public); reports owner-only | `controllers/electionController.js`, `server.js` |
| Challenge-response liveness, single-use challenge, frame-replay rejection; ML service token-authenticated, loopback-bound | `controllers/faceController.js`, `ml-service/face_api.py`, `ml-service/liveness_challenge.py` |
| Commissioner Google sign-in only for `COMMISSIONER_EMAIL_ALLOWLIST` | `config/passport.js` |
| Rate limiting (Redis or in-memory) | `middleware/redisRateLimit.js` |
| AES-256-GCM face encryption: 64-hex key only, decrypt once, fail closed, never persist plaintext | `models/Voter.js`, `services/encryptionService.js` |
| No secrets, OTPs, face data or voter↔choice pairs in logs, events or responses | throughout; `events/voteEvents.js` |
| Transaction-only vote submission (503 on standalone MongoDB; no fallback) | `services/ballotService.js` |
| Participation/ballot separation | `models/VoterParticipation.js`, `models/AnonymousBallot.js` (clustered, random UUID `_id`, no timestamps) |

Gotchas:
- `backend/models/Vote.js` is legacy and read-only. Never add new writers.
- Results must use `tallyResults()` / `countVotesCast()`, which count ballots plus unmigrated legacy votes.
- `ml-service/.venv` (Python 3.11) is the verified ML environment; the old `ml-service/venv` and system Python are not. mediapipe 0.10.7 is no longer on PyPI.

## 4. Migration safety (critical)

Affected scripts: `backend/scripts/migrateEncryptFaceEmbeddings.js` and `backend/scripts/migrateLegacyVotes.js`. Both are dry-run by default and need an explicit `--uri`.

**Never:**
- run a migration against production without the user's explicit approval;
- add `--apply` automatically;
- guess or invent a database URI;
- modify production data;
- delete legacy data without approval;
- roll back to pre-Phase-1 code after the legacy vote migration (old code cannot count migrated ballots, and re-linking is impossible by design).

**Before any migration:**
1. Inspect the script.
2. Explain its impact.
3. Confirm the database target with the user.
4. Make sure a backup exists.
5. Do a dry run.
6. Report the results.
7. Wait for explicit approval before `--apply`.

**Encryption key (`FACE_ENCODING_ENCRYPTION_KEY`):**
- 32 random bytes, written as 64 hex characters. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- Never log, print, report or commit it.
- Losing or changing the key makes every stored template unreadable. Back it up in a secret manager, keep it stable, and plan any key rotation as a migration.

## 5. Ballot privacy

The participation/ballot split protects against app users, commissioners, log readers and read-only DB users. It does **not** protect against the backend operator, DB administrators, the oplog or backups. **Never claim cryptographic ballot secrecy.**

Do not invent cryptographic protocols or implement blind signatures without all of:
- a documented threat model;
- a reviewed architecture;
- a key-management design;
- a migration strategy;
- security-focused tests.

## 6. Commands

```bash
# Everything (from the repository root) — unified Phase 1 runner, same as CI
# (.github/workflows/phase1-security-tests.yml). Starts temporary local mongod
# instances if 27999/27998 are not running; blanks backend/.env for children.
# Needs ml-service/.venv (setup: docs/ai-session-reports/2026-12-23-session-6.md) or PHASE1_ML_PYTHON.
npm run test:phase1        # exit 0 PASS, 1 FAIL, 2 incomplete (--skip used)

# Backend (from backend/)
npm test                   # unit tests (mocked; no DB)
npm run test:integration   # local 127.0.0.1:27017/voting-test (replica set)
npm run test:phase1        # needs a throwaway replica set on 127.0.0.1:27999 (rs0)
                           # and a standalone mongod on 127.0.0.1:27998 for the fail-closed test
ML_SERVICE_URL=http://127.0.0.1:5001 npx jest test/phase1/ml-roundtrip.test.js   # optional live ML check
node --check <file>        # syntax check

# Frontend (from frontend/)
npm run build
npm run lint

# ML service (from ml-service/)
.venv\Scripts\python -m pytest tests   # from ml-service/ (shared interpreter has protobuf 5 → guard test fails)
```

Phase 1 tests refuse non-local database hosts and drop only their own `svp_phase1_test_*` databases. Tests must never send real e-mail: mock `utils/emailService`, because `backend/.env` contains real SMTP credentials.

## 7. Working rules

**Token efficiency**
- Keep responses concise.
- Read only the files the task needs, and only the relevant sections of large files.
- Do not scan the repository without a reason, re-read files already understood, or duplicate documentation.

**Implementation**
- Understand the existing architecture and callers first. Follow existing patterns.
- Make the smallest safe change. Do not modify unrelated files.
- Validate API inputs. Enforce authentication and authorization.
- Prevent cross-election and cross-organization access.
- Use transactions for voting.
- Handle errors without leaking internals.
- Never expose secrets, tokens, OTPs, face data or sensitive voter information.
- Add or update tests for every meaningful change.
- Run the relevant tests first, then broader suites.
- Never claim a test passed unless it was actually run. Never invent implementation details or results.
- Review `git diff` before finishing. Preserve existing uncommitted changes.

**Phase boundaries**
- Do not weaken Phase 1 security to deliver later-phase features.

**Git and deployment (user approval required)**
- Never commit, push or deploy without approval.
- Never reset, clean, discard or delete files or data without approval.
- Never print or expose environment variables or secrets.

## 8. Session workflow

**At the start of every session:**
1. Read this file.
2. Read the latest report in `docs/ai-session-reports/`. Read older ones only if needed.
3. Continue from the recorded state. Do not redo completed work.

**For every task:**
1. Understand the objective.
2. Inspect the relevant files.
3. Find the smallest safe implementation.
4. Implement it.
5. Validate.
6. Review the diff.
7. Write the session report.
8. Summarize the result.

**After every session**, create or update `docs/ai-session-reports/YYYY-MM-DD-session-N.md` with these sections:
- Objective
- Previous session context
- Work completed
- Files inspected
- Files modified
- Tests and validation actually performed
- Results
- Known issues
- Decisions made
- Remaining tasks
- Recommended next step
- Updated phase status

## 9. Future phases (scope guardrails)

- **Phase 2:** turnout and percentage analytics, PDF report improvements, OTP e-mail failure handling, ESLint and code quality, ML service stability, API validation, auth/authz improvements (e.g. cookie-based sessions), integration and regression tests.
- **Phase 3:** a separate Python AI service (preferably FastAPI), provider abstraction, RAG, structured tools, prompt-injection protection, AI evaluation, human approval for sensitive operations.
  - **AI must never:** cast, modify or count votes; determine voter eligibility; change results; access voter-linked ballot choices.
- **Phase 4:** multi-tenancy with organization isolation, RBAC, AI governance, auditability, observability, evaluation and monitoring.
- **Phase 5:** production infrastructure, secure configuration, CI/CD, monitoring, backups and recovery, deployment verification, documentation.

## STRICT TOKEN EFFICIENCY

1. Keep responses extremely concise.
2. Never repeat project architecture already documented.
3. Read CLAUDE.md and the latest session report first.
4. Do not read all historical session reports.
5. Never read entire directories or repository unnecessarily.
6. Use targeted search and read only relevant functions.
7. Limit terminal output using grep, head, tail and filters.
8. Never print complete test logs when summaries are sufficient.
9. Run targeted tests before full test suites.
10. Never repeat completed investigations without justification.
11. Do not regenerate documentation that already exists.
12. Avoid unnecessary agent exploration and parallel tasks.
13. Do not include large source files in reports.
14. Record decisions and file references instead of copying
    entire previous conversations into reports.
15. If context becomes large, summarize progress and
    continue in a fresh conversation.

## SESSION COMPLETION

Create a concise report containing:
- Objective
- Changes
- Files modified
- Tests and results
- Unresolved issues
- Exact next action

Target: Keep reports under 150 lines unless necessary.