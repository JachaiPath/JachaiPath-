"""Database engine and session. SQLite by default, PostgreSQL via DATABASE_URL."""
from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


_is_sqlite = settings.database_url.startswith("sqlite")
engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False, "timeout": 30} if _is_sqlite else {},
    pool_pre_ping=True,
)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _):  # pragma: no cover - driver hook
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def install_append_only_guards(conn=None) -> None:
    """The audit log can only grow: UPDATE and DELETE are refused by the database.
    Called by migration 0001; idempotent."""
    if conn is None:
        with engine.begin() as c:
            install_append_only_guards(c)
        return
    if conn.dialect.name == "sqlite":
        conn.execute(text(
            "CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log "
            "BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;"))
        conn.execute(text(
            "CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log "
            "BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;"))
    else:
        conn.execute(text(
            "CREATE OR REPLACE FUNCTION audit_append_only() RETURNS trigger AS $$ "
            "BEGIN RAISE EXCEPTION 'audit_log is append-only'; END; $$ LANGUAGE plpgsql;"))
        conn.execute(text("DROP TRIGGER IF EXISTS audit_no_change ON audit_log"))
        conn.execute(text(
            "CREATE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON audit_log "
            "FOR EACH ROW EXECUTE FUNCTION audit_append_only()"))


API_DIR = Path(__file__).resolve().parents[1]
MIGRATION_LOCK = 724501  # PostgreSQL advisory lock id: one migrator at a time (api + worker start together)


def migrate() -> None:
    """Bring the schema to the latest migration. A database made by the old create_all()
    start-up (no alembic_version table) is stamped as the baseline first."""
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import inspect

    cfg = Config(str(API_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_DIR / "migrations"))
    with engine.begin() as conn:
        if conn.dialect.name == "postgresql":
            conn.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": MIGRATION_LOCK})
        tables = set(inspect(conn).get_table_names())
        cfg.attributes["connection"] = conn
        if "alembic_version" not in tables and "checks" in tables:
            command.stamp(cfg, "0001")
        command.upgrade(cfg, "head")
