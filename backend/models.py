"""Core data records for the Disaster Management & Emergency Resource Allocation System.

Implements the seven core record entities defined in Section 3.1 of the project report.
"""

from dataclasses import asdict, dataclass
from typing import Any, Dict


URGENCY_PRIORITY: Dict[str, int] = {
    "Critical": 1,
    "High": 2,
    "Normal": 3,
}


@dataclass
class DisasterReport:
    """Main record for a verified disaster incident."""

    report_id: str
    disaster_type: str
    date: str
    description: str
    status: str = "Active"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class AffectedLocation:
    """Identifies an impacted area and its baseline resource requirements."""

    location_code: str
    name: str
    population_affected: int
    food_required: int
    water_required: int
    medicines_required: int
    allocated_total: int = 0
    location_status: str = "High Alert"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class RescueTeam:
    """Supports rescue-team coordination and deployment tracking."""

    team_id: str
    team_details: str
    contact: str
    linked_location: str
    availability: str = "Available"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class EmergencyContact:
    """Stores validated coordination contact information."""

    contact_id: str
    name: str
    phone: str
    linked_location: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class EmergencyRequest:
    """Records an emergency relief request and its priority metadata."""

    request_id: str
    report_id: str
    location_code: str
    resource_category: str
    quantity: int
    urgency: str
    submitted_at: str
    sequence_num: int
    contact_phone: str
    status: str = "Pending"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class ResourceStock:
    """Tracks relief material availability by category."""

    resource_id: str
    resource_name: str
    available_quantity: int
    unit: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class AllocationRecord:
    """Traceable record linking a processed request to issued stock."""

    allocation_id: str
    report_id: str
    location_code: str
    request_id: str
    resource_id: str
    resource_category: str
    quantity_requested: int
    quantity_allocated: int
    remaining_requirement: int
    status: str
    timestamp: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
