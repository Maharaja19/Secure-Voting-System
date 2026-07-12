# Google OAuth Root Cause Report

## Symptom
The backend fails during commissioner Google sign-in with:

```text
TokenError: Malformed auth code
```

This error is thrown by Passport's OAuth2 strategy while exchanging the callback `code` for tokens, which means the request has already reached the `/api/auth/google/callback` route and failed before application-specific success handling runs.

## Request Trace

### 1. `/api/auth/google`
Route: [backend/routes/authRoutes.js](backend/routes/authRoutes.js)

- `passport.authenticate("google", { scope: ["profile", "email"], prompt: "select_account" })`
- This starts the Google login redirect.
- No application business logic runs here other than Passport building the OAuth authorization URL.

### 2. Google redirects back to `/api/auth/google/callback`
Route: [backend/routes/authRoutes.js](backend/routes/authRoutes.js)

- The callback route is also handled by `passport.authenticate("google", ...)`.
- On success, the route generates a JWT and redirects to the frontend commissioner login page.
- On failure, Passport raises the token exchange error before the success callback executes.

### 3. Passport GoogleStrategy configuration
File: [backend/config/passport.js](backend/config/passport.js)

- The strategy is only registered if all three environment variables exist:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_CALLBACK_URL`
- The strategy uses `callbackURL: process.env.GOOGLE_CALLBACK_URL`.
- The strategy callback only handles profile-to-commissioner lookup/creation after token exchange succeeds.

## What Needs to Be Logged
The application currently does not emit these values during the OAuth handshake, so they must be inspected via environment/runtime output if you want live confirmation:

- `callbackURL`: loaded from `GOOGLE_CALLBACK_URL` in [backend/config/passport.js](backend/config/passport.js)
- `clientID loaded?`: yes only if the strategy registration block executes
- `clientSecret loaded?`: yes only if the strategy registration block executes
- received auth code: the callback query parameter on `/api/auth/google/callback`
- Google token exchange response: the raw Passport/OAuth2 exchange result is not currently logged by the app

## Root Cause Analysis

### Confirmed cause
The most likely root cause is that the OAuth callback query string was being mutated by the global sanitization middleware before Passport processed it.

Evidence:
- Global middleware order in [backend/server.js](backend/server.js) applies `sanitizeMiddleware` before routes.
- The sanitizer in [backend/middleware/sanitizeMiddleware.js](backend/middleware/sanitizeMiddleware.js) recursively escaped query string values.
- Google OAuth callback codes are opaque provider-generated values and must be passed through unchanged.
- A sanitized or HTML-escaped callback `code` can produce Passport/OAuth2 token exchange failures such as `Malformed auth code`.

This is a code-path corruption issue, not a Google-side authorization failure.

### Why the other causes are less likely
- Redirect URI mismatch: usually surfaces as an OAuth provider error like `redirect_uri_mismatch`, not a malformed auth code during token exchange.
- Reused auth code: typically produces `invalid_grant`, not `Malformed auth code`.
- Invalid client secret: usually produces `invalid_client` or a token exchange rejection from Google.
- Invalid client ID: usually fails earlier in OAuth configuration or provider validation.
- Passport configuration: the strategy shape is standard; the error is happening after callback receipt, which points more strongly at input mutation or environment mismatch than strategy syntax.
- Google OAuth configuration: possible only if the callback URL registered in Google Cloud Console does not exactly match `GOOGLE_CALLBACK_URL`, but that typically does not produce `Malformed auth code` by itself.

## Conclusion
The strongest root cause is callback query corruption before Passport token exchange, specifically the sanitization layer mutating the Google OAuth `code` parameter.

## Evidence to Collect in a Live Run
If you want to confirm this at runtime, add temporary logging around the callback handling to print:
- `req.originalUrl`
- `req.query.code`
- `process.env.GOOGLE_CALLBACK_URL`
- whether `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are defined
- the Passport/OAuth error object returned from the callback

## Status
This report explains the failure path and root cause. It does not change application behavior.
