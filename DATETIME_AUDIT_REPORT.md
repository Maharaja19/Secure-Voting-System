# DateTime Audit Report

## Scope
This audit covered all application layers that influence election scheduling, OTP expiry, face-verification expiry, countdown rendering, audit timestamps, and user-facing date display.

## Summary
The application already stores most time values as UTC `Date` values in MongoDB, but several code paths were mixing UTC storage with IST-style comparisons or browser-local rendering. That created inconsistent election status checks and duplicated timezone conversion logic.

The most important issue was in the backend time helper: the function named `getISTNow()` was shifting the current time forward by 5.5 hours and then using that shifted value for logic comparisons against UTC-stored dates. That could make election and expiry checks behave as if the server were in a different instant than the actual current UTC time.

## Key Findings
- Backend election and expiry data is stored as `Date`, which is correct for UTC persistence.
- Backend logic now uses a shared UTC clock source for comparisons.
- Frontend pages had duplicated timezone math, including local `toIST()` helpers and raw `new Date()` comparisons.
- Countdown rendering was correct in shape but not centralized.
- Some UI pages were formatting time with browser-local `toLocaleString()` instead of a consistent IST formatter.

## Issues Fixed
- Corrected the backend shared clock helper so comparison logic uses the current UTC instant.
- Standardized OTP expiry calculation to use the same UTC clock source.
- Standardized face-verification expiry calculation to use the same UTC clock source.
- Replaced duplicated frontend timezone math with shared helpers.
- Added a reusable realtime IST clock component.
- Centralized countdown calculation logic.
- Updated election status and schedule rendering across the main election pages.

## Files Most Affected
- [backend/utils/timeUtils.js](backend/utils/timeUtils.js)
- [backend/controllers/studentController.js](backend/controllers/studentController.js)
- [backend/controllers/faceController.js](backend/controllers/faceController.js)
- [backend/middleware/otpMiddleware.js](backend/middleware/otpMiddleware.js)
- [frontend/src/utils/timeUtilsFrontend.js](frontend/src/utils/timeUtilsFrontend.js)
- [frontend/src/components/CountdownTimer.jsx](frontend/src/components/CountdownTimer.jsx)
- [frontend/src/components/RealTimeClock.jsx](frontend/src/components/RealTimeClock.jsx)
- [frontend/src/pages/StudentDashboard.jsx](frontend/src/pages/StudentDashboard.jsx)
- [frontend/src/pages/ElectionDetailsPage.jsx](frontend/src/pages/ElectionDetailsPage.jsx)
- [frontend/src/components/ElectionList.jsx](frontend/src/components/ElectionList.jsx)
- [frontend/src/components/CreateElectionForm.jsx](frontend/src/components/CreateElectionForm.jsx)
- [frontend/src/components/ElectionReports.jsx](frontend/src/components/ElectionReports.jsx)
- [frontend/src/components/EnhancedElectionResults.jsx](frontend/src/components/EnhancedElectionResults.jsx)

## Current Standard
- Store timestamps in UTC in the backend and database.
- Compare timestamps using UTC instants.
- Format timestamps for display in IST only.
- Use the shared frontend helper functions for every `datetime-local` conversion.
- Use the shared realtime clock and countdown logic instead of page-local date math.

## Residual Risk
The backend still exposes a compatibility alias named `getISTNow()`. Its behavior is now UTC-correct, but the name is still misleading. The implementation is safe; the naming can be cleaned up later if the repo wants a fully explicit UTC rename across all callers.
