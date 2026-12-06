# Mou'na AI Microservice

Standalone FastAPI microservice for AI and forecasting capabilities in the **Mou'na** restaurant management platform.

> **Architectural Constraint (SC-005):** This service is strictly isolated from PostgreSQL and all databases. It must not include database drivers or `DATABASE_URL` configuration.

## Local Setup

Run all commands from the `AI/` directory:

```bash
cd AI
python -m venv .venv
# Linux / macOS
source .venv/bin/activate
# Windows (PowerShell)
.venv\Scripts\Activate.ps1

pip install -r requirements.txt
cp .env.example .env
```

## Run Locally

```bash
uvicorn app.main:app --reload --port 8000
```

Endpoints:
- `GET /health` — Liveness probe (`200 OK`)
- `GET /ready` — Readiness probe (`503 Service Unavailable` until a forecast model artifact is loaded in Sprint 3)

## Lint & Test

```bash
ruff check .
pytest -v
```
