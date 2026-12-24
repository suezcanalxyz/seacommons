import importlib.util
from pathlib import Path

MODULE = Path(__file__).resolve().parents[1] / "apps/api/core/api/routes/research_dossiers.py"
spec = importlib.util.spec_from_file_location("research_dossiers", MODULE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

def test_projection_privacy_and_coverage():
    row={"name":"Example","city":"Port","window":["2026-01-01","2026-01-02"],
         "published":"2026-01-03","date_quality":"day","status":"historical_area_time_match",
         "source_kind":"report","ref":"https://example.com/doc","imo":"1234567","coordinates":[1,2],
         "aggregates":{"distinct_observation_timestamps":3,"private_track":[1,2]},
         "crosscheck":{"intel":{"status":"outside_checkpoint","records":0},"episodes":{"status":"window_in_checkpoint","episodes":0}}}
    out=m.project({"version":"1.1","checked_at":"2026-01-04","historical_cutoff_exclusive":"2026-01-04","cases":[row]})
    r=out["rows"][0]
    assert set(r)=={"name","area","window","published","date_quality","status","review","origin","source","ais","intel","episodes"}
    assert r["ais"]["distinct_observation_timestamps"]==3 and "private_track" not in r["ais"]
    assert r["intel"]["status"]=="outside_checkpoint"
    assert out["counts"]=={"contexts":1,"area_matches":1,"origin_established":0}
    assert m.public_url("https://user:secret@example.com/") is None


def test_catalog_only_documented_candidates(tmp_path):
    import sqlite3
    mass=tmp_path/'documentary-mass.sqlite3'
    with sqlite3.connect(mass) as c:
        c.executescript("""CREATE TABLE episode_review(episode_id TEXT, family TEXT,start_day TEXT,end_day TEXT,verdict TEXT,near_identity_count INT,checked_at TEXT);
        CREATE TABLE leads(episode_id TEXT,canonical_url TEXT,source TEXT,title TEXT,published TEXT,identity_basis TEXT,verdict TEXT,has_full_text INT,publication_offset_days INT);
        INSERT INTO episode_review VALUES('private-episode','gap_episode','2026-09-10','2026-09-11','identity_without_incident_context',1,'2026-12-24'),('unsourced','gap_episode','2026-09-10','2026-09-11','identity_without_incident_context',1,'2026-12-24');
        INSERT INTO leads VALUES('private-episode','https://example.org/article','gcaptain','Public article','2026-09-11','name','identity_without_incident_context',1,1),('private-episode','https://example.org/article','gcaptain','Duplicate','2026-09-11','name','identity_without_incident_context',1,1),('unsourced','https://user:secret@example.org/article','gcaptain','Bad','2026-09-11','name','identity_without_incident_context',1,1);""")
    intel=tmp_path/'documentary-intel.sqlite3'
    with sqlite3.connect(intel) as c:
        c.executescript("""CREATE TABLE record_review(subject TEXT,receipt_day TEXT,verdict TEXT,external_context_count INT); CREATE TABLE document_context(subject TEXT,public_url TEXT,publication_day TEXT,source TEXT,grade TEXT,topics TEXT);
        INSERT INTO record_review VALUES('private-subject','2026-09-11','near_name_documentary_context_review',1),('private-subject','2026-09-11','near_name_documentary_context_review',1),('unlinked','2026-09-11','near_name_documentary_context_review',1);
        INSERT INTO document_context VALUES('private-subject','https://example.org/report','2026-09-12','maib','name_text_or_feature','[]'),('unlinked','https://example.org/late','2026-10-12','maib','name_text_or_feature','[]');""")
    data=m.documentary_catalog(tmp_path)
    assert len(data['episodes'])==1 and len(data['intel_groups'])==1
    assert len(data['episodes'][0]['sources'])==1
    assert data['episodes'][0]['status']=='candidate_only'
    assert data['intel_groups'][0]['sources'][0]['tier']=='institutional'
    assert 'private-episode' not in str(data) and 'private-subject' not in str(data)

def test_geography_filters_precision_and_membership(tmp_path):
    import json
    p=tmp_path/'research-dossiers-geography-private.json'
    p.write_text(json.dumps({'schema':'seacommons-research-geography-v1','episode_locations':{
        'EP-good':{'lat':37.5,'lon':24.5,'precision':'1_degree_cell','basis':'public_historical_observation'},
        'EP-exact':{'lat':37.1234,'lon':24.1234,'precision':'1_degree_cell','basis':'public_historical_observation'},
        'EP-not-member':{'lat':37.5,'lon':24.5,'precision':'1_degree_cell','basis':'public_historical_observation'},
        'EP-other-basis':{'lat':37.5,'lon':24.5,'precision':'1_degree_cell','basis':'unverified'}}}))
    geo=m.read_geography(tmp_path,{'EP-good','EP-exact','EP-other-basis'})
    assert geo['status']=='available'
    assert list(geo['episode_locations'])==['EP-good']
    assert m.read_geography(tmp_path/'missing',{'EP-good'})['status']=='unavailable'

def test_editorial_worker_only_explicit_reviewed_identity(tmp_path):
    import sqlite3
    mass=tmp_path/'documentary-mass.sqlite3'
    with sqlite3.connect(mass) as c:
        c.executescript("""CREATE TABLE episode_review(episode_id TEXT,family TEXT,start_day TEXT,checked_at TEXT,version TEXT);
        CREATE TABLE leads(episode_id TEXT,canonical_url TEXT,source TEXT,published TEXT,verdict TEXT,has_full_text INT,publication_offset_days INT,identity_basis TEXT);
        INSERT INTO episode_review VALUES('private-typed','gap_episode','2026-10-14','2026-12-24','5.0'),('private-weak','gap_episode','2026-10-14','2026-12-24','5.0'),('private-unknown','gap_episode','2026-10-14','2026-12-24','5.0');
        INSERT INTO leads VALUES('private-typed','https://en.portnews.ru/news/398135/','portnews','2026-10-12','identity_title_context_review',1,-2,'typed'),('private-weak','https://en.portnews.ru/news/398135/','portnews','2026-10-12','identity_title_context_review',1,-2,'name'),('private-unknown','https://example.org/new','unknown','2026-10-12','identity_title_context_review',1,-2,'typed');""")
    selected=m.read_editorial_selection(tmp_path, reviewed_path=tmp_path/'unavailable.json')
    assert len(selected)==1 and selected[0]['status']=='typed_identity_lead'
    assert selected[0]['classification']=='identity_title_context_review'
    assert selected[0]['worker'] is True
    assert 'private-typed' not in str(selected)
    assert 'private-weak' not in str(selected)
