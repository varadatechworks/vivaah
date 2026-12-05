# Database migrations

Apply migrations in lexical order using a PostgreSQL database dedicated to the environment:

1. `db/migrations/0001_core.sql`
2. `db/migrations/0002_identity_consent_hardening.sql`
3. `db/migrations/0003_contact_verification_discovery.sql`
4. `db/migrations/0004_member_safety.sql`
5. `db/migrations/0005_admin_moderation.sql`
6. `db/migrations/0006_admin_mfa.sql`
7. `db/migrations/0007_admin_mfa_replay_guard.sql`
8. `db/migrations/0008_admin_mfa_recovery_codes.sql`

Example:

```bash
for migration in db/migrations/000*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done
```

Run the migration regression script against a disposable database after migrations 0001 and 0002 (it remains compatible after later migrations):

```bash
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/0002_identity_consent_hardening.sql
```

The test script rolls back its test data. Do not point it at production.

Before applying migration 0002 to an existing environment, check for case-insensitive duplicate email addresses:

```sql
SELECT lower(email) AS normalized_email, count(*)
FROM app_user
GROUP BY lower(email)
HAVING count(*) > 1;
```

Resolve duplicates through an audited account-recovery process before creating the unique index. Do not automatically merge identities.

Migration 0002 preserves historical Social Connect grants and allows a new grant after withdrawal. A single active grant per user/category/purpose is enforced by a partial unique index.

Migration 0005 creates role assignments and a moderation audit trail. It deliberately does not grant any role automatically. Bootstrap the first super-admin only after out-of-band identity verification, using the reviewed SQL comment at the end of that migration. Role assignment is an operator-controlled database action, not a public API.

Migration 0006 stores encrypted TOTP factors and per-session step-up timestamps. Migration 0007 adds monotonic TOTP counter tracking to reject replayed authenticator codes. Migration 0008 stores only SHA-256 hashes of one-time recovery codes; plaintext codes are shown only during enrollment or a fresh-MFA-gated rotation. Migration 0009 adds a review event ledger and profile submission/review metadata; only moderator-ranked admins with verified MFA can approve profiles.

A migration file being committed does not mean it has been applied. Track applied versions in the deployment's migration runner and verify each environment independently.
