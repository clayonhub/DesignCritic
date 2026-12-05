"""One ASGI entry point for the exported client and the existing API."""

import os
from pathlib import Path

from main import app as api
from starlette.exceptions import HTTPException
from starlette.responses import PlainTextResponse
from starlette.staticfiles import StaticFiles

files = StaticFiles(
    directory=os.getenv("STATIC_DIR") or Path(__file__).with_name("public"),
    html=True,
)
policy = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "frame-ancestors 'none'; object-src 'none'; base-uri 'none'"
)


async def app(scope, receive, send):
    # Forward the original path, cookies, lifespan events and SSE stream unchanged.
    if scope["type"] == "lifespan":
        return await api(scope, receive, send)
    if scope["type"] == "websocket":
        await send({"type": "websocket.close", "code": 1008})
        return
    path = scope["path"]
    if path.startswith("/api/v1/"):
        return await api(scope, receive, send)
    if path == "/live":
        # Render probes must not wake Neon, consume Redis commands or create guests.
        response = PlainTextResponse("ok")
    else:
        try:
            response = await files.get_response(files.get_path(scope), scope)
        except HTTPException as error:
            response = PlainTextResponse(error.detail, status_code=error.status_code)
    response.headers["Content-Security-Policy"] = policy
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Cache-Control"] = (
        "public, max-age=31536000, immutable"
        if path.startswith("/_next/static/")
        else "no-cache"
    )
    await response(scope, receive, send)
