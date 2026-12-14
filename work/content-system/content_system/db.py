"""The shared state store: PostgreSQL in Docker on 127.0.0.1 (see docker-compose.yml)."""

import datetime as dt
import hashlib
import json
from pathlib import Path

import psycopg

from . import config

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS_DIR = ROOT / "migrations"


def utcnow() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def jdump(obj) -> str:
    """Canonical JSON: the same data always gives the same text, so digests are stable."""
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sha256_file(path):
    """Hash the actual file. None if it is missing."""
    p = Path(path)
    if not p.is_file():
        return None
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


class Row(tuple):
    """A result row readable by column name or by position, and convertible with dict(row)."""

    def __new__(cls, values, index):
        row = super().__new__(cls, values)
        row._index = index
        return row

    def __getitem__(self, key):
        if isinstance(key, str):
            return tuple.__getitem__(self, self._index[key])
        return tuple.__getitem__(self, key)

    def keys(self):
        return list(self._index)


def _row_factory(cursor):
    if cursor.description is None:
        return tuple
    index = {col.name: i for i, col in enumerate(cursor.description)}
    return lambda values: Row(values, index)


def connect(database=None) -> psycopg.Connection:
    """Autocommit connection: single statements commit at once; tx() groups several."""
    return psycopg.connect(**config.connect_kwargs(database), autocommit=True, row_factory=_row_factory)


def tx(conn):
    """One atomic write: `with tx(conn): ...` commits on success and rolls back on error.
    Nested use becomes a savepoint."""
    return conn.transaction()


def migrate(conn) -> list:
    conn.execute("CREATE TABLE IF NOT EXISTS schema_version "
                 "(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)")
    done = {row[0] for row in conn.execute("SELECT version FROM schema_version")}
    applied = []
    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        version = int(path.name.split("_", 1)[0])
        if version in done:
            continue
        with conn.transaction():
            conn.execute(path.read_text(encoding="utf-8"))
            conn.execute("INSERT INTO schema_version VALUES (%s, %s, %s)", (version, path.name, utcnow()))
        applied.append(path.name)
    return applied


def _check_name(name: str) -> str:
    if not name.replace("_", "").isalnum() or not name[0].isalpha():
        raise ValueError(f"unsafe database name {name!r}")
    return name


def create_database(name: str) -> None:
    """Create a database if it does not exist (connects to the server's 'postgres' database)."""
    admin = connect("postgres")
    try:
        if admin.execute("SELECT 1 FROM pg_database WHERE datname=%s", (name,)).fetchone() is None:
            admin.execute(f'CREATE DATABASE "{_check_name(name)}"')
    finally:
        admin.close()


def drop_database(name: str) -> None:
    admin = connect("postgres")
    try:
        admin.execute(f'DROP DATABASE IF EXISTS "{_check_name(name)}" WITH (FORCE)')
    finally:
        admin.close()


def reset_schema(conn) -> None:
    """Drop every table of this database's public schema. Only the demo's own database is used."""
    with conn.transaction():
        conn.execute("DROP SCHEMA public CASCADE")
        conn.execute("CREATE SCHEMA public")


def log_event(conn, actor: str, kind: str, detail) -> None:
    from .vault import redact

    conn.execute(
        "INSERT INTO events (at, actor, kind, detail) VALUES (%s, %s, %s, %s)",
        (utcnow(), actor, kind, redact(jdump(detail))),
    )


def dump_text(conn) -> str:
    """Every row of every table as text, for tests that check nothing secret was stored."""
    tables = [r[0] for r in conn.execute(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")]
    return "\n".join(r[0] for t in tables for r in conn.execute(f'SELECT t::text FROM "{t}" t'))


def snapshot(conn, dest_path) -> None:
    """pg_dump (custom format) of this connection's database, run inside the container."""
    Path(dest_path).write_bytes(config.docker_exec(
        ["pg_dump", "-U", config.settings()["POSTGRES_USER"], "-d", conn.info.dbname, "-Fc"]))


def restore(snapshot_path, database) -> None:
    """pg_restore a snapshot over a database. Close every other connection to it first.

    Call worker.after_restore() next: the snapshot cannot know what happened after it was taken.
    """
    config.docker_exec(
        ["pg_restore", "-U", config.settings()["POSTGRES_USER"], "-d", database,
         "--clean", "--if-exists", "--single-transaction", "--no-owner"],
        stdin_bytes=Path(snapshot_path).read_bytes())
