# SPDX-License-Identifier: AGPL-3.0-or-later
import unittest
from datetime import datetime
try:
    from core.evidence.ais_archive_quality import field_state, audit
except ModuleNotFoundError:
    from ais_archive_quality import field_state, audit


class AISArchiveQualityTests(unittest.TestCase):
    def test_sentinels_not_invalid(self):
        for field,value in (("sog",102.3),("cog",360),("heading",511)):
            self.assertEqual(field_state(field,value),"unavailable")

    def test_speed_censored(self):
        self.assertEqual(field_state("sog",102.2),"upper_censored")
        self.assertEqual(field_state("sog",102.1),"valid")

    def test_missing_and_invalid(self):
        for value in (None,float("nan")):
            self.assertEqual(field_state("heading",value),"missing")
        for value in (True,float("inf"),"0",361,-1):
            self.assertEqual(field_state("cog",value),"invalid")

    def test_coverage_and_time_provenance(self):
        t = datetime(2026,1,1)
        result = audit([{"ts":t,"received_at":t,"source":"synthetic"}]*2)
        self.assertEqual(result["distinct_archive_calendar_days"],1)
        self.assertIn("latency_not_independently_established",result["limitations"])
        self.assertIn("timezone_requires_export_contract",result["limitations"])
        self.assertFalse(result["ready_for_cross_modal_validation"])
        self.assertNotIn("synthetic",str(result))


if __name__ == "__main__":
    unittest.main()
