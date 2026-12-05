# Vivaah AI — Security baseline and threat model

Version 1.1 | Updated 2026-12-05 | Engineering working document

This document records implemented controls and remaining release work. It is not a penetration-test report, legal opinion, or security certification.

## 1. Security objectives and trust boundaries

Protect member identity, contact details, profile attributes, private photos, consent receipts, social connection metadata, values responses, messages, family delegations, reports, payment records and administrative actions.

Trust boundaries:
- Browser/mobile client: untrusted; never authoritative for identity, role, consent or payment state.
- Next.js server/API: validates inputs, authenticates sessions and enforces resource-level authorization.
- PostgreSQL: source of truth; use parameterized SQL and least-privilege credentials.
- Email/social/payment vendors: external processors; credentials and callbacks must be verified.
- Operations/admin: privileged access requiring MFA, least privilege, audit and separation of duties.

## 2. Implemented source controls (not yet production-verified)

| Control | Current implementation | Verification still required |
|---|---|---|
| Transport/browser headers | CSP, HSTS in production, frame denial, nosniff, referrer and permissions policies configured in Next headers | Inspect deployed responses and CSP violations |
| Error/cache handling | JSON API helpers return no-store; generic authentication errors avoid revealing account/code state | API negative tests and log review |
| Authentication | Six-digit CSPRNG email OTP, HMAC digest with server pepper, short expiry, resend invalidation, attempt caps, atomic consume, bounded 2 KB streaming JSON reader | Real Resend + DB end-to-end tests |
| Session | Opaque random token, SHA-256 digest in DB, HttpOnly/SameSite cookie, Secure in production, expiry/revocation checks, active session listing and revoke-all | Session rotation, multi-device and cookie tests; no device labels yet |
| CSRF/login-CSRF | Exact Origin comparison against APP_ORIGIN (or request origin) on OTP request/verification and cookie-authenticated state-changing APIs; forwarded-host is not trusted | Configure APP_ORIGIN behind proxies and verify trusted edge headers; native-mobile auth contract |
| Rate limiting | DB-serialized OTP destination/IP issuance caps and aggregate verification caps; report account cap; client-controlled X-Forwarded-For is ignored | Distributed abuse tests; shared edge limiter for all endpoints |
| Authorization | Owner-scoped profile/preferences/consents; discovery and Social Connect enforce active profile, consent and block state | Automated cross-account authorization tests |
| Privacy | Field-level profile visibility, separate provider/category permissions, mutual category consent; no sensitive inference from social data | Data-flow review and deletion propagation |
| Input validation | Allow-lists, domain validation, bounded OTP body and report description | Uniform body limits on all endpoints, schema validation and fuzz tests |
| Database | Parameterized queries, transaction helper, foreign keys/checks/indexes and migration regression SQL | Apply on clean/staging DB; backup/restore drill |
| Supply chain | Dependabot npm/GitHub Actions update configuration and scheduled CodeQL workflow committed | Verify Actions permissions/runs; lockfile, SBOM and dependency audit gate pending |
| Secrets | Environment configuration; no production OTP bypass | Secret manager, rotation, leak scanning and deployment review |
| Audit | Authentication and consent security events; report queue | Tamper resistance, retention policy, admin audit coverage |

## 3. Threat model and required mitigations

