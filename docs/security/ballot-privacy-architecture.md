# Ballot Privacy Architecture: Phase 1 Assessment and Proposal

**Bottom line:** Phase 1 removes the voter→choice link from the application's own records, APIs, events and logs, and makes vote recording atomic. It does **not** establish a secret ballot against people who operate the backend or administer the database. Do not describe the system as providing ballot secrecy until the blockers in §7 are resolved.

---

## 1. D1: voting lifecycle before Phase 1

| Concept | Where it lived |
|---|---|
| Voter identity | `voters` (name, email, roll number, phone, face template) |
| Election and posts | `elections.posts[].candidates[]`, with a denormalised `votes` counter |
| **Candidate choice** | `votes` collection: `{ voterId, electionId, post, candidate, timestamp }`. **Identity and choice in one document**, with a timestamp and a time-ordered ObjectId |
| Participation status | `voters.votes` Map (`post → true`, `electionId → true`) |
| Duplicate prevention | In-memory check of `voters.votes` plus the unique index `{voterId, electionId, post}` on `votes` |

Additional linkage paths:
- `logger.info("Creating vote record for voter X … candidate: Y")`.
- The `vote.cast` and `vote.batch_cast` events carried `voterId` and `candidateId` or `votes[]`.
- The Election model debug hooks printed `$inc` paths that name the candidate.
- There is no Socket.IO server in the backend; the in-process `EventBus` has no subscribers.

Integrity defects:
- Tally `$inc` ran outside the transaction (the session was passed as an ignored 4th argument).
- Batch votes committed partial batches.
- A silent non-transactional fallback was used on standalone MongoDB.

## 2. Phase 1 implementation (D2 application layer, D3)

```
VoterParticipation  (voter_participations)
  voterId, electionId, post                  unique(voterId, electionId, post)
  -- no candidate, no explicit timestamps

AnonymousBallot     (anonymous_ballots, CLUSTERED on _id)
  _id: random UUIDv4, electionId, post, candidate
  -- no voter reference, no timestamps, no ObjectId (whose first 4 bytes are a timestamp)
```

`services/ballotService.castBallots()` is the only writer:
1. Validate the whole submission against the election: post and candidate exist, no duplicate posts, the voter has not already voted for the post. **Any error rejects everything.**
2. Run one transaction, using `withTransaction` (which retries transient errors):
   - Check for legacy `votes` records for the same voter and posts. This guards the window before migration.
   - `insertMany` participations. The unique index aborts duplicates and concurrent replays.
   - `insertMany` ballots, in an order shuffled with a CSPRNG Fisher–Yates.
   - `$inc` counters with an `$elemMatch` filter, checking `matchedCount`.
   - Set the voter's participation flags and `otpUsed`.
3. If transactions are unsupported, return **503, nothing written**. There is no fallback.

Reads:
- `tallyResults()` returns ballots plus not-yet-migrated legacy votes, in the historical aggregate shape.
- `countVotesCast()` returns participations plus legacy votes.

**Why clustered:** in a normal collection, natural (`$natural`) order follows insertion order. Anyone with read access could zip the participation order against the ballot order and re-link them, which is trivial for single-post elections. Clustering on a random key makes the physical order random. This is verified by a test.

**What remains linkable, and by whom:**

