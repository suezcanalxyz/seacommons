# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest
try:
    from core.intel.research_evidence_catalogue import build_catalogue, reference_key, utc
except ModuleNotFoundError:
    from research_evidence_catalogue import build_catalogue, reference_key, utc


def row(case, url, ident="e1", observed="Tue, 01 Dec 2026 10:00:00 +0000"):
    return {"case_key": case, "assessment": "synthetic unverified claim",
            "is_incident": True, "evidence": [{"id": ident, "kind": "x", "source": "transport",
                                               "url": url, "observed_at": observed}],
            "investigation_gaps": ["synthetic missing evidence"]}


class CatalogueTests(unittest.TestCase):
    def test_exact_status_link(self):
        r = build_catalogue([row("a", "https://x.com/i/web/status/123")], {"123":"synthetic"})
        self.assertEqual(r["summary"]["exact_content_links"], 1)
        self.assertEqual(r["summary"]["unlinked_recovered_texts"], 0)

    def test_no_guess_from_time(self):
        r = build_catalogue([row("a", "https://x.com/i/web/status/123"),
                             row("b", "https://x.com/i/web/status/124")], {"999":"similar"})
        self.assertEqual(r["summary"]["exact_content_links"], 0)
        self.assertEqual(r["summary"]["cross_case_shared_references"], 0)

    def test_shared_reference_is_not_corroboration(self):
        r = build_catalogue([row("a", "https://x.com/i/web/status/123"),
                             row("b", "https://twitter.com/test/status/123", "e2")], {})
        self.assertEqual(r["summary"]["cross_case_shared_references"], 1)
        self.assertEqual(r["candidate_dossiers"][0]["verified_independent_lineages"], 0)
        self.assertFalse(r["candidate_dossiers"][0]["training_eligible"])

    def test_timezone_required(self):
        self.assertIsNone(utc("2026-12-01T10:00:00"))
        self.assertEqual(utc("Tue, 01 Dec 2026 11:00:00 +0100"), "2026-12-01T10:00:00+00:00")

    def test_invalid_urls(self):
        for url in ["https://x.com.evil.example/test/status/123", "https://x.com/test/status/abc", "javascript:alert(1)"]:
            self.assertIsNone(reference_key(url)[1])
        self.assertIsNone(reference_key("https://x.com/test/status/abc")[0])

    def test_legacy_claim_never_verified(self):
        d = build_catalogue([row("a", "https://x.com/i/web/status/123")], {})["candidate_dossiers"][0]
        self.assertEqual(d["legacy_assessment"]["status"], "unverified_legacy_claim")
        self.assertEqual(d["verification_status"], "needs_review")
        self.assertEqual(d["publication_status"], "internal")

    def test_duplicate_case_rejected(self):
        with self.assertRaises(ValueError):
            build_catalogue([row("a", "https://x.com/i/web/status/123")]*2, {})

if __name__ == "__main__":
    unittest.main()
