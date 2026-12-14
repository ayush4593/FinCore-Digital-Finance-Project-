# FinCore architecture

```mermaid
flowchart LR
  U[Customer browser] --> W[Next.js App Router]
  W -->|JWT REST| A[Express API]
  A --> P[(PostgreSQL system of record)]
  A --> R[(Redis cache/job broker - provisioned)]
  A --> F[FastAPI risk analytics]
```

- **Next.js** owns presentation and client-side navigation only.
- **Express** owns authentication, authorization, customer records, wallets, beneficiaries, transfers, ledger entries, disputes and audit events. A seeded demo treasury funds new accounts through a balanced transfer.
- **PostgreSQL** is the authoritative store. Financial amounts use `NUMERIC(18,2)` and transfer + two ledger entries are written in one SQL transaction.
- **FastAPI** owns deterministic risk scoring over synthetic transaction attributes. Scores are decision support, never a fraud verdict.
- **Redis** is provisioned for a future retry-safe job queue/cache. The current core flow does not depend on Redis.

## Transfer consistency
The API requires an `Idempotency-Key`, checks prior use, locks wallet rows with `FOR UPDATE`, checks available ledger balance, then inserts the transfer and its debit/credit entries in one database transaction. A unique constraint prevents duplicate idempotency keys. The ledger is append-only at the application layer; no update/delete endpoint is exposed.

## Security notes
JWT demo authentication, bcrypt password hashing, Zod server validation, Helmet headers, rate limiting, parameterized SQL, and resource ownership checks are implemented. Before any public deployment, replace the local JWT secret, add refresh-token rotation/MFA, CSRF strategy if cookie auth is introduced, tenant isolation, audit retention, TLS/reverse proxy, secrets manager, backups, monitoring, and independent security review.
