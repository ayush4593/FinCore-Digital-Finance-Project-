# Assessment coverage and honest implementation status

| Assessment | Included implementation / evidence | Status |
|---|---|---|
| 01 Financial frontend | Responsive Next.js customer portal, balances, beneficiaries, transfers, history, disputes | Core demo |
| 02 Financial REST APIs | Versioned Express routes, Zod validation, consistent errors | Core demo |
| 03 Double-entry ledger | PostgreSQL wallets, transfers, immutable-style ledger entries, constraints/index | Core demo |
| 04 Identity and authorization | Register/login, bcrypt, JWT, customer ownership checks; no production MFA | Partial |
| 05 Python calculations | Decimal-based risk service; fee/interest statement calculator not yet implemented | Partial |
| 06 FastAPI risk analytics | FastAPI risk score and pytest cases | Core demo |
| 07 Transfer consistency | Atomic SQL transaction, row locks, idempotency key, insufficient funds check | Core demo |
| 08 Payment/notification integrations | No live payment/email/SMS provider; deliberately not represented as integrated | Not implemented |
| 09 Containerized stack | Dockerfiles + Compose for web, API, PostgreSQL, Redis, risk service | Core demo |
| 10 Git governance | GitHub workflow documented; branch protection/review must be enabled in GitHub | Guidance only |
| 11 Secure CI/CD | GitHub Actions runs API and risk tests; no deployment/scanning/signing pipeline | Partial |
| 12 Ledger/payment testing | Basic unit tests included; full DB concurrency/webhook failure suite still required | Partial |
| 13 API contracts | Route descriptions and API docs; OpenAPI generated for FastAPI, Express route catalog in README | Partial |
| 14 Secure deployment/recovery | Local container stack only; no public HTTPS deployment/backup restore drill | Not implemented |
| 15 Incident simulation | Incident runbook and deterministic risk/ledger demo; no production telemetry | Partial |

## AI extension
The project includes a clear AI extension design boundary in `AI-ROADMAP.md`. A deterministic local mock is appropriate for demos, but this starter does not claim a hosted LLM, embeddings, vector retrieval, or an autonomous agent is implemented. Those must be added and evaluated before marking the AI requirements complete.
