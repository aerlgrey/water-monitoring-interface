const THINGSPEAK = window.THINGSPEAK_CONFIG = {
  channelId: "3616372",
  readApiKey: "", // optional; needed only for private channels
  fields: {
    ph: 1,
    turbidity: 2,
    temperature: 3,
    tds: 4,
    latitude: 5,
    longitude: 6,
  },
  refreshMs: 20000,
};

function getThresholds() {
  if (window.WM_THRESHOLDS && typeof window.WM_THRESHOLDS.loadThresholds === "function") {
    return window.WM_THRESHOLDS.loadThresholds();
  }
  return {
    ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
    turbidity: { goodMax: 5, warnMax: 25 },
    temperature: { goodMin: 15, goodMax: 30, warnMin: 10, warnMax: 35 },
    tds: { goodMax: 300, warnMax: 600 },
  };
}

function parseMetricValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function getHealthStatus(metric, value) {
  const num = parseMetricValue(value);
  if (num === null) return "unknown";
  const t = getThresholds();

  if (metric === "ph") {
    if (num >= t.ph.goodMin && num <= t.ph.goodMax) return "good";
    if (num >= t.ph.warnMin && num <= t.ph.warnMax) return "moderate";
    return "poor";
  }
  if (metric === "turbidity") {
    if (num <= t.turbidity.goodMax) return "good";
    if (num <= t.turbidity.warnMax) return "moderate";
    return "poor";
  }
  if (metric === "temperature") {
    if (num >= t.temperature.goodMin && num <= t.temperature.goodMax) return "good";
    if (num >= t.temperature.warnMin && num <= t.temperature.warnMax) return "moderate";
    return "poor";
  }
  if (metric === "tds") {
    if (num <= t.tds.goodMax) return "good";
    if (num <= t.tds.warnMax) return "moderate";
    return "poor";
  }
  return "unknown";
}

function getMetricMessage(metric, value, status) {
  const n = parseMetricValue(value);
  if (n === null || status === "unknown") {
    const waiting = {
      ph: "Waiting for pH reading.",
      turbidity: "Waiting for turbidity reading.",
      temperature: "Waiting for temperature reading.",
      tds: "Waiting for TDS reading.",
    };
    return waiting[metric] || "Waiting for sensor reading.";
  }

  const t = getThresholds();

  if (metric === "ph") {
    if (status === "good") return "pH level is within the normal range.";
    if (status === "moderate") {
      return n < t.ph.goodMin
        ? "Slightly acidic; pH is below the optimal range."
        : "Slightly alkaline; pH is above the optimal range.";
    }
    return n < t.ph.warnMin
      ? "Acidic condition detected (pH below acceptable range)."
      : "Alkaline condition detected (pH above acceptable range).";
  }

  if (metric === "turbidity") {
    if (status === "good") return "Low turbidity; water clarity is good.";
    if (status === "moderate") return "Moderate turbidity; suspended particles are elevated.";
    return "High turbidity; water clarity is poor.";
  }

  if (metric === "temperature") {
    if (status === "good") return "Temperature is within the normal range.";
    if (status === "moderate") {
      return n < t.temperature.goodMin
        ? "Slightly cool; temperature is below the optimal range."
        : "Slightly warm; temperature is above the optimal range.";
    }
    return n < t.temperature.warnMin
      ? "Low temperature detected (below acceptable range)."
      : "High temperature detected (above acceptable range).";
  }

  if (metric === "tds") {
    if (status === "good") return "TDS is within the acceptable range.";
    if (status === "moderate") return "Elevated TDS; dissolved solids are moderately high.";
    return "High TDS; dissolved solids exceed the recommended range.";
  }

  return "Reading available.";
}

const STATUS_LABELS = { good: "Good", moderate: "Warning", poor: "Poor", unknown: "No data" };

function setText(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; }
function setStatus(text) { setText("data-status", text); }
function setLocationStatus(text) { setText("location-status", text); }
function setLastSync(value) { setText("last-sync", value); }
function setGpsSummary(value) { setText("gps-coords", value); }

function setMetric(id, value, digits) {
  const el = document.getElementById(id);
  if (!el) return null;
  const num = parseMetricValue(value);
  if (num === null) { el.textContent = "--"; return null; }
  el.textContent = num.toFixed(digits);
  return num;
}

