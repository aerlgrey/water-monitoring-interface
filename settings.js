(function () {
  function $(id) { return document.getElementById(id); }

  const PRESETS = {
    custom: null,
    default: {
      label: "Default (general)",
      values: {
        ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
        turbidity: { goodMax: 5, warnMax: 25 },
        temperature: { goodMin: 15, goodMax: 30, warnMin: 10, warnMax: 35 },
        tds: { goodMax: 300, warnMax: 600 },
      },
    },
    drinking: {
      label: "Drinking water (WHO-inspired)",
      values: {
        ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.5 },
        turbidity: { goodMax: 1, warnMax: 5 },
        temperature: { goodMin: 10, goodMax: 25, warnMin: 5, warnMax: 35 },
        tds: { goodMax: 300, warnMax: 600 },
      },
    },
    aquarium: {
      label: "Aquarium (freshwater tropical)",
      values: {
        ph: { goodMin: 6.5, goodMax: 7.5, warnMin: 6.0, warnMax: 8.0 },
        turbidity: { goodMax: 5, warnMax: 20 },
        temperature: { goodMin: 24, goodMax: 28, warnMin: 22, warnMax: 30 },
        tds: { goodMax: 300, warnMax: 500 },
      },
    },
    aquaculture: {
      label: "Aquaculture (tilapia/catfish)",
      values: {
        ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
        turbidity: { goodMax: 30, warnMax: 80 },
        temperature: { goodMin: 25, goodMax: 32, warnMin: 20, warnMax: 35 },
        tds: { goodMax: 500, warnMax: 1000 },
      },
    },
    river: {
      label: "River / surface water",
      values: {
        ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
        turbidity: { goodMax: 10, warnMax: 50 },
        temperature: { goodMin: 15, goodMax: 30, warnMin: 10, warnMax: 35 },
        tds: { goodMax: 500, warnMax: 1000 },
      },
    },
  };

  const METRICS = {
    ph: {
      label: "pH",
      scaleMin: 0,
      scaleMax: 14,
      step: 0.1,
      decimals: 1,
      kind: "range",
      fields: { goodMin: "ph-good-min", goodMax: "ph-good-max", warnMin: "ph-warn-min", warnMax: "ph-warn-max" },
    },
    temperature: {
      label: "Temperature",
      scaleMin: 0,
      scaleMax: 50,
      step: 0.5,
      decimals: 1,
      kind: "range",
      fields: { goodMin: "temp-good-min", goodMax: "temp-good-max", warnMin: "temp-warn-min", warnMax: "temp-warn-max" },
    },
    turbidity: {
      label: "Turbidity",
      scaleMin: 0,
      scaleMax: 50,
      step: 0.1,
      decimals: 1,
      kind: "max",
      fields: { goodMax: "turb-good-max", warnMax: "turb-warn-max" },
    },
    tds: {
      label: "TDS",
      scaleMin: 0,
      scaleMax: 1000,
      step: 10,
      decimals: 0,
      kind: "max",
      fields: { goodMax: "tds-good-max", warnMax: "tds-warn-max" },
    },
  };

  function toNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function roundToStep(value, step) {
    if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return value;
    const rounded = Math.round(value / step) * step;
    // avoid float artifacts
    return Number((Math.round(rounded * 1000000) / 1000000).toFixed(6));
  }

  function fmtMetric(metricKey, value) {
    if (!Number.isFinite(value)) return "--";
    const m = METRICS[metricKey];
    return Number(value).toFixed(m.decimals);
  }

  function showMessage(text, type) {
    const el = $("settings-message");
    if (!el) return;
    el.textContent = text;
    el.className = "form-message is-visible " + (type || "");
  }

  function clearMessage() {
    const el = $("settings-message");
    if (!el) return;
    el.textContent = "";
    el.className = "form-message";
  }

  function showToast(text) {
    const el = $("settings-saved-toast");
    if (!el) return;
    el.textContent = text || "Saved";
    el.classList.add("is-visible");
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => el.classList.remove("is-visible"), 2200);
  }

  function readMetric(metricKey) {
    const m = METRICS[metricKey];
    const out = {};
    for (const [key, id] of Object.entries(m.fields)) {
      const el = $(id);
      const raw = el ? String(el.value).trim() : "";
      out[key] = raw === "" ? null : toNum(raw);
    }
    return out;
  }

  function writeMetric(metricKey, values, opts) {
    const m = METRICS[metricKey];
    const silent = opts && opts.silent;
    for (const [key, id] of Object.entries(m.fields)) {
      const el = $(id);
      if (!el) continue;
      const v = values[key];
      const next = Number.isFinite(v) ? String(v) : "";
      if (el.value !== next) el.value = next;
    }
    if (!silent) {
      renderMetric(metricKey);
      syncPresetSelection();
    }
  }

  function fillForm(t) {
    if (!t) return;
    writeMetric("ph", t.ph, { silent: true });
    writeMetric("temperature", t.temperature, { silent: true });
    writeMetric("turbidity", t.turbidity, { silent: true });
    writeMetric("tds", t.tds, { silent: true });
    renderAll();
    syncPresetSelection();
  }

  function collectForm() {
    return {
      ph: readMetric("ph"),
      temperature: readMetric("temperature"),
      turbidity: readMetric("turbidity"),
      tds: readMetric("tds"),
    };
  }

  function setFieldError(metricKey, key, message) {
    const err = $("err-" + metricKey + "-" + key);
    if (err) err.textContent = message || "";
    const fieldId = METRICS[metricKey].fields[key];
    const input = fieldId ? $(fieldId) : null;
    const field = input ? input.closest(".field") : null;
    if (field) field.classList.toggle("has-error", Boolean(message));
  }

  function clearErrors(metricKey) {
    const m = METRICS[metricKey];
    Object.keys(m.fields).forEach((key) => setFieldError(metricKey, key, ""));
  }

  function validateMetric(metricKey) {
    const m = METRICS[metricKey];
    const v = readMetric(metricKey);
    const errors = {};
    let first = "";

    function add(key, msg) {
      if (!errors[key]) errors[key] = msg;
      if (!first) first = m.label + ": " + msg;
    }

    for (const key of Object.keys(m.fields)) {
      if (v[key] === null) add(key, "Required.");
      else if (!Number.isFinite(v[key])) add(key, "Enter a valid number.");
    }

    if (m.kind === "range") {
      const { goodMin, goodMax, warnMin, warnMax } = v;
      if (goodMin !== null && (goodMin < m.scaleMin || goodMin > m.scaleMax)) add("goodMin", "Must be between " + m.scaleMin + " and " + m.scaleMax + ".");
      if (goodMax !== null && (goodMax < m.scaleMin || goodMax > m.scaleMax)) add("goodMax", "Must be between " + m.scaleMin + " and " + m.scaleMax + ".");
      if (warnMin !== null && (warnMin < m.scaleMin || warnMin > m.scaleMax)) add("warnMin", "Must be between " + m.scaleMin + " and " + m.scaleMax + ".");
      if (warnMax !== null && (warnMax < m.scaleMin || warnMax > m.scaleMax)) add("warnMax", "Must be between " + m.scaleMin + " and " + m.scaleMax + ".");
      if (warnMin !== null && goodMin !== null && warnMin > goodMin) add("warnMin", "Must be " + fmtMetric(metricKey, goodMin) + " or lower.");
      if (goodMin !== null && goodMax !== null && goodMin > goodMax) add("goodMin", "Must be " + fmtMetric(metricKey, goodMax) + " or lower.");
      if (goodMax !== null && warnMax !== null && goodMax > warnMax) add("goodMax", "Must be " + fmtMetric(metricKey, warnMax) + " or lower.");
    } else {
      const { goodMax, warnMax } = v;
      if (goodMax !== null && goodMax < 0) add("goodMax", "Must be 0 or greater.");
      if (warnMax !== null && warnMax < 0) add("warnMax", "Must be 0 or greater.");
      if (goodMax !== null && warnMax !== null && goodMax > warnMax) add("goodMax", "Must be " + fmtMetric(metricKey, warnMax) + " or lower.");
    }

    for (const key of Object.keys(m.fields)) {
      setFieldError(metricKey, key, errors[key] || "");
    }
    return { ok: Object.keys(errors).length === 0, firstError: first, values: v };
  }

  function validateAll() {
    let first = "";
    let ok = true;
    for (const metricKey of Object.keys(METRICS)) {
      const res = validateMetric(metricKey);
      if (!res.ok) {
        ok = false;
        if (!first) first = res.firstError;
      }
    }
    return { ok, firstError: first };
  }

  function getScale(metricKey, values) {
    const m = METRICS[metricKey];
    let min = m.scaleMin;
    let max = m.scaleMax;
    if (m.kind === "max") {
      const warn = Number.isFinite(values.warnMax) ? values.warnMax : 0;
      const good = Number.isFinite(values.goodMax) ? values.goodMax : 0;
      // Keep scale stable/readable and always include values.
      const needed = Math.max(warn, good, 1);
      if (metricKey === "turbidity") {
        max = Math.max(10, Math.ceil((needed * 1.25) / 10) * 10);
        if (needed <= 50) max = Math.max(max, 50);
      } else {
        max = Math.max(200, Math.ceil((needed * 1.25) / 100) * 100);
      }
      min = 0;
    }
    return { min, max };
  }

  function pct(value, min, max) {
    if (!Number.isFinite(value) || max <= min) return 0;
    return ((clamp(value, min, max) - min) / (max - min)) * 100;
  }

  function setSeg(id, leftPct, rightPct) {
    const el = $(id);
    if (!el) return;
    const l = clamp(Math.min(leftPct, rightPct), 0, 100);
    const r = clamp(Math.max(leftPct, rightPct), 0, 100);
    el.style.left = l + "%";
    el.style.width = Math.max(0, r - l) + "%";
  }

  function setHandle(metricKey, key, value, scaleMin, scaleMax) {
    const el = $("handle-" + metricKey + "-" + key);
    if (!el) return;
    const hidden = !Number.isFinite(value);
    el.style.display = hidden ? "none" : "";
    if (!hidden) el.style.left = pct(value, scaleMin, scaleMax) + "%";
  }

  function renderMetric(metricKey) {
    const m = METRICS[metricKey];
    const v = readMetric(metricKey);
    const scale = getScale(metricKey, v);
    const track = $("band-" + metricKey + "-track");
    if (track) track.classList.toggle("is-empty", Object.values(v).some((x) => x === null));

    if (m.kind === "range") {
      const warnMin = v.warnMin;
      const goodMin = v.goodMin;
      const goodMax = v.goodMax;
      const warnMax = v.warnMax;
      setSeg("band-" + metricKey + "-poor-left", 0, pct(Number.isFinite(warnMin) ? warnMin : scale.min, scale.min, scale.max));
      setSeg("band-" + metricKey + "-warn-left", pct(Number.isFinite(warnMin) ? warnMin : scale.min, scale.min, scale.max), pct(Number.isFinite(goodMin) ? goodMin : scale.min, scale.min, scale.max));
      setSeg("band-" + metricKey + "-good", pct(Number.isFinite(goodMin) ? goodMin : scale.min, scale.min, scale.max), pct(Number.isFinite(goodMax) ? goodMax : scale.max, scale.min, scale.max));
      setSeg("band-" + metricKey + "-warn-right", pct(Number.isFinite(goodMax) ? goodMax : scale.max, scale.min, scale.max), pct(Number.isFinite(warnMax) ? warnMax : scale.max, scale.min, scale.max));
      setSeg("band-" + metricKey + "-poor-right", pct(Number.isFinite(warnMax) ? warnMax : scale.max, scale.min, scale.max), 100);

      setHandle(metricKey, "warnMin", warnMin, scale.min, scale.max);
      setHandle(metricKey, "goodMin", goodMin, scale.min, scale.max);
      setHandle(metricKey, "goodMax", goodMax, scale.min, scale.max);
      setHandle(metricKey, "warnMax", warnMax, scale.min, scale.max);

      const ids = { warnMin: "-v-warnMin", goodMin: "-v-goodMin", goodMax: "-v-goodMax", warnMax: "-v-warnMax" };
      for (const [k, suffix] of Object.entries(ids)) {
        const el = $("band-" + metricKey + suffix);
        if (el) el.textContent = Number.isFinite(v[k]) ? fmtMetric(metricKey, v[k]) : "—";
      }
    } else {
      const goodMax = v.goodMax;
      const warnMax = v.warnMax;
      const goodPct = pct(Number.isFinite(goodMax) ? goodMax : 0, scale.min, scale.max);
      const warnPct = pct(Number.isFinite(warnMax) ? warnMax : 0, scale.min, scale.max);
      setSeg("band-" + metricKey + "-good", 0, goodPct);
      setSeg("band-" + metricKey + "-warn", goodPct, warnPct);
      setSeg("band-" + metricKey + "-poor", warnPct, 100);

      setHandle(metricKey, "goodMax", goodMax, scale.min, scale.max);
      setHandle(metricKey, "warnMax", warnMax, scale.min, scale.max);

      const g = $("band-" + metricKey + "-v-goodMax");
      const w = $("band-" + metricKey + "-v-warnMax");
      if (g) g.textContent = "Good ≤ " + (Number.isFinite(goodMax) ? fmtMetric(metricKey, goodMax) : "—");
      if (w) w.textContent = "Warning ≤ " + (Number.isFinite(warnMax) ? fmtMetric(metricKey, warnMax) : "—");
      const scaleMaxEl = $("band-" + metricKey + "-scale-max");
      if (scaleMaxEl) scaleMaxEl.textContent = fmtMetric(metricKey, scale.max) + (metricKey === "tds" ? " ppm" : " NTU");
    }
  }

  function renderAll() {
    Object.keys(METRICS).forEach(renderMetric);
  }

  function valuesEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function syncPresetSelection() {
    const sel = $("preset-select");
    if (!sel) return;
    const current = collectForm();
    let match = "custom";
    for (const [key, preset] of Object.entries(PRESETS)) {
      if (!preset) continue;
      if (valuesEqual(current, preset.values)) { match = key; break; }
    }
    if (sel.value !== match) sel.value = match;
  }

  function applyPreset(key) {
    const preset = PRESETS[key];
    if (!preset) { syncPresetSelection(); return; }
    fillForm(window.WM_THRESHOLDS.clone(preset.values));
    clearMessage();
    Object.keys(METRICS).forEach(clearErrors);
    renderAll();
    const sel = $("preset-select");
    if (sel) sel.value = key;
    showMessage("Preset applied: " + preset.label + ". Review values, then Save thresholds.", "success");
  }

  function bindFieldEvents() {
    for (const [metricKey, m] of Object.entries(METRICS)) {
      for (const [key, id] of Object.entries(m.fields)) {
        const el = $(id);
        if (!el) continue;
        const handler = () => {
          renderMetric(metricKey);
          validateMetric(metricKey);
          syncPresetSelection();
          clearMessage();
        };
        el.addEventListener("input", handler);
        el.addEventListener("change", handler);
      }
    }
  }

  // Draggable handles (pointer events). Number inputs remain the precise fallback.
  function bindHandleDrag() {
    let drag = null;

    function onPointerDown(e) {
      const handle = e.target.closest(".threshold-handle");
      if (!handle) return;
      const metricKey = handle.dataset.metric;
      const key = handle.dataset.key;
      if (!METRICS[metricKey] || !METRICS[metricKey].fields[key]) return;
      e.preventDefault();
      const track = $("band-" + metricKey + "-track");
      if (!track) return;
      handle.setPointerCapture(e.pointerId);
      drag = { metricKey, key, handle, pointerId: e.pointerId, track };
    }

    function onPointerMove(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const { metricKey, key, track } = drag;
      const m = METRICS[metricKey];
      const rect = track.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const scale = getScale(metricKey, readMetric(metricKey));
      let value = scale.min + ratio * (scale.max - scale.min);
      value = roundToStep(value, m.step);
      value = clamp(value, scale.min, scale.max);

      // Constrain against neighboring handles to keep a valid order.
      const v = readMetric(metricKey);
      if (m.kind === "range") {
        if (key === "warnMin") value = Math.min(value, v.goodMin ?? scale.max);
        if (key === "goodMin") value = clamp(value, v.warnMin ?? scale.min, v.goodMax ?? scale.max);
        if (key === "goodMax") value = clamp(value, v.goodMin ?? scale.min, v.warnMax ?? scale.max);
        if (key === "warnMax") value = Math.max(value, v.goodMax ?? scale.min);
      } else {
        if (key === "goodMax") value = Math.min(value, v.warnMax ?? scale.max);
        if (key === "warnMax") value = Math.max(value, v.goodMax ?? scale.min);
      }
      value = roundToStep(value, m.step);

      const input = $(m.fields[key]);
      if (input) input.value = String(value);
      renderMetric(metricKey);
      validateMetric(metricKey);
      syncPresetSelection();
      clearMessage();
    }

    function onPointerUp(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      try { drag.handle.releasePointerCapture(e.pointerId); } catch {}
      drag = null;
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  function init() {
    const form = $("thresholds-form");
    if (!form || !window.WM_THRESHOLDS) return;

    fillForm(window.WM_THRESHOLDS.loadThresholds());
    bindFieldEvents();
    bindHandleDrag();

    const presetSel = $("preset-select");
    if (presetSel) {
      presetSel.addEventListener("change", () => {
        if (presetSel.value === "custom") {
          clearMessage();
          return;
        }
        applyPreset(presetSel.value);
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const validation = validateAll();
      if (!validation.ok) {
        showMessage(validation.firstError || "Please fix the highlighted fields.", "error");
        const firstBad = document.querySelector(".field.has-error input");
        if (firstBad) firstBad.focus();
        return;
      }

      const t = collectForm();
      const saved = window.WM_THRESHOLDS.saveThresholds(t);
      fillForm(saved);
      clearMessage();
      showToast("Saved");
      showMessage("Thresholds saved. The dashboard will use these ranges on the next refresh/load.", "success");
    });

    const resetBtn = $("reset-thresholds");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        const defaults = window.WM_THRESHOLDS.resetThresholds();
        fillForm(defaults);
        Object.keys(METRICS).forEach(clearErrors);
        clearMessage();
        showToast("Reset to defaults");
        showMessage("Thresholds reset to defaults.", "success");
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
