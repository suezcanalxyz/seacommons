# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline, fail-closed admission of reviewed SeaCommons learning examples.

This is not a publication gate or an operational incident classifier.
The approvals mapping MUST come from a trusted human-review export;
it must never be populated from the candidate itself or an LLM.
"""
from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from collections.abc import Mapping
from datetime import datetime
from typing import Any

VERSION = "learning-example-gate-v1"
LABELS = frozenset({"positive", "hard_negative"})
FIELDS = frozenset({
    "example_id", "incident_group", "label", "text", "evidence",
    "review_status", "redaction_status", "contradictions",
})
EVIDENCE_FIELDS = frozenset({"id", "lineage", "sha256", "observed_at"})
HEX = re.compile(r"[a-f0-9]{64}")
TOKEN = re.compile(r"[a-zA-Z0-9:_-]{1,128}")


def _token(value: Any) -> bool:
    return isinstance(value, str) and TOKEN.fullmatch(value) is not None


def _timestamp(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).utcoffset() is not None
    except (ValueError, OverflowError):
        return False


def fingerprint(example: Mapping[str, Any]) -> str:
    """Bind the reviewer approval to the entire exact example."""
    data = json.dumps(example, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def _normalized_text(text: str) -> str:
    return " ".join(text.casefold().split())


def assess(example: Any, approvals: Mapping[str, str]) -> tuple[str, tuple[str, ...]]:
    """Return admission status and stable reason codes; never mutate input."""
    if not isinstance(example, dict) or set(example) != FIELDS:
        return "review", ("invalid_schema",)
    if not _token(example["example_id"]) or not _token(example["incident_group"]):
        return "review", ("missing_stable_group_or_id",)
    if not isinstance(example["label"], str) or example["label"] not in LABELS:
        return "review", ("unverified_label",)
    text = example["text"]
    if not isinstance(text, str) or not text.strip() or len(text) > 16000:
        return "review", ("invalid_text",)
    if example["redaction_status"] != "approved":
        return "review", ("privacy_review_required",)
    if example["review_status"] != "approved":
        return "review", ("human_review_required",)
    if example["contradictions"] != []:
        return "review", ("unresolved_contradictions",)
    evidence = example["evidence"]
    if not isinstance(evidence, list) or not 1 <= len(evidence) <= 128:
        return "review", ("missing_or_invalid_evidence",)
    ids, hashes, lineages = set(), set(), set()
    for item in evidence:
        if not isinstance(item, dict) or set(item) != EVIDENCE_FIELDS:
            return "review", ("invalid_evidence_schema",)
        if not _token(item["id"]) or not _token(item["lineage"]):
            return "review", ("missing_evidence_provenance",)
        h = item["sha256"]
        if not isinstance(h, str) or not HEX.fullmatch(h) or not _timestamp(item["observed_at"]):
            return "review", ("invalid_evidence_provenance",)
        if item["id"] in ids or h in hashes:
            return "review", ("duplicate_evidence",)
        ids.add(item["id"])
        hashes.add(h)
        lineages.add(item["lineage"])
    # Conservative research admission rule, not a rule for live emergency triage.
    if example["label"] == "positive" and len(lineages) < 2:
        return "review", ("independent_corroboration_required",)
    if approvals.get(example["example_id"]) != fingerprint(example):
        return "review", ("trusted_approval_missing_or_changed",)
    return "eligible", ()


def build_manifest(examples: list[Any], approvals: Mapping[str, str]) -> dict[str, Any]:
    """Group related examples before splitting, preventing cross-split leakage.

    Exact normalized text, evidence ID/hash, and incident group create links.
    Near-duplicate semantic grouping remains a separate human-reviewed step.
    Return only aggregate counts, opaque IDs, and reason codes, never text.
    """
    eligible = []
    review = Counter()
    seen_ids = Counter(e.get("example_id") for e in examples
                       if isinstance(e, dict) and _token(e.get("example_id")))
    for e in examples:
        status, reasons = assess(e, approvals)
        if status != "eligible":
            review.update(reasons)
        elif seen_ids[e["example_id"]] != 1:
            review["duplicate_example_id"] += 1
        else:
            eligible.append(e)
    # Union-find on shared incident and evidence, plus exact normalized text.
    parent = list(range(len(eligible)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    owners: dict[tuple[str, str], int] = {}
    for i, e in enumerate(eligible):
        keys = [("group", e["incident_group"]),
                ("text", hashlib.sha256(_normalized_text(e["text"]).encode()).hexdigest())]
        for item in e["evidence"]:
            keys.extend([("evidence_id", item["id"]), ("evidence_hash", item["sha256"])])
        for key in keys:
            if key in owners:
                parent[find(i)] = find(owners[key])
            else:
                owners[key] = i
    components: dict[int, list[dict]] = {}
    for i, e in enumerate(eligible):
        components.setdefault(find(i), []).append(e)
    rows = []
    for group in components.values():
        # Conflicting labels on identical text are not training truth.
        by_text: dict[str, set[str]] = {}
        for e in group:
            by_text.setdefault(_normalized_text(e["text"]), set()).add(e["label"])
        if any(len(labels) > 1 for labels in by_text.values()):
            review["conflicting_duplicate_labels"] += len(group)
            continue
        identity = min(e["incident_group"] for e in group)
        bucket = int(hashlib.sha256(identity.encode()).hexdigest()[:8], 16) % 10
        split = "train" if bucket < 7 else "validation" if bucket < 9 else "test"
        # Do not amplify copies of the same normalized text.
        used = set()
        for e in sorted(group, key=lambda x: x["example_id"]):
            key = _normalized_text(e["text"])
            if key in used:
                review["duplicate_text"] += 1
                continue
            used.add(key)
            rows.append({"example_id": e["example_id"], "split": split,
                         "label": e["label"], "fingerprint": fingerprint(e)})
    rows.sort(key=lambda x: x["example_id"])
    counts = dict(Counter(r["split"] for r in rows))
    return {"version": VERSION, "input_count": len(examples),
            "eligible_count": len(rows), "review_count": len(examples) - len(rows),
            "review_reasons": dict(sorted(review.items())), "split_counts": counts,
            "ready_for_training": False, "examples": rows}


def audit_legacy_dossiers(dossiers: list[Any]) -> dict[str, Any]:
    """Inventory legacy dossiers without importing unverified labels."""
    status = Counter()
    evidence_count = 0
    for dossier in dossiers:
        if not isinstance(dossier, dict):
            status["invalid"] += 1
            continue
        value = dossier.get("verification_status")
        status[value if isinstance(value, str) else "missing"] += 1
        evidence = dossier.get("evidence")
        if isinstance(evidence, list):
            evidence_count += len(evidence)
    return {"dossiers": len(dossiers), "evidence_count": evidence_count,
            "verification_counts": dict(status), "eligible_count": 0,
            "review_count": len(dossiers),
            "reason": "legacy records require explicit reviewed conversion and trusted approval"}