function setStatusClass(el, status) {
  if (!el) return;
  el.classList.remove("status-good", "status-moderate", "status-poor", "status-unknown");
  el.classList.add("status-" + status);
}

function applyMetricHealth(metric, status) {
  const label = STATUS_LABELS[status] || STATUS_LABELS.unknown;
  const badge = document.getElementById("status-" + metric);
  if (badge) { badge.textContent = label; setStatusClass(badge, status); }
  const pill = document.getElementById("health-pill-" + metric);
  if (pill) pill.textContent = label;
  const dot = document.getElementById("health-dot-" + metric);
  setStatusClass(dot, status);
  const card = document.getElementById("card-" + metric);
  if (card) {
    card.classList.remove("status-good", "status-moderate", "status-poor", "status-unknown");
    if (status !== "unknown") card.classList.add("status-" + status);
  }
}

function updateOverallHealth(statuses) {
  const badge = document.getElementById("overall-health-badge");
  const text = document.getElementById("overall-health-text");
  if (!badge || !text) return;

  const values = Object.values(statuses);
  const known = values.filter((s) => s !== "unknown");
  let overall = "unknown";
  let message = "Waiting for sensor data";

  if (known.length === 0) {
    overall = "unknown"; message = "Waiting for sensor data";
  } else if (values.includes("poor")) {
    overall = "poor";
    const poorCount = values.filter((s) => s === "poor").length;
    message = poorCount === 1 ? "1 metric is in poor range. Check the readings below." : poorCount + " metrics are in poor range. Check the readings below.";
  } else if (values.includes("moderate")) {
    overall = "moderate";
    const warnCount = values.filter((s) => s === "moderate").length;
    message = warnCount === 1 ? "1 metric needs attention." : warnCount + " metrics need attention.";
  } else if (known.length === values.length) {
    overall = "good"; message = "All sensor readings are within the target range.";
  } else {
    overall = "moderate"; message = "Some sensor readings are missing.";
  }

  badge.textContent = STATUS_LABELS[overall];
  setStatusClass(badge, overall);
  text.textContent = message;
}

function renderMetricMessages(values, statuses) {
  const map = { ph: "range-ph", turbidity: "range-turbidity", temperature: "range-temperature", tds: "range-tds" };
  Object.keys(map).forEach((metric) => {
    const el = document.getElementById(map[metric]);
    if (!el) return;
    el.textContent = getMetricMessage(metric, values ? values[metric] : null, statuses ? statuses[metric] : "unknown");
  });
}

function updateHealthSummary(values) {
  const statuses = {
    ph: getHealthStatus("ph", values.ph),
    turbidity: getHealthStatus("turbidity", values.turbidity),
    temperature: getHealthStatus("temperature", values.temperature),
    tds: getHealthStatus("tds", values.tds),
  };
  Object.keys(statuses).forEach((metric) => applyMetricHealth(metric, statuses[metric]));
  updateOverallHealth(statuses);
  renderMetricMessages(values || {}, statuses);
}

function updateLocation(latValue, lngValue, updatedAt) {
  const lat = Number(latValue);
  const lng = Number(lngValue);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const mapFrame = document.getElementById("map-frame");
  const mapPlaceholder = document.getElementById("map-placeholder");
  const mapLink = document.getElementById("map-link");

  if (!hasCoords) {
    setText("metric-lat", "--");
    setText("metric-lng", "--");
    setText("location-updated", updatedAt || "--");
    setGpsSummary("Waiting for GPS");
    if (mapFrame) mapFrame.removeAttribute("src");
    if (mapPlaceholder) mapPlaceholder.hidden = false;
    if (mapLink) { mapLink.href = "https://www.openstreetmap.org/"; mapLink.classList.add("map-link-disabled"); mapLink.setAttribute("aria-disabled", "true"); }
    setLocationStatus("Waiting for GPS coordinates from ThingSpeak (check latitude/longitude field mapping).");
    return;
  }

  setText("metric-lat", lat.toFixed(6));
  setText("metric-lng", lng.toFixed(6));
  setText("location-updated", updatedAt || "just now");
  setGpsSummary(lat.toFixed(5) + ", " + lng.toFixed(5));

  const delta = 0.01;
  const left = lng - delta; const right = lng + delta; const top = lat + delta; const bottom = lat - delta;
  const mapUrl = "https://www.openstreetmap.org/export/embed.html?bbox=" + encodeURIComponent([left, bottom, right, top].join(",")) + "&layer=mapnik&marker=" + encodeURIComponent(lat + "," + lng);
  const pageUrl = "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(lat) + "&mlon=" + encodeURIComponent(lng) + "#map=16/" + encodeURIComponent(lat) + "/" + encodeURIComponent(lng);

  if (mapFrame && mapFrame.dataset.mapSrc !== mapUrl) { mapFrame.src = mapUrl; mapFrame.dataset.mapSrc = mapUrl; }
  if (mapPlaceholder) mapPlaceholder.hidden = true;
  if (mapLink) { mapLink.href = pageUrl; mapLink.classList.remove("map-link-disabled"); mapLink.setAttribute("aria-disabled", "false"); }
  setLocationStatus("Showing latest device location.");
}

