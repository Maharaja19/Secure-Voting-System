# Timezone Standardization Plan

## Goal
Make UTC the only storage and comparison format in the application, and use IST only for human-facing display.

## Rules
- Store all persisted timestamps as UTC `Date` values.
- Compare all election, OTP, and face-verification times as UTC instants.
- Convert to IST only when rendering UI text or `datetime-local` inputs.
- Avoid page-level timezone math and raw `toLocaleString()` for business logic.
- Use shared helpers for conversion, formatting, and countdown calculations.

## Shared Utilities
### Backend
- Keep a single time utility module for the current UTC instant and IST formatting.
- Use one helper for "now" in comparisons.
- Use one helper for IST display formatting in reports, logs, or API responses when needed.

### Frontend
- Use a single utility module for:
  - UTC ISO to IST `datetime-local` values
  - IST `datetime-local` values back to UTC ISO strings
  - Current IST input values for form minimums
  - Election status derivation from start/end/result timestamps
  - Countdown calculations
  - IST display formatting

## Implementation Phases
### Phase 1: Core Clock Fix
- Keep backend comparisons on UTC.
- Ensure OTP expiry and face-verification expiry are stamped from the same UTC clock.
- Ensure all election status comparisons use UTC instants.

### Phase 2: Frontend Standardization
- Remove page-local timezone helpers.
- Replace browser-local schedule displays with shared IST formatters.
- Replace `new Date()` status checks with shared election-status helpers.
- Use the shared realtime clock component in the major election pages.

### Phase 3: Reusable Timing UI
- Keep countdown display in one component.
- Reuse the realtime clock anywhere the UI needs a live timestamp.
- Keep creation/edit forms aligned to IST wall-clock input semantics.

### Phase 4: Validation
- Run backend unit tests for utility and middleware paths.
- Run the frontend production build.
- Add or update tests for time-sensitive edge cases if needed.

## Recommended Follow-Up Cleanup
- Rename compatibility helpers to explicit UTC naming once all callers are migrated.
- Audit any remaining `toLocaleString()` calls that are meant for business logic rather than display.
- Check any report generators or export jobs that still embed local system time instead of IST formatting.
