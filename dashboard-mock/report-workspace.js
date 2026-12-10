(() => {
  "use strict";

  const model = globalThis.AclReports;
  const storageKey = "acl-demo-imported-reports-v1";
  const routes = new Set(["patients", "review", "patient", "session", "reports", "summary"]);
  const missing = "Not recorded";
  const formatBpm = (bpm) => bpm === null ? missing : `${bpm} bpm`;
  const pain = (score) => score === null ? missing : `${score}/10`;
  const change = ({ before, after }) => `${before ?? "—"} → ${after ?? "—"}`;
  const mode = (report) => report.plan.timing === "demo" ? "Fast demo" : "Full plan timing";
  const squeezeMs = (plan) => plan.rampUpMs + plan.holdMs + plan.rampDownMs;
  const readDate = (report) => new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: report.timeZone,
  }).format(new Date(report.startedAt));
  const offset = (ms) => {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };

  function element(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.flat().filter((child) => child !== null && child !== undefined));
    return node;
  }

  function button(label, action, className = "review-button") {
    const control = element("button", className, label);
    control.type = "button";
    control.addEventListener("click", action);
    return control;
  }

  function measurements(title, rows) {
    return element("section", "review-card", element("h2", "", title), element("dl", "measurements",
      rows.map(([label, value]) => element("div", "", element("dt", "", label), element("dd", "", String(value))))));
  }

  function source(record) {
    return record.sample ? "Example fixture" : "Android report";
  }

  function signals(report) {
    const { flags } = model.facts(report);
    if (!flags.length) return element("p", "review-clear", "No review flags in this report.");
    return element("ul", "review-flags", flags.map((flag) => element("li", "", flag)));
  }

  function events(report, limit = Infinity) {
    const items = [...report.events].sort((left, right) => left.atMs - right.atMs).slice(0, limit);
    return items.length ? element("ol", "event-list", items.map((item) =>
      element("li", "", element("time", "", offset(item.atMs)), model.events[item.kind] + (item.channel ? ` · Channel ${item.channel}` : ""))))
      : element("p", "review-muted", "No markers recorded.");
  }

  function timeline(report, metrics) {
    const legend = element("figcaption", "review-muted", [
      metrics.bpm ? `Simulated pulse range: ${metrics.bpm.join("–")} bpm. Breaks mark missing readings. ` : "Pulse unavailable. ",
      "Purple shapes are completed squeezes. Outlined shapes are interrupted squeezes.",
    ]);
    const chart = element("canvas", "report-chart");
    chart.width = 1000;
    chart.height = 230;
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", "Session timeline with simulated pulse and squeeze markers");
    const context = chart.getContext("2d");
    const start = 42;
    const width = 926;
    const duration = Math.max(1000, report.durationMs);
    const x = (ms) => start + width * ms / duration;
    context.fillStyle = "#5e6180";
    for (const value of [0, duration / 2, duration]) {
      context.fillRect(x(value), 180, 1, 14);
    }
    context.fillStyle = "#dadcea";
    context.fillRect(start, 190, width, 1);
    if (metrics.bpm) {
      const [low, high] = metrics.bpm;
      const y = (value) => 110 - (value - low) * 66 / Math.max(1, high - low);
      context.strokeStyle = "#087f63";
      context.fillStyle = "#087f63";
      context.lineWidth = 3;
      for (const segment of model.heartSegments(report.heartSamples)) {
        context.beginPath();
        for (const [index, sample] of segment.entries()) {
          const plot = index === 0 ? "moveTo" : "lineTo";
          context[plot](x(sample.atMs), y(sample.bpm));
        }
        context.stroke();
        if (segment.length === 1) {
          context.beginPath();
          context.arc(x(segment[0].atMs), y(segment[0].bpm), 3.5, 0, 2 * Math.PI);
          context.fill();
        }
      }
    }
    for (const squeeze of report.squeezes) {
      const left = x(squeeze.atMs);
      const right = Math.max(left + 4, x(squeeze.endMs));
      const ramp = (right - left) * .2;
      const top = 182 - squeeze.level * 5;
      context.beginPath();
      context.moveTo(left, 187);
      context.lineTo(left + ramp, top);
      context.lineTo(right - ramp, top);
      context.lineTo(right, 187);
      context.closePath();
      context.fillStyle = "#4b3bff";
      context.strokeStyle = "#8a6100";
      context.lineWidth = 2;
      if (squeeze.completed) context.fill();
      else context.stroke();
    }
    return element("figure", "review-card session-chart", element("h2", "", "Session timeline"), chart,
      element("div", "chart-axis", ["Start", offset(duration / 2), offset(duration)].map((label) => element("span", "", label))),
      legend);
  }

  function create({ host, open, chooseFiles }) {
    let imported = [];
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(stored)) imported = stored.flatMap((record) => {
        try { return [{ report: model.validate(record.report), sample: false }]; }
        catch { return []; }
      });
    } catch { /* The dashboard can run for the current tab without storage. */ }
    let patientCode;
    let currentId;
    let doctor = false;
    let receipt = [];
    let inMemory = false;
    let activeRoute;

    const records = () => [...imported, ...globalThis.AclReportExamples.filter(({ report }) =>
      !imported.some((entry) => entry.report.patientCode === report.patientCode))];
    const recent = (entries) => [...entries].sort((a, b) => Date.parse(b.report.startedAt) - Date.parse(a.report.startedAt));
    const patientRecords = () => recent(records().filter(({ report }) => report.patientCode === patientCode));
    const selected = () => patientRecords().find(({ report }) => report.id === currentId) || patientRecords()[0];
    const viewPatient = (code) => {
      patientCode = code;
      currentId = null;
      open("patient");
    };

    function viewSession(record) {
      patientCode = record.report.patientCode;
      currentId = record.report.id;
      open("session");
    }

    function navbar() {
      const physio = button("Physiotherapist", () => open("patients"), "role-button");
      const clinician = button("Doctor", () => open("review"), "role-button");
      physio.setAttribute("aria-pressed", String(!doctor));
      clinician.setAttribute("aria-pressed", String(doctor));
      return element("header", "review-header",
        button("ACL Rehab", () => open(doctor ? "review" : "patients"), "review-brand"),
        element("nav", "review-nav", [physio, clinician]),
        element("div", "review-header-actions", element("span", "review-simulated", "Simulated data"),
          button("Add report", () => open("reports"), "review-button primary")));
    }

    function patients() {
      const latest = recent(records()).filter((entry, index, all) =>
        all.findIndex(({ report }) => report.patientCode === entry.report.patientCode) === index);
      const ordered = [...latest].sort((a, b) => Number(Boolean(model.facts(b.report).flags.length)) -
        Number(Boolean(model.facts(a.report).flags.length)));
      const flagged = ordered.filter(({ report }) => model.facts(report).flags.length).length;
      return [
        element("h1", "", doctor ? "Patients for review" : "Who needs you today"),
        element("p", "review-muted", `${flagged} of ${ordered.length} patient records have a flag in their latest report.`),
        element("div", "review-grid-heading patient-grid", ["Patient", "What to check", "Pain before / after", "Last report"].map((label) =>
          element("span", "", label))),
        ...ordered.map((record) => {
          const { report } = record;
          const { flags } = model.facts(report);
          return button(element("span", "patient-grid", [
            element("span", "", element("strong", "", report.patientCode), element("small", "", source(record))),
            element("span", "subject", flags.length ? flags.join(" · ") : "No flags in the latest report"),
            element("span", "", element("small", "mobile-label", "Pain"), change(report.pain)),
            element("span", "", readDate(report)),
          ]), () => viewPatient(report.patientCode), "record-button" + (flags.length ? " flagged" : ""));
        }),
      ];
    }

    function patient() {
      const latest = patientRecords()[0];
      if (!latest) return patients();
      const { report } = latest;
      return [
        button("‹ Patients", () => open(doctor ? "review" : "patients"), "review-link"),
        element("div", "review-title-row", element("div", "", element("h1", "", report.patientCode),
          element("p", "review-muted", `Latest report: ${readDate(report)} · ${source(latest)}`)),
          element("div", "review-actions",
            patientCode === "ACL-024" ? button(doctor ? "Demo limits and notes" : "Demo plan", () => open(doctor ? "doctor" : "plan")) : null,
            button("Open latest session", () => viewSession(latest), "review-button primary"))),
        element("section", "review-card", element("h2", "", "Latest review flags"), signals(report)),
        element("h2", "section-heading", "Session history"),
        element("div", "review-grid-heading history-grid", ["Session", "Squeezes and level", "Pain before / after", "Phone tilt cycles"].map((label) =>
          element("span", "", label))),
        ...patientRecords().map((record) => {
          const { report: entry } = record;
          const { count, top } = model.facts(entry);
          return button(element("span", "history-grid", [
            element("span", "", element("strong", "", readDate(entry)), element("small", "", `${model.labels[entry.status]} · ${mode(entry)}`)),
            element("span", "", `${count} / ${entry.plan.target}`, element("small", "", top === null ? "Level not recorded" : `Highest level ${top}`)),
            element("span", "", element("small", "mobile-label", "Pain"), change(entry.pain)),
            element("span", "", element("small", "mobile-label", "Tilt cycles"), entry.phoneTiltCycles ?? missing),
          ]), () => viewSession(record), "record-button");
        }),
      ];
    }

    function session() {
      const record = selected();
      if (!record) return patients();
      const { report } = record;
      const metrics = model.facts(report);
      return [
        button("‹ " + report.patientCode, () => open("patient"), "review-link"),
        element("div", "review-title-row", element("div", "", element("h1", "", "Session review"),
          element("p", "review-muted", `${report.patientCode} · ${readDate(report)} · ${source(record)}`)),
          button("Print summary", () => open("summary"))),
        element("div", "review-metrics",
          element("section", "metric", element("h2", "", "Session"), element("strong", "", model.labels[report.status]), element("small", "", `${offset(report.durationMs)} elapsed · ${mode(report)}`)),
          element("section", "metric", element("h2", "", "Completed squeezes"), element("strong", "", `${metrics.count} / ${report.plan.target}`), element("small", "", `${metrics.early} interrupted`)),
          element("section", "metric", element("h2", "", "Pain before / after"), element("strong", "", change(report.pain)), element("small", "", `At stop: ${pain(report.pain.atStop)}`))),
        element("section", "review-card", element("h2", "", "What to review"), signals(report)),
        timeline(report, metrics),
        element("div", "review-detail",
          measurements("Squeeze settings", [
            ["Highest level", metrics.top ?? missing], ["Squeeze / rest", `${squeezeMs(report.plan) / 1000} s / ${report.plan.restMs / 1000} s`],
            ["Ramp up / hold / ramp down", `${report.plan.rampUpMs / 1000} / ${report.plan.holdMs / 1000} / ${report.plan.rampDownMs / 1000} s`],
            ["Current, channels A / B", missing],
          ]),
          measurements("Movement", [
            ["Phone tilt cycles", report.phoneTiltCycles ?? missing], ["Straight-knee lifts", missing], ["Knee sag", missing], ["Pull test", missing],
          ]),
          measurements("Symptoms and readings", [
            ["New swelling, redness or heat", report.swelling === null ? missing : report.swelling ? "Reported" : "No"],
            ["Resting pulse before", formatBpm(report.resting.before)], ["Resting pulse after", formatBpm(report.resting.after)], ["Resting HRV", missing],
          ])),
        element("section", "review-card", element("h2", "", "Session markers"), element("p", "review-muted", "Time elapsed from session start."), events(report)),
        element("details", "review-card squeeze-log",
          element("summary", "", `Squeeze log (${report.squeezes.length})`),
          report.squeezes.length ? element("ol", "event-list", report.squeezes.map(({ atMs, endMs, level, completed }, index) =>
            element("li", "", element("time", "", offset(atMs)),
              `#${index + 1} · Level ${level} · ${((endMs - atMs) / 1000).toFixed(1)} s · ${completed ? "Completed" : "Interrupted"}`)))
            : element("p", "review-muted", "No squeeze attempts recorded.")),
      ];
    }

    function reports() {
      return [
        element("h1", "", "Add session reports"),
        element("section", "review-card upload-box", element("h2", "", "Open an Android demo report"),
          element("p", "review-muted", "On the phone, open Send to your physio and save the demo report file. Copy it here, then choose the JSON file."),
          button("Choose report files", chooseFiles, "review-button primary")),
        inMemory ? element("p", "review-muted", "Browser storage is unavailable. Imported reports are available for this tab.") : null,
        ...receipt.map(({ file, result, record }) => element("div", "receipt-row",
          element("strong", "", file), element("span", "", result), record ? button("Open report", () => viewSession(record)) : null)),
        element("h2", "section-heading", "Imported Android reports"),
        ...(imported.length ? recent(imported).map((record) => button(`${record.report.patientCode} · ${readDate(record.report)} · ${model.labels[record.report.status]}`,
          () => viewSession(record), "record-button imported-row")) : [element("p", "review-muted", "No Android reports imported yet.")]),
      ];
    }

    function summary() {
      const record = selected();
      if (!record) return patients();
      const { report } = record;
      const { count, flags } = model.facts(report);
      return [
        element("div", "print-controls", button("‹ Session", () => open("session"), "review-link"),
          button("Print or save as PDF", () => window.print(), "review-button primary")),
        element("h1", "", `${report.patientCode} · Session summary`),
        element("p", "review-muted", `${readDate(report)} · ${source(record)} · ${mode(report)}`),
        measurements("Session at a glance", [
          ["Status", model.labels[report.status]], ["Squeezes", `${count} of ${report.plan.target}`],
          ["Pain before / after", change(report.pain)], ["Pain at stop", pain(report.pain.atStop)],
          ["Phone tilt cycles", report.phoneTiltCycles ?? missing],
        ]),
        element("section", "review-card", element("h2", "", "Review flags"), element("p", "", flags.join(" · ") || "No flags in this report.")),
        element("section", "review-card", element("h2", "", "Session markers"), events(report, 6)),
        element("section", "review-card print-notes", element("h2", "", "Clinician notes")),
      ];
    }

    function render(route) {
      activeRoute = route;
      if (route === "review") doctor = true;
      if (route === "patients") doctor = false;
      if (!patientCode) patientCode = recent(records())[0]?.report.patientCode;
      const views = { patients, review: patients, patient, session, reports, summary };
      host.dataset.route = route;
      host.replaceChildren(navbar(), element("div", "review-content", views[route]()));
    }

    async function importFiles(files) {
      const results = [];
      for (const file of files) {
        try {
          if (file.size > model.SIZE_LIMIT) throw new Error("This file is too large for the demo.");
          const report = model.parse(await file.text());
          const result = model.merge(imported, report);
          imported = result.records;
          const labels = { imported: "Imported", duplicate: "Already imported", conflict: "Conflict. The stored report was kept." };
          results.push({ file: file.name, result: labels[result.outcome],
            record: result.outcome === "conflict" ? null : imported.find((item) => item.report.id === report.id) });
        } catch (error) {
          results.push({ file: file.name, result: error.message, record: null });
        }
      }
      receipt = results;
      try { localStorage.setItem(storageKey, JSON.stringify(imported)); } catch { inMemory = true; }
      if (activeRoute === "reports") render("reports");
    }

    return { routes, render, importFiles };
  }

  globalThis.createAclReportWorkspace = create;
})();
