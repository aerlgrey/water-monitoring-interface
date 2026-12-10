(function () {
  function $(id) {
    return document.getElementById(id);
  }

  function showMessage(text, type) {
    const el = $("settings-message");
    if (!el) return;
    el.textContent = text;
    el.className = "form-message is-visible " + (type || "");
  }

  function readNumber(id) {
    const el = $(id);
    if (!el) return null;
    const raw = String(el.value).trim();
    if (raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function fillForm(t) {
    $("ph-good-min").value = t.ph.goodMin;
    $("ph-good-max").value = t.ph.goodMax;
    $("ph-warn-min").value = t.ph.warnMin;
    $("ph-warn-max").value = t.ph.warnMax;

    $("temp-good-min").value = t.temperature.goodMin;
    $("temp-good-max").value = t.temperature.goodMax;
    $("temp-warn-min").value = t.temperature.warnMin;
    $("temp-warn-max").value = t.temperature.warnMax;

    $("turb-good-max").value = t.turbidity.goodMax;
    $("turb-warn-max").value = t.turbidity.warnMax;

    $("tds-good-max").value = t.tds.goodMax;
    $("tds-warn-max").value = t.tds.warnMax;
  }

  function validateRange(name, goodMin, goodMax, warnMin, warnMax) {
    const values = [goodMin, goodMax, warnMin, warnMax];
    if (values.some((v) => v === null)) return name + ": all fields are required.";
    if (warnMin > goodMin) return name + ": warning min must be <= good min.";
    if (goodMin > goodMax) return name + ": good min must be <= good max.";
    if (goodMax > warnMax) return name + ": good max must be <= warning max.";
    return "";
  }

  function validateMaxOnly(name, goodMax, warnMax) {
    if (goodMax === null || warnMax === null) return name + ": all fields are required.";
    if (goodMax < 0 || warnMax < 0) return name + ": values must be 0 or greater.";
    if (goodMax > warnMax) return name + ": good max must be <= warning max.";
    return "";
  }

  function collectForm() {
    return {
      ph: {
        goodMin: readNumber("ph-good-min"),
        goodMax: readNumber("ph-good-max"),
        warnMin: readNumber("ph-warn-min"),
        warnMax: readNumber("ph-warn-max"),
      },
      temperature: {
        goodMin: readNumber("temp-good-min"),
        goodMax: readNumber("temp-good-max"),
        warnMin: readNumber("temp-warn-min"),
        warnMax: readNumber("temp-warn-max"),
      },
      turbidity: {
        goodMax: readNumber("turb-good-max"),
        warnMax: readNumber("turb-warn-max"),
      },
      tds: {
        goodMax: readNumber("tds-good-max"),
        warnMax: readNumber("tds-warn-max"),
      },
    };
  }

  function init() {
    const form = $("thresholds-form");
    if (!form || !window.WM_THRESHOLDS) return;

    fillForm(window.WM_THRESHOLDS.loadThresholds());

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const t = collectForm();

      const errors = [
        validateRange("pH", t.ph.goodMin, t.ph.goodMax, t.ph.warnMin, t.ph.warnMax),
        validateRange("Temperature", t.temperature.goodMin, t.temperature.goodMax, t.temperature.warnMin, t.temperature.warnMax),
        validateMaxOnly("Turbidity", t.turbidity.goodMax, t.turbidity.warnMax),
        validateMaxOnly("TDS", t.tds.goodMax, t.tds.warnMax),
      ].filter(Boolean);

      if (errors.length) {
        showMessage(errors[0], "error");
        return;
      }

      const saved = window.WM_THRESHOLDS.saveThresholds(t);
      fillForm(saved);
      showMessage("Thresholds saved. The dashboard will use these ranges on the next refresh/load.", "success");
    });

    const resetBtn = $("reset-thresholds");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        const defaults = window.WM_THRESHOLDS.resetThresholds();
        fillForm(defaults);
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
