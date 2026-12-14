# FinCore — Digital Wallet, Ledger & Payment Processing Platform

A simulated fintech learning project built from the supplied Project 02 assessment brief. It uses synthetic data only. **It is not a bank, does not move real money, and is not production-ready.**

## Stack
- Next.js App Router + React frontend (`apps/web`)
- Node.js + Express REST API (`apps/api`)
- PostgreSQL system of record (`NUMERIC(18,2)` financial amounts)
- FastAPI + Pydantic risk analytics (`services/risk`)
- Redis provisioned for future jobs/cache
- Docker Compose and GitHub Actions

## Features implemented
- Customer registration/login (bcrypt password hash, JWT demo session)
- Simulated INR wallet with INR 10,000 demo welcome funding recorded as a balanced treasury-to-customer transfer
- Beneficiary creation/listing
- Atomic wallet transfers with row locks, insufficient-funds checks, unique idempotency keys, and paired debit/credit ledger entries
- Transaction history and JSON statement export
- Dispute creation/listing with ownership validation
- Operations summary endpoint (role-gated)
- FastAPI transaction risk scoring using `Decimal` and explicit decision-support disclaimer
- Input validation, parameterized SQL, rate limiting, security headers, basic tests, CI workflow

## Run on Windows 10/11 (recommended: Docker Desktop)

### 1. Install prerequisites
- Docker Desktop (with WSL2 backend enabled)
- Git
- VS Code (optional)

### 2. Open project folder in PowerShell
```powershell
cd path\to\fincore
Copy-Item .env.example .env
```
Edit `.env` and replace `JWT_SECRET` and the local PostgreSQL password if desired. Keep `.env` private; it is ignored by Git.

### 3. Start all services
```powershell
docker compose up --build -d
```
Wait for containers to become healthy/started, then open:
- Frontend: http://localhost:3000
- Express API health: http://localhost:4000/health
- FastAPI docs: http://localhost:8000/docs (risk service is internal-only in Compose; use `docker compose exec risk` or temporarily publish port 8000 for local browsing)

Create an account from the page. Each new customer receives INR 10,000 of clearly labelled simulated opening funds. To transfer between users, register a second account in another browser/incognito window and use the recipient wallet ID shown in their wallet details.

### 4. Useful commands
```powershell
docker compose ps
docker compose logs -f api
docker compose logs -f web
docker compose logs -f risk
docker compose down
# Stop and delete local database/cache volumes (DELETES LOCAL DEMO DATA)
docker compose down -v
```

## Run without Docker (advanced)
You need PostgreSQL 16 and Python 3.12 running locally. Create a database and set `DATABASE_URL`, `JWT_SECRET`, and `NEXT_PUBLIC_API_URL` in the environment. Then:
```powershell
# API terminal
cd apps/api
npm install
npm run dev

# Web terminal
cd apps/web
npm install
npm run dev

# Risk service terminal
cd services/risk
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## Tests
```powershell
cd apps/api
npm install
npm test
cd ..\..\services\risk
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -q
```
The API unit tests are database-independent. For integration tests, run the stack and exercise the endpoints listed below.

## API quick reference
Base URL: `http://localhost:4000/api/v1`

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | No | Create customer + wallet |
| POST | `/auth/login` | No | Login |
| GET | `/me` | JWT | Current user |
| GET | `/wallets` | JWT | Wallet balances |
| GET/POST | `/beneficiaries` | JWT | List/create beneficiaries |
| GET/POST | `/transfers` | JWT | List/create transfer (POST requires `Idempotency-Key`) |
| GET | `/transactions` | JWT | Ledger activity |
| GET | `/statements` | JWT | Statement JSON |
| GET/POST | `/disputes` | JWT | List/create disputes |
| GET | `/operations/summary` | Operations/admin | Operations totals |

FastAPI service: `POST /v1/assess` accepts `{ "amount": "1200.50", "currency": "INR", "transactions_last_hour": 1, "new_beneficiary": false, "country_mismatch": false }`.

## Repository map
```text
apps/web/                 Next.js customer portal
apps/api/src/             Express API and PostgreSQL schema bootstrap
apps/api/test/            Node test runner tests
services/risk/            FastAPI risk analytics + pytest
.github/workflows/ci.yml  GitHub Actions test workflow
docs/                     Architecture, coverage map, AI roadmap, incident runbook
```

## GitHub submission
1. Create an empty GitHub repository named `fincore`.
2. In this folder run:
```powershell
git init
git add .
git commit -m "feat: build FinCore digital wallet platform"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/fincore.git
git push -u origin main
```
3. Add screenshots of your own running application to a `docs/screenshots/` folder and commit them. Do not fabricate screenshots or CI evidence.
4. Enable branch protection and review settings in GitHub if required by your evaluator.

## Important limitations — read before submission
The supplied brief requires 15 assessments plus substantial AI/agentic engineering evidence. This repository is a working starter/demo covering the core wallet journey, but **it does not honestly complete all 15 assessments**. See `docs/ASSESSMENT-MAP.md` for exact coverage. In particular, real payment/email/SMS sandbox integration, MFA/refresh-token revocation, full integration/concurrency/webhook tests, vector retrieval, hosted LLM/agent orchestration, production CI/CD, HTTPS deployment, backup/restore drills and live incident telemetry remain unfinished. Do not claim these are complete. Complete them with your evaluator's approved providers and demonstrate each feature yourself.
