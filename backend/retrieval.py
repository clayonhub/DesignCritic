import os, re
from pathlib import Path
from sqlalchemy import text
import httpx
from storage import engine

docs = [
    dict(
        id=f"note-{i}",
        title=t.splitlines()[0],
        body=t.strip().split("\n", 1)[1],
        source="notes.md",
    )
    for i, t in enumerate(
        Path(__file__).with_name("notes.md").read_text().split("# ")[1:]
    )
]


def embed(items):
    r = httpx.post(
        "https://api.openai.com/v1/embeddings",
        headers={"Authorization": "Bearer " + os.environ["EMBED_KEY"]},
        json={"model": "text-embedding-3-small", "input": items},
        timeout=10,
    )
    r.raise_for_status()
    return [str(x["embedding"]) for x in r.json()["data"]]


def ingest():
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as db:
        available = db.scalar(
            text(
                "SELECT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name='vector')"
            )
        )
        if not available:
            if os.getenv("EMBED_KEY"):
                raise RuntimeError("Enable pgvector before configuring embeddings")
            db.execute(
                text(
                    "CREATE TABLE IF NOT EXISTS knowledge(id text primary key, body text)"
                )
            )
            for d in docs:
                db.execute(
                    text(
                        "INSERT INTO knowledge(id,body) VALUES (:id,:body) ON CONFLICT(id) DO UPDATE SET body=excluded.body"
                    ),
                    dict(id=d["id"], body=d["title"] + " " + d["body"]),
                )
            return
        db.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        db.execute(
            text(
                "CREATE TABLE IF NOT EXISTS knowledge(id text primary key, body text, embedding vector(1536))"
            )
        )
        db.execute(
            text(
                "ALTER TABLE knowledge ADD COLUMN IF NOT EXISTS embedding vector(1536)"
            )
        )
        vectors = (
            embed([d["body"] for d in docs])
            if os.getenv("EMBED_KEY")
            else [None] * len(docs)
        )
        for d, v in zip(docs, vectors):
            db.execute(
                text(
                    "INSERT INTO knowledge VALUES (:id,:body,cast(:v as vector)) ON CONFLICT(id) DO UPDATE SET body=excluded.body,embedding=excluded.embedding"
                ),
                dict(id=d["id"], body=d["title"] + " " + d["body"], v=v),
            )


def search(query: str):
    if engine.dialect.name == "postgresql":
        words = " | ".join(re.findall("[a-z0-9]+", query.lower())[:32])
        if not words:
            return []
        with engine.connect() as db:
            ranks = [
                list(
                    db.scalars(
                        text(
                            "SELECT id FROM knowledge WHERE to_tsvector('english',body) @@ to_tsquery('english',:q) ORDER BY ts_rank(to_tsvector('english',body),to_tsquery('english',:q)) DESC LIMIT 12"
                        ),
                        {"q": words},
                    )
                )
            ]
            if os.getenv("EMBED_KEY"):
                ranks.append(
                    list(
                        db.scalars(
                            text(
                                "SELECT id FROM knowledge WHERE embedding IS NOT NULL ORDER BY embedding <=> cast(:v as vector) LIMIT 12"
                            ),
                            {"v": embed([query])[0]},
                        )
                    )
                )

        def score(d):
            return sum(1 / (61 + a.index(d["id"])) for a in ranks if d["id"] in a)
    else:

        def tokens(s):
            return set(re.findall(r"[a-z]{3,}", s.lower()))

        def score(d):
            return 3 * len(tokens(query) & tokens(d["title"])) + len(
                tokens(query) & tokens(d["body"])
            )

    def rank(d):
        exact = query.strip().casefold() == d["title"].casefold()
        return (exact if os.getenv("RERANK", "1") == "1" else False, score(d))

    return [d for d in sorted(docs, key=rank, reverse=True) if score(d)][:3]


if __name__ == "__main__":
    ingest()
