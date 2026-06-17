# Election Lifecycle Audit Report

**Project:** Secure Campus Voting System  
**Date:** 16 June 2026  
**Auditor:** AIPair  

---

## 1. Core State Machine Definition

The Secure Campus Voting System has been standardized around four distinct states:

```mermaid
stateDiagram-v2
    [*] --> UPCOMING : now < startTime
    UPCOMING --> ACTIVE : startTime <= now < endTime
    ACTIVE --> COMPLETED : endTime <= now < resultTime
    COMPLETED --> RESULT_PUBLISHED : now >= resultTime
    RESULT_PUBLISHED --> [*]
```

- **`UPCOMING`**: The election is scheduled but not yet open for voting. Students see countdowns and instructions.
- **`ACTIVE`**: The voting window is open. Students complete OTP and face verification to cast ballots.
- **`COMPLETED`**: Voting has ended. Ballots are locked, and the system waits for results publication.
- **`RESULT_PUBLISHED`**: Results are computed and made publicly available. Students can view results and download PDF reports.

---

## 2. Dynamic Status Calculator Audit

To eliminate database status fields as the source of truth, status calculations are computed dynamically.

### Backend Implementation
The backend exposes `getElectionStatus(election)` in `backend/utils/electionStatus.js`:
```javascript
const getElectionStatus = (election) => {
    const now = new Date();
    const startTime = new Date(election.startTime);
    const endTime = new Date(election.endTime);
    const resultTime = new Date(election.resultTime);

    if (now < startTime) return 'UPCOMING';
    if (now >= startTime && now < endTime) return 'ACTIVE';
    if (now >= endTime && now < resultTime) return 'COMPLETED';
    return 'RESULT_PUBLISHED';
};
```
This is the single source of truth for backend routes and middleware logic.

### Frontend Implementation
The frontend mirrors this behavior in `frontend/src/utils/timeUtilsFrontend.js` via `getElectionStatusFromDates(startTime, endTime, resultTime)`:
- Consistently maps statuses to `ACTIVE` and `COMPLETED`.
- Keeps display in India Standard Time (IST) but compares dates using client system clocks synced via server offsets.

---

## 3. Status Transition Scheduler Audit

A background transition scheduler (`backend/services/statusScheduler.js`) runs every 10-15 seconds to monitor election states and perform actions upon transition.

### Core Behaviors Checked:
- **Transition Logging:** Successfully outputs transition logs (e.g. `Election Presidential Election 2026: UPCOMING → ACTIVE`).
- **Database Caching:** Keeps the cached `status` field in the `Election` collection updated for querying purposes, while runtime endpoints continue to use dynamic calculation as the source of truth.
- **Initialization:** Correctly bound to `server.js` start routine.

---

## 4. Middleware Validation Rules

- **`timeMiddleware.js`**: Dynamically verifies the current election status. Only allows `/vote` and `/batch-vote` requests to pass if status is `ACTIVE`.
- **`otpMiddleware.js`**: Rejects requests if `otpUsed` is true or if `otpExpiry` has passed relative to the server's UTC clock. Returns `412` for invalid OTPs.
- **`faceVerificationExpiry`**: Validates that student's face verification session is still valid. If it has expired, resets `faceVerified` to `false` and blocks voting.
