# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest
try:
    from core.evidence.research_quality import radio_quality, satellite_quality, nearest_replay_index
except ModuleNotFoundError:
    from research_quality import radio_quality, satellite_quality, nearest_replay_index


class QualityTests(unittest.TestCase):
    def test_missing_coordinates_never_ready(self):
        r = radio_quality([{"kind":"dsc","category":"safety","mmsi":"123456789",
                            "observed_at":"2026-01-01T10:00:00Z"}])
        self.assertEqual(r["counts"]["positional_review_prerequisites"], 0)

    def test_invalid_coordinate_and_unknown_category(self):
        r = radio_quality([{"kind":"dsc","category":"unknown","mmsi":"123456789",
                            "latitude":91,"longitude":0,"observed_at":"2026-01-01T10:00:00Z"}])
        self.assertEqual(r["counts"]["missing_or_invalid_position"], 1)
        self.assertEqual(r["counts"]["unclassified_category"], 1)

    def test_nearest_not_last(self):
        p = [{"ts":t,"lat":1,"lon":1} for t in
             ["2026-01-01T10:01:00Z","2026-01-01T10:20:00Z"]]
        self.assertEqual(nearest_replay_index(p,"2026-01-01T10:00:00Z",
                                             "2026-01-02T00:00:00Z"),0)

    def test_cutoff_and_naive_time(self):
        p = [{"ts":"2026-01-01T10:01:00Z","lat":1,"lon":1},
             {"ts":"2026-01-01T10:00:00","lat":1,"lon":1}]
        self.assertIsNone(nearest_replay_index(p,"2026-01-01T10:00:00Z",
                                              "2026-01-01T10:00:00Z"))

    def test_tie_prefers_earlier(self):
        p = [{"ts":t,"lat":1,"lon":1} for t in
             ["2026-01-01T10:01:00Z","2026-01-01T09:59:00Z"]]
        self.assertEqual(nearest_replay_index(p,"2026-01-01T10:00:00Z",
                                             "2026-01-02T00:00:00Z"),1)

    def test_scene_is_not_point_detection(self):
        r = satellite_quality([{"type":"satellite","at":"2026-01-01T00:00:00Z",
                                "geometry":{"type":"Polygon"},
                                "properties":{"evidence_role":"corroboration","association_status":"strong",
                                              "episode_id":"synthetic","provenance":{"temporal_precision":"day"}}}])
        self.assertEqual(r["counts"]["corroboration_metadata_inconsistent"],1)

    def test_provider_match_still_needs_review(self):
        r = satellite_quality([{"type":"satellite","at":"2026-01-01T00:00:00Z",
                                "geometry":{"type":"Point","coordinates":[1,1]},
                                "properties":{"evidence_role":"corroboration","association_status":"strong",
                                              "episode_id":"synthetic","sensor_type":"sar"}}])
        self.assertEqual(r["counts"]["corroboration_requires_original_asset_and_lineage_review"],1)

    def test_metadata_contains_no_identifiers(self):
        r = radio_quality([{"kind":"dsc","mmsi":"123456789","observation_id":"private-id"}])
        self.assertNotIn("123456789",str(r))
        self.assertNotIn("private-id",str(r))


if __name__ == "__main__":
    unittest.main()
