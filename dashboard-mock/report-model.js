(() => {
  "use strict";

  const FORMAT = "acl-rehab-mock-session";
  const SIZE_LIMIT = 512 * 1024;
  const MAX_DURATION = 24 * 60 * 60 * 1000;
  const events = {
    patient_stop: "Stop pressed",
    knee_pain: "Knee pain reported",
    pad_check: "Pad check opened",
    pad_refitted: "Pad refitted",
    app_background: "App sent to background",
    back_navigation: "Back pressed during session",
    resumed: "Resumed at level 1",
    clip_on: "Finger clip fitted",
    clip_off: "Finger clip removed",
    skipped_to_lifts: "Skipped remaining squeezes",
    tilt_demo_started: "Phone tilt demo started",
  };
  const labels = { completed: "Completed", stopped: "Stopped early", ended_early: "Ended early" };
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const nullable = (value, min, max) => value === null || integer(value, min, max);
  const text = (value, pattern) => typeof value === "string" && pattern.test(value);
  const entries = (value, limit, validate) => Array.isArray(value) && value.length <= limit && value.every(validate);

  function validate(report) {
    if (!report || report.format !== FORMAT || report.version !== 1 || report.simulated !== true) {
      throw new Error("Choose a simulated JSON report exported by the Android mock.");
    }
    const { id, patientCode, appVersion, timeZone, startedAt, endedAt, durationMs, status, plan, pain, swelling,
      resting, phoneTiltCycles, squeezes, heartSamples, events: timeline } = report;
    const duration = Date.parse(endedAt) - Date.parse(startedAt);
    const offset = (value) => integer(value, 0, durationMs);
    const valid = text(id, /^[\w-]{8,80}$/) && text(patientCode, /^ACL-\d{3,8}$/)
      && text(appVersion, /^[\w.-]{1,32}$/) && text(timeZone, /^[\w/+-]{1,75}$/)
      && text(startedAt, /^\d{4}-\d{2}-\d{2}T.+Z$/) && text(endedAt, /^\d{4}-\d{2}-\d{2}T.+Z$/)
      && integer(durationMs, 0, MAX_DURATION) && duration === durationMs && Object.hasOwn(labels, status)
      && plan && ["demo", "plan"].includes(plan.timing) && integer(plan.target, 1, 20)
      && integer(plan.rampUpMs, 0, 20000) && integer(plan.holdMs, 1, 20000)
      && integer(plan.rampDownMs, 0, 20000) && integer(plan.restMs, 0, 300000)
      && pain && [pain.before, pain.after, pain.atStop].every((value) => nullable(value, 0, 10))
      && (swelling === null || typeof swelling === "boolean") && nullable(phoneTiltCycles, 0, 3000)
      && resting && [resting.before, resting.after].every((value) => nullable(value, 1, 250))
      && entries(squeezes, 120, (item) => item && offset(item.atMs) && offset(item.endMs) && item.endMs >= item.atMs
        && integer(item.level, 1, 10) && typeof item.completed === "boolean")
      && entries(heartSamples, 1200, (item) => item && offset(item.atMs) && nullable(item.bpm, 1, 250))
      && entries(timeline, 500, (item) => item && offset(item.atMs) && Object.hasOwn(events, item.kind)
        && [null, "A", "B"].includes(item.channel));
    const completed = valid ? squeezes.filter((item) => item.completed).length : 0;
    if (!valid || completed > plan.target || (status === "completed" && completed !== plan.target)) {
      throw new Error("This demo report has missing or inconsistent session data.");
    }
    try {
      new Intl.DateTimeFormat("en", { timeZone });
    } catch {
      throw new Error("This demo report has an unknown time zone.");
    }
    return report;
  }

  function parse(raw) {
    let report;
    try { report = JSON.parse(raw); } catch { throw new Error("This file is not readable JSON."); }
    return validate(report);
  }

  function canonical(value) {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (value && typeof value === "object") {
      return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
    }
    return JSON.stringify(value);
  }

  function merge(records, incoming) {
    const previous = records.find(({ report }) => report.id === incoming.id);
    if (!previous) return { outcome: "imported", records: [...records, { report: incoming, sample: false }] };
    return { outcome: canonical(previous.report) === canonical(incoming) ? "duplicate" : "conflict", records };
  }

  function facts(report) {
    const { pain, events: timeline, squeezes, heartSamples } = report;
    const observations = heartSamples.filter(({ bpm }) => bpm !== null);
    const flags = [];
    if (report.swelling === true) flags.push("New swelling, redness or heat reported");
    if (pain.before !== null && pain.after !== null && pain.after - pain.before >= 2) {
      flags.push("Pain rose by " + (pain.after - pain.before) + " points");
    }
    if ([pain.before, pain.after, pain.atStop].some((value) => value !== null && value > 5)) flags.push("Reported pain above 5");
    if (timeline.some(({ kind }) => kind === "patient_stop")) flags.push("Stop pressed");
    if (timeline.some(({ kind }) => kind === "knee_pain")) flags.push("Stopped with knee pain");
    if (timeline.some(({ kind }) => kind === "pad_check")) flags.push("Patient opened a pad check");
    return {
      count: squeezes.filter(({ completed }) => completed).length,
      top: squeezes.length ? Math.max(...squeezes.map(({ level }) => level)) : null,
      early: squeezes.filter(({ completed }) => !completed).length,
      bpm: observations.length ? [Math.min(...observations.map(({ bpm }) => bpm)), Math.max(...observations.map(({ bpm }) => bpm))] : null,
      flags,
    };
  }

  function heartSegments(samples) {
    const segments = [];
    let segment = [];
    let last = -Infinity;
    for (const { atMs, bpm } of [...samples].sort((a, b) => a.atMs - b.atMs)) {
      if (bpm === null || atMs - last > 2500) {
        if (segment.length) segments.push(segment);
        segment = [];
      }
      if (bpm !== null) segment.push({ atMs, bpm });
      last = atMs;
    }
    if (segment.length) segments.push(segment);
    return segments;
  }

  globalThis.AclReports = { FORMAT, SIZE_LIMIT, events, labels, validate, parse, merge, facts, heartSegments };
})();
