import os
from pathlib import Path

from dotenv import dotenv_values

_local = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
database_url = os.getenv("DATABASE_URL", _local.get("DATABASE_URL")) or "sqlite:///critic.db"
if database_url.startswith("postgresql://"):
    database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)
redis_url = os.getenv("REDIS_URL", _local.get("REDIS_URL"))
