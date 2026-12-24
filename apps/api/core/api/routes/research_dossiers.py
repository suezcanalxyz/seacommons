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

# The documentary worker owns the source relationships. This is a read-only
# projection of its existing checkpoint; it never creates canonical incidents.
import hashlib
import sqlite3
from contextlib import closing
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

def safe_document_url(value):
    try:
        u = urlsplit(value or "")
        if u.scheme != "https" or not u.hostname or u.username or u.password or "." not in u.hostname:
            return None
        if u.hostname.endswith((".local", ".internal")) or u.hostname.replace(".", "").isdigit():
            return None
        q = urlencode([(k, v) for k, v in parse_qsl(u.query) if k.lower() in ("id", "p", "article", "page", "v", "lang")])
        return urlunsplit((u.scheme, u.netloc, u.path, q, ""))
    except (ValueError, TypeError):
        return None

def source_tier(source):
    key = str(source or "").lower()
    if key in {"maib", "maib_official", "govuk", "www.gov.uk", "greece_hbmci_publications", "msiu_public_register_manual"}:
        return "institutional"
    if key in {"google_news", "gdelt"}:
        return "discovery"
    return "reporting"

def source_projection(row, intel=False):
    url = safe_document_url(row["public_url"] if intel else row["canonical_url"])
    if not url:
        return None
    return {"url": url, "source": row["source"], "tier": source_tier(row["source"]),
            "published": str(row["publication_day"] if intel else row["published"] or "")[:10],
            "title": None if intel else row["title"],
            "basis": row["grade"] if intel else row["identity_basis"],
            "relation": "near_subject_day" if intel else row["verdict"],
            "text_available": row["grade"] != "headline_only" if intel else bool(row["has_full_text"])}

def unique_sources(values):
    order = {"institutional": 0, "reporting": 1, "discovery": 2}
    by_url = {}
    for value in values:
        if value is not None:
            current = by_url.get(value["url"])
            if current is None or value["text_available"] and not current["text_available"]:
                by_url[value["url"]] = value
    return sorted(by_url.values(), key=lambda x: (order[x["tier"]], not x["text_available"], x["published"], x["url"]))

def opaque_id(namespace, value):
    return namespace + "-" + hashlib.sha256(value.encode()).hexdigest()[:16]

def readonly_worker_file(path):
    c = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=3)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA query_only=ON")
    c.execute("BEGIN")
    return c

def documentary_catalog(directory):
    directory = Path(directory)
    episodes, intel_groups = [], []
    with closing(readonly_worker_file(directory / "documentary-mass.sqlite3")) as db:
        raw = db.execute("SELECT episode_id,family,start_day,end_day,verdict,checked_at FROM episode_review WHERE near_identity_count>0 ORDER BY start_day DESC,episode_id").fetchall()
        if len(raw) > 5000:
            raise ValueError("Documentary review exceeds bounded snapshot")
        for r in raw:
            links = unique_sources(source_projection(x) for x in db.execute("SELECT canonical_url,source,title,published,identity_basis,verdict,has_full_text FROM leads WHERE episode_id=?", (r["episode_id"],)))
            if links:
                episodes.append({"id": opaque_id("EP",r["episode_id"]), "family":r["family"],
                    "start_day":r["start_day"], "end_day":r["end_day"], "verdict":r["verdict"],
                    "status":"candidate_only", "checked_at":r["checked_at"], "sources":links})
    with closing(readonly_worker_file(directory / "documentary-intel.sqlite3")) as db:
        raw = db.execute("SELECT subject,receipt_day,COUNT(*) AS records FROM record_review WHERE verdict LIKE 'near_%' AND subject<>'' AND receipt_day<>'' AND external_context_count>0 GROUP BY subject,receipt_day ORDER BY receipt_day DESC,subject").fetchall()
        if len(raw) > 5000:
            raise ValueError("Intel review exceeds bounded snapshot")
        for r in raw:
            links = unique_sources(source_projection(x, intel=True) for x in db.execute(
                "SELECT public_url,publication_day,source,grade FROM document_context WHERE subject=? AND ABS(julianday(publication_day)-julianday(?))<=7",
                (r["subject"],r["receipt_day"])))
            if links:
                intel_groups.append({"id":opaque_id("IG",r["subject"]+"|"+r["receipt_day"]),
                    "start_day":r["receipt_day"], "end_day":r["receipt_day"],"family":"intel_subject_day",
                    "verdict":"near_documentary_context_review","status":"candidate_only",
                    "records":r["records"],"sources":links})
    return {"episodes":episodes,"intel_groups":intel_groups,
            "counts":{"episodes":len(episodes),"episode_source_links":sum(len(r["sources"]) for r in episodes),
                      "intel_groups":len(intel_groups),"intel_source_links":sum(len(r["sources"]) for r in intel_groups)},
            "note":"Episodes and Intel subject/day groups overlap. Do not sum as unique incidents. Document publication proximity does not corroborate an event or intent."}

