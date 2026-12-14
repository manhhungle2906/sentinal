from __future__ import annotations

import socket
from collections.abc import Generator
from urllib.parse import urlsplit

from sqlalchemy import create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session, sessionmaker

from sentinel.common.config import get_settings

_settings = get_settings()


def _resolve_ipv4(host: str, port: int) -> str | None:
    try:
        infos = socket.getaddrinfo(host, port, 0, socket.SOCK_STREAM)
    except OSError:
        return None
    for family, _type, _proto, _canon, sockaddr in infos:
        if family == socket.AF_INET:
            return str(sockaddr[0])
    return None


def ipv4_connect_args(database_url: str) -> dict[str, str]:
    try:
        url: URL = make_url(database_url)
    except Exception:
        return {}

    host = url.host
    if not host:
        return {}

    if "hostaddr" in (url.query or {}):
        return {}

    try:
        port = url.port or 5432
    except ValueError:
        port = 5432

    address = _resolve_ipv4(host, port)
    if address is None:
        return {}
    return {"hostaddr": address}


def build_engine(database_url: str, **kwargs: object):
    connect_args = ipv4_connect_args(database_url)
    if connect_args:
        supplied = kwargs.pop("connect_args", None) or {}
        connect_args.update(supplied)  # type: ignore[arg-type]
        kwargs["connect_args"] = connect_args
    return create_engine(database_url, **kwargs)


engine = build_engine(
    _settings.database_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def describe_database_target() -> str:
    try:
        parts = urlsplit(_settings.database_url.replace("postgresql+psycopg", "postgresql"))
    except ValueError:
        return "unknown"
    return f"{parts.hostname}:{parts.port or 5432}"
