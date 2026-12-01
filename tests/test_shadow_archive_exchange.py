# SPDX-License-Identifier: AGPL-3.0-or-later
"""Synthetic tests: no live DB, credentials, or network."""
import hashlib
import tempfile
import unittest
from pathlib import Path

from core.vessels.shadow_archive_exchange import (
    export_copy, import_cache, pack, verify, MAX_ROWS,
)


def row(i=1):
    return dict(id=i, mmsi="TEST", ts="2026-01-01T00:00:00+00:00",
                received_at="2026-01-01T00:01:00+00:00",
                lat=0.0, lon=0.0, sog=0.0, cog=None, heading=None,
                nav_status=None, source="synthetic")


class MemoryStore:
    def __init__(self):
        self.objects = {}

    def put(self, key, blob, content_type):
        self.objects[key] = blob

    def get(self, key):
        return self.objects[key]


class ExchangeTests(unittest.TestCase):
    def test_roundtrip_and_retry(self):
        store = MemoryStore()
        a = export_copy([row(), row(3)], store)
        b = export_copy([row(), row(3)], store)
        self.assertEqual(a, b)
        self.assertEqual(len(store.objects), 1)
        self.assertEqual(a["row_count"], 2)
        self.assertFalse(a["source_deleted"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertEqual(import_cache(a["key"], store, root, reserve_bytes=0), a)
            self.assertEqual(import_cache(a["key"], store, root, reserve_bytes=0), a)
            self.assertEqual(len(list(root.iterdir())), 1)
            self.assertEqual(hashlib.sha256(next(root.iterdir()).read_bytes()).hexdigest(), a["sha256"])

    def test_bad_hash(self):
        key, blob = pack([row()])
        with self.assertRaises(ValueError):
            verify(key, blob + b"x")

    def test_reject_duplicates_unordered_and_oversize(self):
        for rows in ([row(), row()], [row(3), row()], [], [row(i+1) for i in range(MAX_ROWS+1)]):
            with self.assertRaises(ValueError):
                pack(rows)

    def test_reject_non_shadow_key(self):
        with self.assertRaises(ValueError):
            verify("cold/ais-tracks/v1/test", b"")

    def test_readback_failure_has_no_receipt(self):
        class Corrupt(MemoryStore):
            def get(self, key):
                return super().get(key) + b"x"
        with self.assertRaises(ValueError):
            export_copy([row()], Corrupt())

    def test_corrupt_local_file_is_not_overwritten(self):
        store = MemoryStore()
        a = export_copy([row()], store)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / a["key"].rsplit("/", 1)[-1]
            target.write_bytes(b"corrupt")
            with self.assertRaises(ValueError):
                import_cache(a["key"], store, root, reserve_bytes=0)
            self.assertEqual(target.read_bytes(), b"corrupt")


if __name__ == "__main__":
    unittest.main()