def read_documentary_snapshot(path=None):
    p=Path(path or os.environ.get("SEACOMMONS_CONTEXT_AUDIT_SNAPSHOT",DEFAULT))
    context = read_snapshot(p)
    context["rows"] = [x for x in context["rows"] if safe_document_url(x["source"]["url"])]
    context["counts"]["contexts"] = len(context["rows"])
    context["counts"]["area_matches"] = sum(x["status"]=="historical_area_time_match" for x in context["rows"])
    context["schema"] = "seacommons-research-dossiers-v2"
    context["documentary"] = documentary_catalog(p.parent)
    context["geography"] = read_geography(p.parent, {row["id"] for row in context["documentary"]["episodes"]})
    context["editorial"] = read_editorial_selection(p.parent)
    context["worker_audit"] = read_worker_audit(p.parent)
    return context

def read_geography(directory, eligible_ids):
    """Optional historical area index, constrained to already sourced episodes.

    The index is produced by a read-only exact join with the public historical
    PLAY projection. No vessel IDs, raw coordinates, tracks or inferred event
    geometry are admitted here. Missing geography never acquires a fallback.
    """
    import math
    from datetime import datetime, timezone
    p = Path(directory) / "research-dossiers-geography-private.json"
    try:
        with p.open("rb") as f:
            raw = f.read(512 * 1024 + 1)
        if len(raw) > 512 * 1024:
            raise ValueError("Geography snapshot exceeds bound")
        data = json.loads(raw)
        if data.get("schema") != "seacommons-research-geography-v1" or not isinstance(data.get("episode_locations"), dict):
            raise ValueError("Invalid geography snapshot")
        locations = {}
        for key, row in data["episode_locations"].items():
            if key not in eligible_ids or not isinstance(row, dict):
                continue
            lat, lon = row.get("lat"), row.get("lon")
            if not all(type(v) in (int,float) and math.isfinite(v) and v-math.floor(v)==0.5 for v in (lat,lon)):
                continue
            if not (-90 < lat < 90 and -180 < lon < 180) or row.get("precision")!="1_degree_cell" or row.get("basis")!="public_historical_observation":
                continue
            locations[key]={"lat":lat,"lon":lon,"precision":"1_degree_cell","basis":"public_historical_observation"}
        return {"status":"available","checked_at":datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).isoformat(),"episode_locations":locations}
    except (OSError,ValueError,TypeError):
        return {"status":"unavailable","checked_at":None,"episode_locations":{}}