| Vector | Who can exploit it | Mitigated in Phase 1? |
|---|---|---|
| API responses, events, application logs | Any app user, log reader | **Yes** |
| Ballot documents and `$natural` order | DB read-only users, data exports | **Yes** (no identity, no time, random physical order) |
| Participation timing vs. vote counter changes | **Correction (session 2 audit):** before session 3 *anyone*, unauthenticated, via `GET /api/election/:id`; now DB users only | Fixed at the API level in session 3: counts are hidden until voting ends (owner) or publication (public). DB users who poll the counters can still correlate by timing. |
| **Replica-set oplog** (one transaction writes the participation and ballot together, with the same `lsid`/`txnNumber` and timestamp) | Cluster admins, change-stream readers with sufficient privileges, Atlas support | **No** |
| **Point-in-time backups** (oplog-based) and pre-migration snapshots | Backup operators | **No** |
| **Backend process memory and request handling** (sees the voter's JWT and choices together) | Whoever operates or compromises the backend, or reads proxy/APM payload logs | **No** |
| Legacy `votes` collection before migration | DB users | Removed by the migration (data moved, not copied) |

## 3. Threat model

**Assets:** the voter→choice mapping (ballot secrecy), tally correctness, one-vote-per-voter.

| Adversary | Capability | Phase 1 status |
|---|---|---|
| Other voter, public | API access | Protected: no choice-revealing endpoints, and responses don't echo choices |
| Election commissioner | App UI: voter list, participation, results | Protected at the application level. Commissioners see *who* voted (normal for elections), never *how* |
| Log/APM reader | Application logs | Protected (tests assert this) |
| DB read-only user, analyst | Collections, exports | Protected for current-state collections; not against timing analysis of counters during voting |
| DBA, cluster admin, backup operator | Oplog, backups, server logs | **Not protected** |
| Backend operator, attacker with code execution on the backend | Sees requests | **Not protected** |
| Coercer, vote buyer | Asks the voter to prove their vote | No receipts are issued (good); not formally analysed |

## 4. Why the separate collections are not sufficient

The server authenticates the voter and receives the choice **in the same request**, so the server can always link them. True unlinkability needs the choice to be submitted through a channel the server cannot tie to the authenticated identity. The standard approaches:

1. **Blind-signature credential (Chaum-style; e.g. RSA blind signatures, RFC 9474):**
   - The authenticated voter obtains a blind signature on a random token, one per post. The server records participation but cannot see the token.
   - Later, an **unauthenticated** request submits `(token, signature, choice)`. The server verifies the signature and that the token is unused, and stores the ballot.
   - Requirements: client-side cryptography (WebCrypto plus a reviewed library), a separate unauthenticated submission channel (no JWT, no cookies), **timing decorrelation** (e.g. accept ballots any time until the election closes, client-side random delay or batching), and **network-level unlinkability**. The IP address is a correlator: at minimum, do not log client IPs on the ballot endpoint and strip them at the proxy.
2. **Anonymous credentials / Privacy Pass-style tokens (VOPRF or blind RSA, RFC 9576–9578):** the same structure, using standardised token issuance.
3. **Homomorphic tallying or mix-nets (e.g. Helios-style ElGamal):** stronger, and gives verifiability, but much heavier. Needs trustee key ceremonies.

**Recommendation for Phase 2+:** option 1 or 2, using a **reviewed, standard** implementation (RFC 9474 blind RSA through an audited library). Do not write custom cryptography. Put the ballot endpoint behind a path that is excluded from access logs and IP logging. Keep the Phase 1 participation and ballot split: the token's `unused` check replaces the participation-ballot transaction, and the participation transaction remains for one-vote-per-voter.

## 5. Data model (target, Phase 2+)

```
VoterParticipation   { voterId, electionId, post }                 unique   (unchanged)
IssuedTokenLog       { electionId, post, count }                    aggregate only, no token values
AnonymousBallot      { _id: uuid, electionId, post, candidate, tokenHash }   unique(tokenHash)
                     -- tokenHash = H(token); the token is never seen at issuance (blinded)
```

## 6. Migration plan for existing `Vote` records

`scripts/migrateLegacyVotes.js`:
- Dry run by default.
- Requires an explicit `--uri`. It never reads `MONGO_URI` from `.env`.
- Requires a replica set.
- For chunks of 500 records, in **one transaction per chunk**: insert participations, insert shuffled ballots, and **delete** the moved `votes` documents. Results stay correct at every point, because `tallyResults` counts ballots plus legacy votes and nothing is counted twice.
- Idempotent: it can be re-run, and interruption is safe.

Operator runbook:
1. Take a backup and note its retention. The backup still contains the linkage.
2. Deploy the Phase 1 code. New votes no longer create linkage.
3. `node scripts/migrateLegacyVotes.js --uri "<uri>"` (dry run), then review the counts.
4. Run the same command with `--apply`. Verify that `votes` is empty and the published results are unchanged (the tests verify this on synthetic data).
5. **Residual linkage** remains in backups, the oplog window and earlier exports. Decide how long to retain these and who can access them. Consider shortening the oplog and backup retention for election databases after results are certified.
6. Rollback: this is a code rollback only. The old code can no longer see migrated votes in its results, because it reads only `votes`. **Do not roll back code after migration** without a reverse plan. Re-linking is impossible by design.

## 7. Implementation blockers for genuine ballot secrecy

1. A reviewed client-side blind-signature implementation (library selection and security review).
2. A product decision on **timing decorrelation**. Immediate ballot submission after OTP and face verification leaks timing; deferred or batched submission changes the UX.
3. Network and proxy changes: an unauthenticated ballot endpoint, no IP or payload logging, CloudFront and nginx log configuration.
4. Operational controls over the oplog, backups and DB admin access (Atlas roles, auditing, retention).
5. Independent cryptographic review before any claim of secrecy.

## 8. Security test plan (privacy)

Implemented now (`test/phase1/voting-integrity.test.js`):
- Ballot documents have exactly `{_id, electionId, post, candidate}`, with a UUIDv4 `_id`.
- Participation documents never contain a candidate.
- The ballot collection is clustered, and `$natural` order differs from insertion order.
- Event payloads contain no voter id or candidate.
- Logs never contain the choice.
- The legacy `votes` collection receives no new writes.
- Migration preserves tallies and removes legacy linkage.
- Duplicate, concurrent (15 parallel submissions by one voter; 25 voters in parallel), all-or-nothing and rollback tests.
- A standalone MongoDB fails closed.

Future (with a blind-signature design):
- Signature verification rejects forged or reused tokens.
- The issuance log cannot be joined with ballots.
- Ballot endpoint requests carry no auth headers or cookies, and nothing is logged.
- Statistical timing-correlation test on staging.
- Oplog inspection confirms that participation and ballot are written in separate, decorrelated operations.
