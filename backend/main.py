import asyncio, os, time, json, logging, re
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException, APIRouter
from fastapi.responses import JSONResponse, StreamingResponse, RedirectResponse
from fastapi.exceptions import RequestValidationError
from starlette.middleware.sessions import SessionMiddleware
from authlib.integrations.starlette_client import OAuth
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from domain import Graph, templates, catalog, registry, Schema
from review import Request as Analysis, Approval, apply, review, guard
from rules import validate
from engine import simulate
from storage import Base, engine, identify, save, get, history, Record, User, Login, key
from limits import allow, reserve, redis
from interview import scenarios, Answer, assess
from pydantic import Field
from starlette.concurrency import run_in_threadpool

prod = os.getenv("SECURE_COOKIE") == "1"
if prod and (
    not redis or not os.getenv("SESSION_SECRET") or engine.dialect.name != "postgresql"
):
    raise RuntimeError("Production requires Redis, PostgreSQL and SESSION_SECRET")
oauth = OAuth()
enabled = all(os.getenv(k) for k in ("OIDC_ID", "OIDC_SECRET", "OIDC_DISCOVERY", "OIDC_CALLBACK"))
google = os.getenv("OIDC_DISCOVERY") == "https://accounts.google.com/.well-known/openid-configuration"
if enabled:
    oauth.register(
        "identity",
        client_id=os.environ["OIDC_ID"],
        client_secret=os.environ["OIDC_SECRET"],
        server_metadata_url=os.environ["OIDC_DISCOVERY"],
        client_kwargs={"scope": "openid profile"},
    )


@asynccontextmanager
async def lifespan(app):
    if engine.dialect.name == "sqlite":
        Base.metadata.create_all(engine)
    yield


app = FastAPI(title="DesignCritic", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware, secret_key=os.getenv("SESSION_SECRET") or key(), https_only=prod
)
router = APIRouter(prefix="/api/v1")
busy = set()
slots = asyncio.Semaphore(3)


@app.exception_handler(RequestValidationError)
async def invalid(req, e):
    return JSONResponse(
        {
            "detail": " · ".join(map(str, e.errors()[0]["loc"]))
            + " "
            + e.errors()[0]["msg"]
        },
        422,
    )


@app.exception_handler(ValueError)
async def bad(req, e):
    return JSONResponse({"detail": str(e).splitlines()[0][:150]}, 422)


@app.middleware("http")
async def security(req, call):
    if req.url.path == "/api/v1/health":
        return await call(req)
    if req.method not in ["GET", "HEAD"]:
        if (
            req.headers.get("x-design") != "1"
            or req.headers.get("sec-fetch-site") == "cross-site"
        ):
            return JSONResponse({"detail": "Same-origin requests only"}, 403)
        if (
            not req.headers.get("content-length", "").isdigit()
            or int(req.headers["content-length"]) > 120000
        ):
            return JSONResponse({"detail": "Body limit exceeded"}, 413)
    ip = req.client.host if req.client else "local"
    if not allow("ip:" + ip, 300, 60):
        return JSONResponse({"detail": "Slow down"}, 429)
    owner, token, auth = identify(req.cookies.get("dc"))
    req.state.owner = owner
    req.state.auth = auth
    if not allow(owner, 100, 60):
        return JSONResponse({"detail": "Session rate limit"}, 429)
    rid = req.headers.get("x-request-id", "")
    if not re.fullmatch("[a-f0-9-]{36}", rid):
        rid = key()
    req.state.rid = rid
    if req.method == "POST" and req.headers.get("idempotency-key"):
        k = req.headers["idempotency-key"]
        if not re.fullmatch("[a-zA-Z0-9_-]{8,64}", k):
            return JSONResponse({"detail": "Invalid idempotency key"}, 422)
        if not allow("once:" + owner + ":" + k, 1, 3600):
            return JSONResponse({"detail": "Duplicate request in this hour"}, 409)
    start = time.monotonic()
    response = await call(req)
    if token != req.cookies.get("dc") and not req.url.path.endswith("/callback"):
        response.set_cookie(
            "dc", token, httponly=True, samesite="lax", secure=prod, max_age=2592000
        )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Request-ID"] = rid
    logging.getLogger("uvicorn.error").info(
        json.dumps(
            dict(
                request=rid,
                status=response.status_code,
                ms=round((time.monotonic() - start) * 1000),
            )
        )
    )
    return response