def read_editorial_selection(directory, reviewed_path=None):
    """Project a narrow editorial selection of existing case reviews; no name-only leads.
    Archive counts are observational coverage, not confirmation of the incident.
    """
    directory = Path(directory)
    out = []
    def load(p):
        try:
            with Path(p).open("rb") as f:
                raw=f.read(256*1024+1)
            if len(raw)>256*1024: return {}
            return json.loads(raw)
        except (OSError,ValueError,TypeError):
            return {}
    if reviewed_path is None:
        reviewed_path=Path(__file__).resolve().parents[4]/"web/public/archive/reviewed-cases.json"
    reviewed=load(reviewed_path)
    for case in reviewed.get("incidents",[]):
        if case.get("incident_id")!="reviewed:contship-jet:2026-10-28":
            continue
        sources=[]
        for event in case.get("timeline",[]):
            url=safe_document_url(event.get("properties",{}).get("source_url"))
            if not url: continue
            kind=event.get("type")
            role="Contextual satellite reference; does not confirm incident" if kind=="satellite" else "Public documentary account; attribution and full circumstances remain open"
            sources.append({"url":url,"source":event.get("source","Archived source"),"title":event.get("properties",{}).get("mission","Satellite catalog") if kind=="satellite" else ("UN official submission" if kind=="official_submission" else "Reuters reporting"),"tier":"institutional" if kind=="official_submission" else "sensor" if kind=="satellite" else "reporting","published":str(event.get("at",""))[:10],"relation":role})
        if len(sources)>=2:
            out.append({"id":"reviewed-contship-jet","title":"CONTSHIP JET: a documented maritime incident","category":"Maritime security","area":"Black Sea region","date":case.get("event_date"),"status":"documented_report","description":"An existing reviewed SeaCommons case with public reporting, a diplomatic document and contextual satellite references. The imagery is not confirmation of the incident.","sources":sources,"location_key":"black-sea","assessment":"Reported incident documented in separate public records. The cited satellite scenes are contextual; attribution and detailed circumstances remain unresolved.","metrics":[{"label":"Documentary references","value":2,"note":"Reuters and UN official submission"},{"label":"Satellite catalog references","value":2,"note":"Sentinel-1 and Sentinel-2; context only"}],"archive":"reviewed-cases.json"})
    batch=load(directory/"retrospective-batch-09-mediterranean.json")
    follow=load(directory/"retrospective-batch-09-followup.json")
    for name,key,title,cat,area,loc in [
        ("BLUE CARRIER 2","blue-carrier-2","BLUE CARRIER 2: ferry fire review","Maritime safety","Aegean Sea / Mykonos","mykonos"),
        ("SEAHORSE","seahorse","SEAHORSE: grounding and coverage review","Maritime safety","Mediterranean",None),
    ]:
        row=next((x for x in batch.get("cases",[]) if x.get("case")==name),None)
        review=next((x for x in follow.get("cases",[]) if x.get("case")==name),None)
        if not row or not review or row.get("event_date")!=review.get("historical_date"): continue
        url=safe_document_url(row.get("source_url"))
        q=review.get("record_quality",{})
        if not url or not count(q.get("event_day_records")): continue
        out.append({"id":key,"title":title,"category":cat,"area":area,"date":row["event_date"],"status":"coverage_review",
            "description":"An incident-specific report and archived vessel observations on the reported day. No corresponding safety state was found in the reviewed records.",
            "sources":[{"url":url,"source":"Kathimerini" if key=="blue-carrier-2" else "MarineTraffic maritime news","title":"Reported ferry fire" if key=="blue-carrier-2" else "Reported grounding following cargo shift","tier":"reporting","published":row["event_date"],"relation":"Incident-specific reporting; source independence and sensor confirmation not established"}],
            "location_key":loc,"assessment":"The historical record establishes coverage on the reported day, not the fire, grounding, cause or outcome. No matching safety state was recovered.",
            "metrics":[{"label":"Archived observations in review window","value":count(q.get("total")),"note":"Not independent sources"},{"label":"Event-day records","value":count(q.get("event_day_records")),"note":"Archive coverage only"},{"label":"Relevant safety states","value":count(q.get("relevant_states")),"note":"None observed in reviewed records; not disproof"},{"label":"Near-time receipts","value":count(q.get("receipt_near")),"note":"Receipt quality, not incident confirmation"}],
            "archive":"retrospective-batch-09-followup.json"})
    # Strongest current worker leads: explicit typed identity in preserved publisher text.
    # Do not use shared names or date proximity as editorial admission criteria.
    try:
        with closing(readonly_worker_file(directory/"documentary-mass.sqlite3")) as db:
            typed=db.execute("""SELECT l.canonical_url,l.source,l.published,l.verdict,l.has_full_text,l.publication_offset_days,e.episode_id,e.family,e.start_day,e.checked_at,e.version
                FROM leads l JOIN episode_review e ON e.episode_id=l.episode_id WHERE l.identity_basis='typed' AND l.has_full_text=1
                ORDER BY e.start_day DESC LIMIT 100""").fetchall()
        for r in typed:
            url=safe_document_url(r["canonical_url"])
            if not url or r["family"]!="gap_episode": continue
            if url=="https://en.portnews.ru/news/398135/":
                name,title,area,loc="IVYAN","IVYAN: reported power loss and AIS gap review","Bosphorus region","bosphorus"
            elif url.startswith("https://safety4sea.com/one-dead-three-missing-after-cargo-ship-reportedly-hit-by-drone-in-the-black-sea"):
                name,title,area,loc="Cargo ship","Black Sea cargo-ship report: identity-linked review","Black Sea region","black-sea"
            else:
                continue # new typed leads require a reviewed editorial title and area
            offset=r["publication_offset_days"]
            out.append({"id":opaque_id("typed",r["episode_id"]),"title":title,"category":"Worker identity match","area":area,"date":r["start_day"],"status":"typed_identity_lead",
                "description":"The latest documentary worker matched a stable vessel identifier in retrieved publisher text to an archived AIS-gap episode. This is a lead, not proof the report caused the reporting gap.",
                "sources":[{"url":url,"source":r["source"],"title":"Incident-specific publisher article","tier":"reporting","published":str(r["published"] or "")[:10],"relation":"Explicit typed IMO in retained publisher text; the document and AIS family remain separate claims"}],
                "location_key":loc,"assessment":"Identity basis is stronger than a name-only occurrence. Incident date, causal relevance, event location and independent source lineage still need verification.",
                "metrics":[{"label":"Typed identifier matches","value":1,"note":"IMO in original publisher text"},{"label":"Publication offset (days)","value":offset,"note":"Relative to episode day; not incident date"}],
                "archive":"documentary-mass.sqlite3 · v"+str(r["version"]),"checked_at":r["checked_at"],"classification":r["verdict"],"family":r["family"],"worker":True})
    except (OSError,sqlite3.Error,ValueError):
        pass
    return out

def read_worker_audit(directory):
    """Expose aggregate provenance from the actual worker checkpoints."""
    out = {}
    for key,filename,fields in (
        ("episodes","documentary-mass-latest.json",("generated_at","episodes_compared","episodes_total","episode_verdicts")),
        ("intel","documentary-intel-latest.json",("generated_at","records_reviewed","near_documentary_subject_day_groups","confirmed")),
    ):
        try:
            path=Path(directory)/filename
            with path.open("rb") as f:raw=f.read(256*1024+1)
            if len(raw)>256*1024:continue
            val=json.loads(raw)
            out[key]={field:val[field] for field in fields if field in val}
        except (OSError,ValueError,TypeError):
            continue
    return out
