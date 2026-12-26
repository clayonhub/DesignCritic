# DesignCritic

Build a distributed system on a canvas, stress it with synthetic traffic, and check whether a proposed change improves the result. The editor, simulator, deterministic reviewer and interview practice run without an API key.

![DesignCritic editor with two checkout routes](docs/editor.png)

## Try the flash sale

1. Open **Try Playground**. The preloaded design sends 3,000 requests/s through a balancer to two checkout servers sharing one database.
2. Choose **Validate**, then **Simulate**. The analytical model caps the database at 900 requests/s.
3. Choose **Free review → Preview recommendation**. The deterministic reviewer models four independent database instances. Capacity increases, but promotion remains unconfigured.
4. Choose **Apply change → Simulate**. Compare 900 and 3,000 successful requests/s under the same illustrative workload. Real databases do not automatically scale writes linearly.
5. Click an empty canvas area to configure an outage, switch to SimPy or change traffic. Select an edge to edit its protocol or route percentage.

![Verified proposal with newly introduced risk](docs/review.png)

## Start locally

For a hosted portfolio demo, see the [free-tier Render, Neon and Upstash guide](docs/free-deployment.md). The blueprint uses a single service and keeps paid AI providers disabled.

Use Docker Compose v2.24+ with a running Docker engine.

```sh
docker compose up --build
```

Open [localhost:3000](http://localhost:3000). Only the web container binds a loopback port. Compose uses PostgreSQL, pgvector and Redis. It runs Alembic and indexes the bundled engineering notes. Run `docker compose exec api python evaluate.py` to populate Evaluations.

For the native setup use Python 3.12, uv, Node 22 and npm. From PowerShell in the repository root, run the following in two terminals. No variables are required.

```powershell
cd backend
uv venv --python 3.12
uv pip install -r requirements.txt
.venv/Scripts/python -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log
```

```powershell
cd frontend
npm ci
npm run build
npm run start -- -H 127.0.0.1
```

Native defaults are SQLite in backend/critic.db, process-local limits, and a lexical search of notes.md. The native SQLite fallback creates tables on first boot. For managed PostgreSQL set DATABASE_URL before starting, run `alembic upgrade head` and `python retrieval.py` in the activated backend environment. Do not point tests at production.

## Features and controls

- 38 configurable parts, 12 templates, 33 deterministic finding IDs, weighted routing, fan-out, asynchronous edges, failure injection and per-second charts.
- Drag parts from the library. Connect right ports to left ports. Shift-drag selects an area. Delete removes selected elements. Ctrl/Cmd+D duplicates a part. Ctrl/Cmd+Z and Y undo and redo. Ctrl/Cmd+S saves a version.
- The toolbar exports JSON or a visible-canvas PNG. Dashboard opens saved snapshots and compares recorded runs. Share creates an immutable copy accessible to anyone with its link.
- Interview has 15 practice scenarios, a timer, changing loads, simulated faults and a heuristic feedback rubric. The optional model selects a follow-up target. The questions use templates.
- The evaluation page lists actual recorded runs. Open cases to inspect inputs, expected results, observations and timing.

## Architecture

```mermaid
flowchart LR
  Browser[React Flow and Zustand] --> Next[Next App Router]
  Next -->|same origin proxy| API[FastAPI]
  API --> SQL[(SQLAlchemy and PostgreSQL)]
  API --> Redis[(Rate and budget counters)]
  API --> Agent[LangGraph]
  Agent --> Client[FastMCP client]
  Client -->|private in-memory MCP| Tools[Request scoped server]
  Tools --> Sim[NetworkX and SimPy]
  Tools --> KB[Notes and pgvector]
  Agent -. bounded selection .-> Provider[Optional OpenAI or Gemini]
```

TypeScript, React, Tailwind, a locally adapted shadcn/ui Table, Lucide, Zod, TanStack Query and Recharts make up the client. Pydantic and FastAPI validate requests. SQLAlchemy stores immutable JSON snapshots with relational ownership. LangGraph streams stage names and final evidence over SSE. See [engineering notes](docs/architecture.md), [operations](docs/deployment.md), [progress and verified results](PROGRESS.md) and the [interview guide](INTERVIEW_GUIDE.md).

## API

The backend exposes [OpenAPI documentation](http://127.0.0.1:8000/docs) when running natively. Routes below use /api/v1. Retain the dc cookie. Send X-Design set to 1 and application/json for writes. A POST can include an Idempotency-Key of 8–64 alphanumeric, underscore or dash characters. Duplicate keys in the same owner and clock hour receive HTTP 409.

| Method | Path | Body or purpose |
|---|---|---|
| GET | /health, /components, /templates | Readiness and catalog |
| POST | /import, /architectures, /share | Graph JSON |
| PATCH | /architectures/{id} | Add a version |
| GET | /architectures, /architectures/{id}, /share/{token} | 25 records per offset, latest version, shared copy |
| POST | /validate, /simulate, /review | Object containing graph and optional question |
| POST | /architectures/{id}/review | Review an owned version via SSE |
| GET | /simulations/{id}, /usage | Owner history |
| POST | /apply | Graph and patch, returns a new graph |
| GET | /interviews, /evaluations | Scenarios and public fixture results |
| POST | /interviews/message, /interviews/finish | Graph, scenario index, response |
| POST | /feedback | Text field up to 500 characters |

## Verification

Run these from backend with the virtual environment activated.

```sh
ruff check --select F .
python -m pytest -q --cov=.
python evaluate.py
```

Run `npm run build`, `npx eslint app` and `npm test` from frontend with both services running. Local Playwright uses installed Chrome. CI uses Chromium. The tests regenerate the screenshots.

The deterministic runner recorded **100/100** passing fixtures. These test exact contracts, calculations and rule behavior. They do not measure live model quality. A live judge has not run. See [evaluation methodology](docs/architecture.md#evaluation) for limitations.

## Deployment status

This is a locally verified portfolio application. Public operation still needs the integration checks and hardening listed in [deployment](docs/deployment.md). No public instance has been provisioned. Do not put secrets or customer data in diagrams, interview responses or shared links.
