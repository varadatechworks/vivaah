# Implementation status

Snapshot: 2026-12-06. Status reflects committed source, not production deployment.

| Area | State | Evidence / remaining gap |
|---|---|---|
| Product BRD and architecture | Baseline | Five independent matching dimensions and privacy requirements documented; DPIA pending |
| Premium web | UI + member workflows | Responsive editorial homepage; email OTP sign-in, first-profile creation, profile/preferences/consent dashboard and API-connected discovery page; full dimension engines and browser E2E remain |
| Mobile | Expo UI starter | Five tabs; auth/API integration and device QA pending |
| PostgreSQL | Server client and migrations | Pool/transaction helper and migrations 0001–0009 committed; no staging DB execution verified |
| Authentication | API + initial web flow | Email OTP, bounded body, origin checks, hashed sessions, logout and session inventory/revoke-all; homepage sign-in and profile creation flow connected; account recovery/device labels and browser E2E pending |
| Browser security | Configured in source | CSP, HSTS in production and baseline headers; deployed behavior not verified |
| Rate limiting | Partial | OTP destination/IP caps and report cap; shared distributed limiter and discovery abuse limits pending |
| Profile/preferences | API + account dashboard | Owner-scoped profile and preference APIs; profile edit/visibility, flexible preference and consent controls; profile submission, moderator review and re-review after active-profile edits; matching requires approval and independent discovery consent |
| Consent/privacy | API implemented in source | Consent receipts/withdrawal and Social Connect category controls; deletion propagation pending |
| Matching | Partial + discovery UI | API-backed member discovery with privacy-gated profile projection, preference-fit explanation, feedback actions and pagination; horoscope, social ingestion, AI and values scoring engines pending |
| Social Connect | Partial | Mutual-consent overlap endpoint; provider OAuth/ingestion pending |
| Member safety | API implemented in source | Block/unblock and report submission |
| Admin RBAC | Partial implementation | Role assignments and server-side role ranking; encrypted TOTP enrollment/confirmation/session step-up; 10-minute enrollment expiry; fresh-sign-in enrollment guard; five-failure/10-minute lockout; atomic replay-counter consumption; hashed one-time recovery codes and fresh-MFA-gated rotation. Admin MFA setup UI, moderation queue UI and member profile review queue added; role lifecycle, staging DB execution and successful CI remain pending |
| Admin moderation | API + admin UI | Moderator-only report queue and profile review queue, status transitions and audit events; MFA step-up enforced; approval/changes-requested workflows added; assignment workflow, appeals, notifications and integration QA pending |
| Horoscope / AI / values | Not implemented | Separate engines/questionnaire and privacy review required; values must remain self-declared |
| Messaging / Family Connect | Not implemented | Mutual-interest state machine, secure chat and scoped family delegation pending |
| Payments | Not implemented | Gateway, signed webhooks, idempotency, ledger, refunds and reconciliation pending |
| CI | Verified on code commit `52b2473` | GitHub Actions run #223 passed lint, typecheck, unit tests, all migrations, DB regression and production build; CodeQL run #137 passed. This is CI evidence, not staging/UAT or production verification. |
| Security assurance | Not verified | Integration, E2E, accessibility, performance, penetration and privacy review pending |

## Latest development increment

- Added migration 0005 for role assignments and admin moderation audit events.
- Added server-side role resolution with ranked support/moderator/super-admin permissions.
- Added moderator-only report queue with bounded pagination and access audit.
- Added moderator-only report status updates with required resolution notes for closure.
- No public role assignment endpoint; initial super-admin bootstrap is a deliberate operator-controlled SQL action.
- Extended CI migration loop and updated database/API/security documentation.
- Added bounded JSON parsing to profile, preferences and consent writes, with explicit content-type and payload-size errors.
- Added homepage email OTP sign-in and first-profile onboarding; visibility defaults to private and discovery remains opt-in.
- MFA enrollment now requires a recent sign-in and cannot repeatedly reset an active pending enrollment.
- Added profile review metadata/event history, member submit-for-review, moderator approval/changes-requested APIs and admin queue; active-profile edits return to review.
- Added API-backed discovery UI and configured Vitest path aliases; latest CI and CodeQL passed on commit `52b2473`.

## Security and privacy invariants

- Never trust client-supplied user IDs, roles, consent flags, match scores or payment state.
- No sensitive trait inference from social data or photos; Ideology & Values remains optional, self-declared and private.
- Admin MFA/step-up is enforced by the moderation authorization helper; production use still requires successful CI/staging verification and recovery/operational procedures.
- Report content is only returned to moderator-ranked roles; support role has no case-detail access.
- Keep API responses non-cacheable and all cookie-authenticated writes same-origin protected.

## Next implementation sequence

1. Complete admin role lifecycle, appeals and moderation notifications; add integration tests for MFA lockout, recovery-code single-use and replay rejection.
2. Implement horoscope calculation, official social provider integration, AI compatibility and the optional self-declared values questionnaire with provenance and consent.
3. Complete match details and end-to-end browser/mobile tests; verify preference explanations and all consent gates.
4. Implement privacy export, account deletion, retention jobs and private media upload scanning.
5. Implement mutual-interest messaging, Family Connect and notification preferences.
6. Implement payment ledger, signed webhooks, refunds and reconciliation if subscriptions remain in scope.
7. Complete staging deployment, API/IDOR/CSRF tests, accessibility, load testing and independent security review.

Do not report 98% completion or production readiness until every requirement has implementation and passing verification evidence.
