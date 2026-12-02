# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline catalogue of existing investigation evidence, never live publication.

Input exports stay internal. A metadata digest identifies the archived reference,
not the bytes of a remote article. No source authenticity or claim verification is
inferred from a URL, a model, a timestamp, or the prior is_incident flag.
"""
from __future__ import annotations

import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def utc(value):
    if not isinstance(value, str):
        return None
    try:
        try:
            t = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            t = parsedate_to_datetime(value)
        return t.astimezone(timezone.utc).isoformat() if t.utcoffset() is not None else None
    except (ValueError, TypeError, OverflowError):
        return None


def reference_key(url):
    """Only explicit stable status IDs or exact URL paths; no fuzzy association."""
    if not isinstance(url, str):
        return None, None
    try:
        p = urlsplit(url)
        host = (p.hostname or "").lower()
        if p.scheme != "https" or not host or p.username or p.password:
            return None, None
        if host in {"x.com", "www.x.com", "twitter.com", "www.twitter.com"}:
            m = re.fullmatch(r"/(?:i/web|i|[A-Za-z0-9_]{1,15})/status/([0-9]+)/?", p.path)
            return ("x:status:" + m.group(1), m.group(1)) if m else (None, None)
        if p.path and p.path != "/":
            # Keep query parameters: different parameters may identify different content.
            return ("https://" + host + p.path + ("?" + p.query if p.query else ""), None)
    except ValueError:
        pass
    return None, None


def build_catalogue(dossiers, recovered):
    if not isinstance(dossiers, list) or not isinstance(recovered, dict):
        raise ValueError("unexpected archive schema")
    catalogue, output = [], []
    refs = defaultdict(list)
    cases = set()
    matched_recovered = set()
    for d in dossiers:
        if not isinstance(d, dict) or not isinstance(d.get("case_key"), str):
            raise ValueError("invalid case")
        case = d["case_key"]
        if not case or case in cases:
            raise ValueError("missing or duplicate case key")
        cases.add(case)
        evidence = d.get("evidence")
        if not isinstance(evidence, list):
            raise ValueError("invalid evidence collection")
        timeline, flags = [], Counter()
        for e in evidence:
            if not isinstance(e, dict):
                flags["invalid_reference"] += 1
                continue
            eid = e.get("id")
            kind = e.get("kind")
            key, status_id = reference_key(e.get("url"))
            time_utc = utc(e.get("observed_at"))
            if not isinstance(eid, str) or not eid.strip():
                flags["missing_evidence_id"] += 1
            if not key:
                flags["invalid_or_unrecognized_url"] += 1
            if time_utc is None:
                flags["missing_or_invalid_time"] += 1
            text = recovered.get(status_id) if status_id and kind == "x" else None
            linked = isinstance(text, str) and bool(text.strip())
            if linked:
                matched_recovered.add(status_id)
            else:
                flags["content_not_recovered_by_exact_id"] += 1
            row = {
                "reference_id": eid, "case_key": case, "kind": kind,
                "provider_reported": e.get("source"), "url": e.get("url"),
                "observed_at_utc": time_utc, "reference_digest": digest(e),
                "reference_key_digest": digest(key) if key else None,
                "content_digest": hashlib.sha256(text.encode()).hexdigest() if linked else None,
                "content_link_status": "exact_status_id" if linked else "unlinked",
                "origin_lineage": None,
                "source_verification": "unverified",
            }
            catalogue.append(row)
            timeline.append({k: row[k] for k in ("reference_id", "kind", "observed_at_utc",
                                                "provider_reported", "content_link_status")})
            if key:
                refs[key].append((case, row["reference_digest"]))
        timeline.sort(key=lambda t: (t["observed_at_utc"] is None, t["observed_at_utc"] or "",
                                     str(t["reference_id"])))
        gaps = d.get("investigation_gaps")
        output.append({
            "case_key": case, "publication_status": "internal", "verification_status": "needs_review",
            "legacy_assessment": {"text": d.get("assessment"), "is_incident": d.get("is_incident"),
                                  "status": "unverified_legacy_claim"},
            "timeline": timeline, "reference_count": len(timeline),
            "reported_providers": sorted({str(t["provider_reported"]) for t in timeline}),
            "verified_independent_lineages": 0,
            "related_internal_event_ids": d.get("related_internal_event_ids", []),
            "cross_case_reference_links": [],
            "contradictions_reported": d.get("contradictions", []),
            "contradiction_check_status": "not_evaluated",
            "existing_investigation_gaps": gaps if isinstance(gaps, list) else [],
            "review_flags": dict(flags),
            "required_review": ["verify_original_source_and_lineage", "verify_claims_against_content",
                                "review_internal_event_links", "review_contradictions_and_privacy"],
            "training_eligible": False,
        })
    # Shared references indicate duplicate evidence, never independent corroboration.
    by_case = {d["case_key"]: d for d in output}
    shared = 0
    for key, items in refs.items():
        owners = sorted({case for case, _ in items})
        if len(owners) > 1:
            shared += 1
            for case in owners:
                by_case[case]["cross_case_reference_links"].append({
                    "reference_key_digest": digest(key),
                    "related_cases": [other for other in owners if other != case],
                    "relation": "same_archived_reference_not_same_incident",
                })
    summary = {
        "version": "evidence-catalogue-v1", "dossiers": len(output),
        "references": len(catalogue), "reference_kinds": dict(Counter(r["kind"] for r in catalogue)),
        "normalized_timestamps": sum(r["observed_at_utc"] is not None for r in catalogue),
        "exact_content_links": sum(r["content_link_status"] == "exact_status_id" for r in catalogue),
        "recovered_texts": len(recovered), "unlinked_recovered_texts": len(set(recovered)-matched_recovered),
        "cross_case_shared_references": shared, "verified_independent_lineages": 0,
        "dossiers_requiring_review": len(output), "training_eligible": 0,
        "limitations": ["references are not verified claims", "no fuzzy or temporal-only association",
                        "no automatic publication or lifecycle transition"],
    }
    return {"summary": summary, "evidence_catalogue": catalogue, "candidate_dossiers": output}


def inventory_trade(records):
    """Keep distinct legacy schema separate; do not infer incident from AIS."""
    if not isinstance(records, list):
        raise ValueError("unexpected trade archive schema")
    return {"records": len(records),
            "evidence_status_counts": dict(Counter(str(r.get("evidence_status")) for r in records
                                                if isinstance(r, dict))),
            "training_eligible": 0, "disposition": "separate_schema_review_required"}
