(() => {
  "use strict";
  const channels = ["A", "B"];
  const clinicSeed = () => ({
    limits: { allowed: true, A: 65, B: 45 },
    plan: { version: 1, repetitions: 6, channels: {
      A: { enabled: true, label: "Example muscle A", top: 56 },
      B: { enabled: true, label: "Example muscle B", top: 32 },
    } },
    sessions: [],
  });
  const timing = { squeeze: 2_000, rest: 1_250 };
  const live = (run) => run.phase === "squeeze" || run.phase === "rest";
  const output = (run) => run.phase === "squeeze"
    ? { ...run.current }
    : { A: 0, B: 0 };
  const table = (top) => Array.from({ length: 10 }, (_, index) => Math.round((index + 1) * top / 10));

  function validatePlan(limits, plan) {
    if (!limits.allowed) return "The doctor has disabled stimulation.";
    if (!Number.isInteger(plan.repetitions) || plan.repetitions < 1 || plan.repetitions > 10) {
      return "Choose 1 to 10 simulated squeezes.";
    }
    if (!channels.some((id) => plan.channels[id].enabled)) return "Enable at least one channel.";
    for (const id of channels) {
      const channel = plan.channels[id];
      if (!channel.enabled) continue;
      if (!channel.label.trim()) return `Enter a muscle label for channel ${id}.`;
      if (!Number.isInteger(channel.top) || channel.top < 10 || channel.top > limits[id]) {
        return `Channel ${id} needs a top current between 10 and its doctor ceiling of ${limits[id]} mA.`;
      }
    }
    return "";
  }

  function newRun() {
    return {
      phase: "ready", due: 0, level: 4, ceiling: 10, current: { A: 0, B: 0 },
      target: 0, completed: [], events: [], pads: { A: true, B: true }, clip: true,
      connected: true, started: null, planVersion: null, restart: false,
      interrupted: false, reason: "", painBefore: null, painAfter: null,
    };
  }

  function event(run, now, type, details = {}) {
    run.events.push({ at: now, type, ...details });
  }

  function start(run, clinic, now) {
    if (live(run) || run.phase === "done") return "This session is already active or saved.";
    if (run.started !== null && run.completed.length >= run.target) return "The session is complete.";
    if (!run.connected) return "Reconnect the simulated unit to continue.";
    if (channels.some((id) => !run.pads[id])) return "Restore both pad contacts before starting.";
    if (run.painBefore === null) return "Record your starting pain first.";
    const invalid = validatePlan(clinic.limits, clinic.plan);
    if (invalid) return invalid;
    if (run.planVersion !== null && run.planVersion !== clinic.plan.version) return "Start a new session to use the updated plan.";
    if (run.restart) run.level = 1;
    run.target = clinic.plan.repetitions;
    run.planVersion = clinic.plan.version;
    run.started ??= now;
    run.current = Object.fromEntries(channels.map((id) => [
      id, clinic.plan.channels[id].enabled ? table(clinic.plan.channels[id].top)[run.level - 1] : 0,
    ]));
    run.phase = "squeeze";
    run.due = now + timing.squeeze;
    event(run, now, run.restart ? "restart" : "start", { level: run.level });
    run.restart = false;
    run.reason = "";
    return "";
  }

  function stop(run, now, reason, channel) {
    if (!live(run)) return;
    run.ceiling = Math.min(run.ceiling, run.level);
    run.phase = "stopped";
    run.due = 0;
    run.restart = true;
    run.interrupted = true;
    run.reason = reason;
    event(run, now, "stop", { reason, channel: channel ?? null, current: { A: 0, B: 0 } });
  }

  function togglePad(run, id, now) {
    run.pads[id] = !run.pads[id];
    event(run, now, run.pads[id] ? "pad_restored" : "pad_lost", { channel: id });
    if (!run.pads[id]) stop(run, now, `Channel ${id} pad lost contact.`, id);
  }

  function toggleClip(run, now) {
    run.clip = !run.clip;
    event(run, now, run.clip ? "clip_attached" : "clip_off");
  }

  function toggleLink(run, now) {
    run.connected = !run.connected;
    event(run, now, run.connected ? "connected" : "disconnected");
    if (!run.connected) stop(run, now, "The simulated unit disconnected.");
  }

  function tick(run, now) {
    if (!live(run) || now < run.due) return false;
    if (run.phase === "squeeze") {
      run.completed.push({ at: now, level: run.level, A: run.current.A, B: run.current.B, heart: run.clip ? 72 + run.completed.length : null });
      if (run.completed.length === run.target) {
        run.phase = "finished";
        run.due = 0;
        event(run, now, "complete");
        return true;
      }
      run.phase = "rest";
      run.due = now + timing.rest;
    } else {
      run.phase = "squeeze";
      run.due = now + timing.squeeze;
    }
    return true;
  }

  function save(run, clinic, now) {
    if (run.started === null || live(run) || run.phase === "done" || run.painAfter === null) {
      return "End the session and record your finishing pain before saving.";
    }
    clinic.sessions.unshift({
      id: String(now), started: run.started, ended: now, planVersion: run.planVersion,
      target: run.target, status: run.completed.length === run.target ? "Completed" : "Ended early",
      painBefore: run.painBefore, painAfter: run.painAfter, interruptions: run.interrupted,
      repetitions: run.completed.slice(), events: run.events.filter(({ at }) => at >= run.started), simulated: true,
    });
    run.phase = "done";
    return "";
  }

  globalThis.AclDemo = { clinicSeed, table, validatePlan, newRun, output, start, stop, togglePad, toggleClip, toggleLink, tick, live, save };
})();
