# Disaster Management & Emergency Resource Allocation System — Visualizer (Group 8)

Full-stack **Python (Pandas + NumPy)** backend and **HTML/CSS/JS** interactive visualizer based on the Group 8 Project Report.

## Project Structure

```text
disaster-management-visualizer/
├── backend/
│   ├── analytics.py        # Pandas DataFrame & NumPy array requirement/shortage analysis
│   ├── models.py           # 7 core record dataclasses (Section 3.1)
│   ├── server.py           # Built-in Python HTTP server, REST API & .zip source download
│   ├── system.py           # FIFO queue, priority-based list, stock-checked allocator & file I/O
│   ├── validator.py        # Field validation & custom exception classes (Section 7)
│   ├── weather_alerts.py   # Permitted public weather/disaster alert retrieval & status (Section 6)
│   └── tests/
│       └── test_system.py  # Unit tests
├── frontend/
│   ├── index.html          # Standalone / API-connected visualizer dashboard
│   ├── styles.css          # Themeable CSS (dark & light mode, zero external CDN dependencies)
│   └── app.js              # Interactive workflow, queue/priority simulator, canvas chart & reports
├── requirements.txt        # pandas, numpy
└── README.md
```

## Quick Start (Python Backend + Frontend)

1. Ensure Python 3, `pandas`, and `numpy` are installed:
   ```bash
   pip install -r requirements.txt
   ```
2. Run the unit tests:
   ```bash
   py -m unittest discover -s backend/tests -v
   ```
   *(On macOS/Linux, use `python3` instead of `py`.)*
3. Start the server:
   ```bash
   py backend/server.py
   ```
4. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.
   - Click **Download Code (.zip)** in the header at any time to download a packaged copy of the frontend and backend.
   - You can also open `frontend/index.html` directly in a browser in **Standalone Browser Mode** without starting the server.