@router.get("/login")
async def login(req: Request):
    if not enabled:
        raise HTTPException(404)
    return await oauth.identity.authorize_redirect(req, os.environ["OIDC_CALLBACK"])


@router.get("/callback")
async def callback(req: Request):
    if not enabled:
        raise HTTPException(404)
    token = await oauth.identity.authorize_access_token(req)
    subject = token["userinfo"]["sub"]
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.subject == subject))
        if not user:
            user = User(subject=subject)
            db.add(user)
            db.flush()
        sid = key()
        db.add(Login(id=sid, owner=user.id, expires=int(time.time()) + 2592000))
        db.commit()
    res = RedirectResponse("/#Dashboard")
    res.set_cookie("dc", sid, httponly=True, samesite="lax", secure=prod)
    return res


@router.get("/health")
def health():
    with engine.connect() as db:
        db.exec_driver_sql("select 1")
    if redis:
        redis.ping()
    return {"status": "ok"}


@router.post("/logout")
def logout(req: Request):
    if not req.state.auth:
        raise HTTPException(401)
    with Session(engine) as db:
        login = db.get(Login, req.cookies["dc"])
        if login:
            db.delete(login)
            db.commit()
    req.session.clear()
    response = JSONResponse({"ok": True})
    response.delete_cookie("dc", secure=prod, httponly=True)
    return response


@router.get("/components")
def components(req: Request):
    return dict(
        groups=registry, catalog=catalog, templates=templates, oauth=enabled,
        google=enabled and google, authenticated=req.state.auth,
        liveAI=bool(redis and os.getenv("LLM_KEY") and os.getenv("MODEL") and
                    all(float(os.getenv(k) or 0) > 0 for k in
                        ("DAILY_USD", "DAILY_TOKENS", "MAX_USD_PER_MILLION"))),
    )


@router.get("/templates")
def gallery():
    return templates


@router.post("/import")
def load(graph: Graph):
    return graph


@router.post("/architectures")
def create(req: Request, graph: Graph):
    owner = req.state.owner
    return version(save(owner, "design", {}), req, graph)


@router.patch("/architectures/{id}")
def version(id: str, req: Request, graph: Graph):
    owner = req.state.owner
    with Session(engine) as db:
        row = db.scalar(
            select(Record)
            .where(Record.id == id, Record.owner == owner, Record.kind == "design")
            .with_for_update()
        )
        if not row:
            raise HTTPException(404)
        v = (
            db.scalar(
                select(func.count()).select_from(Record).where(Record.parent == id)
            )
            + 1
        )
        db.add(
            Record(
                kind="version",
                parent=id,
                owner=owner,
                version=v,
                data={"graph": graph.model_dump()},
            )
        )
        db.commit()
    return dict(id=id, version=v)


@router.get("/architectures")
def records(req: Request, offset: int = 0):
    return history(req.state.owner, max(0, offset))


@router.post("/share")
def share(graph: Graph, req: Request):
    return {"token": save(req.state.owner, "share", graph.model_dump())}


@router.get("/share/{token}")
def shared(token: str):
    return get(None, token, "share")


@router.post("/apply")
def approve(a: Approval):
    return apply(a.graph, a.patch)


@router.get("/interviews")
def interviews():
    return scenarios


