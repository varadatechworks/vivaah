# API contract and implementation status

All member endpoints require an authenticated opaque session cookie unless explicitly public. Authorization is enforced server-side; client state is never proof of permission. JSON responses are no-store.

## Identity

| Method | Endpoint | State |
|---|---|---|
| POST | /api/v1/auth/otp/request | Email OTP, expiry, resend invalidation, destination/IP caps, Resend adapter, trusted Origin and bounded JSON checks |
| POST | /api/v1/auth/otp/verify | Atomic consume, attempt limits, trusted Origin, bounded JSON, active account and hashed session |
| GET | /api/v1/auth/me | Validates non-revoked, unexpired session |
| POST | /api/v1/auth/logout | Revokes current session and clears cookie |
| GET | /api/v1/auth/sessions | Lists active sessions for the signed-in member |
| DELETE | /api/v1/auth/sessions | Revokes all active sessions for the signed-in member |

OTP endpoints require same-origin Origin and JSON content type. OTP delivery requires Resend credentials and hashing requires a random OTP_PEPPER of at least 32 characters.

## Profile, preferences and consent

| Method | Endpoint | State |
|---|---|---|
| GET/POST | /api/v1/profile | Own profile read/write; 18+ validation, bounded JSON and field visibility; edits to active profiles return to review |
| POST | /api/v1/profile/submit-for-review | Member submits a complete adult profile for moderator review; event recorded
| GET | /api/v1/profile/me | Alias |
| GET/PUT | /api/v1/preferences | Allow-listed must-have/flexible criteria |
| GET/POST | /api/v1/consents | Scoped grants and history |
| POST | /api/v1/consents/:id/withdraw | Owner-only withdrawal |
| GET/PUT | /api/v1/social/share-consent | Per-category sharing permissions |

## Discovery and member safety

| Method | Endpoint | State |
|---|---|---|
| GET | /api/v1/matches | Eligible, approved, discoverable members and preference fit; no overall score is fabricated |
| GET | /api/v1/matches/:memberId | Visibility-gated details |
| POST | /api/v1/matches/:memberId/feedback | Viewed, shortlisted, interested and passed |
| GET | /api/v1/matches/:memberId/social-overlap?category=pages | Mutual consent and block checks |
| POST/DELETE | /api/v1/members/:memberId/block | Block/unblock |
| POST | /api/v1/members/:memberId/report | Submit a report |

## Admin moderation

| Method | Endpoint | Minimum role | State |
|---|---|---|---|
| GET | /api/v1/admin/me | moderator | Admin role and MFA readiness |
| POST | /api/v1/admin/mfa/enroll | administrator | Fresh sign-in required; encrypted TOTP setup |
| POST | /api/v1/admin/mfa/confirm | administrator | Confirms TOTP and issues one-time recovery codes |
| POST | /api/v1/admin/mfa/verify | administrator | TOTP or one-time recovery code session step-up |
| POST | /api/v1/admin/mfa/recovery-codes/rotate | support+ | Fresh step-up required; invalidates old recovery codes |
| GET | /api/v1/admin/profiles | moderator | Approved-role gated profile review queue; minimizes DOB to age |
| PATCH | /api/v1/admin/profiles/:profileId | moderator | Approve or request changes with required review note |


| Method | Endpoint | Minimum role | State |
|---|---|---|---|
| GET | /api/v1/admin/reports?status=open&page=1&limit=20 | moderator | Implemented in source; lists case details and records access audit |
| PATCH | /api/v1/admin/reports/:reportId | moderator | Implemented in source; moves a case to in_review/resolved/rejected with required resolution note |

Roles are stored in admin_role_assignment (super_admin, moderator, support). No role is granted by public API. The initial super-admin must be bootstrapped by an authorized operator after out-of-band identity verification. MFA uses encrypted TOTP secrets, five-failure lockout, replay-counter protection and one-time hashed recovery codes. Admin UI exists for MFA setup and moderation/profile review; assignment/revocation workflow, appeals, notifications and operational review remain mandatory before production moderation use.

## Remaining planned integrations

Social provider OAuth, horoscope calculation, AI compatibility, self-declared Ideology & Values, mutual-interest messaging, Family Connect, media uploads, notifications and payments are not represented as live integrations until provider credentials and end-to-end tests exist. The homepage, OTP onboarding, member account dashboard and discovery page are implemented as initial web workflows; discovery is gated by profile approval and separate discovery consent.

## Privacy and security rules

- Missing optional data is unavailable, not a zero score.
- Never infer sensitive traits from social media, photos, clothing, names or behavioral proxies.
- Ideology & Values is optional, self-declared and private by default.
- Provider connection, category sharing and mutual-overlap visibility are separate permissions.
- Consent withdrawal must stop subsequent processing; deletion/recalculation jobs remain required.
- See docs/SECURITY-BASELINE.md for the threat model and release gates.
