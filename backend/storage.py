import secrets, time
from connections import database_url
from datetime import datetime, timezone
from sqlalchemy import (
    create_engine,
    String,
    JSON,
    ForeignKey,
    DateTime,
    Integer,
    UniqueConstraint,
    select,
)
from sqlalchemy.orm import DeclarativeBase, mapped_column, Session
from fastapi import HTTPException


def key():
    return secrets.token_urlsafe(24)


def now():
    return datetime.now(timezone.utc)


engine = create_engine(database_url, pool_pre_ping=True)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id = mapped_column(String, primary_key=True, default=key)
    subject = mapped_column(String, unique=True)
    created = mapped_column(DateTime(timezone=True), default=now)


class Login(Base):
    __tablename__ = "sessions"
    id = mapped_column(String, primary_key=True)
    owner = mapped_column(ForeignKey("users.id"), index=True)
    expires = mapped_column(Integer)


class Record(Base):
    __tablename__ = "records"
    id = mapped_column(String, primary_key=True, default=key)
    owner = mapped_column(ForeignKey("users.id"), index=True)
    kind = mapped_column(String, index=True)
    parent = mapped_column(ForeignKey("records.id"), index=True, nullable=True)
    version = mapped_column(Integer, nullable=True)
    data = mapped_column(JSON, nullable=False)
    created = mapped_column(DateTime(timezone=True), default=now, index=True)
    __table_args__ = (UniqueConstraint("parent", "kind", "version"),)


def save(owner, kind, data, parent=None, version=None):
    with Session(engine, expire_on_commit=False) as db:
        rec = Record(owner=owner, kind=kind, data=data, parent=parent, version=version)
        db.add(rec)
        db.commit()
        return rec.id


def get(owner, id, kind):
    with Session(engine) as db:
        r = db.get(Record, id)
        if not r or r.kind != kind or r.owner != owner and kind != "share":
            raise HTTPException(404, "Record not found")
        return r.data


def history(owner, offset=0):
    with Session(engine) as db:
        rows = db.scalars(
            select(Record)
            .where(
                Record.owner == owner,
                Record.kind.in_(
                    ["version", "simulate", "review", "interview", "validate"]
                ),
            )
            .order_by(Record.created.desc())
            .offset(offset)
            .limit(25)
        )
        return [
            dict(
                id=r.id,
                kind=r.kind,
                parent=r.parent,
                version=r.version,
                date=r.created,
                data=r.data,
            )
            for r in rows
        ]


def identify(token):
    with Session(engine) as db:
        login = db.get(Login, token) if token else None
        if login and login.expires > time.time():
            return login.owner, login.id, bool(db.get(User, login.owner).subject)
        u = User()
        db.add(u)
        db.flush()
        login = Login(id=key(), owner=u.id, expires=int(time.time()) + 2592000)
        db.add(login)
        db.commit()
        return u.id, login.id, False
