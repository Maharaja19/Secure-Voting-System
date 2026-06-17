# Realtime Clock Implementation

## Component
A reusable realtime clock component was added at:
- [frontend/src/components/RealTimeClock.jsx](frontend/src/components/RealTimeClock.jsx)

## Behavior
- Tracks the current time with a one-second interval.
- Formats the value in IST for display.
- Accepts a label, a CSS class name, and a `showSeconds` flag.
- Uses the shared frontend datetime utility instead of page-local timezone math.

## Shared Utility Support
The component depends on:
- [frontend/src/utils/timeUtilsFrontend.js](frontend/src/utils/timeUtilsFrontend.js)

That module now provides:
- UTC to IST `datetime-local` conversion
- IST `datetime-local` to UTC conversion
- Current IST input values
- IST display formatting
- Election status calculation
- Countdown calculation

## Usage Targets
The clock is intended for pages where live election timing matters most:
- Student voting dashboard
- Election details page
- Results and scheduling views

## Design Notes
- The component is intentionally small and reusable.
- It displays IST only, matching the application standard.
- It can be dropped into any header, status card, or election summary area without duplicating time logic.

## Current State
The component is implemented and already integrated into the main voting and election detail flows.
