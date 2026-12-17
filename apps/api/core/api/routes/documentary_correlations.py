"""Authenticated read-only view over the completed retrospective worker checkpoint."""
import hashlib
import json
import os
import sqlite3
from pathlib import Path
from urllib.parse import urlparse

DEFAULT_DB = "/home/ubuntu/seacommons-delta-v1/audit-workspace-v1/documentary-mass.sqlite3"
RANK = """CASE verdict
 WHEN 'official_registry_identity_date_candidate' THEN 11
 WHEN 'typed_identity_explicit_date_review' THEN 10
 WHEN 'name_identity_explicit_date_review' THEN 9
 WHEN 'typed_identity_topic_candidate' THEN 8
 WHEN 'name_identity_topic_candidate' THEN 7
 WHEN 'partial_subject_incident_candidate' THEN 6
 WHEN 'identity_incident_topic_not_family_specific' THEN 5
 WHEN 'identity_title_context_review' THEN 5
 WHEN 'identity_without_incident_context' THEN 4
 WHEN 'identity_headline_only' THEN 3
 WHEN 'identity_undated' THEN 2
 WHEN 'identity_outside_window' THEN 1 ELSE 0 END"""
MODES = {"near": "near_identity_count > 0", "identity": "identity_document_count > 0", "all": "1=1"}


def safe_public_url(value):
    try:
        u = urlparse(value or "")
        if u.scheme == "https" and u.hostname and not u.username and not u.password:
            return value
    except ValueError:
        pass
    return None


def read_correlations(mode="near", family="", outcome="", query="", offset=0, limit=30, *, db_path=None):
    if mode not in MODES or offset < 0 or not 1 <= limit <= 100:
        raise ValueError("Invalid correlation query")
    path = Path(db_path or os.environ.get("SEACOMMONS_DOCUMENTARY_MASS_DB", DEFAULT_DB))
    # One database read transaction guarantees stats and rows from the same atomic worker pass.
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=3) as c:
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA query_only=ON")
        c.execute("BEGIN")
        summary = c.execute("SELECT value FROM run_state WHERE key='summary'").fetchone()
        if summary is None:
            raise ValueError("No completed documentary comparison")
        summary = json.loads(summary[0])
        where = [MODES[mode]]
        args = []
        if family:
            where.append("family = ?")
            args.append(family)
        if outcome:
            where.append("verdict = ?")
            args.append(outcome)
        if query:
            where.append("EXISTS (SELECT 1 FROM leads l WHERE l.episode_id=episode_review.episode_id AND (instr(lower(l.title), lower(?)) > 0 OR instr(lower(l.source), lower(?)) > 0))")
            args.extend([query[:150],query[:150]])
        clause = " AND ".join(where)
        total = c.execute("SELECT count(*) FROM episode_review WHERE "+clause,args).fetchone()[0]
        rows = c.execute("SELECT * FROM episode_review WHERE "+clause+" ORDER BY "+RANK+" DESC, start_day DESC, episode_id LIMIT ? OFFSET ?",[*args,limit,offset]).fetchall()
        results = []
        for ep in rows:
            evidence = []
            for lead in c.execute("SELECT * FROM leads WHERE episode_id=? ORDER BY "+RANK+" DESC, abs(coalesce(publication_offset_days,9999)), canonical_url LIMIT 20",(ep["episode_id"],)):
                dates = json.loads(lead["date_mentions"] or "[]")
                evidence.append({
                    "title": lead["title"], "source": lead["source"], "url": safe_public_url(lead["canonical_url"]),
                    "published": lead["published"] or None, "date_precision": lead["date_precision"],
                    "identity_basis": lead["identity_basis"], "matched_subjects": lead["matched_subjects"],
                    "subject_count": lead["subject_count"], "topics": json.loads(lead["topics"] or "[]"),
                    "verdict": lead["verdict"], "publication_offset_days": lead["publication_offset_days"],
                    "has_full_text": bool(lead["has_full_text"]), "date_mentions": dates,
                })
            results.append({
                "episode_ref": hashlib.sha256(ep["episode_id"].encode()).hexdigest()[:16],
                "family": ep["family"], "start_day": ep["start_day"] or None,
                "end_day": ep["end_day"] or None, "verdict": ep["verdict"],
                "identity_documents": ep["identity_document_count"], "near_documents": ep["near_identity_count"],
                "topic_date_documents": ep["compatible_topic_date_documents"], "evidence": evidence,
                "evidence_truncated": ep["near_identity_count"] > len(evidence),
            })
        families = [r[0] for r in c.execute("SELECT DISTINCT family FROM episode_review ORDER BY family")]
        outcomes = [r[0] for r in c.execute("SELECT DISTINCT verdict FROM episode_review ORDER BY verdict")]
        stats = {k:summary.get(k) for k in ("generated_at","version","archive_start","archive_end","episodes_total","episodes_compared","episodes_with_any_identity_document","episodes_with_near_identity_document","confirmed","document_counts","episode_verdicts","scope")}
        return {"summary":stats,"total":total,"offset":offset,"limit":limit,"family_options":families,"outcome_options":outcomes,"rows":results}
