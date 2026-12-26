# Free-tier portfolio deployment

This configuration runs the exported Next.js interface and FastAPI in a single Render Free web service. All API requests stay on the same HTTPS origin. MCP runs inside the API. Neon stores designs, sessions and reports. Upstash Redis holds rate-limit counters. No VPS, domain purchase, separate frontend service, Docker Desktop or paid AI key is required.

The target is a low-traffic demo within free quotas. It has no uptime guarantee. Check pricing and the final resource summary at signup. Keep the services on Free and decline paid add-ons, upgrades and overages. If a provider requires payment you do not want to authorize, stop before accepting. Do not enter database credentials into chat, GitHub or frontend settings.

## 1. Create the two data services

1. Create a **Free** project at [Neon](https://neon.com/pricing). Use a new, empty database. In its SQL editor run `CREATE EXTENSION IF NOT EXISTS vector;` as described in the [Neon pgvector guide](https://neon.com/docs/extensions/pgvector).
2. In **Connect**, copy the direct PostgreSQL connection string for the project owner. Keep the host, database, encoded password and TLS options intact. Replace the initial `postgresql://` with `postgresql+psycopg://` for SQLAlchemy. Save this as your private **DATABASE_URL** value.
3. Create a **Free** Redis database at [Upstash](https://upstash.com/pricing/redis). Copy its [TCP connection URL with TLS](https://upstash.com/docs/redis/howto/connectclient). It starts with `rediss://default:` and ends with the host and port. Use it for **REDIS_URL**. An HTTPS REST endpoint or REST token alone will not work.
4. Choose nearby regions where possible. Keep the databases private to the application credentials. The hosted database starts with empty user history. Your local SQLite data stays on your computer.

## 2. Put the source in a private GitHub repository

Create an empty private repository named DesignCritic in GitHub. Leave README and license initialization unchecked. In PowerShell, use the source folder that contains render.yaml. For a new repository with no remote, run these commands one at a time. Replace YOUR_USERNAME before pushing.

```powershell
cd D:\Desktop\Projects\MCP
git init
git add .gitignore .dockerignore render.yaml deployment backend frontend docs README.md
git status --short
git diff --cached --stat
git commit -m "Prepare DesignCritic portfolio deployment"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/DesignCritic.git
git push -u origin main
```

Inspect the staged files before committing. Do not include .env, database files or generated secrets. The deployment does not need GitHub Actions. The commands intentionally omit .github to avoid consuming CI minutes. If a remote is already configured, use your existing Git workflow.

## 3. Deploy one service

1. Open [Render](https://dashboard.render.com/) and choose **New → Blueprint**. Connect only the private repository you just created.
2. Select the branch containing **render.yaml** at its root. The [Blueprint configuration](https://render.com/docs/blueprint-spec) declares one Docker web service on **Free**. Leave the root directory blank. The build context is the repository root.
3. Enter **DATABASE_URL** and **REDIS_URL** when prompted. Render generates SESSION_SECRET. Secure cookies are enabled. The image refuses to initialize with paid model or embedding credentials.
4. Confirm the plan is Free and no paid resources are listed, then deploy. Render supplies the HTTPS address. Open the address shown in the dashboard. The exact hostname depends on availability.
5. On startup the service runs Alembic, indexes local engineering notes and loads the archived fixture results once if the evaluation history is empty. No live model call occurs. The original fixture timestamp is preserved.

## Optional Google sign-in

Guest mode works without credentials. For Google sign-in, configure a [Google OpenID Connect web client](https://developers.google.com/identity/openid-connect/openid-connect). Register the exact redirect URI below for the current Render hostname. Update both copies if the domain changes.

Set these four environment variables on the Render web service and redeploy. Store the secret only in the hosting provider's secret settings.

| Variable | Value |
| --- | --- |
| OIDC_ID | Google web client ID |
| OIDC_SECRET | Google web client secret |
| OIDC_DISCOVERY | https://accounts.google.com/.well-known/openid-configuration |
| OIDC_CALLBACK | https://designcritic.onrender.com/api/v1/callback |

Test with an allowed Google account. Sign in, save a design, sign out and verify that the guest dashboard cannot see the account's designs. Sign in again to check persistence. Export any guest work before signing in. Guest records remain separate.

## 4. Verify and maintain

- Open **/live** on the assigned domain. It should show **ok**. This health check avoids touching the external stores. **/api/v1/health** verifies both PostgreSQL and Redis.
- Try the flash sale, simulate, request a demo review and save a version. Open Dashboard after a restart to check persistence. Verify a share link in a private browser window. Do not share confidential designs.
- If a deploy fails, inspect the first error in Render logs. Check the PostgreSQL URL prefix, TLS settings, database role and Redis TCP URL. Do not post logs containing connection strings.
- Push updates to the connected branch for redeployment. To take the app offline, suspend the service in Render. Keep database resources intact if you need the saved records.

## Limits

Render [spins down idle Free web services](https://render.com/docs/free) after 15 minutes. The next page load can take about a minute. The Free instance has limited CPU and memory. Start with analytical simulations and short SimPy runs. Avoid uptime pings, which consume free hours. Monitor bandwidth, build minutes, storage, database compute and Redis commands. Free tiers can change, throttle requests or suspend service.

The reviewer, follow-ups and recommendations run in deterministic demo mode. External LLM calls, paid embeddings, live evaluation and tracing are disabled or unconfigured. A public web address does not make this a hardened production service. See [deployment precautions](deployment.md#checks-before-public-exposure) before sharing widely.
