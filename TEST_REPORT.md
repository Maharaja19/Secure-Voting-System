# Test Report

**Project:** Secure Campus Voting System  
**Date:** 16 June 2026  
**Status:** All 86 Tests Passing (100% Success Rate)

---

## 1. Test Suite Summary

The backend codebase is verified using Jest, covering two main types of tests:
1. **Unit Tests:** Direct logic verification of controllers, middleware, models, utilities, and security configuration.
2. **Integration Tests:** API endpoints testing covering authentication flows, election creation, face liveness, voting concurrency, and report generation.

---

## 2. Test Results Matrix

| Test Suite | Total Tests | Passed | Failed | Execution Time | Command |
|---|---|---|---|---|---|
| **Unit Tests** | 64 | 64 | 0 | ~5.7s | `npm test` |
| **Integration Tests** | 22 | 22 | 0 | ~8.1s | `npm run test:integration` |
| **Total** | **86** | **86** | **0** | **~13.8s** | |

---

## 3. Key Tests Added/Fixed

### Mocks and Queries Chaining
- Fixed mock query builder chains in `controllers.test.js` where `Student.findById()` calls needed to support chainable `.select()` queries (e.g. for `faceVerificationExpiry`).

### OTP Failure Status Mappings
- Changed invalid OTP response from `401` to `412` inside `otpMiddleware.js`, bringing the codebase in line with the assertions in `integration.test.js`.

### MongoDB Transaction Fallback
- Standardized the database connection startup inside `integration.test.js` to avoid duplicate mongoose connects.
- Added a fallback path in `electionController.js` to gracefully run voting operations without a database transaction session when executed on standalone local Mongo servers.

---

## 4. How to Run Tests

Ensure you are in the `backend` directory before running the following:

### Run Unit Tests
```bash
npm test
```

### Run Integration Tests
```bash
npm run test:integration
```
