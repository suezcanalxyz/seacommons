# SPDX-License-Identifier: AGPL-3.0-or-later
"""Read-only research diagnostics for canonical radio and satellite evidence.

These are quality gates, not new detectors, publication rules, identity
attestations or a way to turn contextual scenes into confirmed incidents.
All reports are aggregates. No coordinates or identities are emitted.
"""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import math
import re


def timestamp(value):
    if not isinstance(value, str):
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc) if dt.utcoffset() is not None else None
    except (ValueError, OverflowError):
        return None


def number(value):
    return type(value) in (float, int) and math.isfinite(value)


def coordinate_pair(lat, lon):
    return number(lat) and number(lon) and -90 <= lat <= 90 and -180 <= lon <= 180


def valid_mmsi(value):
    # Syntax only; never proof of identity or transmitter role.
    return re.fullmatch(r"[0-9]{9}", str(value or "")) is not None


def radio_quality(rows):
    counts, categories, associations = Counter(), Counter(), Counter()
    for row in rows:
        counts["rows"] += 1
        if row.get("kind") != "dsc":
            counts["non_dsc_context"] += 1
            continue
        counts["dsc"] += 1
        category = str(row.get("category") or "unknown").lower()
        categories[category] += 1
        assoc = row.get("ais_association") or {}
        associations[str(assoc.get("match_status") or "missing")] += 1
        identity = valid_mmsi(row.get("mmsi"))
        coords = coordinate_pair(row.get("latitude"), row.get("longitude"))
        valid_time = timestamp(row.get("observed_at")) is not None
        counts["identity_syntax_valid"] += int(identity)
        counts["valid_position_pair"] += int(coords)
        counts["aware_observation_timestamp"] += int(valid_time)
        counts["unclassified_category"] += int(category == "unknown")
        counts["missing_or_invalid_position"] += int(not coords)
        counts["missing_or_invalid_identity"] += int(not identity)
        counts["missing_or_invalid_time"] += int(not valid_time)
        counts["positional_review_prerequisites"] += int(identity and coords and valid_time and category != "unknown")
        if assoc.get("match_status") == "strong":
            counts["declared_strong"] += 1
            if not (identity and coords and valid_time):
                counts["strong_missing_prerequisites"] += 1
    return {"counts": dict(counts), "categories": dict(categories),
            "association_states": dict(associations),
            "scope": "metadata audit only; source identity and position time require verification"}


def nearest_replay_index(points, observed_at, frozen_cutoff):
    """Offline timestamp-selection regression helper; no live query.

    Only explicit aware timestamps at or before a frozen replay cutoff are
    eligible. Ties prefer earlier timestamps; no position is synthesized.
    This is not a positional match or a replacement for the canonical
    radio association. Event-time vs receiver-time uncertainty is separate.
    """
    t, cutoff = timestamp(observed_at), timestamp(frozen_cutoff)
    if t is None or cutoff is None or t > cutoff:
        return None
    options = []
    for i, p in enumerate(points):
        at = timestamp(p.get("ts"))
        if at is not None and at <= cutoff and coordinate_pair(p.get("lat"), p.get("lon")):
            options.append((abs((at - t).total_seconds()), at, i))
    return min(options)[2] if options else None


def satellite_quality(items):
    counts, roles, states, sensors = Counter(), Counter(), Counter(), Counter()
    for item in items:
        if item.get("type") != "satellite":
            continue
        counts["rows"] += 1
        p = item.get("properties") or {}
        prov = p.get("provenance") or {}
        state = p.get("association_status")
        roles[str(p.get("evidence_role") or "missing")] += 1
        states[str(state)] += 1
        sensors[str(p.get("sensor_type"))] += 1
        point = (item.get("geometry") or {}).get("type") == "Point"
        coords = (item.get("geometry") or {}).get("coordinates")
        valid_point = point and isinstance(coords, list) and len(coords) >= 2 and coordinate_pair(coords[1], coords[0])
        daily = prov.get("temporal_precision") == "day"
        aware_time = timestamp(item.get("at")) is not None
        counts["valid_point_geometry"] += int(valid_point)
        counts["daily_context"] += int(daily)
        counts["asset_reference_present"] += int(bool(p.get("asset_ref")))
        counts["resolution_metadata_present"] += int(number(p.get("resolution_m")) and p["resolution_m"] > 0)
        counts["explicit_aware_time"] += int(aware_time)
        counts["point_detection_review_required"] += int(valid_point)
        if p.get("evidence_role") == "corroboration":
            counts["declared_corroboration"] += 1
            if not (valid_point and aware_time and not daily and state == "strong" and p.get("episode_id")):
                counts["corroboration_metadata_inconsistent"] += 1
            # A provider association may derive identity from AIS. Even a
            # structurally consistent row is not independent identity proof.
            counts["corroboration_requires_original_asset_and_lineage_review"] += 1
    return {"counts": dict(counts), "roles": dict(roles), "association_states": dict(states),
            "sensor_types": dict(sensors), "scope": "scene/detection metadata only; no pixel inspection"}
