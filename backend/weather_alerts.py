"""External Weather Alerts and Disaster Updates module.

Implements Section 6.1-6.5: retrieves public alerts from permitted sources,
tracks retrieval status/timestamps, and keeps external advisories distinct from
verified internal disaster reports.
"""

from datetime import datetime
import json
from typing import Any, Dict, List, Optional
from urllib.error import URLError
from urllib.request import Request, urlopen


DEFAULT_ALERTS: List[Dict[str, str]] = [
    {
        "title": "Heavy Coastal Rainfall Advisory",
        "description": "Sustained rainfall expected along coastal wards; monitor drainage and low-lying sectors.",
        "source": "National Meteorological Feed (Permitted)",
        "region": "North Harbor (LOC-01)",
        "published": "13:45 IST",
        "category": "Orange Alert",
    },
    {
        "title": "Upstream Reservoir Release Notice",
        "description": "Controlled spillway discharge scheduled; riverfront wards advised to stay on watch.",
        "source": "State Water Authority Bulletin (Permitted)",
        "region": "Riverbend Ward (LOC-02)",
        "published": "14:00 IST",
        "category": "Watch",
    },
]


class WeatherAlertMonitor:
    """Manages retrieval and status tracking for permitted public weather/disaster updates."""

    def __init__(self, permitted_feed_url: Optional[str] = None) -> None:
        self.permitted_feed_url = permitted_feed_url
        self.simulated_outage = False
        self.last_checked = datetime.now().strftime("%H:%M:%S IST")
        self.retrieval_ok = True
        self.status_message = "Retrieved successfully"
        self.alerts: List[Dict[str, str]] = [dict(a) for a in DEFAULT_ALERTS]

    def toggle_simulated_outage(self) -> Dict[str, Any]:
        """Toggle simulated external source outage while preserving internal records."""
        self.simulated_outage = not self.simulated_outage
        self.last_checked = datetime.now().strftime("%H:%M:%S IST")
        if self.simulated_outage:
            self.retrieval_ok = False
            self.status_message = "External source unavailable (internal records preserved)"
        else:
            self.retrieval_ok = True
            self.status_message = "Retrieved successfully"
        return self.get_status_payload()

    def fetch_from_permitted_url(self, url: str, timeout_sec: float = 3.0) -> Dict[str, Any]:
        """Attempt to fetch alerts from a permitted public JSON endpoint safely."""
        self.last_checked = datetime.now().strftime("%H:%M:%S IST")
        try:
            req = Request(url, headers={"User-Agent": "DisasterManagementSystem-Group8/1.0"})
            with urlopen(req, timeout=timeout_sec) as resp:
                raw = resp.read().decode("utf-8")
                data = json.loads(raw)
            if not isinstance(data, list):
                raise ValueError("Unexpected alert feed format.")
            parsed: List[Dict[str, str]] = []
            for item in data[:10]:
                parsed.append(
                    {
                        "title": str(item.get("title", "Public Weather Advisory")),
                        "description": str(item.get("description", "")),
                        "source": str(item.get("source", url)),
                        "region": str(item.get("region", "Regional")),
                        "published": str(item.get("published", self.last_checked)),
                        "category": str(item.get("category", "Advisory")),
                    }
                )
            self.alerts = parsed
            self.retrieval_ok = True
            self.status_message = "Retrieved successfully from permitted feed"
        except (URLError, TimeoutError, ValueError, OSError) as exc:
            # Section 6.3 & 6.5: report unavailability clearly without overwriting existing records
            self.retrieval_ok = False
            self.status_message = f"Source unavailable ({type(exc).__name__}); existing records preserved"
        return self.get_status_payload()

    def get_status_payload(self) -> Dict[str, Any]:
        return {
            "retrieval_ok": self.retrieval_ok,
            "simulated_outage": self.simulated_outage,
            "last_checked": self.last_checked,
            "status_message": self.status_message,
            "alerts": [] if self.simulated_outage else self.alerts,
        }
