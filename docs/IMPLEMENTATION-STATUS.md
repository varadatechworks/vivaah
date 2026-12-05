# Implementation status

Snapshot: 2026-12-05. Status reflects committed source, not production deployment.

| Area | State | Evidence / remaining gap |
|---|---|---|
| Product BRD and architecture | Baseline | Five independent matching dimensions and privacy requirements documented; DPIA pending |
| Premium web | UI prototype | Responsive editorial UI; not yet wired end-to-end to APIs |
| Mobile | Expo UI starter | Five tabs; auth/API integration and device QA pending |
| PostgreSQL | Server client and migrations | Pool/transaction helper and migrations 0001–0008 committed; no staging DB execution verified |
| Authentication | Implemented in source | Email OTP, bounded body, origin checks, hashed sessions, logout and session inventory/revoke-all; account recovery/device labels pending |
| Browser security | Configured in source | CSP, HSTS in production and baseline headers; deployed behavior not verified |
| Rate limiting | Partial | OTP destination/IP caps and report cap; shared distributed limiter and discovery abuse limits pending |
| Profile/preferences | API implemented in source | Owner-scoped profile and preferences; UI wiring and lifecycle moderation pending |
| Consent/privacy | API implemented in source | Consent receipts/withdrawal and Social Connect category controls; deletion propagation pending |
| Matching | Partial | Preference fit and consent-aware helpers; full dimension ranking and explanations pending |
| Social Connect | Partial | Mutual-consent overlap endpoint; provider OAuth/ingestion pending |
| Member safety | API implemented in source | Block/unblock and report submission |
| Admin RBAC | Partial implementation | Role assignments and server-side role ranking; encrypted TOTP enrollment/confirmation/session step-up; 10-minute enrollment expiry; five-failure/10-minute lockout; atomic replay-counter consumption; migration 0007 replay guard, migration 0008 hashed one-time recovery codes, fresh-MFA-gated recovery-code rotation and RFC-based unit tests committed. Admin UI, role lifecycle, staging DB execution and successful CI remain pending |
| Admin moderation | API implemented in source | Moderator-only report queue, status transitions and admin audit events; MFA step-up enforced in source; assignment UI, appeals and notifications pending |
| Horoscope / AI / values | Not implemented | Separate engines/questionnaire and privacy review required; values must remain self-declared |
| Messaging / Family Connect | Not implemented | Mutual-interest state machine, secure chat and scoped family delegation pending |
| Payments | Not implemented | Gateway, signed webhooks, idempotency, ledger, refunds and reconciliation pending |
| CI | Configured, not verified | Lint, typecheck, unit tests, PostgreSQL migrations/regression and production build configured; no successful run confirmed |
| Security assurance | Not verified | Integration, E2E, accessibility, performance, penetration and privacy review pending |

## Latest development increment

- Added migration 0005 for role assignments and admin moderation audit events.
- Added server-side role resolution with ranked support/moderator/super-admin permissions.
- Added moderator-only report queue with bounded pagination and access audit.
- Added moderator-only report status updates with required resolution notes for closure.
- No public role assignment endpoint; initial super-admin bootstrap is a deliberate operator-controlled SQL action.
- Extended CI migration loop and updated database/API/security documentation.

## Security and privacy invariants

- Never trust client-supplied user IDs, roles, consent flags, match scores or payment state.
- No sensitive trait inference from social data or photos; Ideology & Values remains optional, self-declared and private.
- Admin MFA/step-up is enforced by the moderation authorization helper; production use still requires successful CI/staging verification and recovery/operational procedures.
- Report content is only returned to moderator-ranked roles; support role has no case-detail access.
- Keep API responses non-cacheable and all cookie-authenticated writes same-origin protected.

## Next implementation sequence

1. Complete admin enrollment/step-up UI, role lifecycle UI, appeals and moderation notifications; verify lockout, recovery-code single-use and replay behavior in integration tests.
2. Wire member onboarding, profile, preferences, consent and discovery screens to real APIs.
3. Implement privacy export/deletion/retention jobs and private media upload scanning.
4. Implement dimension-specific horoscope, social, AI and self-declared values modules with provenance and consent.
5. Implement mutual-interest messaging, Family Connect and notification preferences.
6. Implement payment ledger, signed webhooks, refunds and reconciliation if subscriptions remain in scope.
7. Run CI, staging migration, API/IDOR/CSRF tests, web/mobile E2E, accessibility, load and independent security review.

Do not report 98% completion or production readiness until every requirement has implementation and passing verification evidence.
