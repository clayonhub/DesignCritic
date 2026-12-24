# DesignCritic
## 2026-12-26 • Local release candidate

Started from an empty directory. The native Windows demo is functional. Nothing has been published. The public deployment checklist remains open.

### Implemented

1. Next.js workspace, home, templates, inspector, graph editing, undo, JSON and PNG export, validated import, 38 registry components and 12 examples.
2. Strict graph contract, 33 NetworkX and configuration finding IDs, analytical and SimPy workloads, failure controls, metrics, charts and comparison.
3. LangGraph with private FastMCP client and server, twelve tools, deterministic reviewer, optional OpenAI-compatible selection, note retrieval, typed patch preview, replay and manual approval.
4. Bounded workloads, owner checks, stream progress, local traces, optional Redis limits and budget reservation, mock-provider tests, executable fixtures, historical evaluation UI.
5. Cookie-backed guest accounts, optional OIDC, versioned records, immutable share snapshots, dashboard, fifteen interview topics, follow-up and heuristic rubric.
6. Dockerfiles, Compose, Alembic, CI workflow, operating instructions, screenshots, engineering notes and interview guide.

### Verification

| Check | Result |
|---|---|
| Next production build including TypeScript | Passed |
| ESLint app and Ruff F checks | No diagnostics |
| Python 3.12.12 with SQLite | 23 passed, 0 skipped, 89% statement coverage |
| Temporary PostgreSQL 17.12 with full-text retrieval | Alembic at 001, 23 passed, 0 skipped, 90% statement coverage |
| Chrome through Playwright | 3 passed, 0 skipped, 16.7 seconds |
| Additional browser smoke checks | PNG download 71,128 bytes, share viewer in isolated context, evaluation dashboard |
| Deterministic evaluation | 100/100 across six categories, [recorded run](docs/fixture-results.json) |
| Compose | YAML parsed, Linux Python package resolution succeeded. Docker CLI unavailable. No container run. |

Coverage is pytest-cov with the backend working directory as source, including tests. No frontend percentage was collected. The PostgreSQL cluster used a separate password, loopback listener and throwaway data. It was shut down and removed after testing. The running app uses SQLite. No external AI requests were made during verification.

### Decisions and remaining scope

- Use one owner-indexed records table with JSON reports and a parent/version constraint. Native SQLite is the no-service fallback. Sections in notes.md are the knowledge source. The PostgreSQL index is created during ingestion.
- The live model selects an eligible scaling target and a retrieved note. Summary and follow-up prose are templated. There is no general-purpose conversational architect or free-form live interview grading. Automatic patch generation covers horizontal scaling. The patch validator accepts six action kinds. Tool return contracts are dictionaries. Saved history supports reopening and saving a new version.
- Simulation assumptions are in [architecture.md](docs/architecture.md). Models use generic service classes, fixed arrival spacing and simplified queues, retry deadlines and replication. There is no provider-specific hardware model, arbitrary route expression language or manual recovery trigger.
- No live-provider, judge, Langfuse, OIDC, pgvector similarity, real Redis, container, CI-hosted or public deployment results. The dashboard has deterministic case inspection and regressions. Provider, prompt, retrieval and tool-ablation experiment matrices, comprehensive tracing and live quality statistics remain open.
- Security work before public traffic includes trusted edge IP controls, tighter CSP, retention and deletion, logout and share revocation, cross-worker concurrency and isolated job termination. External embeddings and judge spend need separate controls. See [deployment.md](docs/deployment.md).

### Next verification

Run Compose and CI on Linux with pgvector and Redis. Test an HTTPS staging environment with separate OIDC users, provider budgets and trace redaction. Add adversarial and semantic evaluation cases, failure-domain and queue calibration, and measured load tests before public rollout.
