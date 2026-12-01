# SPDX-License-Identifier: AGPL-3.0-or-later
import tempfile
import unittest
from pathlib import Path

from core.vessels.shadow_exchange_journal import ImportJournal
from core.vessels.shadow_archive_exchange import export_copy
from test_shadow_archive_exchange import MemoryStore, row


class JournalTests(unittest.TestCase):
    def test_persistence_dedup_and_recovery(self):
        store = MemoryStore()
        receipt = export_copy([row()], store)
        key = receipt["key"]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "journal.db"
            j = ImportJournal(path)
            j.enqueue(key)
            j.enqueue(key)
            a = j.claim(now=100, lease_seconds=10)
            self.assertEqual(j.counts(), {"running": 1})
            j.close()
            j = ImportJournal(path)
            try:
                self.assertIsNone(j.claim(now=105))
                b = j.claim(now=111)
                self.assertEqual(a[0], b[0])
                self.assertNotEqual(a[1], b[1])
                self.assertFalse(j.complete(key, a[1], receipt))
                self.assertTrue(j.complete(key, b[1], receipt))
                self.assertEqual(j.counts(), {"completed": 1})
                j.enqueue(key)
                self.assertIsNone(j.claim(now=1000))
            finally:
                j.close()

    def test_bounded_retry(self):
        key = export_copy([row()], MemoryStore())["key"]
        with tempfile.TemporaryDirectory() as tmp:
            j = ImportJournal(Path(tmp) / "journal.db")
            try:
                j.enqueue(key)
                for i in range(5):
                    now = 1000 + i * 1000
                    k, lease = j.claim(now=now)
                    self.assertTrue(j.fail(k, lease, now=now))
                    self.assertIsNone(j.claim(now=now+1))
                self.assertEqual(j.counts(), {"dead": 1})
                self.assertIsNone(j.claim(now=99999))
            finally:
                j.close()

    def test_import_only_after_verified_receipt(self):
        store = MemoryStore()
        receipt = export_copy([row()], store)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            j = ImportJournal(root / "journal.db")
            try:
                j.enqueue(receipt["key"])
                self.assertTrue(j.run_one(store, root / "cache"))
                self.assertEqual(j.counts(), {"completed": 1})
                self.assertFalse(j.run_one(store, root / "cache"))
            finally:
                j.close()

    def test_reject_production_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            j = ImportJournal(Path(tmp) / "journal.db")
            try:
                with self.assertRaises(ValueError):
                    j.enqueue("cold/ais-tracks/v1/test")
            finally:
                j.close()


if __name__ == "__main__":
    unittest.main()
