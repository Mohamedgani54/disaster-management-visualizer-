(function () {
  const WORKFLOW_STEPS = [
    {
      step: 1,
      title: "Enter disaster report & affected-location details",
      module: "Disaster report management & Affected locations",
      output: "Incident and location records",
      users: "Disaster management staff",
      records: ["Disaster report", "Affected location"],
      targetTab: "workflow",
      detail: "Staff create a verified Disaster Report (Report ID, disaster type, date, description, status) and register Affected Locations (Location code, area name, population affected)."
    },
    {
      step: 2,
      title: "Maintain rescue-team & emergency-contact details",
      module: "Rescue-team management & Emergency contacts",
      output: "Team and contact records",
      users: "Rescue-team coordinators",
      records: ["Rescue team", "Emergency contact"],
      targetTab: "reports",
      detail: "Coordinators maintain Team IDs, availability/deployment status, and validated emergency contact numbers linked to affected locations."
    },
    {
      step: 3,
      title: "Receive, validate & register emergency requests",
      module: "Validation & Exception Handling",
      output: "Valid request records",
      users: "Disaster management staff",
      records: ["Emergency request", "Disaster report", "Affected location"],
      targetTab: "queue",
      detail: "Requests undergo strict validation (Section 7.1): Report ID format/existence, Location Code lookup, phone digits check, and positive quantity."
    },
    {
      step: 4,
      title: "Arrange requests using a queue & priority-based list",
      module: "Request prioritisation",
      output: "Prioritised request list",
      users: "Disaster management staff",
      records: ["Emergency request"],
      targetTab: "queue",
      detail: "Requests enter an orderly FIFO intake queue (Section 3.2) and are arranged in a priority-based list (Section 3.3) using submission time as tie-breaker."
    },
    {
      step: 5,
      title: "Analyse population & requirements (Pandas & NumPy)",
      module: "Analysis and reporting",
      output: "Requirement summaries and shortage information",
      users: "Reporting staff & Resource coordinators",
      records: ["Affected location", "Resource stock"],
      targetTab: "analytics",
      detail: "Affected locations are structured in a Pandas DataFrame while NumPy arrays compute total affected population, category needs, and shortages."
    },
    {
      step: 6,
      title: "Check stock & record resource allocation",
      module: "Resource allocation",
      output: "Updated stock and allocation records",
      users: "Resource coordinators",
      records: ["Resource stock", "Allocation record", "Emergency request"],
      targetTab: "queue",
      detail: "Checks stock balance before confirming allocation (Section 4.4). Records partial allocations or shortages without over-allocating."
    },
    {
      step: 7,
      title: "Retrieve permitted public alerts & disaster updates",
      module: "Weather and disaster updates",
      output: "External update records with source details",
      users: "Disaster management staff",
      records: ["Disaster report", "Affected location"],
      targetTab: "reports",
      detail: "Collects public advisories from permitted websites with source and timestamp (Section 6), keeping them distinct from verified internal reports."
    },
    {
      step: 8,
      title: "Generate allocation reports & emergency summaries",
      module: "Analysis and reporting",
      output: "Current operational reports",
      users: "Reporting staff",
      records: ["Allocation record", "Disaster report", "Resource stock"],
      targetTab: "reports",
      detail: "Generates the Resource Allocation Report (Section 8.1) and Emergency Status Summary (Section 8.2) with safe file exception handling."
    }
  ];

  const CORE_RECORDS = [
    {
      id: "report",
      name: "Disaster report",
      pk: "Report ID",
      fields: "Report ID, disaster type, date, description, status",
      purpose: "Provides the main record for an incident.",
      linksTo: ["location", "request"],
      sample: "REP-2026-01 | Coastal Flood | 2026-12-10 | Active"
    },
    {
      id: "location",
      name: "Affected location",
      pk: "Location code",
      fields: "Location code, name, population affected, location status",
      purpose: "Identifies where assistance is required.",
      linksTo: ["report", "contact", "request", "team"],
      sample: "LOC-01 | North Harbor | Pop: 450 | High Alert"
    },
    {
      id: "team",
      name: "Rescue team",
      pk: "Team ID",
      fields: "Team ID, team details, contact, availability",
      purpose: "Supports team coordination and deployment tracking.",
      linksTo: ["location"],
      sample: "TEAM-A1 | Swift Water Rescue | Deployed -> LOC-01"
    },
    {
      id: "contact",
      name: "Emergency contact",
      pk: "Contact ID",
      fields: "Contact ID, name, phone, linked location",
      purpose: "Provides contact information for coordination.",
      linksTo: ["location"],
      sample: "CON-101 | Asha Rao | +91-9845011223 | LOC-01"
    },
    {
      id: "request",
      name: "Emergency request",
      pk: "Request ID",
      fields: "Request ID, report ID, location code, request type, urgency, status",
      purpose: "Records a request and its priority.",
      linksTo: ["report", "location", "allocation"],
      sample: "REQ-001 | REP-2026-01 | LOC-01 | Water | Normal"
    },
    {
      id: "stock",
      name: "Resource stock",
      pk: "Resource ID",
      fields: "Resource ID, resource name, available quantity, unit",
      purpose: "Tracks relief material availability.",
      linksTo: ["allocation"],
      sample: "RES-WTR | Water | 1,400 units"
    },
    {
      id: "allocation",
      name: "Allocation record",
      pk: "Allocation ID",
      fields: "Allocation ID, request ID, resource ID, quantity, date",
      purpose: "Records what was allocated to a request.",
      linksTo: ["request", "stock"],
      sample: "ALC-100 | REQ-000 | RES-FOOD | 200 units"
    }
  ];

  const URGENCY_RANK = { Critical: 1, High: 2, Normal: 3 };

  let useBackend = false;
  let activeTab = "workflow";
  let activeStep = 1;
  let activeSchemaId = null;
  let autoWalkTimer = null;
  let serverState = null;

  // --- Standalone Fallback State (when opened directly via file://) ---
  let localState = null;
  function resetLocalState() {
    localState = {
      reports: [
        { report_id: "REP-2026-01", disaster_type: "Coastal Flood", date: "2026-12-10", status: "Active" },
        { report_id: "REP-2026-02", disaster_type: "Landslide", date: "2026-12-10", status: "Active" }
      ],
      locations: [
        { location_code: "LOC-01", name: "North Harbor", population_affected: 450, food_required: 450, water_required: 900, medicines_required: 120, allocated_total: 200 },
        { location_code: "LOC-02", name: "Riverbend Ward", population_affected: 300, food_required: 300, water_required: 600, medicines_required: 90, allocated_total: 0 },
        { location_code: "LOC-03", name: "Hillcrest Sector", population_affected: 250, food_required: 250, water_required: 500, medicines_required: 80, allocated_total: 0 }
      ],
      teams: [
        { team_id: "TEAM-A1", team_details: "Swift Water Rescue (12 personnel)", contact: "+91-9845011223", linked_location: "LOC-01", availability: "Deployed" },
        { team_id: "TEAM-B2", team_details: "Medical Triage Unit (8 personnel)", contact: "+91-9845022334", linked_location: "LOC-02", availability: "Available" },
        { team_id: "TEAM-C3", team_details: "Slope & Debris Clearance (10 personnel)", contact: "+91-9845033445", linked_location: "LOC-03", availability: "Deployed" }
      ],
      stock: {
        "Food": { resource_id: "RES-FOOD", resource_name: "Food", available_quantity: 850, unit: "units" },
        "Water": { resource_id: "RES-WTR", resource_name: "Water", available_quantity: 1400, unit: "units" },
        "Medicines": { resource_id: "RES-MED", resource_name: "Medicines", available_quantity: 180, unit: "kits" },
        "Other relief materials": { resource_id: "RES-OTH", resource_name: "Other relief materials", available_quantity: 320, unit: "packs" }
      },
      fifo_queue: [
        { request_id: "REQ-001", report_id: "REP-2026-01", location_code: "LOC-01", resource_category: "Water", quantity: 500, urgency: "Normal", submitted_at: "14:05:10", sequence_num: 1 },
        { request_id: "REQ-002", report_id: "REP-2026-01", location_code: "LOC-02", resource_category: "Medicines", quantity: 120, urgency: "Critical", submitted_at: "14:07:22", sequence_num: 2 },
        { request_id: "REQ-003", report_id: "REP-2026-02", location_code: "LOC-03", resource_category: "Food", quantity: 300, urgency: "High", submitted_at: "14:09:05", sequence_num: 3 },
        { request_id: "REQ-004", report_id: "REP-2026-01", location_code: "LOC-01", resource_category: "Medicines", quantity: 90, urgency: "Critical", submitted_at: "14:11:40", sequence_num: 4 }
      ],
      allocations: [
        {
          allocation_id: "ALC-100",
          report_id: "REP-2026-01",
          location_code: "LOC-01",
          request_id: "REQ-000",
          resource_id: "RES-FOOD",
          resource_category: "Food",
          quantity_requested: 200,
          quantity_allocated: 200,
          remaining_requirement: 0,
          status: "Confirmed",
          timestamp: "14:02:18"
        }
      ],
      weather: {
        retrieval_ok: true,
        simulated_outage: false,
        last_checked: "14:24:00 IST",
        status_message: "Retrieved successfully",
        alerts: [
          { title: "Heavy Coastal Rainfall Advisory", source: "National Meteorological Feed (Permitted)", region: "North Harbor (LOC-01)", published: "13:45 IST", category: "Orange Alert" },
          { title: "Upstream Reservoir Release Notice", source: "State Water Authority Bulletin (Permitted)", region: "Riverbend Ward (LOC-02)", published: "14:00 IST", category: "Watch" }
        ]
      },
      nextSeq: 5,
      nextAllocNum: 101
    };
  }

  function buildLocalSnapshot() {
    const priorityList = [...localState.fifo_queue].sort((a, b) => {
      const diff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
      return diff !== 0 ? diff : a.sequence_num - b.sequence_num;
    });
    const rows = localState.locations.map((loc) => {
      const totalReq = loc.food_required + loc.water_required + loc.medicines_required;
      return { ...loc, remaining_requirement: Math.max(0, totalReq - loc.allocated_total) };
    });
    const totalPop = rows.reduce((s, r) => s + r.population_affected, 0);
    const totFood = rows.reduce((s, r) => s + r.food_required, 0);
    const totWater = rows.reduce((s, r) => s + r.water_required, 0);
    const totMed = rows.reduce((s, r) => s + r.medicines_required, 0);
    const shortages = {
      Food: Math.max(0, totFood - localState.stock["Food"].available_quantity),
      Water: Math.max(0, totWater - localState.stock["Water"].available_quantity),
      Medicines: Math.max(0, totMed - localState.stock["Medicines"].available_quantity)
    };
    return {
      reports: localState.reports,
      locations: localState.locations,
      teams: localState.teams,
      stock: localState.stock,
      fifo_queue: localState.fifo_queue,
      priority_list: priorityList,
      allocations: localState.allocations,
      weather: localState.weather,
      analytics: {
        dataframe_rows: rows,
        total_affected_population: totalPop,
        total_food_required: totFood,
        total_water_required: totWater,
        total_medicines_required: totMed,
        total_material_need: totFood + totWater + totMed,
        shortages
      }
    };
  }

  async function apiRequest(path, method = "GET", body = null) {
    const opts = { method, headers: {} };
    if (body !== null) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(path, opts);
    const data = await resp.json();
    if (!resp.ok) {
      throw data;
    }
    return data;
  }

  async function initBackendConnection() {
    resetLocalState();
    const pill = document.getElementById("backend-status-pill");
    const dlBtn = document.getElementById("btn-download-zip");
    if (window.location.protocol.startsWith("http")) {
      try {
        serverState = await apiRequest("/api/state");
        useBackend = true;
        pill.className = "pill pill-success";
        pill.textContent = "Python API Connected (Pandas + NumPy)";
        renderAll();
        return;
      } catch (_) {
        // Fall through to standalone mode
      }
    }
    useBackend = false;
    serverState = buildLocalSnapshot();
    pill.className = "pill pill-warning";
    pill.textContent = "Standalone Browser Mode";
    dlBtn.classList.add("hidden");
    renderAll();
  }

  function urgencyPillClass(u) {
    if (u === "Critical") return "pill-danger";
    if (u === "High") return "pill-warning";
    return "pill-info";
  }

  function statusPillClass(s) {
    if (s === "Confirmed" || s === "Available") return "pill-success";
    if (s === "Partial" || s === "Deployed") return "pill-warning";
    return "pill-danger";
  }

  // --- Tabs & Theme ---
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.dataset.tab === tabName ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== "panel-" + tabName);
    });
    if (tabName === "analytics") {
      drawAnalyticsChart();
    }
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    const isLight = document.body.classList.toggle("light-theme");
    document.getElementById("btn-theme-toggle").textContent = isLight ? "Dark Theme" : "Light Theme";
    drawAnalyticsChart();
  });

  // --- Render Workflow & Schema ---
  function renderWorkflow() {
    const grid = document.getElementById("workflow-steps-grid");
    grid.innerHTML = WORKFLOW_STEPS.map((s) => {
      const active = s.step === activeStep;
      return `
        <button type="button" class="step-card" data-step="${s.step}" data-active="${active}">
          <div class="row-between" style="width: 100%;">
            <span class="pill ${active ? "pill-info" : ""}">Step ${s.step}</span>
            <span class="muted">${s.records.length} record(s)</span>
          </div>
          <strong style="font-size: 14px;">${s.title}</strong>
          <span class="muted">Output: ${s.output}</span>
        </button>
      `;
    }).join("");

    grid.querySelectorAll(".step-card").forEach((el) => {
      el.addEventListener("click", () => {
        activeStep = Number(el.dataset.step);
        renderWorkflow();
      });
    });

    const cur = WORKFLOW_STEPS.find((s) => s.step === activeStep) || WORKFLOW_STEPS[0];
    document.getElementById("workflow-inspector").innerHTML = `
      <div class="header-actions">
        <span class="pill pill-info">Step ${cur.step} of 8</span>
        <span class="muted">${cur.module}</span>
      </div>
      <h3>${cur.title}</h3>
      <p class="muted" style="font-size: 13px;">${cur.detail}</p>
      <div class="subcard">
        <div class="muted">Primary Output</div>
        <strong>${cur.output}</strong>
      </div>
      <div class="subcard">
        <div class="muted">Users Involved (Section 2.1)</div>
        <strong>${cur.users}</strong>
      </div>
      <div class="subcard">
        <div class="muted" style="margin-bottom: 6px;">Core Records Updated</div>
        <div class="header-actions">${cur.records.map((r) => `<span class="pill">${r}</span>`).join("")}</div>
      </div>
    `;

    document.getElementById("btn-jump-stage").onclick = () => switchTab(cur.targetTab);
  }

  document.getElementById("btn-play-workflow").addEventListener("click", () => {
    const btn = document.getElementById("btn-play-workflow");
    if (autoWalkTimer) {
      clearInterval(autoWalkTimer);
      autoWalkTimer = null;
      btn.textContent = "Auto-Walkthrough";
      return;
    }
    btn.textContent = "Stop Walkthrough";
    autoWalkTimer = setInterval(() => {
      activeStep = activeStep >= 8 ? 1 : activeStep + 1;
      renderWorkflow();
    }, 2200);
  });

  function renderSchema() {
    const selected = CORE_RECORDS.find((r) => r.id === activeSchemaId);
    const linked = selected ? new Set([selected.id, ...selected.linksTo]) : null;
    document.getElementById("schema-active-badge").textContent = selected
      ? `Tracing links from: ${selected.name} (${selected.pk})`
      : "Showing all 7 core records";

    const grid = document.getElementById("schema-grid");
    grid.innerHTML = CORE_RECORDS.map((rec) => {
      const hi = linked ? linked.has(rec.id) : false;
      const dim = linked ? !hi : false;
      return `
        <button type="button" class="schema-card" data-rec="${rec.id}" data-highlighted="${hi}" data-dimmed="${dim}">
          <div class="row-between" style="width: 100%;">
            <strong style="font-size: 13px;">${rec.name}</strong>
            <span class="pill">${rec.pk}</span>
          </div>
          <span class="muted">${rec.fields}</span>
        </button>
      `;
    }).join("");

    grid.querySelectorAll(".schema-card").forEach((el) => {
      el.addEventListener("click", () => {
        activeSchemaId = activeSchemaId === el.dataset.rec ? null : el.dataset.rec;
        renderSchema();
      });
    });

    const explain = document.getElementById("schema-link-explain");
    if (!selected) {
      explain.textContent = "Click any record card above to trace its identifier links and inspect an example record.";
    } else {
      const targets = selected.linksTo.map((id) => CORE_RECORDS.find((r) => r.id === id)?.name).join(", ");
      explain.innerHTML = `
        <div class="row-between">
          <div>
            <strong style="color: var(--fg);">${selected.name}</strong> &mdash; ${selected.purpose}
            <div class="muted">Linked to: <strong style="color: var(--fg);">${targets}</strong></div>
          </div>
          <code class="mono" style="font-size: 12px;">${selected.sample}</code>
        </div>
      `;
    }
  }

  // --- Render Queue & Priority ---
  function renderQueues() {
    const fifoEl = document.getElementById("fifo-list");
    const prioEl = document.getElementById("priority-list");
    const fifo = serverState.fifo_queue;
    const prio = serverState.priority_list;

    if (fifo.length === 0) {
      const empty = `<div class="subcard muted" style="text-align: center;">All requests processed! Submit a new request or click Reset Data.</div>`;
      fifoEl.innerHTML = empty;
      prioEl.innerHTML = empty;
      return;
    }

    const renderReq = (req, idx, top) => `
      <div class="card" style="padding: 12px; ${top ? "border-color: var(--primary);" : ""}">
        <div class="row-between">
          <div class="header-actions">
            <span class="mono" style="font-weight: 700; font-size: 12px;">#${idx + 1} ${req.request_id}</span>
            <span class="pill ${urgencyPillClass(req.urgency)}">${req.urgency}</span>
          </div>
          <span class="muted">${req.submitted_at}</span>
        </div>
        <div class="muted" style="margin-top: 6px; font-size: 12px;">
          Report: <strong>${req.report_id}</strong> &middot; Loc: <strong>${req.location_code}</strong> &middot; Need: <strong>${req.quantity} ${req.resource_category}</strong>
        </div>
      </div>
    `;

    fifoEl.innerHTML = fifo.map((r, i) => renderReq(r, i, false)).join("");
    prioEl.innerHTML = prio.map((r, i) => renderReq(r, i, i === 0)).join("");
  }

  function showValidation(ok, messages) {
    const box = document.getElementById("validation-feedback");
    if (ok) {
      box.className = "alert-box alert-ok";
      box.innerHTML = `<strong>Request Validated &amp; Registered</strong><div>${messages[0]}</div>`;
    } else {
      box.className = "alert-box alert-err";
      box.innerHTML = `<strong>Invalid Request Rejected (Section 7.2)</strong><ul style="margin: 6px 0 0 18px; padding: 0;">${messages.map((m) => `<li>${m}</li>`).join("")}</ul>`;
    }
  }

  document.getElementById("request-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      report_id: document.getElementById("inp-report").value.trim().toUpperCase(),
      location_code: document.getElementById("inp-location").value.trim().toUpperCase(),
      contact_phone: document.getElementById("inp-phone").value.trim(),
      resource_category: document.getElementById("inp-resource").value,
      quantity: Number(document.getElementById("inp-qty").value),
      urgency: document.getElementById("inp-urgency").value
    };

    if (useBackend) {
      try {
        const res = await apiRequest("/api/requests", "POST", payload);
        serverState = res.state;
        showValidation(true, [`${res.request.request_id} (${res.request.urgency}) linked to ${res.request.report_id} / ${res.request.location_code}.`]);
        renderAll();
      } catch (err) {
        showValidation(false, err.errors || ["Invalid request payload."]);
      }
      return;
    }

    // Standalone validation
    const errors = [];
    if (!localState.reports.some((r) => r.report_id === payload.report_id)) {
      errors.push(`Report identifier '${payload.report_id || "(blank)"}' does not exist in disaster reports.`);
    }
    if (!localState.locations.some((l) => l.location_code === payload.location_code)) {
      errors.push(`Location code '${payload.location_code || "(blank)"}' is not registered in affected locations.`);
    }
    const digits = payload.contact_phone.replace(/\D/g, "");
    if (!/^[+\d\s\-()]{8,20}$/.test(payload.contact_phone) || digits.length < 10 || digits.length > 15) {
      errors.push("Emergency contact number must contain 10-15 digits and permitted characters.");
    }
    if (!Number.isInteger(payload.quantity) || payload.quantity <= 0) {
      errors.push("Request quantity must be a whole number greater than zero.");
    }
    if (errors.length > 0) {
      showValidation(false, errors);
      return;
    }
    const reqId = "REQ-" + String(localState.nextSeq).padStart(3, "0");
    localState.fifo_queue.push({
      request_id: reqId,
      ...payload,
      submitted_at: new Date().toTimeString().slice(0, 8),
      sequence_num: localState.nextSeq++
    });
    const loc = localState.locations.find((l) => l.location_code === payload.location_code);
    if (loc) {
      if (payload.resource_category === "Food") loc.food_required += payload.quantity;
      if (payload.resource_category === "Water") loc.water_required += payload.quantity;
      if (payload.resource_category === "Medicines") loc.medicines_required += payload.quantity;
    }
    serverState = buildLocalSnapshot();
    showValidation(true, [`${reqId} (${payload.urgency}) linked to ${payload.report_id} / ${payload.location_code}.`]);
    renderAll();
  });

  document.getElementById("btn-test-invalid").addEventListener("click", () => {
    document.getElementById("inp-report").value = "REP-999";
    document.getElementById("inp-location").value = "LOC-UNKNOWN";
    document.getElementById("inp-phone").value = "123";
    document.getElementById("inp-qty").value = "-5";
    document.getElementById("request-form").dispatchEvent(new Event("submit"));
  });

  document.getElementById("btn-process-next").addEventListener("click", async () => {
    const traceEl = document.getElementById("allocation-trace");
    let processed = null;

    if (useBackend) {
      const res = await apiRequest("/api/process-next", "POST");
      serverState = res.state;
      processed = res.processed;
    } else {
      const prio = buildLocalSnapshot().priority_list;
      if (prio.length > 0) {
        const target = prio[0];
        localState.fifo_queue = localState.fifo_queue.filter((r) => r.request_id !== target.request_id);
        const st = localState.stock[target.resource_category];
        const before = st.available_quantity;
        const allocQty = Math.min(before, target.quantity);
        const remQty = target.quantity - allocQty;
        st.available_quantity -= allocQty;
        const loc = localState.locations.find((l) => l.location_code === target.location_code);
        if (loc) loc.allocated_total += allocQty;
        const status = allocQty === 0 ? "Shortage (Unavailable)" : remQty > 0 ? "Partial" : "Confirmed";
        const alloc = {
          allocation_id: "ALC-" + localState.nextAllocNum++,
          report_id: target.report_id,
          location_code: target.location_code,
          request_id: target.request_id,
          resource_id: st.resource_id,
          resource_category: target.resource_category,
          quantity_requested: target.quantity,
          quantity_allocated: allocQty,
          remaining_requirement: remQty,
          status,
          timestamp: new Date().toTimeString().slice(0, 8)
        };
        localState.allocations.unshift(alloc);
        processed = { request: target, allocation: alloc, available_before: before, available_after: st.available_quantity, unit: st.unit };
        serverState = buildLocalSnapshot();
      }
    }

    if (!processed) {
      traceEl.className = "alert-box alert-warn";
      traceEl.textContent = "Queue is empty. Add a request or reset simulation data.";
      return;
    }
    traceEl.className = "alert-box alert-ok";
    traceEl.innerHTML = `
      <strong>Processed ${processed.request.request_id} (${processed.request.urgency}) &rarr; ${processed.allocation.allocation_id} [${processed.allocation.status}]</strong>
      <div>1. Checked <strong>${processed.request.resource_category}</strong> stock: ${processed.available_before} available vs ${processed.request.quantity} requested.</div>
      <div>2. Allocated <strong>${processed.allocation.quantity_allocated}</strong> ${processed.unit}; Stock left: <strong>${processed.available_after}</strong>; Unmet shortage: <strong>${processed.allocation.remaining_requirement}</strong>.</div>
    `;
    renderAll();
  });

  document.getElementById("btn-reset-sim").addEventListener("click", async () => {
    if (useBackend) {
      const res = await apiRequest("/api/reset", "POST");
      serverState = res.state;
    } else {
      resetLocalState();
      serverState = buildLocalSnapshot();
    }
    document.getElementById("inp-report").value = "REP-2026-01";
    document.getElementById("inp-location").value = "LOC-01";
    document.getElementById("inp-phone").value = "+91-9845011223";
    document.getElementById("inp-qty").value = "150";
    document.getElementById("allocation-trace").className = "alert-box";
    document.getElementById("allocation-trace").textContent = "Simulation reset to initial Group 8 dataset.";
    renderAll();
  });

  // --- Analytics & Chart ---
  function renderAnalytics() {
    const stockCards = document.getElementById("stock-cards");
    stockCards.innerHTML = Object.entries(serverState.stock).map(([name, info]) => {
      const low = info.available_quantity < 200;
      return `
        <div class="subcard stack">
          <div class="row-between">
            <strong style="font-size: 13px;">${name}</strong>
            <span class="mono muted">${info.resource_id}</span>
          </div>
          <div class="row-between">
            <span style="font-size: 22px; font-weight: 700; color: ${low ? "var(--danger)" : "var(--fg)"};">${info.available_quantity.toLocaleString()}</span>
            <span class="muted">${info.unit}</span>
          </div>
          <div class="grid-2" style="gap: 8px;">
            <button type="button" class="stock-adj" data-res="${name}" data-delta="200">+200</button>
            <button type="button" class="stock-adj" data-res="${name}" data-delta="-200">-200</button>
          </div>
        </div>
      `;
    }).join("");

    stockCards.querySelectorAll(".stock-adj").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const category = btn.dataset.res;
        const delta = Number(btn.dataset.delta);
        if (useBackend) {
          const res = await apiRequest("/api/stock", "POST", { category, delta });
          serverState = res.state;
        } else {
          const item = localState.stock[category];
          item.available_quantity = Math.max(0, item.available_quantity + delta);
          serverState = buildLocalSnapshot();
        }
        renderAll();
      });
    });

    const a = serverState.analytics;
    document.getElementById("pandas-tbody").innerHTML = a.dataframe_rows.map((r) => `
      <tr>
        <td class="mono" style="font-weight: 700;">${r.location_code}</td>
        <td>${r.name}</td>
        <td class="text-right mono">${r.population_affected}</td>
        <td class="text-right mono">${r.food_required}</td>
        <td class="text-right mono">${r.water_required}</td>
        <td class="text-right mono">${r.medicines_required}</td>
        <td class="text-right mono" style="color: var(--success); font-weight: 700;">${r.allocated_total}</td>
        <td class="text-right mono" style="color: ${r.remaining_requirement > 0 ? "var(--warning)" : "var(--success)"}; font-weight: 700;">${r.remaining_requirement}</td>
      </tr>
    `).join("");

    const s = a.shortages;
    const totalShort = s.Food + s.Water + s.Medicines;
    document.getElementById("numpy-readout").innerHTML = `
      <div class="card" style="padding: 10px;">
        <div class="muted">Total Affected Pop.</div>
        <strong class="mono">${a.total_affected_population.toLocaleString()} people</strong>
      </div>
      <div class="card" style="padding: 10px;">
        <div class="muted">Total Material Need</div>
        <strong class="mono">${a.total_material_need.toLocaleString()} units</strong>
      </div>
      <div class="card" style="padding: 10px;">
        <div class="muted">Projected Shortages</div>
        <strong class="mono" style="color: ${totalShort > 0 ? "var(--danger)" : "var(--success)"};">
          F:${s.Food} | W:${s.Water} | M:${s.Medicines}
        </strong>
      </div>
    `;

    drawAnalyticsChart();
  }

  function drawAnalyticsChart() {
    const canvas = document.getElementById("analytics-chart");
    if (!canvas || !serverState) return;
    const ctx = canvas.getContext("2d");
    const isLight = document.body.classList.contains("light-theme");
    const textColor = isLight ? "#0f172a" : "#e2e8f0";
    const gridColor = isLight ? "rgba(15, 23, 42, 0.1)" : "rgba(255, 255, 255, 0.12)";
    const a = serverState.analytics;

    const cats = [
      { label: "Food", req: a.total_food_required, avail: serverState.stock["Food"].available_quantity, short: a.shortages.Food },
      { label: "Water", req: a.total_water_required, avail: serverState.stock["Water"].available_quantity, short: a.shortages.Water },
      { label: "Medicines", req: a.total_medicines_required, avail: serverState.stock["Medicines"].available_quantity, short: a.shortages.Medicines }
    ];

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 48, padR = 16, padT = 18, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(100, ...cats.flatMap((c) => [c.req, c.avail])) * 1.15;

    ctx.font = "12px sans-serif";
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      const val = Math.round(maxVal * (1 - i / 4));
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.textAlign = "right";
      ctx.fillText(String(val), padL - 6, y + 4);
    }

    const groupW = plotW / cats.length;
    const barW = Math.min(26, groupW / 4.2);

    cats.forEach((cat, idx) => {
      const cx = padL + groupW * idx + groupW / 2;
      const bars = [
        { val: cat.req, color: "#3b82f6" },
        { val: cat.avail, color: "#10b981" },
        { val: cat.short, color: "#ef4444" }
      ];
      bars.forEach((b, bi) => {
        const bx = cx - (barW * 1.5 + 4) + bi * (barW + 4);
        const bh = (b.val / maxVal) * plotH;
        const by = padT + plotH - bh;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, by, barW, bh);
      });
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.fillText(cat.label, cx, h - 10);
    });
  }

  // --- Alerts, Teams & Reports ---
  function renderReportsAndAlerts() {
    const w = serverState.weather;
    const bar = document.getElementById("weather-status-bar");
    const list = document.getElementById("weather-alerts-list");
    document.getElementById("btn-toggle-alert-status").textContent = w.simulated_outage ? "Restore Alert Source" : "Simulate Source Outage";

    if (w.simulated_outage || !w.retrieval_ok) {
      bar.className = "alert-box alert-warn";
      bar.innerHTML = `<div class="row-between"><strong>Status: ${w.status_message}</strong><span>Checked: ${w.last_checked}</span></div>`;
      list.innerHTML = `<div class="subcard muted">External public feed unavailable. Missing updates do not confirm absence of hazards; verified internal disaster reports remain preserved.</div>`;
    } else {
      bar.className = "alert-box alert-ok";
      bar.innerHTML = `<div class="row-between"><strong>Status: ${w.status_message}</strong><span>Last checked: ${w.last_checked}</span></div>`;
      list.innerHTML = w.alerts.map((a) => `
        <div class="subcard">
          <div class="row-between">
            <strong style="font-size: 13px;">${a.title}</strong>
            <span class="pill pill-warning">${a.category}</span>
          </div>
          <div class="muted" style="margin-top: 4px;">
            Source: <strong>${a.source}</strong> &middot; Region: ${a.region} &middot; Published: ${a.published}
          </div>
        </div>
      `).join("");
    }

    document.getElementById("teams-contacts-list").innerHTML = serverState.teams.map((t) => `
      <div class="subcard row-between">
        <div>
          <div><span class="mono" style="font-weight: 700;">${t.team_id}</span> &middot; <strong>${t.team_details}</strong></div>
          <div class="muted">Contact: ${t.contact} &middot; Assigned: ${t.linked_location}</div>
        </div>
        <span class="pill ${statusPillClass(t.availability)}">${t.availability}</span>
      </div>
    `).join("");

    document.getElementById("report-summary-pill").textContent =
      `${serverState.allocations.length} allocation record(s) | ${serverState.fifo_queue.length} pending`;

    document.getElementById("allocation-report-tbody").innerHTML = serverState.allocations.map((a) => `
      <tr>
        <td class="mono" style="font-weight: 700;">${a.allocation_id}</td>
        <td class="mono">${a.report_id}</td>
        <td class="mono">${a.location_code}</td>
        <td class="mono">${a.request_id}</td>
        <td>${a.resource_category}</td>
        <td class="text-right mono">${a.quantity_requested}</td>
        <td class="text-right mono" style="color: var(--success); font-weight: 700;">${a.quantity_allocated}</td>
        <td class="text-right mono" style="color: ${a.remaining_requirement > 0 ? "var(--danger)" : "inherit"}; font-weight: 700;">${a.remaining_requirement}</td>
        <td><span class="pill ${statusPillClass(a.status)}">${a.status}</span></td>
        <td class="mono muted">${a.timestamp}</td>
      </tr>
    `).join("");
  }

  document.getElementById("btn-toggle-alert-status").addEventListener("click", async () => {
    if (useBackend) {
      const res = await apiRequest("/api/alerts/toggle-outage", "POST");
      serverState = res.state;
    } else {
      localState.weather.simulated_outage = !localState.weather.simulated_outage;
      localState.weather.retrieval_ok = !localState.weather.simulated_outage;
      localState.weather.status_message = localState.weather.simulated_outage
        ? "External source unavailable (internal records preserved)"
        : "Retrieved successfully";
      serverState = buildLocalSnapshot();
    }
    renderReportsAndAlerts();
  });

  document.getElementById("btn-sim-file-error").addEventListener("click", async () => {
    const log = document.getElementById("file-exception-log");
    log.className = "alert-box alert-err";
    if (useBackend) {
      const res = await apiRequest("/api/simulate-file-error", "POST");
      serverState = res.state;
      log.innerHTML = `<strong>FileManagementError Handled (Section 7.4):</strong> ${res.handled_error}`;
    } else {
      log.innerHTML = `<strong>FileManagementError Handled (Section 7.4):</strong> Target file <code>missing_backup_records.json</code> was not found; existing valid records were NOT overwritten.`;
    }
  });

  document.getElementById("btn-save-backend").addEventListener("click", async () => {
    const log = document.getElementById("file-exception-log");
    if (useBackend) {
      const res = await apiRequest("/api/save-report", "POST");
      serverState = res.state;
      log.className = "alert-box alert-ok";
      log.textContent = `Report saved safely to ${res.saved_to}`;
    }
    const blob = new Blob([JSON.stringify(serverState, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "emergency_status_summary.json";
    a.click();
    URL.revokeObjectURL(url);
    if (!useBackend) {
      log.className = "alert-box alert-ok";
      log.textContent = "Exported emergency_status_summary.json cleanly.";
    }
  });

  function renderKPIs() {
    document.getElementById("kpi-reports").textContent = String(serverState.reports.length);
    document.getElementById("kpi-population").textContent = serverState.analytics.total_affected_population.toLocaleString();
    document.getElementById("kpi-pending").textContent = String(serverState.fifo_queue.length);
    document.getElementById("kpi-allocations").textContent = String(serverState.allocations.length);
  }

  function renderAll() {
    renderKPIs();
    renderWorkflow();
    renderSchema();
    renderQueues();
    renderAnalytics();
    renderReportsAndAlerts();
  }

  initBackendConnection();
})();
