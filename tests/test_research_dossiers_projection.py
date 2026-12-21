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
