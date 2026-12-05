# Implementation status

Snapshot: 2026-12-05. Status reflects committed source, not production deployment.

| Area | State | Evidence / gap |
|---|---|---|
| Product BRD | Baseline | Five independent matching dimensions and Social Connect privacy requirements documented |
| Architecture | Baseline | Domain/security boundaries documented; threat model recorded in SECURITY-BASELINE; DPIA pending |
| Premium web | UI prototype committed | Responsive editorial UI; not yet wired to real APIs |
| Social Connect web | UI prototype committed | Illustrative overlap counts only; no real provider connection |
| Mobile | Expo UI starter committed | Five tabs; no auth/API integration or device QA |
| PostgreSQL client | Implemented in source | Pooled server client and transaction helper; database not provisioned or connected |
| OTP request | Implemented in source | CSPRNG OTP, HMAC digest, five-minute expiry, resend invalidation, email/IP caps, Resend adapter, JSON/content-type checks, bounded streaming body reader and trusted Origin validation |
| OTP verification | Implemented in source | Constant-time digest comparison, challenge/email/IP attempt caps, atomic consume, email verification, hashed session creation, attempt guard, bounded body reader and trusted Origin validation |
| Sessions | Partial implementation | Hashed opaque sessions, HttpOnly/SameSite/Secure cookie, logout, active-session inventory and revoke-all endpoint; device identification, idle timeout, account recovery and native auth pending |
| Browser security headers | Configured in source | CSP, HSTS in production, frame denial, nosniff, referrer and permissions policies; deployed response/CSP compatibility not verified |
| CSRF/login-CSRF | Partial | Trusted Origin checks on OTP request/verification and cookie-authenticated writes; proxy and native-mobile auth tests pending |
| Rate limiting | Partial | DB-serialized OTP destination/IP caps and account report cap; distributed edge limiter, discovery limits and abuse alerting pending |
| Dependency security | Configured in source | Dependabot for npm and GitHub Actions; scheduled CodeQL workflow; workflow execution not verified; lockfile/SBOM pending |
| Profile API | Implemented in source | Authenticated own-profile read/write, field validation, 18+ rule and per-field visibility controls; lifecycle moderation pending |
| Preference API | Implemented in source | Allow-listed must-have/flexible age, city, country, profession and education criteria |
| Preference fit | Domain helper + unit tests | Must-have mismatches excluded; hidden/unavailable fields remain unknown; flexible score uses comparable visible fields |
| Generic consent API | Implemented in source | Allow-listed purposes, scope receipts, history and owner-only withdrawal |
| Social category consent | Implemented in source | Per-category grant/withdraw and audit events; downstream deletion jobs pending |
| Social overlap API | Implemented in source | Mutual category consent, active candidate profile and bidirectional block checks; provider ingestion pending |
| Candidate discovery API | Implemented in source | Active, discoverable profiles with discovery consent; visibility-aware fields and preference fit; remaining dimensions not integrated |
| Match detail and feedback | Implemented in source | Visibility, discovery eligibility and block checks |
| Member blocking | Implemented in source | Authenticated block/unblock; discovery and detail respect either-direction blocks |
| Member reporting | Implemented in source | Category-validated reports persisted to moderation queue with account cap; admin case management pending |
| Matching helpers | Unit-tested source | Consent-aware aggregate and social overlap helpers; no full database ranking integration |
| Database schema | Migrations committed | Core, identity/session, contact verification, consent lifecycle and member safety; CI migration execution not observed |
| Liveness/readiness | Implemented in source | Health and DB/config-aware readiness routes; deployment not exercised |
| CI workflow | Committed | Lint, typecheck, unit tests, PostgreSQL migrations/regression and production build configured; successful run not verified |
| Security documentation | Added | Threat model, controls, residual risks and production gates in SECURITY-BASELINE.md |
| Social providers | Not implemented | Provider review, approved scopes, OAuth adapters and deletion lifecycle required |
| Horoscope / AI / values | Not implemented | Engines, user controls and privacy review required; Values must remain self-declared |
| Ranking / messaging | Not implemented | Dimension ranking, interest state machine, chat, abuse prevention and notifications required |
| Family Connect | Not implemented | Delegation, member privacy and invitations required |
| Payments/subscriptions | Not implemented | Gateway, idempotency, ledger, refunds and reconciliation required |
| Admin/moderation | Partial | Member block/report primitives exist; RBAC, MFA, case management, appeals and audit console pending |
| Automated tests | Partial | Unit and SQL regression tests committed; no successful CI, DB integration, API, E2E, accessibility or security run verified |
| Build/device verification | Not verified | Next build, Expo build and Android/iOS device QA not run |

## Security review changes

- Added production-aware CSP, HSTS and baseline browser security headers in Next.js.
- Added exact trusted-Origin and JSON content-type checks to OTP request and verification; forwarded-host spoofing is not trusted.
- Added a streaming JSON reader that enforces the 2 KB body limit even without a Content-Length header; IP throttling ignores client-controlled X-Forwarded-For.
- Excluded OTP challenges at/over their configured attempt limit from verification selection.
- Added member session inventory and revoke-all sessions endpoint.
- Added Dependabot for npm/GitHub Actions and scheduled CodeQL analysis.
- Added SECURITY-BASELINE.md with threat model, controls, residual risks and production gates.

These are source changes only. Header behavior, APP_ORIGIN and trusted edge IP header configuration, session concurrency, real mail delivery and database behavior must be tested in staging.

## Release blockers and next sequence

1. Execute CI and fix lint, type, unit-test, migration, SQL regression and production-build failures.
2. Provision staging PostgreSQL, apply migrations, run API integration/negative tests and verify readiness.
3. Add a shared distributed rate limiter, account recovery, session/device labeling and native-mobile authentication contract.
4. Add admin RBAC/MFA and moderation/appeals before operating a live member community.
5. Connect web and mobile to real APIs; replace illustrative match data.
6. Implement remaining matching dimensions with provenance, consent and explainability.
7. Implement provider OAuth after current terms/scope review; implement deletion/export and retention jobs.
8. Add private media upload/scanning, messaging safety, Family Connect and payment controls.
9. Complete E2E, accessibility, performance, penetration, privacy/legal and operational drills.

Do not report 98% completion or production readiness until requirements are traced to implementation and verified test/deployment evidence.
