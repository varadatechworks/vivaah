# API contract and implementation status

All member endpoints require an authenticated opaque session cookie unless explicitly public. Authorization is enforced server-side; client state is never proof of permission. JSON responses are no-store.

## Identity

| Method | Endpoint | State |
|---|---|---|
| POST | /api/v1/auth/otp/request | Email OTP, expiry, resend invalidation, destination/IP caps, Resend adapter, trusted Origin and bounded JSON checks |
| POST | /api/v1/auth/otp/verify | Atomic consume, attempt limits, trusted Origin, bounded JSON, active account and hashed session |
| GET | /api/v1/auth/me | Validates non-revoked, unexpired session |
| POST | /api/v1/auth/logout | Revokes current session and clears cookie |
| GET | /api/v1/auth/sessions | Lists up to 20 active sessions for the signed-in member; identifies current session without exposing IP/device fingerprints |
| DELETE | /api/v1/auth/sessions | Revokes all active sessions for the signed-in member and clears the current cookie |

OTP request accepts an email; verification accepts email and code. OTPs are never returned by the API. Delivery requires RESEND_API_KEY and AUTH_EMAIL_FROM; hashing requires a random OTP_PEPPER of at least 32 characters. OTP endpoints require same-origin Origin and JSON content type; a streaming reader enforces the 2 KB request body limit.

## Profile and consent

| Method | Endpoint | State |
|---|---|---|
| GET | /api/v1/profile | Own profile projection |
| POST | /api/v1/profile | Validated create/update; 18+ rule |
| GET | /api/v1/profile/me | Alias |
| GET | /api/v1/preferences | Own criteria |
| PUT | /api/v1/preferences | Allow-listed age, city, country, profession and education criteria |
| GET/POST | /api/v1/consents | Current/history receipts and scoped grants |
| POST | /api/v1/consents/:id/withdraw | Owner-only withdrawal |
| GET/PUT | /api/v1/social/share-consent | Per-category sharing permissions |

Cookie-authenticated state changes require a matching same-origin Origin header. Consent purposes and social categories are allow-listed. Social sharing permission is separate from provider connection permission.

## Social Connect

| Method | Endpoint | State |
|---|---|---|
| GET | /api/v1/matches/:memberId/social-overlap?category=pages | Mutual category consent, active candidate and block checks |
| GET | /api/v1/social/connections | Planned |
| POST | /api/v1/social/connections/:provider/start | Planned; official OAuth review and PKCE/state required |
| DELETE | /api/v1/social/connections/:provider | Planned; disconnect/revocation and imported-data deletion |

## Member safety

| Method | Endpoint | State |
|---|---|---|
| POST | /api/v1/members/:memberId/block | Owner-scoped block |
| DELETE | /api/v1/members/:memberId/block | Owner-scoped unblock |
| POST | /api/v1/members/:memberId/report | Category-validated report with account cap |

Reports are persisted to a moderation queue. Admin review, notifications, appeals and case management are pending.

## Match discovery

- GET /api/v1/matches — active, discoverable profiles with discovery consent; visibility-aware fields and preference fit. Dimension scores are not fabricated.
- GET /api/v1/matches/:memberId — visibility-gated details after eligibility and bidirectional block checks.
- POST /api/v1/matches/:memberId/feedback — viewed, shortlisted, interested and passed events with eligibility checks.

## Privacy and security rules

- Missing optional data is unavailable, not a zero score.
- Do not return private follower/group lists; only permitted mutual-overlap projections.
- Never infer political/religious ideology or other sensitive traits from social media, photos, clothing or behavioral proxies.
- Ideology & Values is optional, self-declared and private by default.
- Provider connection, category sharing and mutual-overlap visibility are distinct permissions.
- Consent withdrawal blocks subsequent processing; deletion/recalculation jobs remain required.
- Browser security headers are configured in Next.js; validate CSP compatibility and HSTS on deployment.
- See docs/SECURITY-BASELINE.md for threat model and release gates.
- Implemented APIs are not a production security certification. Database migration execution, integration tests, provider verification and operational review remain release gates.
