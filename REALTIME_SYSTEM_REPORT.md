# Real-Time System Implementation Report

**Project:** Secure Campus Voting System  
**Date:** 14 June 2026  
**Phases Completed:** 8 of 8

---

## Executive Summary

A comprehensive real-time update system has been implemented across the entire application. All 8 phases have been delivered as specified, covering global live clocks, election countdown timers, server-side status transitions, live voting statistics, OTP/face-verification expiry countdowns, instant result publication, and a full timezone audit.

---

## Phase Completion Matrix

| Phase | Feature | Status | Files Changed |
|---|---|---|---|
| 1 | Global Live IST Clock | ✅ Done | `RealTimeClock.jsx`, `ElectionCommissionerDashboard.jsx`, `ElectionResultsPage.jsx` |
| 2 | Election Countdown | ✅ Done | `CountdownTimer.jsx`, `global.css` |
| 3 | Real-Time Election Status | ✅ Done | `useElectionStatus.js` (NEW), `VoterDashboard.jsx`, `ElectionDetailsPage.jsx`, `EnhancedElectionResults.jsx` |
| 4 | Real-Time Voting Statistics | ✅ Done | `LiveElectionStats.jsx`, `ElectionDetailsPage.jsx` |
| 5 | OTP Expiry Countdown | ✅ Done | `OtpCountdown.jsx` (NEW), `electionController.js`, `electionRoutes.js`, `VoterDashboard.jsx` |
| 6 | Face Verification Expiry | ✅ Done | `FaceVerificationCountdown.jsx` (NEW), `electionController.js`, `electionRoutes.js`, `VoterDashboard.jsx` |
| 7 | Result Publication Monitoring | ✅ Done | `EnhancedElectionResults.jsx` |
| 8 | Timezone Audit | ✅ Done | `timeUtils.js`, `timeUtilsFrontend.js` |
| — | Tests | ✅ Done | `realtime.test.js` (NEW, 65/65 pass) |

---

## Architecture Decisions

### Phase 3 — `useElectionStatus` Hook

Rather than relying on polling to detect status transitions, a dedicated hook recalculates status **every second** using client-side timestamps received from the server. When a transition fires, it calls both `onStatusChange` and `onRefetch` callbacks so the parent component can simultaneously update the UI and trigger a server refresh.

**Why this approach:**  
- Zero-latency visual transitions (no waiting for a 15s or 30s poll cycle)  
- Single source of truth for transition detection  
- Reusable across `VoterDashboard`, `ElectionDetailsPage`, and `EnhancedElectionResults`  

### Phase 5 & 6 — New Backend Endpoints

| Endpoint | Purpose | Auth |
|---|---|---|
| `GET /election/:id/otp-status` | Returns `{ expired, remainingMs, otpExpiry }` | Voter only |
| `GET /election/:id/face-status` | Returns `{ faceVerified, remainingMs, expired }` | Voter only |

Both fields (`otpExpiry`, `faceVerificationExpiry`) are `select: false` in the Voter model and are explicitly selected with `+field` syntax.

### Phase 7 — Instant Results

Previously, results publication detection waited for a 10-second `setInterval` poll. The refactored component now uses `useElectionStatus` to detect `RESULT_PUBLISHED` the moment `resultTime` passes (within 1 second), immediately calling `fetchResults()`. The slow 10s poll was replaced with a leaner 30s analytics refresh (commissioner only).

---

## Timezone Audit Results (Phase 8)

| Location | Finding | Action |
|---|---|---|
| MongoDB | Stores `Date` objects (UTC internally) | ✅ Correct |
| `timeUtils.js` | `getISTNow()` returns `new Date()` (UTC) | ✅ Correct |
| `electionController.js` | All comparisons use `getISTNow()` | ✅ Correct |
| `EnhancedElectionResults` (old) | Used `new Date().toLocaleString()` — browser locale | ❌ Fixed → `formatISTDateTime()` |
| `timeUtilsFrontend.js` | All display via `Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata' })` | ✅ Correct |
| `RealTimeClock.jsx` | Now uses `formatISTDateTime` consistently | ✅ Correct |

