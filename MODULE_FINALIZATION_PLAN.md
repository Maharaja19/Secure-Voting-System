# Module Finalization Plan

## Scope

This plan focuses only on the modules below 85% completion from the completion report.

In scope:

- Face Verification Runtime - 58%
- ML Service Runtime - 62%
- Cache / Redis Layer - 65%
- Backend Test Harness - 70%

Out of scope:

- modules above 85%
- MCP
- RAG
- Agentic AI
- Docker
- CI/CD
- new product features

## Module Targets

| Module | Current State | Missing Features | Missing Security Controls | Missing Tests | Estimated Effort | Target State |
| --- | --- | --- | --- | --- | --- | --- |
| Face Verification Runtime | Functional but legacy; verification still relies on `face_recognition` encodings and heuristic liveness. | InsightFace-based embeddings, stable verification session model, deterministic challenge-response flow, migration path for stored encodings. | Embedding versioning, encrypted embedding storage format consistency, session-bound verification expiry, anti-replay binding, spoof-detection logs. | Unit tests for embedding comparison and challenge state, integration tests for verify/upload/status flows, negative tests for spoofing and expiry. | High | 95% |
| ML Service Runtime | Flask service works, but the core face stack is still the old implementation. | Upgrade inference path to the production-ready face verification flow already planned by the project, without adding scope beyond the current face system. | Model/version metadata, request validation hardening, fail-closed behavior for liveness errors, secure handling of verification payloads. | Endpoint tests for `/encode-face`, `/verify-face`, `/verify-face-with-liveness`, `/liveness-check`, plus failure-path coverage. | High | 95% |
| Cache / Redis Layer | Redis client and token/cache helpers exist, but usage is uneven and invalidation is incomplete. | Consolidated cache usage, consistent keying, complete invalidation for election state and token revocation, clearer runtime adoption. | Redis connection fallback behavior, secure token revocation durability, cache poisoning resistance, safer fail-closed behavior when Redis is unavailable. | Unit tests for cache helpers, token revocation, rate-limit interactions, and Redis outage handling. | Medium | 90% |
| Backend Test Harness | Broad backend test coverage exists, but depth and consistency are uneven. | Test organization, more reliable integration coverage, clearer separation of unit/integration/security suites, stronger failure-path assertions. | Security regression tests for auth, face verification, vote access control, and Redis-dependent state. | More complete negative-path tests, API integration stability tests, and module-level coverage for the four in-scope areas. | Medium | 85% |

## Phase Roadmap

### Phase 1: Face Verification Runtime

Target: 95%

Execution order:

1. Create failing tests first.
2. Implement fixes.
3. Run tests.
4. Verify functionality.
5. Create commit.
6. Update completion percentage.

Plan:

- lock the current verification contract before changing implementation details
- add tests around verification success, expiry, spoof rejection, and invalid payload handling
- keep the existing endpoints and payload shapes stable while hardening internals
- avoid introducing new user flows or broader biometric features

Success criteria:

- existing face verification endpoints remain intact
- verification behavior is deterministic and test-backed
- expiry and security checks are consistently enforced

### Phase 2: ML Service Runtime

Target: 95%

Execution order:

1. Create failing tests first.
2. Implement fixes.
3. Run tests.
4. Verify functionality.
5. Create commit.
6. Update completion percentage.

Plan:

- harden the Python service around the existing face API surface
- keep the current endpoints stable while the runtime internals are aligned with the finalized verification contract
- add negative-path validation for malformed requests, empty frames, and face-detection failures

Success criteria:

- face API endpoints behave consistently under normal and error conditions
- request validation and fail-closed behavior are covered by tests
- no new service boundaries are introduced

### Phase 3: Redis Layer

Target: 90%

Execution order:

1. Create failing tests first.
2. Implement fixes.
3. Run tests.
4. Verify functionality.
5. Create commit.
6. Update completion percentage.

Plan:

- consolidate Redis usage around the existing client and helper modules
- standardize cache keys and expiration behavior
- make token revocation and rate limiting resilient to Redis outages without silently weakening security

Success criteria:

- cache helpers are consistently used where needed
- token revocation and rate-limited flows remain functional
- Redis failure behavior is explicit and test-covered

### Phase 4: Backend Test Harness

Target: 85%

Execution order:

1. Create failing tests first.
2. Implement fixes.
3. Run tests.
4. Verify functionality.
5. Create commit.
6. Update completion percentage.

Plan:

- expand the current backend test harness to cover the exact four modules in this plan
- keep tests focused on regression prevention rather than introducing new product behavior
- improve failure-path assertions for auth, voting, face verification, and Redis-backed flows

Success criteria:

- the four targeted modules have meaningful unit and integration coverage
- negative-path tests are reliable and repeatable
- the test suite can validate production-quality hardening without changing scope

## Implementation Roadmap

### Step 1: Freeze Scope

- lock the four in-scope modules
- do not expand to modules already above 85%
- preserve all existing APIs and user flows

### Step 2: Build Test Failures First

- write failing tests for each phase before changing implementation
- focus first on regressions in face verification, ML service errors, Redis outages, and security boundaries

### Step 3: Harden In Place

- implement the smallest fixes needed to make the tests pass
- keep the current product behavior and payload contracts stable
- do not introduce new features or architecture changes

### Step 4: Verify And Measure

- run the targeted tests for each module
- confirm the changed code paths behave as expected in failure and success cases
- record the updated completion percentage after each phase

### Step 5: Commit Per Phase

- create one commit per completed phase
- keep commits scoped to the module and its tests
- do not bundle unrelated cleanup or feature work

## Final Completion Targets

| Module | Current | Target |
| --- | --- | --- |
| Face Verification Runtime | 58% | 95% |
| ML Service Runtime | 62% | 95% |
| Cache / Redis Layer | 65% | 90% |
| Backend Test Harness | 70% | 85% |

## Non-Goals

- no new biometric features beyond finalizing the existing face verification system
- no MCP integration
- no RAG layer
- no agentic automation
- no Dockerization work
- no CI/CD work
