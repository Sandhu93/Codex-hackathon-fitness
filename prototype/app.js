(() => {
  "use strict";
  const demo = globalThis.AclDemo;
  const root = document.getElementById("screen");
  const storageKey = "acl-rehab-local-simulator-v1";
  const ids = ["A", "B"];
  const labels = {
    start: "Session started", restart: "Restarted at level 1", stop: "Both channels stopped",
    pad_lost: "Pad contact lost", pad_restored: "Pad contact restored", clip_off: "Finger clip off",
    clip_attached: "Finger clip attached", connected: "Unit connected", disconnected: "Unit disconnected",
    complete: "Target reached",
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
  let storageAvailable = true;
  let clinic = demo.clinicSeed();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (saved?.plan?.channels?.A && saved?.plan?.channels?.B && saved.limits && Array.isArray(saved.sessions)) clinic = saved;
  } catch {
    storageAvailable = false;
  }
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(clinic)); }
    catch { storageAvailable = false; }
  }
  let role = "patient";
  let session = demo.newRun();
  let cleared = false;
  let selectedId = null;
  let message = "";
  let info = "";
  const when = (timestamp) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
  const badge = (copy, state = "") => `<span class="badge ${state}">${esc(copy)}</span>`;
  const action = (name, text, tone = "", disabled = false) =>
    `<button class="action ${tone}" type="button" data-action="${name}" ${disabled ? "disabled" : ""}>${text}</button>`;
  const row = (label, value) => `<div class="row"><strong>${label}</strong>${value}</div>`;
  const notice = () => message
    ? `<p class="notice" role="alert">${esc(message)}</p>`
    : info ? `<p class="hint" role="status">${esc(info)}</p>` : "";
  const pain = (which, value) => `<label class="field">${which === "before" ? "Pain before" : "Pain after"} (0–10)
    <input id="pain-${which}" type="number" min="0" max="10" step="1" value="${value ?? ""}" required>
  </label>`;
  const currentPhase = () => session.phase === "squeeze" ? "Squeeze" : "Rest";

  function patient() {
    const ready = session.phase === "ready";
    const running = demo.live(session);
    const stopped = session.phase === "stopped";
    const complete = session.phase === "finished";
    const saved = session.phase === "done";
    const planCount = session.target || clinic.plan.repetitions;
    const padsReady = ids.every((id) => session.pads[id]);
    const dots = Array.from({ length: planCount }, (_, i) => {
      const status = i < session.completed.length ? "done" : i === session.completed.length && running ? "active" : "";
      return `<span class="pulse-mark ${status}" aria-hidden="true"></span>`;
    }).join("");
    return `<section class="hero"><div><p class="eyebrow">Patient · ACL-024</p><h1>Today’s session</h1>
      <p class="subtle">Simulated plan v${clinic.plan.version} · ${planCount} squeezes · demo time is compressed</p></div>
      ${badge(session.connected ? "Unit connected" : "Unit disconnected", session.connected ? "good" : "bad")}</section>
      <div class="grid"><section class="card stack" aria-label="Patient session">
        <div><h2>Session</h2><div class="steps">${dots}</div><p class="hint">${session.completed.length} of ${planCount} completed</p></div>
        ${ready ? `<div class="fields">${pain("before", session.painBefore)}
          <label class="check"><input id="safety" type="checkbox" ${cleared ? "checked" : ""}> Demo safety check cleared</label>
          <div class="level">${action("decrease", "−", "secondary", session.level <= 1)}
          <output aria-label="Strength level">Level ${session.level}</output>${action("increase", "+", "secondary", session.level >= session.ceiling)}</div>
          <div>${action("start", "Start simulated session")}</div>
        </div>` : ""}
        ${running ? `<div class="phase ${session.phase}" aria-label="Current phase">
          <p class="phase-name">${currentPhase()}</p><div class="countdown" id="countdown">${Math.max(1, Math.ceil((session.due - Date.now()) / 1000))}</div>
          <p>Seconds · level ${session.level}</p>${action("stop", "Stop", "stop")}
        </div>` : ""}
        ${stopped ? `<div class="notice" role="status">${esc(session.reason)} Both channels are off.</div>
          ${action("start", "Resume at level 1", "", !padsReady || !session.connected)}` : ""}
        ${(complete || stopped) ? `<div class="fields"><h3>${complete ? "Session finished" : "Finish early instead"}</h3>
          ${pain("after", session.painAfter)}<div>${action("save", "Save and open clinician dashboard")}</div></div>` : ""}
        ${saved ? `<p role="status">This session was saved to the demo dashboard.</p>
          <div>${action("new", "New simulated session", "secondary")}</div>` : ""}
        ${notice()}
      </section><aside class="card"><h2>Simulated unit</h2><p class="hint">Use these controls to demonstrate a sensor interruption.</p>
        <div class="rows">
          ${ids.map((id) => row("Channel " + id + " pads", badge(session.pads[id] ? "Contact good" : "Contact lost", session.pads[id] ? "good" : "bad"))).join("")}
          ${row("Finger clip", badge(session.clip ? "Attached" : "Heart rate not available", session.clip ? "good" : "warn"))}
        </div>
        <div class="actions">
          ${ids.map((id) => action("pad-" + id, (session.pads[id] ? "Lift " : "Refit ") + "pad " + id, "secondary", saved)).join("")}
          ${action("clip", session.clip ? "Remove finger clip" : "Attach finger clip", "secondary", saved)}
          ${action("link", session.connected ? "Disconnect" : "Reconnect", "secondary", saved)}
        </div>
      </aside></div>`;
  }

  const channelFields = (id) => {
    const channel = clinic.plan.channels[id];
    return `<div class="channel"><h3>Channel ${id}</h3>
      <label class="check"><input type="checkbox" name="enabled${id}" ${channel.enabled ? "checked" : ""}> Enable channel ${id}</label>
      <div class="split"><label class="field">Muscle label<input name="label${id}" maxlength="40" value="${esc(channel.label)}"></label>
      <label class="field">Level 10 current (mA)<input name="top${id}" type="number" min="0" max="${clinic.limits[id]}" value="${channel.top}"></label></div>
      <p class="hint">Doctor ceiling: ${clinic.limits[id]} mA</p></div>`;
  };

  function currentTable() {
    return `<div class="table-wrap"><table aria-label="Current in mA at each strength level"><thead><tr><th>mA</th>
      ${demo.table(10).map((i) => `<th scope="col">${i}</th>`).join("")}</tr></thead><tbody>
      ${ids.map((id) => {
        const channel = clinic.plan.channels[id];
        return `<tr><th scope="row">${id}</th>${demo.table(channel.top).map((n) => `<td>${channel.enabled ? n : "–"}</td>`).join("")}</tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function history() {
    const report = clinic.sessions.find((record) => record.id === selectedId) ?? clinic.sessions[0];
    if (!report) return `<section class="card"><h2>Session history</h2><p class="hint">Run and save a patient session to see a report here.</p>
      ${action("patient", "Open patient simulator", "secondary")}</section>`;
    const avg = report.repetitions.flatMap((item) => item.heart === null ? [] : [item.heart]);
    const average = avg.length ? Math.round(avg.reduce((sum, n) => sum + n, 0) / avg.length) + " bpm" : "Not available";
    return `<section class="card"><h2>Session history</h2><div class="rows">
      ${clinic.sessions.slice(0, 8).map((item) => `<button type="button" class="row session" data-session="${esc(item.id)}" aria-pressed="${item.id === report.id}">
      <span>${when(item.started)}</span>${badge(item.status, item.status === "Completed" ? "good" : "warn")}</button>`).join("")}</div>
      <div class="actions">${badge("Simulated data", "warn")}${badge("Plan v" + report.planVersion)}
      ${report.interruptions ? badge("Interruption recorded", "warn") : ""}</div>
      <div class="metrics" style="margin-top:12px">
      <div class="metric"><strong>${report.repetitions.length}/${report.target}</strong>Squeezes</div>
      <div class="metric"><strong>${report.painBefore} → ${report.painAfter}</strong>Pain</div>
      <div class="metric"><strong>${average}</strong>Simulated pulse</div>
      </div>
      ${report.repetitions.length > 0 ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Level</th><th>A (mA)</th><th>B (mA)</th></tr></thead>
      <tbody>${report.repetitions.map((r, i) => `<tr><td>${i + 1}</td><td>${r.level}</td><td>${r.A}</td><td>${r.B}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <h3 style="margin-top:14px">Session events</h3><ul class="events">${report.events.map((e) =>
      `<li>${Math.round((e.at - report.started) / 1000)} s · ${esc(labels[e.type] ?? e.type)}${e.channel ? " · channel " + esc(e.channel) : ""}${e.reason && !e.channel ? " · " + esc(e.reason) : ""}</li>`).join("")}</ul>
      </section>`;
  }

  function clinician() {
    const doctor = role === "doctor";
    const validation = demo.validatePlan(clinic.limits, clinic.plan);
    return `<section class="hero"><div><p class="eyebrow">Clinic · ${doctor ? "Doctor" : "Physio"}</p><h1>Patient ACL-024</h1>
      <p class="subtle">${storageAvailable ? "Synthetic data is saved in this browser." : "Browser storage is unavailable; data lasts until this page closes."}</p></div>
      ${badge("Local demo roles")}</section>
      <div class="grid"><section class="card"><h2>${doctor ? "Doctor limits" : "Plan editor"}</h2>
        <p class="hint">${doctor ? "Set the simulated current ceiling for each channel." : "One patient level selects the two channel currents."}</p>
        ${doctor ? `<form id="limits" class="fields">
          <label class="check"><input type="checkbox" name="allowed" ${clinic.limits.allowed ? "checked" : ""}> Allow simulated stimulation</label>
          <div class="split">${ids.map((id) => `<label class="field">Channel ${id} ceiling (mA)
            <input type="number" name="limit${id}" min="10" max="100" value="${clinic.limits[id]}" required></label>`).join("")}</div>
          <div><button class="action" type="submit">Save limits</button></div>
        </form>` : `<form id="plan" class="fields">
          <label class="field">Simulated squeezes<input name="repetitions" type="number" min="1" max="10" value="${clinic.plan.repetitions}" required></label>
          <div>${ids.map(channelFields).join("")}</div>
          <div><button class="action" type="submit">Publish demo plan</button></div>
        </form>${currentTable()}`}
        ${validation ? `<p class="notice">${esc(validation)}</p>` : ""}
        ${notice()}
      </section>${history()}</div>`;
  }

  function render() {
    for (const button of document.querySelectorAll("[data-role]")) button.setAttribute("aria-pressed", String(button.dataset.role === role));
    root.innerHTML = role === "patient" ? patient() : clinician();
  }

  function navigate(next) {
    if (next === role) return;
    if (role === "patient") demo.stop(session, Date.now(), "The patient screen was left.");
    role = next;
    message = "";
    info = "";
    render();
  }

  function handleAction(name) {
    const time = Date.now();
    message = "";
    info = "";
    switch (name) {
      case "patient": navigate("patient"); return;
      case "start":
        message = cleared ? demo.start(session, clinic, time) : "Clear the demo safety check first.";
        break;
      case "decrease": session.level = Math.max(1, session.level - 1); break;
      case "increase": session.level = Math.min(session.ceiling, session.level + 1); break;
      case "stop": demo.stop(session, time, "Patient pressed Stop."); break;
      case "pad-A": demo.togglePad(session, "A", time); break;
      case "pad-B": demo.togglePad(session, "B", time); break;
      case "clip": demo.toggleClip(session, time); break;
      case "link": demo.toggleLink(session, time); break;
      case "new": session = demo.newRun(); cleared = false; break;
      case "save":
        message = demo.save(session, clinic, time);
        if (!message) {
          persist();
          selectedId = clinic.sessions[0].id;
          navigate("physio");
          return;
        }
        break;
    }
    render();
  }

  document.addEventListener("click", (e) => {
    const target = e.target.closest("button");
    if (!target || target.disabled) return;
    if (target.dataset.role) navigate(target.dataset.role);
    if (target.dataset.action) handleAction(target.dataset.action);
    if (target.dataset.session) { selectedId = target.dataset.session; render(); }
  });

  document.addEventListener("input", (e) => {
    const field = e.target;
    if (!(field instanceof HTMLInputElement)) return;
    if (field.id === "safety") cleared = field.checked;
    if (field.id === "pain-before" || field.id === "pain-after") {
      const value = field.validity.valid && field.value !== "" ? field.valueAsNumber : null;
      if (field.id === "pain-before") session.painBefore = value;
      else session.painAfter = value;
    }
  });

  document.addEventListener("submit", (e) => {
    if (!["limits", "plan"].includes(e.target.id)) return;
    e.preventDefault();
    const data = new FormData(e.target);
    message = "";
    info = "";
    if (e.target.id === "limits" && role === "doctor") {
      const caps = { A: Number(data.get("limitA")), B: Number(data.get("limitB")) };
      if (!ids.every((id) => Number.isInteger(caps[id]) && caps[id] >= 10 && caps[id] <= 100)) {
        message = "Enter both simulated ceilings from 10 to 100 mA.";
      } else {
        clinic.limits = { allowed: data.has("allowed"), ...caps };
        info = "Doctor limits saved.";
        persist();
      }
    } else if (e.target.id === "plan" && role === "physio") {
      const proposed = { version: clinic.plan.version + 1, repetitions: Number(data.get("repetitions")),
        channels: Object.fromEntries(ids.map((id) => [id, {
          enabled: data.has("enabled" + id), label: String(data.get("label" + id)).trim(), top: Number(data.get("top" + id)),
        }])) };
      message = demo.validatePlan(clinic.limits, proposed);
      if (message) {
        const status = e.target.parentElement.querySelector("[data-form-error]") || document.createElement("p");
        status.dataset.formError = "";
        status.className = "notice";
        status.setAttribute("role", "alert");
        status.textContent = message;
        if (!status.isConnected) e.target.after(status);
        return;
      }
      clinic.plan = proposed;
      info = "Demo plan published.";
      persist();
    }
    render();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && demo.live(session)) {
      demo.stop(session, Date.now(), "The patient screen was hidden.");
      render();
    }
  });

  setInterval(() => {
    if (role !== "patient" || !demo.live(session)) return;
    const time = Date.now();
    if (demo.tick(session, time)) { render(); return; }
    const countdown = document.getElementById("countdown");
    const remaining = String(Math.max(1, Math.ceil((session.due - time) / 1000)));
    if (countdown && countdown.textContent !== remaining) countdown.textContent = remaining;
  }, 120);

  render();
})();
