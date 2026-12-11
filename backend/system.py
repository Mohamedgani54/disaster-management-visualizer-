"""Core Disaster Management & Emergency Resource Allocation System engine.

Coordinates FIFO queue intake, priority-based request ordering, stock-checked
resource allocation, Pandas/NumPy analytics, external weather alerts, and safe
file persistence.
"""

from collections import deque
from datetime import datetime
import json
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional

from analytics import compute_numpy_summary
from models import (
    URGENCY_PRIORITY,
    AffectedLocation,
    AllocationRecord,
    DisasterReport,
    EmergencyContact,
    EmergencyRequest,
    RescueTeam,
    ResourceStock,
)
from validator import FileManagementError, validate_request_payload
from weather_alerts import WeatherAlertMonitor


class DisasterManagementSystem:
    """In-memory and file-backed operational engine for Group 8's project."""

    def __init__(self, data_file: Optional[Path] = None) -> None:
        self.data_file = data_file
        self.weather_monitor = WeatherAlertMonitor()
        self.failed_operations: List[Dict[str, str]] = []
        self.reset()

    def reset(self) -> None:
        """Restore the illustrative baseline dataset from the project report."""
        self.reports: Dict[str, DisasterReport] = {
            "REP-2026-01": DisasterReport(
                report_id="REP-2026-01",
                disaster_type="Coastal Flood",
                date="2026-12-10",
                description="Heavy tidal surge impacting coastal wards.",
                status="Active",
            ),
            "REP-2026-02": DisasterReport(
                report_id="REP-2026-02",
                disaster_type="Landslide",
                date="2026-12-10",
                description="Slope movement along hillside access road.",
                status="Active",
            ),
        }

        self.locations: Dict[str, AffectedLocation] = {
            "LOC-01": AffectedLocation("LOC-01", "North Harbor", 450, 450, 900, 120, 200, "High Alert"),
            "LOC-02": AffectedLocation("LOC-02", "Riverbend Ward", 300, 300, 600, 90, 0, "High Alert"),
            "LOC-03": AffectedLocation("LOC-03", "Hillcrest Sector", 250, 250, 500, 80, 0, "Monitoring"),
        }

        self.teams: List[RescueTeam] = [
            RescueTeam("TEAM-A1", "Swift Water Rescue (12 personnel)", "+91-9845011223", "LOC-01", "Deployed"),
            RescueTeam("TEAM-B2", "Medical Triage Unit (8 personnel)", "+91-9845022334", "LOC-02", "Available"),
            RescueTeam("TEAM-C3", "Slope & Debris Clearance (10 personnel)", "+91-9845033445", "LOC-03", "Deployed"),
        ]

        self.contacts: List[EmergencyContact] = [
            EmergencyContact("CON-101", "Asha Rao", "+91-9845011223", "LOC-01"),
            EmergencyContact("CON-102", "Vikram Nair", "+91-9845022334", "LOC-02"),
            EmergencyContact("CON-103", "Meera Iyer", "+91-9845033445", "LOC-03"),
        ]

        self.stock: Dict[str, ResourceStock] = {
            "Food": ResourceStock("RES-FOOD", "Food", 850, "units"),
            "Water": ResourceStock("RES-WTR", "Water", 1400, "units"),
            "Medicines": ResourceStock("RES-MED", "Medicines", 180, "kits"),
            "Other relief materials": ResourceStock("RES-OTH", "Other relief materials", 320, "packs"),
        }

        self.fifo_queue: Deque[EmergencyRequest] = deque(
            [
                EmergencyRequest("REQ-001", "REP-2026-01", "LOC-01", "Water", 500, "Normal", "14:05:10", 1, "+91-9845011223"),
                EmergencyRequest("REQ-002", "REP-2026-01", "LOC-02", "Medicines", 120, "Critical", "14:07:22", 2, "+91-9845022334"),
                EmergencyRequest("REQ-003", "REP-2026-02", "LOC-03", "Food", 300, "High", "14:09:05", 3, "+91-9845033445"),
                EmergencyRequest("REQ-004", "REP-2026-01", "LOC-01", "Medicines", 90, "Critical", "14:11:40", 4, "+91-9845011223"),
            ]
        )

        self.allocations: List[AllocationRecord] = [
            AllocationRecord(
                allocation_id="ALC-100",
                report_id="REP-2026-01",
                location_code="LOC-01",
                request_id="REQ-000",
                resource_id="RES-FOOD",
                resource_category="Food",
                quantity_requested=200,
                quantity_allocated=200,
                remaining_requirement=0,
                status="Confirmed",
                timestamp="14:02:18",
            )
        ]

        self.next_seq = 5
        self.next_alloc_num = 101
        if self.weather_monitor.simulated_outage:
            self.weather_monitor.toggle_simulated_outage()

    def get_priority_list(self) -> List[EmergencyRequest]:
        """Return pending requests sorted by urgency rank, then submission sequence (Section 3.3)."""
        return sorted(
            self.fifo_queue,
            key=lambda req: (URGENCY_PRIORITY[req.urgency], req.sequence_num),
        )

    def submit_request(self, payload: Dict[str, Any]) -> EmergencyRequest:
        """Validate and enqueue a new emergency request (Sections 4.1 & 7.1)."""
        cleaned = validate_request_payload(
            payload=payload,
            valid_report_ids=set(self.reports.keys()),
            valid_location_codes=set(self.locations.keys()),
            valid_categories=set(self.stock.keys()),
            valid_urgencies=set(URGENCY_PRIORITY.keys()),
        )

        req_id = f"REQ-{self.next_seq:03d}"
        now_str = datetime.now().strftime("%H:%M:%S")
        request = EmergencyRequest(
            request_id=req_id,
            report_id=str(cleaned["report_id"]),
            location_code=str(cleaned["location_code"]),
            resource_category=str(cleaned["resource_category"]),
            quantity=int(cleaned["quantity"]),
            urgency=str(cleaned["urgency"]),
            submitted_at=now_str,
            sequence_num=self.next_seq,
            contact_phone=str(cleaned["contact_phone"]),
        )
        self.next_seq += 1
        self.fifo_queue.append(request)

        loc = self.locations[request.location_code]
        if request.resource_category == "Food":
            loc.food_required += request.quantity
        elif request.resource_category == "Water":
            loc.water_required += request.quantity
        elif request.resource_category == "Medicines":
            loc.medicines_required += request.quantity

        return request

    def process_next_priority_request(self) -> Optional[Dict[str, Any]]:
        """Process the highest-priority pending request using Section 4.4 allocation procedure."""
        prioritized = self.get_priority_list()
        if not prioritized:
            return None

        target = prioritized[0]
        # Remove target from FIFO deque while preserving remaining arrival order
        self.fifo_queue = deque(req for req in self.fifo_queue if req.request_id != target.request_id)

        stock_item = self.stock[target.resource_category]
        available_before = stock_item.available_quantity
        allocated_qty = min(available_before, target.quantity)
        remaining_qty = target.quantity - allocated_qty

        stock_item.available_quantity -= allocated_qty
        self.locations[target.location_code].allocated_total += allocated_qty

        if allocated_qty == 0:
            alloc_status = "Shortage (Unavailable)"
        elif remaining_qty > 0:
            alloc_status = "Partial"
        else:
            alloc_status = "Confirmed"

        alloc_id = f"ALC-{self.next_alloc_num}"
        self.next_alloc_num += 1
        record = AllocationRecord(
            allocation_id=alloc_id,
            report_id=target.report_id,
            location_code=target.location_code,
            request_id=target.request_id,
            resource_id=stock_item.resource_id,
            resource_category=target.resource_category,
            quantity_requested=target.quantity,
            quantity_allocated=allocated_qty,
            remaining_requirement=remaining_qty,
            status=alloc_status,
            timestamp=datetime.now().strftime("%H:%M:%S"),
        )
        self.allocations.insert(0, record)

        return {
            "request": target.to_dict(),
            "allocation": record.to_dict(),
            "available_before": available_before,
            "available_after": stock_item.available_quantity,
            "unit": stock_item.unit,
        }

    def adjust_stock(self, category: str, delta: int) -> ResourceStock:
        """Adjust stock balance safely without allowing negative stock."""
        if category not in self.stock:
            raise ValueError(f"Unknown resource category: {category}")
        item = self.stock[category]
        item.available_quantity = max(0, item.available_quantity + int(delta))
        return item

    def load_records_from_file(self, path: Path) -> Dict[str, Any]:
        """Safely read JSON records with explicit exception handling (Sections 7.4 & 7.5)."""
        try:
            if not path.exists():
                raise FileManagementError(f"File '{path.name}' was not found; existing valid records preserved.")
            content = path.read_text(encoding="utf-8")
            parsed = json.loads(content)
            if not isinstance(parsed, dict) or "reports" not in parsed:
                raise FileManagementError(f"File '{path.name}' has an invalid format; existing records preserved.")
            return parsed
        except (OSError, json.JSONDecodeError, FileManagementError) as exc:
            msg = str(exc) if isinstance(exc, FileManagementError) else f"Read error on '{path.name}': {exc}"
            self.failed_operations.append({"operation": "read", "message": msg, "time": datetime.now().strftime("%H:%M:%S")})
            raise FileManagementError(msg) from exc

    def save_report_to_file(self, path: Path) -> Path:
        """Validate and write emergency status summary JSON safely."""
        try:
            payload = self.get_full_state()
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = path.with_suffix(".tmp")
            tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            tmp_path.replace(path)
            return path
        except OSError as exc:
            msg = f"Failed to write report file '{path.name}'; existing files were not overwritten."
            self.failed_operations.append({"operation": "write", "message": msg, "time": datetime.now().strftime("%H:%M:%S")})
            raise FileManagementError(msg) from exc

    def get_full_state(self) -> Dict[str, Any]:
        """Return complete system snapshot for API responses and operational reports."""
        analytics = compute_numpy_summary(list(self.locations.values()), self.stock)
        return {
            "generated_at": datetime.now().isoformat(timespec="seconds"),
            "reports": [r.to_dict() for r in self.reports.values()],
            "locations": [l.to_dict() for l in self.locations.values()],
            "teams": [t.to_dict() for t in self.teams],
            "contacts": [c.to_dict() for c in self.contacts],
            "stock": {k: v.to_dict() for k, v in self.stock.items()},
            "fifo_queue": [r.to_dict() for r in self.fifo_queue],
            "priority_list": [r.to_dict() for r in self.get_priority_list()],
            "allocations": [a.to_dict() for a in self.allocations],
            "analytics": analytics,
            "weather": self.weather_monitor.get_status_payload(),
            "failed_operations": self.failed_operations[-5:],
        }
