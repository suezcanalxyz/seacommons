# SPDX-License-Identifier: AGPL-3.0-or-later
"""Copy-only AIS archive exchange; no production writes, retention or Live routing.

A bounded explicit ID window is a research transfer, not proof of complete
history. PostgreSQL sequence allocation and commit order can differ.
"""
from __future__ import annotations

import gzip
import hashlib
import io
import json
import os
import re
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MAX_ROWS = 2000
MAX_PLAIN_BYTES = 8 * 1024 * 1024
PREFIX = "shadow/ais-tracks/v1"
FIELDS = (
    "id", "mmsi", "ts", "received_at", "lat", "lon", "sog",
    "cog", "heading", "nav_status", "source",
)
_KEY = re.compile(r"shadow/ais-tracks/v1/([0-9]+)-([0-9]+)-([a-f0-9]{64})\.json\.gz")


def _utc(value: Any) -> str:
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if not isinstance(value, datetime):
        raise ValueError("Invalid timestamp")
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def _normalize(rows: list[dict]) -> list[dict]:
    if not 1 <= len(rows) <= MAX_ROWS:
        raise ValueError("Invalid batch size")
    result = []
    previous = 0
    for row in rows:
        if set(row) != set(FIELDS):
            raise ValueError("Unexpected or missing fields")
        row = dict(row)
        ident = row["id"]
        if type(ident) is not int or ident <= previous:
            raise ValueError("IDs must be strictly increasing")
        previous = ident
        for field in ("ts", "received_at"):
            row[field] = _utc(row[field])
        if not isinstance(row["mmsi"], str) or not isinstance(row["source"], str):
            raise ValueError("Missing source or vessel identity")
        if not (-90 <= row["lat"] <= 90 and -180 <= row["lon"] <= 180):
            raise ValueError("Invalid coordinates")
        result.append(row)
    return result


def pack(rows: list[dict]) -> tuple[str, bytes]:
    rows = _normalize(rows)
    plain = json.dumps({"schema": "vessel_tracks_v1", "rows": rows},
                       sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    if len(plain) > MAX_PLAIN_BYTES:
        raise ValueError("Payload too large")
    blob = gzip.compress(plain, mtime=0)
    digest = hashlib.sha256(blob).hexdigest()
    return f"{PREFIX}/{rows[0]['id']}-{rows[-1]['id']}-{digest}.json.gz", blob


def verify(key: str, blob: bytes) -> dict:
    match = _KEY.fullmatch(key)
    if not match or len(blob) > MAX_PLAIN_BYTES:
        raise ValueError("Invalid archive key or size")
    first, last, expected = match.groups()
    if hashlib.sha256(blob).hexdigest() != expected:
        raise ValueError("SHA256 mismatch")
    with gzip.GzipFile(fileobj=io.BytesIO(blob)) as stream:
        plain = stream.read(MAX_PLAIN_BYTES + 1)
    if len(plain) > MAX_PLAIN_BYTES:
        raise ValueError("Decompressed payload too large")
    payload = json.loads(plain)
    if set(payload) != {"schema", "rows"} or payload["schema"] != "vessel_tracks_v1":
        raise ValueError("Unsupported archive schema")
    rows = _normalize(payload["rows"])
    if (rows[0]["id"], rows[-1]["id"]) != (int(first), int(last)):
        raise ValueError("ID range mismatch")
    return {"schema": payload["schema"], "key": key, "sha256": expected,
            "row_count": len(rows), "first_id": int(first), "last_id": int(last),
            "compressed_bytes": len(blob), "mode": "shadow_copy",
            "source_deleted": False}


def export_copy(rows: list[dict], store: Any) -> dict:
    """A receipt exists only after the remote bytes have been fetched and verified."""
    key, blob = pack(rows)
    store.put(key, blob, "application/gzip")
    return verify(key, store.get(key))


def import_cache(key: str, store: Any, root: Path, *, reserve_bytes: int = 2 * 1024**3) -> dict:
    """Restore only to an authorized private research directory, never to Live SQL."""
    if not _KEY.fullmatch(key):
        raise ValueError("Invalid shadow archive key")
    if reserve_bytes < 0:
        raise ValueError("Invalid reserve")
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    root = root.resolve()
    if shutil.disk_usage(root).free < reserve_bytes + MAX_PLAIN_BYTES:
        raise RuntimeError("Insufficient research-cache disk reserve")
    blob = store.get(key)
    receipt = verify(key, blob)
    target = root / key.rsplit("/", 1)[-1]
    if target.exists():
        if target.is_symlink() or target.stat().st_size != len(blob):
            raise ValueError("Conflicting local cache")
        verify(key, target.read_bytes())
        return receipt
    fd, name = tempfile.mkstemp(prefix=".incoming-", dir=root)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(blob)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, target)
    finally:
        if os.path.exists(name):
            os.unlink(name)
    return receipt


def read_window(engine: Any, first: int, last: int) -> list[dict]:
    """Bounded PostgreSQL read; no row locks or schema bootstrap.

    Use a dedicated SELECT-only account. A fresh overlapping range must be
    reconciled before treating a transfer as complete; never prune from this.
    """
    from sqlalchemy import text
    if type(first) is not int or type(last) is not int or first < 1 or last < first or last-first >= MAX_ROWS:
        raise ValueError("Use an explicit ID window of at most 2000 IDs")
    if engine.dialect.name != "postgresql":
        raise ValueError("Production exporter requires PostgreSQL")
    with engine.connect() as conn:
        with conn.begin():
            conn.execute(text("SET TRANSACTION READ ONLY"))
            conn.execute(text("SET LOCAL statement_timeout = '3000ms'"))
            conn.execute(text("SET LOCAL lock_timeout = '500ms'"))
            rows = conn.execute(text(
                "SELECT id,mmsi,ts,received_at,lat,lon,sog,cog,heading,nav_status,source "
                "FROM vessel_tracks WHERE id BETWEEN :first AND :last "
                "ORDER BY id LIMIT 2000"
            ), {"first": first, "last": last}).mappings().all()
    return [dict(row) for row in rows]