function extractSparkSeries(feeds, metricKey) {
  const out = [];
  (feeds || []).forEach((feed) => {
    const raw = feed ? feed["field" + THINGSPEAK.fields[metricKey]] : null;
    const n = parseMetricValue(raw);
    if (n !== null) out.push(n);
  });
  return out;
}

function sparkMetaText(values, unit) {
  if (!values || values.length === 0) return "No trend data";
  const min = Math.min.apply(null, values);
  const max = Math.max.apply(null, values);
  const last = values[values.length - 1];
  const digits = unit === "ppm" ? 0 : (unit === "°C" ? 1 : 2);
  const fmt = (v) => Number(v).toFixed(digits);
  return "Last " + values.length + " pts · " + fmt(last) + " " + unit + " (min " + fmt(min) + " / max " + fmt(max) + ")";
}

function renderSparkline(svgId, metaId, values, unit) {
  const svg = document.getElementById(svgId);
  const meta = document.getElementById(metaId);
  if (meta) meta.textContent = sparkMetaText(values, unit);
  if (!svg) return;

  const w = 100, h = 32, padX = 2, padY = 4, innerW = w - padX * 2, innerH = h - padY * 2;
  if (!values || values.length === 0) {
    svg.innerHTML = '<line class="sparkline-baseline" x1="2" y1="28" x2="98" y2="28"></line><text class="sparkline-empty" x="50" y="18" text-anchor="middle">No trend data</text>';
    return;
  }
  if (values.length === 1) {
    const y = (h / 2).toFixed(2);
    svg.innerHTML = '<line class="sparkline-baseline" x1="2" y1="28" x2="98" y2="28"></line><line class="sparkline-path" x1="10" y1="' + y + '" x2="90" y2="' + y + '"></line><circle class="sparkline-dot" cx="90" cy="' + y + '" r="1.8"></circle>';
    return;
  }
  let min = Math.min.apply(null, values), max = Math.max.apply(null, values);
  if (min === max) { min -= 1; max += 1; }
  const points = values.map((v, i) => ({ x: padX + (i * innerW) / (values.length - 1), y: padY + ((max - v) * innerH) / (max - min) }));
  const line = points.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(2) + " " + p.y.toFixed(2)).join(" ");
  const area = line + " L " + points[points.length - 1].x.toFixed(2) + " " + (h - padY).toFixed(2) + " L " + points[0].x.toFixed(2) + " " + (h - padY).toFixed(2) + " Z";
  const last = points[points.length - 1];
  svg.innerHTML = '<line class="sparkline-baseline" x1="2" y1="' + (h - padY).toFixed(2) + '" x2="98" y2="' + (h - padY).toFixed(2) + '"></line><path class="sparkline-area" d="' + area + '"></path><path class="sparkline-path" d="' + line + '"></path><circle class="sparkline-dot" cx="' + last.x.toFixed(2) + '" cy="' + last.y.toFixed(2) + '" r="1.8"></circle>';
}

