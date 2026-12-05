# Vivaah AI

Premium, privacy-first matrimonial platform. Product, architecture and security documentation are in docs/. The repository contains an early server-side foundation for email OTP authentication, opaque sessions, profile persistence and consent controls. Web and Expo mobile clients still contain prototype UI and illustrative data; they are not fully connected to these APIs.

## Local development

1. Install Node.js 22 and PostgreSQL 14+.
2. Install dependencies with npm install.
3. Copy .env.example to .env.local and configure DATABASE_URL, OTP_PEPPER, RESEND_API_KEY and AUTH_EMAIL_FROM.
4. Apply migrations 0001–0004 in order using db/README.md.
5. Start the web app with npm run dev.

Checks: npm run lint, npm run typecheck, npm test and npm run build. GET /api/health is liveness; GET /api/ready checks database and authentication-delivery configuration.

The mobile starter runs separately from apps/mobile. Mobile authentication/API integration and device QA are pending.

## Authentication API

- POST /api/v1/auth/otp/request with an email JSON body
- POST /api/v1/auth/otp/verify with email and code
- GET /api/v1/auth/me
- POST /api/v1/auth/logout
- GET /api/v1/auth/sessions (list active sessions)
- DELETE /api/v1/auth/sessions (revoke all sessions)

OTP is emailed through Resend and never returned by the API. Production requires a verified sender and random OTP_PEPPER of at least 32 characters. OTP request/verification require same-origin Origin and JSON content type.

## Implemented API foundations

- GET/POST /api/v1/profile and GET /api/v1/profile/me
- GET/PUT /api/v1/preferences
- GET/POST /api/v1/consents and POST /api/v1/consents/:id/withdraw
- GET/PUT /api/v1/social/share-consent
- GET /api/v1/matches and GET /api/v1/matches/:memberId
- POST /api/v1/matches/:memberId/feedback
- GET /api/v1/matches/:memberId/social-overlap?category=pages
- POST/DELETE /api/v1/members/:memberId/block
- POST /api/v1/members/:memberId/report

Cookie-authenticated writes require same-origin Origin. Responses are no-store. Social overlap requires mutual category consent, active candidate eligibility and no block either way.

## Security

Next.js configures CSP, HSTS in production, clickjacking denial, MIME sniffing protection, referrer and permissions policies. Opaque hashed sessions, OTP attempt limits, bounded OTP request bodies, session inventory/revocation, same-origin checks and server-side ownership/consent checks are implemented in source. Dependabot and CodeQL workflows are configured. Read docs/SECURITY-BASELINE.md for threat model, residual risks and release gates. These controls have not yet been independently tested or verified in deployment.

## Product principles

Five independent dimensions: Preference, Horoscope, Social Connect, AI Compatibility and self-declared Ideology & Values. Social Connect uses only mutually consented, officially accessible data or manual curation. Never infer sensitive ideology or other sensitive traits from social activity, images or proxies. No production readiness claim until security, privacy, tests and operational gates pass.