@router.post("/interviews/message")
async def followup(a: Answer, req: Request):
    owner = req.state.owner
    if owner in busy or not allow("review:" + owner, 5, 60):
        raise HTTPException(429, "Review limit reached")
    topic = scenarios[a.scenario]
    analysis = Analysis(
        graph=a.graph,
        question=f"Review {topic['focus']} and scaling. Candidate response: {a.response[:500]}",
    )
    guard(analysis)
    busy.add(owner)
    try:
        async with slots:
            report = await asyncio.wait_for(
                review(
                    owner,
                    analysis,
                    lambda stage: asyncio.sleep(0),
                    lambda: reserve(owner, req.state.auth),
                    req.state.rid,
                ),
                50,
            )
        target = report["choice"].get("target") or report["metrics"]["bottleneck"]
        component = a.graph.index[target]
        question = f"How would you continue to {topic['task'].lower()} if {component.label} ({target}) went offline? Explain the effect on {topic['focus']}."
        response = dict(mode=report["mode"], question=question)
        save(owner, "response", dict(**a.model_dump(), **response))
        return response
    finally:
        busy.discard(owner)


@router.post("/interviews/finish")
def finish(a: Answer, req: Request):
    report = assess(a)
    save(req.state.owner, "interview", dict(**a.model_dump(), report=report))
    return report


@router.post("/validate")
def check(a: Analysis, req: Request):
    report = dict(issues=validate(a.graph))
    save(req.state.owner, "validate", dict(graph=a.graph.model_dump(), report=report))
    return report


@router.post("/simulate")
async def run(a: Analysis, req: Request):
    async with slots:
        report = await run_in_threadpool(simulate, a.graph)
        report["id"] = save(
            req.state.owner, "simulate", dict(graph=a.graph.model_dump(), report=report)
        )
        return report


@router.post("/review")
async def critique(a: Analysis, req: Request):
    owner = req.state.owner
    guard(a)
    if owner in busy or not allow("review:" + owner, 5, 60):
        raise HTTPException(429, "Review limit reached")
    busy.add(owner)

    async def stream():
        queue = asyncio.Queue()

        async def process():
            try:
                async with slots:
                    r = await asyncio.wait_for(
                        review(
                            owner,
                            a,
                            queue.put,
                            lambda: reserve(owner, req.state.auth),
                            req.state.rid,
                        ),
                        50,
                    )
                    save(owner, "review", dict(graph=a.graph.model_dump(), report=r))
                    await queue.put({"result": r})
            except Exception:
                await queue.put(
                    {"error": "Review unavailable. Check routes and workload limits."}
                )

        task = asyncio.create_task(process())
        try:
            while True:
                item = await queue.get()
                yield (
                    "data:"
                    + json.dumps(item if isinstance(item, dict) else {"stage": item})
                    + "\n\n"
                )
                if isinstance(item, dict):
                    break
        finally:
            task.cancel()
            busy.discard(owner)

    return StreamingResponse(stream(), media_type="text/event-stream")


@router.get("/architectures/{id}")
def latest(id: str, req: Request):
    get(req.state.owner, id, "design")
    with Session(engine) as db:
        item = db.scalar(
            select(Record)
            .where(
                Record.parent == id,
                Record.kind == "version",
                Record.owner == req.state.owner,
            )
            .order_by(Record.version.desc())
        )
        if not item:
            raise HTTPException(404)
        return dict(version=item.version, **item.data)


@router.post("/architectures/{id}/review")
async def saved_review(id: str, req: Request):
    graph = latest(id, req)["graph"]
    return await critique(Analysis(graph=Graph.model_validate(graph)), req)


@router.get("/simulations/{id}")
def prior(id: str, req: Request):
    return get(req.state.owner, id, "simulate")


@router.get("/usage")
def usage(req: Request):
    with Session(engine) as db:
        return [
            r.data
            for r in db.scalars(
                select(Record)
                .where(Record.kind == "usage", Record.owner == req.state.owner)
                .order_by(Record.created.desc())
                .limit(50)
            )
        ]


@router.get("/evaluations")
def evaluations():
    with Session(engine) as db:
        return [
            dict(date=r.created, **r.data)
            for r in db.scalars(
                select(Record)
                .where(Record.kind == "evaluation")
                .order_by(Record.created.desc())
                .limit(10)
            )
        ]


class Feedback(Schema):
    text: str = Field(max_length=500)


@router.post("/feedback")
def feedback(req: Request, f: Feedback):
    return {"id": save(req.state.owner, "feedback", f.model_dump())}


app.include_router(router)
