# Deployment and configuration

## Environments

Use the native SQLite configuration for a portfolio walkthrough. For a small hosted demo I would start with one modest VPS, enforce traffic limits, measure memory during SimPy workloads and scale from those observations. Check current compute, storage, backup, bandwidth and model pricing before provisioning anything.

Compose reads .env in the root. Native commands read process environment. Store hosted credentials in the hosting secret manager. The Next rewrite destination is determined at build time. Keep all provider secrets out of the frontend.

| Variable | Use |
|---|---|
| DB_PASSWORD | Compose Postgres bootstrap password. Generate a random URL-safe value before first volume creation. Changing the variable alone cannot rotate an existing database password. |
| DATABASE_URL | Native or managed SQLAlchemy URL using postgresql+psycopg. Compose injects its own URL. |
| REDIS_URL | Redis connection for shared rate and budget limits. Compose injects an internal address. |
| SECURE_COOKIE, SESSION_SECRET | Set 1 and a long independent random secret on HTTPS. Production mode checks for PostgreSQL and Redis. Keep the 0 setting on local HTTP. |
| API_ORIGIN | Backend base URL without trailing slash, set at frontend build. Native default is http://127.0.0.1:8000. |
| NEXT_PUBLIC_GITHUB | Optional public repository link, set at build. |
| OIDC_DISCOVERY, OIDC_ID, OIDC_SECRET, OIDC_CALLBACK | Single OpenID Connect provider metadata URL, credentials and exact HTTPS callback at /api/v1/callback on the web domain. Existing guest records stay under the previous identity. |
| LLM_KEY, MODEL, PROVIDER | Select openai or gemini and a model supporting JSON chat completions. OPENAI_BASE overrides the OpenAI-compatible endpoint and needs a trailing slash. Only use an operator-controlled endpoint. |
| DAILY_TOKENS, DAILY_USD, MAX_USD_PER_MILLION | Positive daily limits and a conservative unit price covering every billed token type. Redis reserves 16,384 tokens per attempt and reconciles reported usage. Unknown usage retains the reservation. Defaults disable live selection. |
| EMBED_KEY, RERANK | Optional OpenAI embedding credential and exact-heading preference (default 1). Embedding calls during ingestion and search have separate billing. Keep disabled without separate provider-side spend controls. |
| LANGFUSE_ENABLED, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL | Optional MCP timing spans with request IDs. Install the Python langfuse package in a custom backend environment or image before setting 1. |
| JUDGE_MODEL, OPENAI_API_KEY | Optional offline judge, separately billed. Install deepeval in an isolated evaluation environment with backend requirements. Run python live_eval.py only when explicitly intending to spend. |

## Single VPS

1. Use a maintained Linux host with Docker Engine and Compose. Allow HTTPS and HTTP for the TLS proxy, restrict SSH and keep all application services on private interfaces.
2. Copy .env.example to .env with owner-only permissions. Replace DB_PASSWORD and SESSION_SECRET before first boot. Set SECURE_COOKIE=1 and leave paid features off during acceptance.
3. Run `docker compose config --quiet`, then `docker compose up --build -d` and `docker compose ps`. The API waits for healthy storage, migrates records and ingests notes. Inspect startup logs without sharing sensitive output. The web container waits for a healthy API.
4. Use a host TLS reverse proxy. Point DNS at the host. An example Caddyfile follows. Replace the domain and verify certificate issuance. See the [Caddy reverse proxy guide](https://caddyserver.com/docs/quick-starts/reverse-proxy) and [Compose dependency ordering](https://docs.docker.com/compose/how-tos/startup-order/).

```caddyfile
design.example.org {
    request_body {
        max_size 120KB
    }
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1
    }
}
```

5. Verify /api/v1/health over HTTPS, confirm the secure cookie and test separate private browser sessions, SSE progress, simulated outages, read-only links and versioning. Run the fixture command from the README. Test backups and restoration before accepting user data.
6. Use a least-privilege runtime database role, preinstall vector with a migration role, separate migration credentials and restrict access to the Docker network. The local Compose bootstrap role has more permissions than a hosted API should have. Back up PostgreSQL regularly. Preserve Redis counters across releases. Roll back using the previous image and a compatible database backup.

## Vercel and Render

- Create managed PostgreSQL with pgvector support and managed Redis. Restrict access to the backend network and enable TLS. Configure the corresponding URLs. Confirm that the migration role can create tables and that vector is already enabled.
- Use the backend directory and Dockerfile as a Render Docker service. Set the service port to 8000 or override the container command with the assigned port after running migrations and ingestion. Use /api/v1/health as the health check. See [Render Docker services](https://render.com/docs/docker).
- Set the Vercel project root to frontend, use the Next.js preset and point API_ORIGIN at the HTTPS backend before building. Verify proxy streaming, timeouts, cookie forwarding and OAuth callback redirects. Consult [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs).
- A public backend URL needs an authenticated gateway or network restrictions so direct callers cannot bypass the web ingress. Do not publish until those controls are verified.

## Checks before public exposure

- Confirm CI on Linux, container health, pgvector queries, Redis atomic counters, the chosen OIDC flow and any external integrations. Load-test bounded workers. The current API uses thread execution and process-local semaphores. Move expensive jobs to killable, memory-capped workers before opening access broadly.
- The limiter sees the immediate peer. Add per-origin IP protection at a trusted edge. Never trust arbitrary forwarded headers. Configure request limits and timeouts at ingress and verify denial behavior. Review the inline script CSP exception required by the current Next setup.
- Enforce provider-side quotas. Review which architecture metadata and questions leave the service. Disable external integrations for confidential data. The basic instruction-pattern filter cannot detect every secret. Suppress access logs that could record share URLs or callback codes.
- Implement explicit logout, data deletion and share revocation, and a session and record retention job. Shared copies are bearer links without expiry. Set a storage quota. Evaluation runs are CLI-only and only fixture results are public. Do not copy private review payloads into evaluation records.
- Test expired cookies, interrupted reviews, repeated requests and recovery after Redis restarts. A fixed-window duplicate key rejects repeats within the current hour. It does not replay prior responses. Automatic workflows must account for failed requests.

This repository has no public deployment. The Docker and hosted procedures require environment-specific verification.
