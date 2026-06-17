# Project Cleanup Audit

## Scope

Read-only audit of dead code, unused files, duplicate implementations, obsolete modules, abandoned features, and unnecessary dependencies.

## Summary

- Unused / orphaned files found: 8
- Duplicate functionality areas found: 3
- Likely unused npm packages in the current app runtime: 3
- Commented-out code blocks larger than 20 lines: none identified in the audited code paths

## Unused Files And Modules

| File path | Reason it is unused | Safe to delete? | Dependencies affected |
| --- | --- | --- | --- |
| `frontend/src/components/FaceCapture.jsx` | No runtime import was found anywhere in `frontend/src`; `FaceVerification.jsx` captures webcam frames directly with `react-webcam` instead of using this component. | YES | No app-level dependency impact. `react-webcam` remains used by `frontend/src/pages/FaceVerification.jsx`. |
| `backend/scratch_conn.js` | One-off MongoDB connection probe script; no imports, routes, or scripts reference it. | YES | `mongoose` is only needed if you keep this manual probe script. |
| `backend/test-mongo.js` | Empty file with no executable logic or references. | YES | None. |
| `backend/security/integration-test.js` | Standalone console smoke test, not wired into `package.json` scripts, server startup, or the test runner. | YES | Only manual security verification; no runtime dependencies. |
| `backend/security/rateLimiter.js` | Orphaned rate-limit implementation with no runtime imports; the live app uses `backend/middleware/redisRateLimit.js`-style logic elsewhere or not at all. | YES | `express-rate-limit` if the file is removed and no other gateway usage remains. |
| `backend/security/mfaService.js` | MFA helper exists, but no production route or controller uses it; only the standalone integration script references it. | YES | `speakeasy`, `qrcode`. |
| `backend/middleware/redisRateLimit.js` | Middleware exists, but no route or server entrypoint imports it in the current runtime; it is only referenced by tests and documentation. | YES | `redis` and the rate-limit helper logic around it. |
| `backend/gateway/requestLogger.js` | Only used by the standalone gateway entrypoint, not by the main backend server. | NO | `backend/gateway/gatewayServer.js`. |

## Unused Or Dormant Entry Points

| File path | Reason it is unused | Safe to delete? | Dependencies affected |
| --- | --- | --- | --- |
| `backend/gateway/gatewayServer.js` | Alternate proxy server is not started by `backend/server.js`, not listed in `package.json` scripts, and has no workspace references outside the gateway folder. | NO | `http-proxy-middleware`, `express-rate-limit`, `backend/gateway/requestLogger.js`, `backend/gateway/rateLimit.js`. |
| `backend/gateway/rateLimit.js` | Only consumed by `backend/gateway/gatewayServer.js`; the main backend already has separate voting/login middleware. | NO | `backend/gateway/gatewayServer.js`, `express-rate-limit`. |
| `backend/middleware/accountLockout.js` | Not mounted in any runtime route chain; only unit/security tests and docs reference it. | NO | `backend/test/unit/middleware.test.js`, `backend/test/security-hardening.test.js`, planned login hardening flow. |

## Duplicate Functionality

| File path | Reason it is duplicated | Safe to delete? | Dependencies affected |
| --- | --- | --- | --- |
| `backend/services/encryptionService.js` and `backend/security/encryptionService.js` | Both implement AES-GCM-based encryption/decryption helpers with overlapping goals. One is used for general sensitive fields and the other for face encoding payloads, which makes the codebase maintain two encryption stacks. | NO | `backend/controllers/studentController.js`, `backend/models/Student.js`, `backend/test/security-hardening.test.js`, `backend/test/unit/services.test.js`. |
| `backend/middleware/redisRateLimit.js`, `backend/security/rateLimiter.js`, and `backend/gateway/rateLimit.js` | Three separate rate-limiting implementations exist for similar responsibilities, but only the main middleware-style approach should survive a cleanup pass. The gateway version is a separate deployment path and the security version is an orphan. | NO | Routes or services that would be migrated to a single rate-limit layer, plus `express-rate-limit` and `redis`. |
| `backend/security/mfaService.js` and the existing auth/session stack | MFA helpers exist as a standalone module, but there is no production route or controller that actually drives an MFA enrollment or verification flow. This is an abandoned feature rather than an active implementation. | YES | `speakeasy`, `qrcode`, future faculty auth flow. |

## Likely Unused Npm Packages

| Package | Reason it is unused | Safe to delete? | Dependencies affected |
| --- | --- | --- | --- |
| `http-proxy-middleware` | Only referenced by the dormant gateway server in `backend/gateway/gatewayServer.js`; the main backend does not start that process. | NO | `backend/gateway/gatewayServer.js`. |
| `speakeasy` | Only used by `backend/security/mfaService.js`, which is not wired into the production app. | YES | `backend/security/mfaService.js`, any future MFA enrollment flow. |
| `qrcode` | Only used by `backend/security/mfaService.js` for TOTP QR generation; there is no live MFA enrollment route. | YES | `backend/security/mfaService.js`, any future MFA enrollment flow. |

## Commented-Out Code Blocks Larger Than 20 Lines

No commented-out code block longer than 20 lines was identified in the audited runtime code paths. The only commented sections found in active files were short explanatory comments and small temporary disable blocks, such as the brief redirect guard in `frontend/src/services/api.js`.

## Notes

- The most actionable cleanup candidates are the orphaned `FaceCapture` component and the standalone utility scripts under `backend/`.
- The gateway folder is the largest duplicate surface area, but it is better treated as an alternate deployment path than immediate delete-only dead code.
- The security folder contains an abandoned MFA helper and a redundant rate-limiting implementation that should be consolidated before any deletion.