function renderSparklines(feeds) {
  const series = {
    ph: extractSparkSeries(feeds, "ph"),
    turbidity: extractSparkSeries(feeds, "turbidity"),
    temperature: extractSparkSeries(feeds, "temperature"),
    tds: extractSparkSeries(feeds, "tds"),
  };
  renderSparkline("spark-ph", "spark-ph-meta", series.ph, "");
  renderSparkline("spark-turbidity", "spark-turbidity-meta", series.turbidity, "NTU");
  renderSparkline("spark-temperature", "spark-temperature-meta", series.temperature, "°C");
  renderSparkline("spark-tds", "spark-tds-meta", series.tds, "ppm");
}
function clearSparklines() { renderSparklines([]); }

async function refreshSparklines() {
  if (!THINGSPEAK.channelId || THINGSPEAK.channelId === "YOUR_CHANNEL_ID") { clearSparklines(); return; }
  const params = new URLSearchParams();
  params.set("results", "20");
  if (THINGSPEAK.readApiKey) params.set("api_key", THINGSPEAK.readApiKey);
  const url = "https://api.thingspeak.com/channels/" + encodeURIComponent(THINGSPEAK.channelId) + "/feeds.json?" + params.toString();
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("ThingSpeak history request failed (" + res.status + ")");
    const data = await res.json();
    renderSparklines(Array.isArray(data.feeds) ? data.feeds : []);
  } catch (err) {
    console.error("Failed to load ThingSpeak sparkline history:", err);
    clearSparklines();
  }
}

function setDashboardErrorState() {
  updateHealthSummary({ ph: null, turbidity: null, temperature: null, tds: null });
}

async function refreshMetrics() {
  if (!THINGSPEAK.channelId || THINGSPEAK.channelId === "YOUR_CHANNEL_ID") {
    setStatus("Configure your ThingSpeak channel ID in thingspeak.js to load data.");
    setLocationStatus("Configure your ThingSpeak channel ID in thingspeak.js to load location data.");
    setLastSync("Not configured");
    setGpsSummary("Not configured");
    setDashboardErrorState();
    return;
  }

  const params = new URLSearchParams();
  if (THINGSPEAK.readApiKey) params.set("api_key", THINGSPEAK.readApiKey);
  const query = params.toString();
  const url = "https://api.thingspeak.com/channels/" + encodeURIComponent(THINGSPEAK.channelId) + "/feeds/last.json" + (query ? "?" + query : "");

  try {
    setStatus("Loading latest readings...");
    setLocationStatus("Loading latest location...");
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("ThingSpeak request failed (" + res.status + ")");
    const data = await res.json();

    const values = {
      ph: setMetric("metric-ph", data["field" + THINGSPEAK.fields.ph], 2),
      turbidity: setMetric("metric-turbidity", data["field" + THINGSPEAK.fields.turbidity], 2),
      temperature: setMetric("metric-temp", data["field" + THINGSPEAK.fields.temperature], 1),
      tds: setMetric("metric-tds", data["field" + THINGSPEAK.fields.tds], 0),
    };
    updateHealthSummary(values);

    function fmtDateTime(d) {
      return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + ", " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }
    const updated = data.created_at ? fmtDateTime(new Date(data.created_at)) : "just now";
    setStatus("Last updated: " + updated + " (ThingSpeak)");
    setLastSync(updated);

    const lat = data["field" + THINGSPEAK.fields.latitude];
    const lng = data["field" + THINGSPEAK.fields.longitude];
    updateLocation(lat, lng, updated);
  } catch (err) {
    console.error("Failed to load ThingSpeak data:", err);
    setStatus("Could not load data from ThingSpeak. Check channel ID, privacy, and field mapping.");
    setLocationStatus("Could not load location from ThingSpeak.");
    setLastSync("No connection");
    setGpsSummary("Unavailable");
    setDashboardErrorState();
  }
}

async function refreshDashboard() {
  await refreshMetrics();
  await refreshSparklines();
}

function initThingSpeakDashboard() {
  if (!document.getElementById("metric-ph") && !document.getElementById("map-frame")) return;
  renderMetricMessages({}, { ph: "unknown", turbidity: "unknown", temperature: "unknown", tds: "unknown" });
  clearSparklines();
  refreshDashboard();
  window.setInterval(refreshDashboard, THINGSPEAK.refreshMs);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initThingSpeakDashboard);
} else {
  initThingSpeakDashboard();
}
