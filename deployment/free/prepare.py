"""Initialize a free demo after migrations, without contacting paid providers."""

import json
import os
from datetime import UTC, datetime
from pathlib import Path

from retrieval import ingest
from sqlalchemy import select
from sqlalchemy.orm import Session
from storage import Record, User, engine


def prepare():
    if any(os.getenv(k) for k in ("EMBED_KEY", "LLM_KEY", "OPENAI_API_KEY")):
        raise RuntimeError("Remove paid provider credentials from the free deployment.")
    ingest()
    with Session(engine) as db, db.begin():
        if db.scalar(select(Record.id).where(Record.kind == "evaluation").limit(1)):
            return
        # Retain the measured fixture run and its real timestamp across restarts.
        source = Path(__file__).with_name("fixture-results.json")
        report = json.loads(source.read_text(encoding="utf-8"))
        created = datetime.fromisoformat(report["date"])
        if created.tzinfo is None:
            created = created.replace(tzinfo=UTC)
        owner = User()
        db.add(owner)
        db.flush()
        db.add(
            Record(
                owner=owner.id,
                kind="evaluation",
                created=created,
                data={"results": report["results"]},
            )
        )


if __name__ == "__main__":
    prepare()