| Threat | Required control | Status |
|---|---|---|
| Credential stuffing / OTP brute force | Per-account and per-IP throttles, short OTP TTL, single-use challenges, generic errors, abuse alerting | Partial; edge/distributed limiter and alerting pending |
| Session theft / fixation | High-entropy opaque tokens, HttpOnly/Secure/SameSite, rotate after auth, revoke on logout, short idle/max lifetime | Partial; device labels, idle timeout and anomaly detection pending |
| CSRF and login CSRF | Same-origin Origin validation, SameSite cookie, no permissive credentialed CORS | Source controls added; deployment verification pending |
| IDOR / horizontal privilege escalation | Server-side owner/resource checks on every read/write; deny-by-default | Partial; broader automated IDOR matrix pending |
| XSS / clickjacking / MIME sniffing | Output encoding, CSP, frame denial, nosniff, safe rich-text handling | Headers configured; CSP report-only tuning and E2E testing pending |
| SQL injection | Parameterized SQL only; no concatenated untrusted values | Review every new query; static/security tests pending |
| Sensitive data exposure | Minimize fields, private-by-default, encryption at rest/in transit, no secrets in logs | Partial; media/token encryption and log audit pending |
| Social OAuth abuse | OAuth state + PKCE, exact redirect allow-list, minimum scopes, token encryption, disconnect/revoke | Not implemented |
| Malicious uploads | Type/size allow-list, MIME sniffing, malware scan, image re-encode, private object storage and signed URLs | Not implemented |
| Payment spoofing/replay | Signature verification, timestamp tolerance, idempotency keys, server-side ledger and reconciliation | Not implemented |
| Insider/admin misuse | RBAC, MFA, approval gates, least privilege, immutable audit and periodic access review | Not implemented |
| Data loss/ransomware | Encrypted backups, isolated retention, restore drills, migration rollback plan | Not verified |
| Privacy/consent misuse | Purpose-bound consent, withdrawal propagation, deletion/export/correction workflows, retention schedule | Partial |

## 4. Mandatory engineering rules

1. Never store raw OTPs, session tokens, OAuth access/refresh tokens, payment secrets or passwords in logs or database fields.
2. Never trust client-supplied user IDs, role names, consent flags, match scores, subscription states or payment-success flags.
3. Use parameterized SQL. Validate UUIDs, enums, lengths, numeric bounds and content types at the API boundary.
4. Every member-owned resource query must include authenticated owner/resource authorization; test cross-user access explicitly.
5. All state-changing cookie-authenticated endpoints must enforce trusted Origin and must not enable wildcard credentialed CORS.
6. All private API responses and sensitive media must be non-cacheable by shared caches.
7. Keep profile visibility, discovery consent, Social Connect provider authorization and category-sharing consent independent.
8. Do not infer religion, caste, political opinion, health or other sensitive attributes from social activity, images, clothing, names or proxies. Values are optional and self-declared.
9. Consent withdrawal must stop new processing immediately and enqueue deletion/recalculation for derived data.
10. Payment entitlement is granted only after verified server-side provider callbacks and ledger reconciliation.
11. Privileged/admin access requires MFA, scoped roles, audit events and periodic access review.
12. Production secrets must come from a managed secret store, be environment-specific and have a rotation procedure.

## 5. Production release gates

- [ ] Threat model reviewed by engineering and privacy owner; DPIA/data inventory completed.
- [ ] HTTPS enforced end-to-end; HSTS and browser headers verified on deployed domain.
- [ ] Origin validation tested behind actual reverse proxy/CDN; no spoofable forwarded-host configuration.
- [ ] PostgreSQL least-privilege user, TLS, encryption-at-rest, backups and successful restore drill.
- [ ] All migrations run on clean staging DB; regression and rollback procedures exercised.
- [ ] OTP delivery, expiry, replay, concurrent verification, resend and brute-force tests pass.
- [ ] Session listing/revocation, expiry and account recovery tested.
- [ ] Automated IDOR, CSRF, XSS, injection, rate-limit and abuse tests pass.
- [ ] Admin RBAC/MFA/audit, moderation and appeals implemented before operations launch.
- [ ] Upload scanning, private media authorization and retention/deletion jobs implemented before photos launch.
- [ ] Social OAuth reviewed against each provider's current terms/scopes; token encryption and deletion tested.
- [ ] Payment webhook signatures, replay defense, idempotency, refunds and reconciliation tested before subscriptions launch.
- [ ] Dependency/SAST/secret scanning, lockfile, SBOM and vulnerability remediation policy enabled.
- [ ] Monitoring, alerting, incident response, breach workflow, support/grievance process and runbooks approved.
- [ ] Independent penetration test and privacy/legal review completed; no unresolved critical/high findings.
- [ ] CI, web/mobile E2E, accessibility, performance and UAT evidence attached to release record.

## 6. Incident response minimum

Maintain an on-call owner and documented severity matrix. For suspected compromise: preserve logs, revoke affected sessions/tokens, disable vulnerable integration/feature flags, rotate secrets, assess affected data and processors, contain exposure, document decisions, and follow applicable legal notification obligations after qualified review. Never put report descriptions, OTPs, tokens or private profile data in general-purpose logs.