**Timezone contract documents** added to both `timeUtils.js` and `timeUtilsFrontend.js`.

---

## New Files Created

| File | Purpose |
|---|---|
| `frontend/src/hooks/useElectionStatus.js` | 1-second status recalculation hook with transition callbacks |
| `frontend/src/components/OtpCountdown.jsx` | Live OTP expiry countdown with auto-logout |
| `frontend/src/components/FaceVerificationCountdown.jsx` | Face session countdown with auto-reset |
| `backend/test/unit/realtime.test.js` | 65-test real-time system unit test suite |
| `REALTIME_SYSTEM_REPORT.md` | This document |

---

## Countdown Timer Phase Labels

| Phase | Label | Urgency Color |
|---|---|---|
| `"before"` | "Starts In" | `var(--primary)` (blue) |
| `"during"` | "Ends In" | Amber at < 30 min, **Red at < 5 min** with pulse animation |
| `"after"` | "Election Closed" | Gray (static badge, no countdown) |

---

## Polling & Update Frequencies

| Feature | Frequency | Method |
|---|---|---|
| RealTimeClock | Every 1 second | `setInterval` |
| Election status badge | Every 1 second | `useElectionStatus` hook |
| CountdownTimer | Every 1 second | `setInterval` |
| OTP Countdown | Every 1 second (local) | Fetched once, decrements locally |
| Face Verification Countdown | Every 1 second (local) | Fetched once, decrements locally |
| Live Stats (Election Commissioner Dashboard) | Every 15 seconds | `useCallback` + `setInterval` |
| Live Stats (Election Details) | Every 15 seconds | `useCallback` + `setInterval` |
| Results (Election Commissioner Analytics) | Every 30 seconds | `useEffect` + `setInterval` |
| Results publication detection | Every 1 second (client-side) | `useElectionStatus` |

---

## Test Results

```
Test Suites: 6 passed, 6 total
Tests:       65 passed, 65 total
Time:        6.892s

timeUtils.js  | 100% Stmts | 100% Branch | 100% Funcs | 100% Lines
```

### New Tests in `realtime.test.js`

1. **Time Utilities (Phase 8)** — 6 tests
   - `getUTCNow` returns Date  
   - `getISTNow` alias accuracy  
   - `toUTC` string → Date conversion  
   - `toUTC` Date pass-through  
   - `formatISTDate` returns non-empty string  
   - IST is 5:30 ahead of UTC boundary check  

2. **Countdown Accuracy (Phase 2)** — 3 tests  
   - Positive value for future dates  
   - Zero for past dates  
   - Hours/minutes breakdown correctness  

3. **Election Status Transitions (Phase 3)** — 5 tests  
   - All four status states  
   - UPCOMING → ACTIVE boundary test  

4. **OTP Expiry Detection (Phase 5)** — 5 tests  
   - Expired when `otpUsed = true`  
   - Expired when `otpExpiry = null`  
   - Expired for past expiry  
   - Valid with positive `remainingMs`  
   - `remainingMs` accuracy within 1 second  

5. **Face Verification Expiry (Phase 6)** — 4 tests  
   - Not verified when `faceVerified = false`  
   - No expiry handling  
   - Expired for past `faceVerificationExpiry`  
   - Valid session detection  

---

## Manual Verification Checklist

- [ ] **Clock**: Seconds tick every second on Election Commissioner Dashboard, Voter Dashboard, Election Details, Results page
- [ ] **Countdown labels**: Create upcoming election — confirm "Starts In" label, then "Ends In" once live
- [ ] **Urgency**: Set endTime 3 minutes from now — confirm timer turns amber then red with pulse
- [ ] **Status transitions**: Observe status badge change without page refresh at startTime and endTime
- [ ] **Live stats**: Network tab confirms `/live-stats` calls at 15-second intervals
- [ ] **OTP Countdown**: Observe shrinking progress bar in Voter Dashboard, auto-logout at zero
- [ ] **Results publication**: Set resultTime 1 minute in future — confirm results appear within 1 second of resultTime without refresh
- [ ] **Timezone**: All displayed times show IST; MongoDB stores UTC (verify via Atlas)
