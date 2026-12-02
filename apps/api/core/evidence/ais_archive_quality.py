# SPDX-License-Identifier: AGPL-3.0-or-later
"""Historical AIS field quality and corpus coverage; aggregate research only.

Assumes normalized vessel-report units (degrees and knots), not raw encoded
AIS integers. Missing/sentinel/censored values must not become anomaly labels.
No track reconstruction, identities or coordinates in the output.
"""
from collections import Counter
from datetime import datetime
import math


def field_state(field, value):
    if field not in ("sog", "cog", "heading"):
        raise ValueError("unsupported field")
    if value is None:
        return "missing"
    if type(value) not in (int, float):
        return "invalid"
    if math.isnan(value):
        return "missing"
    if not math.isfinite(value):
        return "invalid"
    if field == "sog":
        if value == 102.3:
            return "unavailable"
        if value == 102.2:
            return "upper_censored"
        return "valid" if 0 <= value < 102.2 else "invalid"
    if field == "cog":
        if value == 360:
            return "unavailable"
        return "valid" if 0 <= value <= 359.9 else "invalid"
    if value == 511:
        return "unavailable"
    return "valid" if 0 <= value <= 359 and float(value).is_integer() else "invalid"


def audit(rows):
    fields = {k: Counter() for k in ("sog", "cog", "heading")}
    days, sources = set(), set()
    counts = Counter()
    for row in rows:
        counts["rows"] += 1
        for key in fields:
            fields[key][field_state(key, row.get(key))] += 1
        ts, received = row.get("ts"), row.get("received_at")
        if isinstance(ts, datetime):
            days.add(ts.date().isoformat())
            if ts.utcoffset() is None:
                counts["naive_observation_time"] += 1
        else:
            counts["unparsed_observation_time"] += 1
        if isinstance(ts, datetime) and isinstance(received, datetime):
            counts["paired_timestamps"] += 1
            counts["identical_timestamps"] += int(ts == received)
        source = row.get("source")
        if isinstance(source, str) and source.strip():
            sources.add(source)
        else:
            counts["missing_source"] += 1
    limitations = []
    if len(days) < 2:
        limitations.append("no_multi_day_coverage")
    if len(sources) < 2:
        limitations.append("no_multi_source_coverage")
    if counts["naive_observation_time"]:
        limitations.append("timezone_requires_export_contract")
    if counts["paired_timestamps"] and counts["identical_timestamps"] == counts["paired_timestamps"]:
        limitations.append("latency_not_independently_established")
    return {"counts": dict(counts), "fields": {k: dict(v) for k,v in fields.items()},
            "distinct_archive_calendar_days": len(days),
            "distinct_reported_sources": len(sources), "limitations": limitations,
            "ready_for_cross_modal_validation": False}
