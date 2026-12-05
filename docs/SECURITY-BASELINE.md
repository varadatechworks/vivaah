# Vivaah AI — Security baseline and threat model

Version 1.4 | Updated 2026-12-06 | Engineering working document

This document records source controls and remaining release work. It is not a penetration-test report, legal opinion or security certification.

## Trust boundaries and protected data

Protect member identity/contact details, profile attributes, private photos, consent receipts, social connection metadata, values responses, messages, family delegations, reports, payment records and administrative actions. Browser/mobile clients are untrusted. Server authorization and PostgreSQL are authoritative. External email/social/payment callbacks must be verified.

## Implemented source controls (deployment verification pending)

| Control | Current source implementation | Remaining verification |
|---|---|---|
| Browser headers | CSP, HSTS in production, frame denial, nosniff, referrer and permissions policies | Deployed response/CSP tests |
| OTP | CSPRNG email OTP, HMAC digest, expiry, resend invalidation, attempt caps, atomic consume, bounded JSON parsing on authentication, profile, preference and consent writes | Real provider/database integration |
| Session | Opaque random token, SHA-256 digest, HttpOnly/SameSite/Secure cookie, expiry/revocation, session inventory and revoke-all | Idle timeout, device labels, recovery and native auth |
| CSRF | Exact Origin checks for OTP and cookie-authenticated writes | Proxy/CDN and mobile contract tests |
| Rate limits | OTP destination/IP caps and report account cap | Shared distributed limiter and discovery throttles |
| Member authorization | Owner-scoped APIs, visibility, consent, mutual block checks; active profile edits return to review before discovery | Full IDOR regression matrix |
| Admin RBAC/MFA | Database role assignments and ranked role resolution; encrypted TOTP secrets (AES-256-GCM), fresh-sign-in enrollment guard, 10-minute enrollment expiry, five-failure/10-minute lockout, atomic replay-counter consumption, SHA-256-hashed one-time recovery codes, fresh-MFA-gated recovery rotation and 12-hour session step-up; initial admin setup/queue UI | Role lifecycle workflow, integration verification and access review |
| Moderation | Moderator-only report and profile review queues; approval/changes-requested require review notes; profile review event ledger and admin audit events | Appeals, notifications, retention and operational controls |
| Database | Parameterized SQL, FK/check/index constraints and migration tests; profile review state transitions are audited | Apply migrations, backup/restore and least-privilege role |
| Supply chain | Dependabot and scheduled CodeQL workflows | Confirm workflow execution, lockfile, SBOM and audit gate |

## Threat model

| Threat | Required controls | Status |
|---|---|---|
| OTP brute force | Per-account/IP caps, short TTL, single use, generic errors | Partial; distributed edge throttling/alerting pending |
| Session theft | Opaque tokens, secure cookies, revoke, rotation and short lifetime | Partial; idle timeout/device telemetry pending |
| CSRF/login-CSRF | Same-origin Origin checks, SameSite cookies, no wildcard credentialed CORS | Source control present; deployment verification pending |
| IDOR | Server-side owner/resource checks and deny-by-default | Partial; broad negative test suite pending |
| XSS/clickjacking | CSP, output encoding, frame denial and safe rich text | Headers configured; E2E/CSP tuning pending |
| SQL injection | Parameterized SQL | Review and security testing pending |
| Sensitive data exposure | Minimize fields, private defaults, encryption and log hygiene | Partial; media/token encryption and log audit pending |
| Social OAuth abuse | State + PKCE, redirect allow-list, minimum scopes, encrypted tokens | Not implemented |
| Malicious uploads | Size/type allow-list, scanning, image re-encode, private storage | Not implemented |
| Payment spoof/replay | Signature verification, timestamp tolerance, idempotency, ledger | Not implemented |
| Admin/insider misuse | RBAC, MFA/step-up, least privilege, audit, review | RBAC, audit, TOTP step-up, one-time recovery and initial admin UI source added; integration and operational verification pending |
| Privacy misuse | Purpose-bound consent, withdrawal propagation, export/deletion/retention | Partial |

## Mandatory engineering rules

1. Never store raw OTPs, session tokens, OAuth tokens, payment secrets or passwords in logs/database fields.
2. Never trust client-supplied user IDs, roles, consent flags, match scores or payment-success flags.
3. Use parameterized SQL and validate UUIDs, enums, lengths, numeric bounds, content types and bounded request-body sizes.
4. Every member-owned resource query must enforce owner/resource authorization and include cross-user tests.
5. All cookie-authenticated writes require trusted Origin checks; never enable wildcard credentialed CORS.
6. Private API responses/media must not be shared-cacheable.
7. Provider authorization, category-sharing consent and profile discovery consent remain separate.
8. Never infer religion, caste, political opinion, health or other sensitive traits from social activity, photos, clothing, names or proxies. Values are optional and self-declared.
9. Withdrawal must stop new processing and trigger deletion/recalculation workflows.
10. Grant payment entitlements only after verified server callbacks and ledger reconciliation.
11. Privileged access requires MFA/step-up, scoped roles, audit and periodic review. Moderation endpoints require verified TOTP step-up; do not approve production use until CI, staging and recovery procedures pass.
12. Production secrets must use a managed secret store with rotation.

## Release gates

- [ ] DPIA/data inventory and privacy review complete.
- [ ] HTTPS, HSTS, CSP and Origin behavior verified on deployed domains/CDN.
- [ ] Least-privilege PostgreSQL, TLS, encrypted backups and restore drill.
- [ ] All migrations and regression scripts pass on clean staging.
- [ ] OTP delivery, expiry, replay, concurrency, resend and brute-force tests pass.
- [ ] Session revocation, expiry, account recovery and mobile authentication tested.
- [ ] IDOR, CSRF, XSS, injection, rate-limit and abuse tests pass.
- [ ] Admin MFA/step-up, recovery, role lifecycle, moderation, appeals and audit review complete.
- [ ] Upload scanning/private media and deletion jobs complete before photos launch.
- [ ] Social OAuth terms/scopes, token encryption and disconnect deletion reviewed.
- [ ] Payment signatures, replay, idempotency, refunds and reconciliation tested before subscriptions.
- [ ] SAST, dependency/secret scans, lockfile, SBOM and vulnerability policy enabled.
- [ ] Monitoring, incident response, support/grievance process and runbooks approved.
- [ ] Independent penetration test and privacy/legal review have no unresolved critical/high findings.
- [ ] CI, web/mobile E2E, accessibility, performance and UAT evidence attached to release.

## Incident response

Maintain an on-call owner and severity matrix. For suspected compromise, preserve logs, revoke affected sessions/tokens, disable vulnerable integrations, rotate secrets, assess affected data/processors, contain exposure and follow applicable notification obligations after qualified review. Never log OTPs, tokens, report descriptions or private profile data.
