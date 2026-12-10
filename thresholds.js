(function () {
  const STORAGE_KEY = "wm_thresholds_v1";

  const DEFAULTS = {
    ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
    turbidity: { goodMax: 5, warnMax: 25 },
    temperature: { goodMin: 15, goodMax: 30, warnMin: 10, warnMax: 35 },
    tds: { goodMax: 300, warnMax: 600 },
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function toNum(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function isValidRangePair(min, max) {
    return Number.isFinite(min) && Number.isFinite(max) && min <= max;
  }

  function normalizeThresholds(input) {
    const d = clone(DEFAULTS);
    const src = input && typeof input === "object" ? input : {};

    const ph = src.ph || {};
    const t = src.temperature || {};
    const turb = src.turbidity || {};
    const tds = src.tds || {};

    const phGoodMin = toNum(ph.goodMin);
    const phGoodMax = toNum(ph.goodMax);
    const phWarnMin = toNum(ph.warnMin);
    const phWarnMax = toNum(ph.warnMax);
    if (isValidRangePair(phGoodMin, phGoodMax) && isValidRangePair(phWarnMin, phWarnMax) && phWarnMin <= phGoodMin && phGoodMax <= phWarnMax) {
      d.ph = { goodMin: phGoodMin, goodMax: phGoodMax, warnMin: phWarnMin, warnMax: phWarnMax };
    }

    const tempGoodMin = toNum(t.goodMin);
    const tempGoodMax = toNum(t.goodMax);
    const tempWarnMin = toNum(t.warnMin);
    const tempWarnMax = toNum(t.warnMax);
    if (isValidRangePair(tempGoodMin, tempGoodMax) && isValidRangePair(tempWarnMin, tempWarnMax) && tempWarnMin <= tempGoodMin && tempGoodMax <= tempWarnMax) {
      d.temperature = { goodMin: tempGoodMin, goodMax: tempGoodMax, warnMin: tempWarnMin, warnMax: tempWarnMax };
    }

    const turbGoodMax = toNum(turb.goodMax);
    const turbWarnMax = toNum(turb.warnMax);
    if (Number.isFinite(turbGoodMax) && Number.isFinite(turbWarnMax) && turbGoodMax >= 0 && turbWarnMax >= turbGoodMax) {
      d.turbidity = { goodMax: turbGoodMax, warnMax: turbWarnMax };
    }

    const tdsGoodMax = toNum(tds.goodMax);
    const tdsWarnMax = toNum(tds.warnMax);
    if (Number.isFinite(tdsGoodMax) && Number.isFinite(tdsWarnMax) && tdsGoodMax >= 0 && tdsWarnMax >= tdsGoodMax) {
      d.tds = { goodMax: tdsGoodMax, warnMax: tdsWarnMax };
    }

    return d;
  }

  function loadThresholds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return clone(DEFAULTS);
      return normalizeThresholds(JSON.parse(raw));
    } catch {
      return clone(DEFAULTS);
    }
  }

  function saveThresholds(thresholds) {
    const normalized = normalizeThresholds(thresholds);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  }

  function resetThresholds() {
    localStorage.removeItem(STORAGE_KEY);
    return clone(DEFAULTS);
  }

  function formatRangeText(metric, t) {
    const cfg = t || loadThresholds();
    switch (metric) {
      case "ph":
        return `Good: ${cfg.ph.goodMin} - ${cfg.ph.goodMax} (Warning: ${cfg.ph.warnMin} - ${cfg.ph.warnMax})`;
      case "turbidity":
        return `Good: <= ${cfg.turbidity.goodMax} NTU (Warning: <= ${cfg.turbidity.warnMax} NTU)`;
      case "temperature":
        return `Good: ${cfg.temperature.goodMin} - ${cfg.temperature.goodMax} °C (Warning: ${cfg.temperature.warnMin} - ${cfg.temperature.warnMax} °C)`;
      case "tds":
        return `Good: <= ${cfg.tds.goodMax} ppm (Warning: <= ${cfg.tds.warnMax} ppm)`;
      default:
        return "";
    }
  }

  window.WM_THRESHOLDS = {
    STORAGE_KEY,
    DEFAULTS,
    clone,
    normalizeThresholds,
    loadThresholds,
    saveThresholds,
    resetThresholds,
    formatRangeText,
  };
})();
