"""Validation and exception handling for the Disaster Management System.

Implements Section 7.1-7.5: validation of emergency contact numbers, location codes,
report identifiers, positive request quantities, and structured exceptions.
"""

import re
from typing import Dict, List


class InvalidRequestError(ValueError):
    """Raised when an emergency request fails one or more validation checks."""

    def __init__(self, errors: List[str]) -> None:
        self.errors = errors
        super().__init__("; ".join(errors))


class UnavailableResourceError(RuntimeError):
    """Raised when requested stock is completely unavailable for allocation."""


class FileManagementError(IOError):
    """Raised on missing, unreadable, or malformed record/report files."""


PHONE_PATTERN = re.compile(r"^[+\d\s\-()]{8,20}$")
LOCATION_PATTERN = re.compile(r"^LOC-\d{2,4}$")
REPORT_PATTERN = re.compile(r"^REP-\d{4}-\d{2}$")


def validate_phone_number(phone: str) -> List[str]:
    """Validate permitted characters and digit count (10-15 digits)."""
    cleaned = (phone or "").strip()
    if not cleaned:
        return ["Emergency contact number cannot be blank."]
    if not PHONE_PATTERN.match(cleaned):
        return ["Emergency contact number contains invalid characters or invalid length."]
    digits = re.sub(r"\D", "", cleaned)
    if not (10 <= len(digits) <= 15):
        return ["Emergency contact number must contain between 10 and 15 digits."]
    return []


def validate_request_payload(
    payload: Dict[str, object],
    valid_report_ids: set,
    valid_location_codes: set,
    valid_categories: set,
    valid_urgencies: set,
) -> Dict[str, object]:
    """Validate incoming request fields and return normalized data or raise InvalidRequestError."""
    errors: List[str] = []

    report_id = str(payload.get("report_id", "")).strip().upper()
    location_code = str(payload.get("location_code", "")).strip().upper()
    phone = str(payload.get("contact_phone", "")).strip()
    category = str(payload.get("resource_category", "")).strip()
    urgency = str(payload.get("urgency", "Normal")).strip()

    if not report_id or not REPORT_PATTERN.match(report_id):
        errors.append("Report identifier must match format REP-YYYY-NN (e.g. REP-2026-01).")
    elif report_id not in valid_report_ids:
        errors.append(f"Report identifier '{report_id}' does not exist in disaster reports.")

    if not location_code or not LOCATION_PATTERN.match(location_code):
        errors.append("Location code must match format LOC-NN (e.g. LOC-01).")
    elif location_code not in valid_location_codes:
        errors.append(f"Location code '{location_code}' is not registered in affected locations.")

    errors.extend(validate_phone_number(phone))

    if category not in valid_categories:
        errors.append(f"Resource category '{category}' is not supported.")

    if urgency not in valid_urgencies:
        errors.append(f"Urgency level '{urgency}' must be Critical, High, or Normal.")

    raw_qty = payload.get("quantity")
    qty = 0
    try:
        qty_float = float(raw_qty)  # type: ignore[arg-type]
        if not qty_float.is_integer() or qty_float <= 0:
            errors.append("Request quantity must be a whole number greater than zero.")
        else:
            qty = int(qty_float)
    except (TypeError, ValueError):
        errors.append("Request quantity must be a valid numeric value greater than zero.")

    if errors:
        raise InvalidRequestError(errors)

    return {
        "report_id": report_id,
        "location_code": location_code,
        "contact_phone": phone,
        "resource_category": category,
        "quantity": qty,
        "urgency": urgency,
    }
