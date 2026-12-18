import unittest
from uuid import uuid4

from app.scanner import _SCAN_ACTIVITY_LIMIT, list_scan_activity, record_scan_activity


class ScanActivityTests(unittest.TestCase):
    def test_activity_is_ordered_and_keeps_only_recent_events(self) -> None:
        scan_id = str(uuid4())

        for index in range(_SCAN_ACTIVITY_LIMIT + 2):
            record_scan_activity(scan_id, f"Step {index}")

        events = list_scan_activity(scan_id)

        self.assertEqual(len(events), _SCAN_ACTIVITY_LIMIT)
        self.assertEqual(events[0]["message"], "Step 2")
        self.assertEqual(events[-1]["message"], f"Step {_SCAN_ACTIVITY_LIMIT + 1}")
        self.assertTrue(events[0]["created_at"])


if __name__ == "__main__":
    unittest.main()
