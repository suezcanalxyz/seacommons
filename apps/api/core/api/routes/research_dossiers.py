"""Private, read-only presentation of the existing historical context audit checkpoint."""
import json
import os
from pathlib import Path
from urllib.parse import urlparse

DEFAULT = "/home/ubuntu/seacommons-delta-v1/audit-workspace-v1/context-audit-latest.json"
STATUSES = {"historical_area_time_match", "partial_coverage_no_area_match", "period_before_subject_archive",
            "identity_unresolved", "no_subject_archive", "no_observations_in_window",
            "observed_window_no_area_match", "query_error"}
COVERAGE = {"window_in_checkpoint", "partial_checkpoint", "outside_checkpoint", "identity_unresolved", "unavailable"}
def count(value):
    return value if type(value) is int and value >= 0 else None

def public_url(value):
    parsed = urlparse(value or "")
    return value if parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password else None

def layer(value, fields):
    value = value or {}
    status = value.get("status", "unavailable")
    if status not in COVERAGE: status = "unavailable"
    return {"status": status, **{k:count(value.get(k)) for k in fields}}

def project(data):
    if data.get("version") != "1.1" or not isinstance(data.get("cases"), list) or len(data["cases"]) > 24:
        raise ValueError("Unsupported context snapshot")
    rows = []
    for item in data["cases"]:
        a = item.get("aggregates") or {}
        checks = item.get("crosscheck") or {}
        status = item.get("status")
        if status not in STATUSES: raise ValueError("Unknown evidence status")
        rows.append({
            "name": item["name"], "area": item["city"], "window": item["window"], "published": item["published"],
            "date_quality": item["date_quality"], "status": status, "review": "needs_review",
            "origin": "not_established",
            "source": {"kind": item["source_kind"], "url": public_url(item["ref"])},
            "ais": {k:count(a.get(k)) for k in ("distinct_observation_timestamps","area_rows_received_before_publication_day","area_source_count","window_rows")},
            "intel": layer(checks.get("intel"), ("records","source_labels","received_before_publication_day")),
            "episodes": layer(checks.get("episodes"), ("episodes","with_identity_document","with_near_document")),
        })
    # Explicit projection: no GPS, registry identifiers, source payloads or canonical episode IDs.
    return {"schema":"seacommons-research-dossiers-v1","checked_at":data["checked_at"],
            "cutoff_exclusive":data["historical_cutoff_exclusive"],
            "scope":"Historical civilian commercial/environmental research contexts; not canonical incidents.",
            "independence_note":"Derived Intel and episodes may reuse AIS observations. Counts are not additive or independent.",
            "worker_coverage":{k:{f:v.get(f) for f in ("status","archive_start","archive_end_inclusive")}
                for k,v in (data.get("worker_coverage") or {}).items() if k in ("intel","episodes")},
            "counts":{"contexts":len(rows),"area_matches":sum(x["status"]=="historical_area_time_match" for x in rows),
                      "origin_established":0},
            "rows":rows}

def read_snapshot(path=None):
    p=Path(path or os.environ.get("SEACOMMONS_CONTEXT_AUDIT_SNAPSHOT",DEFAULT))
    with p.open("rb") as f:
        raw=f.read(256*1024+1)
    if len(raw)>256*1024: raise ValueError("Snapshot too large")
    return project(json.loads(raw))
