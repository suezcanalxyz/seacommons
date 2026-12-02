# SPDX-License-Identifier: AGPL-3.0-or-later
"""Synthetic tests only; no production DB."""
import copy
import unittest

try:
    from core.intel.learning_example_gate import assess, fingerprint, build_manifest, audit_legacy_dossiers
except ModuleNotFoundError:
    from learning_example_gate import assess, fingerprint, build_manifest, audit_legacy_dossiers


def example(i="a", group="case-a", label="positive"):
    return {"example_id": i, "incident_group": group, "label": label,
            "text": "Synthetic report " + i, "review_status": "approved",
            "redaction_status": "approved", "contradictions": [],
            "evidence": [{"id": "e1", "lineage": "source-a", "sha256": "a" * 64,
                          "observed_at": "2026-01-01T10:00:00Z"},
                         {"id": "e2", "lineage": "source-b", "sha256": "b" * 64,
                          "observed_at": "2026-01-01T11:00:00Z"}]}


def approved(*rows):
    return {r["example_id"]: fingerprint(r) for r in rows}


class TestLearningGate(unittest.TestCase):
    def test_approval_is_external_and_exact(self):
        e = example()
        self.assertEqual(assess(e, {})[0], "review")
        a = approved(e)
        self.assertEqual(assess(e, a)[0], "eligible")
        e["text"] += " changed"
        self.assertEqual(assess(e, a)[1], ("trusted_approval_missing_or_changed",))

    def test_review_and_privacy(self):
        for field in ("review_status", "redaction_status"):
            e = example(); e[field] = "needs_review"
            self.assertEqual(assess(e, approved(e))[0], "review")

    def test_single_lineage_is_not_corroboration(self):
        e = example(); e["evidence"][1]["lineage"] = "source-a"
        self.assertEqual(assess(e, approved(e))[1], ("independent_corroboration_required",))

    def test_duplicate_evidence(self):
        e = example(); e["evidence"][1]["sha256"] = "a" * 64
        self.assertEqual(assess(e, approved(e))[1], ("duplicate_evidence",))

    def test_invalid_time(self):
        e = example(); e["evidence"][0]["observed_at"] = "2026-01-01"
        self.assertEqual(assess(e, approved(e))[0], "review")

    def test_contradiction_blocks(self):
        e = example(); e["contradictions"] = ["unresolved"]
        self.assertEqual(assess(e, approved(e))[0], "review")

    def test_negative_requires_review_too(self):
        e = example(label="hard_negative")
        self.assertEqual(assess(e, {})[0], "review")
        e["evidence"] = e["evidence"][:1]
        self.assertEqual(assess(e, approved(e))[0], "eligible")

    def test_related_examples_cannot_leak_across_splits(self):
        a, b = example("a","case-a"), example("b","case-b")
        result = build_manifest([a,b], approved(a,b))
        self.assertEqual(result["eligible_count"], 2)
        self.assertEqual(len(result["split_counts"]), 1)
        self.assertFalse(result["ready_for_training"])

    def test_duplicate_text_and_conflict(self):
        a,b = example("a"),example("b")
        b["text"] = a["text"].upper() + " "
        self.assertEqual(build_manifest([a,b],approved(a,b))["eligible_count"],1)
        b["label"]="hard_negative"
        self.assertEqual(build_manifest([a,b],approved(a,b))["eligible_count"],0)

    def test_duplicate_id(self):
        a=example()
        self.assertEqual(build_manifest([a,copy.deepcopy(a)],approved(a))["eligible_count"],0)

    def test_legacy_not_automatically_training(self):
        r=audit_legacy_dossiers([{"verification_status":"needs_review","is_incident":False,"evidence":[{}]}])
        self.assertEqual(r["eligible_count"],0)
        self.assertEqual(r["review_count"],1)

    def test_manifest_has_no_raw_text(self):
        e=example()
        r=build_manifest([e],approved(e))
        self.assertNotIn(e["text"],str(r))
        self.assertEqual(r["eligible_count"],1)


if __name__ == "__main__":
    unittest.main()
