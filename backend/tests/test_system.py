"""Unit tests for the Disaster Management & Emergency Resource Allocation backend."""

from pathlib import Path
import sys
import tempfile
import unittest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from system import DisasterManagementSystem  # noqa: E402
from validator import FileManagementError, InvalidRequestError  # noqa: E402


class TestDisasterManagementSystem(unittest.TestCase):
    def setUp(self) -> None:
        self.system = DisasterManagementSystem()

    def test_priority_ordering_and_tie_breaker(self) -> None:
        prioritized = self.system.get_priority_list()
        # REQ-002 (Critical, seq 2) and REQ-004 (Critical, seq 4) come before High and Normal
        self.assertEqual([r.request_id for r in prioritized], ["REQ-002", "REQ-004", "REQ-003", "REQ-001"])

    def test_validation_rejects_invalid_request(self) -> None:
        with self.assertRaises(InvalidRequestError) as ctx:
            self.system.submit_request(
                {
                    "report_id": "REP-9999-00",
                    "location_code": "LOC-99",
                    "contact_phone": "123",
                    "resource_category": "Food",
                    "quantity": -10,
                    "urgency": "Critical",
                }
            )
        self.assertGreaterEqual(len(ctx.exception.errors), 4)

    def test_partial_allocation_and_stock_tracking(self) -> None:
        # Medicines starts with 180; REQ-002 needs 120 (Confirmed), REQ-004 needs 90 (Partial: 60 allocated, 30 remaining)
        first = self.system.process_next_priority_request()
        self.assertIsNotNone(first)
        self.assertEqual(first["allocation"]["status"], "Confirmed")
        self.assertEqual(first["available_after"], 60)

        second = self.system.process_next_priority_request()
        self.assertIsNotNone(second)
        self.assertEqual(second["allocation"]["status"], "Partial")
        self.assertEqual(second["allocation"]["quantity_allocated"], 60)
        self.assertEqual(second["allocation"]["remaining_requirement"], 30)
        self.assertEqual(second["available_after"], 0)

    def test_pandas_numpy_analytics(self) -> None:
        state = self.system.get_full_state()
        analytics = state["analytics"]
        self.assertEqual(analytics["total_affected_population"], 1000)
        self.assertEqual(analytics["total_food_required"], 1000)
        self.assertEqual(analytics["total_water_required"], 2000)
        self.assertEqual(analytics["shortages"]["Water"], 600)

    def test_file_exception_handling_preserves_state(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            missing_path = Path(tmpdir) / "does_not_exist.json"
            with self.assertRaises(FileManagementError):
                self.system.load_records_from_file(missing_path)

            saved_path = Path(tmpdir) / "summary.json"
            self.system.save_report_to_file(saved_path)
            loaded = self.system.load_records_from_file(saved_path)
            self.assertIn("reports", loaded)
            self.assertEqual(len(loaded["reports"]), 2)


if __name__ == "__main__":
    unittest.main()
