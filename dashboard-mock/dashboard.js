(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const frame = byId("frame");
  const screen = byId("design");
  const layer = byId("controls");
  const title = byId("heading");
  const modal = byId("dialog");
  const form = byId("dialog-form");
  const feedback = byId("feedback");
  const workspaceHost = byId("review-workspace");
  const reportFiles = byId("report-files");
  const workspace = globalThis.createAclReportWorkspace({
    host: workspaceHost, open, chooseFiles: () => reportFiles.click(),
  });
  const narrow = matchMedia("(max-width: 700px)");
  const storageKey = "acl-figma-dashboard-mock-v1";
  const demoData = {
    plan: { squeezes: 10, days: 3, squeeze: 12, rest: 50, ramp: 2, rate: 75, width: 400, knee: 60 },
    limits: { stimulation: true, knee: 60, lifts: true, pull: true, liftPulse: false },
    signedOff: false,
    notes: [],
  };
  let model = structuredClone(demoData);
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (raw && raw.plan && raw.limits && Array.isArray(raw.notes)) model = raw;
  } catch (_) {
    // File URLs can have browser-specific storage settings. The mock can run in memory.
  }

  const target = (x, y, w, h, label, action) => ({ x, y, w, h, label, action });
  const jump = (name) => () => open(name);
  const header = (doctor = false) => [
    target(245, 14, 114, 44, "Patients", jump(doctor ? "review" : "patients")),
    target(390, 14, 164, 44, "Physiotherapist view", jump("patients")),
    target(556, 14, 115, 44, "Doctor view", jump("review")),
    ...(!doctor ? [target(1238, 15, 164, 45, "Add report", jump("reports"))] : []),
  ];
  const editorFields = [
    { key: "squeezes", x: 248, y: 330, label: "squeezes per session", step: 1, low: 1, high: 30, format: (n) => n },
    { key: "days", x: 680, y: 330, label: "days per week", step: 1, low: 1, high: 7, format: (n) => n },
    { key: "squeeze", x: 248, y: 403, label: "squeeze time", step: 1, low: 1, high: 30, format: (n) => n + " s" },
    { key: "rest", x: 680, y: 403, label: "rest time", step: 5, low: 5, high: 90, format: (n) => n + " s" },
    { key: "ramp", x: 248, y: 475, label: "ramp time", step: 1, low: 1, high: 5, format: (n) => n + " s / " + n + " s" },
    { key: "rate", x: 680, y: 475, label: "pulse rate", step: 5, low: 20, high: 100, format: (n) => n + " per second" },
    { key: "width", x: 248, y: 546, label: "pulse width", step: 25, low: 100, high: 600, format: (n) => n + " µs" },
    { key: "knee", x: 680, y: 546, label: "knee bend", step: 5, low: 0, high: 120, format: (n) => n + "°" },
  ];
  const limitFields = [
    ["stimulation", 380, "Electrical stimulation"], ["knee", 455, "Knee bend while stimulating"],
    ["lifts", 531, "Straight leg lifts"], ["pull", 607, "Pull test"], ["liftPulse", 683, "Pulse during lifts"],
  ];

  const layouts = {
    plan: {
      title: "Plan · ACL-024",
      desktop: ["web-two-channel-plan-review.png", 1440, 960, [
        ...header(), target(38, 84, 135, 36, "Back to patient ACL-024", jump("patient")),
        target(38, 214, 424, 68, "Wake up plan", () => announce("Wake up is the selected demo plan.")),
        target(470, 214, 425, 68, "Move with it", () => showDialog("Move with it", "This mode is not active in the mock plan.")),
        ...editorFields.flatMap((field) => [
          target(field.x - 21, field.y, 46, 44, "Decrease " + field.label, () => adjust(field, -1)),
          target(field.x + 167, field.y, 46, 44, "Increase " + field.label, () => adjust(field, 1)),
        ]),
        target(970, 774, 400, 57, "Save plan", () => { persist(); announce("Mock plan saved locally."); }),
      ]],
    },
    doctor: {
      title: "Doctor review · ACL-024",
      desktop: ["web-11-doctor-patient-with-limits-and-notes.png", 1440, 1080, [
        ...header(true), target(40, 84, 155, 36, "Back to review list", jump("review")),
        target(1048, 130, 164, 48, "Print summary", jump("summary")),
        target(1220, 130, 182, 48, "Sign off plan", signOff),
        ...limitFields.map(([key, y, name]) => target(369, y - 2, 83, 41, "Change " + name, () => editLimit(key, name))),
        target(518, 945, 719, 53, "Write a note", writeNote),
        target(1254, 943, 150, 56, "Send note", writeNote),
      ]],
      mobile: ["web-12-phone-doctor.png", 390, 844, [
        target(35, 42, 122, 34, "Back to physio view", jump("patients")),
        target(23, 153, 345, 86, "Review imported reports", jump("review")),
        target(23, 244, 345, 86, "Review imported reports", jump("review")),
        target(41, 655, 310, 57, "Sign off ACL-024 plan", signOff),
        target(23, 748, 345, 55, "Send a note to the physio", writeNote),
      ]],
    },
  };

  let route;
  let feedbackTimer;
  let pending;
  let renderedSize;

  function bounds(element, x, y, w, h) {
    const [width, height] = renderedSize;
    element.style.setProperty("--left", x / width * 100 + "%");
    element.style.setProperty("--top", y / height * 100 + "%");
    element.style.setProperty("--width", w / width * 100 + "%");
    element.style.setProperty("--height", h / height * 100 + "%");
  }

  function annotate(x, y, w, h, text) {
    const node = document.createElement("span");
    node.className = "source-value";
    node.textContent = text;
    bounds(node, x, y, w, h);
    node.style.setProperty("--value-size", Math.min(20, frame.clientWidth / 1440 * 20) + "px");
    layer.append(node);
  }

  function render() {
    const dynamic = workspace.routes.has(route);
    workspaceHost.hidden = !dynamic;
    frame.hidden = dynamic;
    title.hidden = dynamic;
    if (dynamic) {
      document.title = "ACL Rehab – Clinic dashboard";
      workspace.render(route);
      return;
    }
    const page = layouts[route];
    const [file, width, height, controls] = (narrow.matches && page.mobile) || page.desktop;
    frame.dataset.screen = route;
    frame.style.setProperty("--frame-width", width + "px");
    title.textContent = page.title;
    document.title = page.title + " · ACL Rehab mock";
    screen.width = width;
    screen.height = height;
    screen.src = "../docs/design/" + file;
    screen.alt = page.title + " — original Figma example screen";
    layer.replaceChildren();
    renderedSize = [width, height];
    for (const { x, y, w, h, label, action } of controls) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hotspot";
      button.setAttribute("aria-label", label);
      bounds(button, x, y, w, h);
      button.addEventListener("click", action);
      layer.append(button);
    }
    if (route === "plan") {
      for (const field of editorFields) {
        if (model.plan[field.key] !== demoData.plan[field.key]) {
          annotate(field.x + 65, field.y + 3, 130, 37, field.format(model.plan[field.key]));
        }
      }
    }
  }

  function open(name) {
    if (!layouts[name] && !workspace.routes.has(name)) name = "patients";
    if (route === name) return;
    route = name;
    if (location.hash !== "#" + name) history.pushState(null, "", "#" + name);
    render();
    scrollTo(0, 0);
  }

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(model)); } catch (_) { /* Session-only state. */ }
  }

  function announce(text) {
    feedback.textContent = text;
    feedback.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 4500);
  }

  function showDialog(name, description, field, onSave) {
    byId("dialog-title").textContent = name;
    const body = byId("dialog-body");
    body.replaceChildren();
    const copy = document.createElement("p");
    copy.textContent = description;
    body.append(copy);
    if (field) {
      const label = document.createElement("label");
      label.textContent = field.label;
      label.append(field.input);
      body.append(label);
    }
    byId("cancel").textContent = onSave ? "Cancel" : "Close";
    byId("save").hidden = !onSave;
    pending = onSave;
    modal.returnValue = "";
    modal.showModal();
  }

  function adjust(field, direction) {
    const next = model.plan[field.key] + direction * field.step;
    model.plan[field.key] = Math.min(field.high, Math.max(field.low, next));
    render();
    layer.querySelector('[aria-label="' + (direction > 0 ? "Increase " : "Decrease ") + field.label + '"]').focus();
  }

  function editLimit(key, name) {
    const input = document.createElement("input");
    if (key === "knee") {
      input.type = "number";
      input.min = 0;
      input.max = 120;
      input.required = true;
      input.value = model.limits.knee;
    } else {
      input.type = "checkbox";
      input.checked = model.limits[key];
    }
    showDialog(name, "This change is saved only in the local mock.",
      { label: key === "knee" ? "Degrees" : "Allowed", input },
      () => {
        model.limits[key] = key === "knee" ? input.valueAsNumber : input.checked;
        persist();
        announce(name + " saved locally.");
      });
  }

  function signOff() {
    showDialog("Sign off ACL-024 plan", model.signedOff ? "This demo plan has already been signed off locally." :
      "Confirm the example plan sign-off in this mock.", null, model.signedOff ? null : () => {
      model.signedOff = true;
      persist();
      announce("ACL-024 demo plan signed off.");
    });
  }

  function writeNote() {
    const input = document.createElement("textarea");
    input.rows = 4;
    input.required = true;
    input.maxLength = 300;
    const previous = model.notes.at(-1);
    showDialog("Send a note to the physio",
      previous ? "Most recent local note: " + previous : "Write a note for the local mock.",
      { label: "Note", input },
      () => {
        const note = input.value.trim();
        if (!note) return;
        model.notes = [...model.notes.slice(-19), note];
        persist();
        announce("Note saved locally.");
      });
  }

  form.addEventListener("submit", (event) => {
    if (event.submitter?.value === "save") pending?.();
  });
  reportFiles.addEventListener("change", (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    if (files.length) workspace.importFiles(files);
  });

  function fromLocation() {
    const name = location.hash.slice(1);
    route = Object.hasOwn(layouts, name) || workspace.routes.has(name) ? name : "patients";
    render();
    scrollTo(0, 0);
  }
  narrow.addEventListener("change", () => { if (!workspace.routes.has(route)) render(); });
  window.addEventListener("popstate", fromLocation);
  window.addEventListener("hashchange", fromLocation);
  fromLocation();
})();
