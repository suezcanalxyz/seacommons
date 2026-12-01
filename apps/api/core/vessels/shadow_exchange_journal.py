# SPDX-License-Identifier: AGPL-3.0-or-later
"""Private research-node import journal; never an operational evidence store."""
from __future__ import annotations

import json
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any

from core.vessels.shadow_archive_exchange import _KEY, import_cache


class ImportJournal:
    """Single-node durable transport queue. No Live credentials or remote commands.

    Enqueue only manifest keys approved for this node by its operator.
    The database belongs on a private persistent local disk.
    """

    def __init__(self, path: Path):
        if not path.is_absolute():
            raise ValueError("Journal requires an absolute path")
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, timeout=5)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("""CREATE TABLE IF NOT EXISTS imports (
            object_key TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT 'queued',
            attempts INTEGER NOT NULL DEFAULT 0, available_at REAL NOT NULL DEFAULT 0,
            lease_until REAL, lease_id TEXT, receipt TEXT
        )""")
        self.db.commit()

    def close(self):
        self.db.close()

    def enqueue(self, key: str):
        if not _KEY.fullmatch(key):
            raise ValueError("Only validated shadow archive keys are supported")
        with self.db:
            self.db.execute("INSERT OR IGNORE INTO imports(object_key) VALUES (?)", (key,))

    def claim(self, *, now: float | None = None, lease_seconds: int = 300):
        now = time.time() if now is None else now
        if not 1 <= lease_seconds <= 3600:
            raise ValueError("Invalid lease")
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("""UPDATE imports SET state='dead', lease_id=NULL, lease_until=NULL
                WHERE state='running' AND lease_until<=? AND attempts>=5""", (now,))
            row = self.db.execute("""SELECT object_key, attempts FROM imports
                WHERE attempts<5 AND available_at<=? AND
                (state IN ('queued','retry') OR (state='running' AND lease_until<=?))
                ORDER BY available_at, object_key LIMIT 1""", (now, now)).fetchone()
            if row is None:
                self.db.commit()
                return None
            key, attempts = row
            lease = uuid.uuid4().hex
            self.db.execute("""UPDATE imports SET state='running', attempts=?, lease_id=?,
                lease_until=? WHERE object_key=?""", (attempts+1, lease, now+lease_seconds, key))
            self.db.commit()
            return key, lease
        except Exception:
            self.db.rollback()
            raise

    def complete(self, key: str, lease: str, receipt: dict) -> bool:
        if receipt.get("key") != key or receipt.get("source_deleted") is not False:
            raise ValueError("Receipt does not match import")
        with self.db:
            cur = self.db.execute("""UPDATE imports SET state='completed',receipt=?,
                lease_until=NULL,lease_id=NULL WHERE object_key=? AND lease_id=? AND state='running'""",
                (json.dumps(receipt, sort_keys=True), key, lease))
            return cur.rowcount == 1

    def fail(self, key: str, lease: str, *, now: float | None = None) -> bool:
        now = time.time() if now is None else now
        with self.db:
            row = self.db.execute("""SELECT attempts FROM imports WHERE object_key=?
                AND lease_id=? AND state='running'""", (key, lease)).fetchone()
            if row is None:
                return False
            attempts = row[0]
            cur = self.db.execute("""UPDATE imports SET state=?,available_at=?,
                lease_until=NULL,lease_id=NULL WHERE object_key=? AND lease_id=? AND state='running'""",
                ("dead" if attempts>=5 else "retry", now+min(300, 5*2**attempts), key, lease))
            return cur.rowcount == 1

    def run_one(self, store: Any, cache: Path) -> bool:
        claimed = self.claim()
        if claimed is None:
            return False
        key, lease = claimed
        try:
            receipt = import_cache(key, store, cache)
        except Exception:
            self.fail(key, lease)
            raise
        return self.complete(key, lease, receipt)

    def counts(self) -> dict[str, int]:
        return dict(self.db.execute("SELECT state, COUNT(*) FROM imports GROUP BY state"))
