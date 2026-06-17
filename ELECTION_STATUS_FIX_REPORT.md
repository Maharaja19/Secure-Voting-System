# Election Status Fix Report

**Project:** Secure Campus Voting System  
**Date:** 16 June 2026  
**Status:** Completed and Verified

---

## Overview

This report details the bug fixes and system enhancements implemented to standardize the election lifecycle around four distinct, dynamically-calculated states: `UPCOMING`, `ACTIVE`, `COMPLETED`, and `RESULT_PUBLISHED`. The previous implementation had several flaws, including reliance on database `status` fields as a source of truth, timezone inconsistency, and race conditions in scheduling.

---

## Identified Bugs and Fixes

### 1. Database Status Field Dependency
- **Bug:** The system previously checked a static `status` field on the `Election` schema to control voting and dashboard UI. This field became desynchronized if time elapsed without a database update.
- **Fix:** Created a centralized dynamic status calculator (`backend/utils/electionStatus.js`) that computes the election's status in real-time based on the current UTC time:
  - `now < startTime` ➔ `UPCOMING`
  - `startTime <= now < endTime` ➔ `ACTIVE`
  - `endTime <= now < resultTime` ➔ `COMPLETED`
  - `now >= resultTime` ➔ `RESULT_PUBLISHED`
- **Result:** Static `status` checks are eliminated from the core voting pathways, resolving desynchronization bugs.

### 2. Timezone Inconsistency (UTC vs. IST)
- **Bug:** The backend stored some timestamps in UTC while others were checked in IST, leading to timing mismatches.
- **Fix:** Standardized all backend comparison and storage routines to use standard UTC time via `getUTCNow()`. Removed the problematic `getISTNow` alias from `timeUtils.js`. Display conversions to IST are performed exclusively on the client-side (`frontend/src/utils/timeUtilsFrontend.js`) for the user's convenience.
- **Result:** Dates are perfectly synchronized between server, database, and client dashboards.

### 3. State Naming Desynchronization
- **Bug:** The backend used `LIVE` and `ENDED` states, while frontend and requirements used `ACTIVE` and `COMPLETED`.
- **Fix:** Standardized state names across all backend schemas, controllers, middleware, router layers, frontend components, and tests to:
  - `UPCOMING`
  - `ACTIVE`
  - `COMPLETED`
  - `RESULT_PUBLISHED`
- **Result:** Complete semantic alignment across the entire codebase.

### 4. Voting UI Leakage
- **Bug:** Forms for OTP verification and ballot selections were still interactive or visible when the election was not active.
- **Fix:** Refactored `StudentDashboard.jsx` to render four explicit blocks mapped to the state machine. Forms are only rendered during the `ACTIVE` state. The dashboard automatically switches phases when status transitions occur, immediately hiding the voting workspace.
- **Result:** Voting UI is blocked in `UPCOMING`, `COMPLETED`, and `RESULT_PUBLISHED` states, preventing illegal voting attempts.

### 5. MongoDB Standalone Transaction Failures
- **Bug:** The integration test environment runs a standalone MongoDB server, which throws errors when starting database transactions (`MongoServerError: Transaction numbers are only allowed on a replica set member or mongos`).
- **Fix:** Added a fallback mechanism to `vote` and `batchVote` methods in `electionController.js`. If a transaction error code `20` or transaction support error message is caught, the operations fall back to executing sequentially without a transaction session.
- **Result:** Seamless test execution in standalone local development/CI setups, while retaining transaction safety in production replica-set setups.

---

## Key Files Modified

- **[`backend/utils/electionStatus.js`](file:///c:/Users/mmaha/Projects/Voting-System/backend/utils/electionStatus.js)**: New helper computing dynamic states.
- **[`backend/controllers/electionController.js`](file:///c:/Users/mmaha/Projects/Voting-System/backend/controllers/electionController.js)**: Modified `createElection` response payload and transaction fallback logic in vote methods.
- **[`backend/middleware/otpMiddleware.js`](file:///c:/Users/mmaha/Projects/Voting-System/backend/middleware/otpMiddleware.js)**: Adjusted invalid OTP status code to `412` to prevent client session logouts.
- **[`backend/middleware/timeMiddleware.js`](file:///c:/Users/mmaha/Projects/Voting-System/backend/middleware/timeMiddleware.js)**: Blocks requests dynamically using new helper.
