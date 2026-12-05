FROM node:22-bookworm-slim AS ui
WORKDIR /ui
ENV NEXT_TELEMETRY_DISABLED=1
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/app ./app
COPY frontend/public ./public
COPY frontend/tsconfig.json frontend/postcss.config.mjs deployment/free/next.config.mjs ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home critic
COPY backend/*.py backend/alembic.ini backend/notes.md ./
COPY backend/migrations ./migrations
COPY deployment/free/site_app.py deployment/free/prepare.py docs/fixture-results.json ./
COPY --from=ui /ui/out ./public
USER critic
EXPOSE 10000
CMD ["sh","-c","alembic upgrade head && python prepare.py && exec uvicorn site_app:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --no-access-log"]
