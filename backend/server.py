"""HTTP server and REST API for the Disaster Management System Visualizer.

Serves the frontend static assets and provides JSON API endpoints backed by
Python, Pandas, and NumPy without requiring external web-framework packages.
"""

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import mimetypes
from pathlib import Path
import sys
import zipfile

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
FRONTEND_DIR = PROJECT_ROOT / "frontend"
DATA_DIR = BACKEND_DIR / "data"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from system import DisasterManagementSystem  # noqa: E402
from validator import FileManagementError, InvalidRequestError  # noqa: E402

SYSTEM = DisasterManagementSystem()


def build_source_zip_bytes() -> bytes:
    """Create an in-memory zip archive containing frontend, backend, and docs."""
    buffer = io.BytesIO()
    include_dirs = [PROJECT_ROOT / "frontend", PROJECT_ROOT / "backend"]
    include_files = [PROJECT_ROOT / "README.md", PROJECT_ROOT / "requirements.txt"]

    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in include_files:
            if file_path.exists():
                zf.write(file_path, arcname=file_path.name)
        for directory in include_dirs:
            if not directory.exists():
                continue
            for item in directory.rglob("*"):
                if item.is_file() and "__pycache__" not in item.parts:
                    zf.write(item, arcname=str(item.relative_to(PROJECT_ROOT)))
    return buffer.getvalue()


class VisualizerHandler(BaseHTTPRequestHandler):
    """Handles static frontend serving and JSON REST API requests."""

    server_version = "DisasterVisualizerHTTP/1.0"

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        route = self.path.split("?", 1)[0]

        if route == "/api/state":
            self._send_json(HTTPStatus.OK, SYSTEM.get_full_state())
            return

        if route == "/api/download-source":
            zip_bytes = build_source_zip_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="disaster-management-visualizer.zip"')
            self.send_header("Content-Length", str(len(zip_bytes)))
            self.end_headers()
            self.wfile.write(zip_bytes)
            return

        # Serve frontend static files
        rel_path = "index.html" if route in ("/", "") else route.lstrip("/")
        target = (FRONTEND_DIR / rel_path).resolve()
        if not str(target).startswith(str(FRONTEND_DIR.resolve())) or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        mime_type, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        try:
            if route == "/api/requests":
                body = self._read_json_body()
                created = SYSTEM.submit_request(body)
                self._send_json(HTTPStatus.CREATED, {"request": created.to_dict(), "state": SYSTEM.get_full_state()})
                return

            if route == "/api/process-next":
                result = SYSTEM.process_next_priority_request()
                self._send_json(HTTPStatus.OK, {"processed": result, "state": SYSTEM.get_full_state()})
                return

            if route == "/api/stock":
                body = self._read_json_body()
                category = str(body.get("category", ""))
                delta = int(body.get("delta", 0))
                updated = SYSTEM.adjust_stock(category, delta)
                self._send_json(HTTPStatus.OK, {"stock": updated.to_dict(), "state": SYSTEM.get_full_state()})
                return

            if route == "/api/alerts/toggle-outage":
                weather = SYSTEM.weather_monitor.toggle_simulated_outage()
                self._send_json(HTTPStatus.OK, {"weather": weather, "state": SYSTEM.get_full_state()})
                return

            if route == "/api/simulate-file-error":
                try:
                    SYSTEM.load_records_from_file(DATA_DIR / "missing_backup_records.json")
                except FileManagementError as exc:
                    self._send_json(HTTPStatus.OK, {"handled_error": str(exc), "state": SYSTEM.get_full_state()})
                    return

            if route == "/api/save-report":
                saved_path = SYSTEM.save_report_to_file(DATA_DIR / "emergency_status_summary.json")
                self._send_json(HTTPStatus.OK, {"saved_to": str(saved_path), "state": SYSTEM.get_full_state()})
                return

            if route == "/api/reset":
                SYSTEM.reset()
                self._send_json(HTTPStatus.OK, {"state": SYSTEM.get_full_state()})
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Unknown API route")
        except InvalidRequestError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"errors": exc.errors})
        except (ValueError, KeyError, json.JSONDecodeError) as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"errors": [str(exc)]})

    def log_message(self, format: str, *args: object) -> None:
        # Keep console output concise
        print(f"[API] {self.address_string()} - {format % args}")


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    """Start the local HTTP server for the frontend and Python API."""
    httpd = ThreadingHTTPServer((host, port), VisualizerHandler)
    print(f"Disaster Management Visualizer running at http://{host}:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        httpd.server_close()


if __name__ == "__main__":
    run_server()
