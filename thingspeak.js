const THINGSPEAK = {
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
  refreshMs: 30000, // ThingSpeak free tier updates are limited (typically ~15s)
};

const METRIC_HEALTH_RULES = {
  ph: {
    label: "pH",
    good: (v) => v >= 6.5 && v <= 8.5,
    moderate: (v) => (v >= 6.0 && v < 6.5) || (v > 8.5 && v <= 9.0),
  },
  turbidity: {
    label: "Turbidity",
    good: (v) => v <= 5,
    moderate: (v) => v > 5 && v <= 25,
  },
  temperature: {
    label: "Temperature",
    good: (v) => v >= 15 && v <= 30,
    moderate: (v) => (v >= 10 && v < 15) || (v > 30 && v <= 35),
  },
  tds: {
    label: "TDS",
    good: (v) => v <= 300,
    moderate: (v) => v > 300 && v <= 600,
  },
};

const STATUS_LABELS = {
  good: "Good",
  moderate: "Warning",
  poor: "Poor",
  unknown: "No data",
};

function setStatus(text) {
  const el = document.getElementById("data-status");
  if (el) el.textContent = text;
}

function setLocationStatus(text) {
  const el = document.getElementById("location-status");
  if (el) el.textContent = text;
}

function parseMetricValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function setMetric(id, value, digits) {
  const el = document.getElementById(id);
  if (!el) return;
  const num = parseMetricValue(value);
  if (num === null) {
    el.textContent = "--";
    return null;
  }
  el.textContent = num.toFixed(digits);
  return num;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function getHealthStatus(metric, value) {
  const num = parseMetricValue(value);
  if (num === null) return "unknown";
  const rule = METRIC_HEALTH_RULES[metric];
  if (!rule) return "unknown";
  if (rule.good(num)) return "good";
  if (rule.moderate(num)) return "moderate";
  return "poor";
}

function setStatusClass(el, status) {
  if (!el) return;
  el.classList.remove("status-good", "status-moderate", "status-poor", "status-unknown");
  el.classList.add("status-" + status);
}

function applyMetricHealth(metric, status) {
  const label = STATUS_LABELS[status] || STATUS_LABELS.unknown;

  const badge = document.getElementById("status-" + metric);
  if (badge) {
    badge.textContent = label;
    setStatusClass(badge, status);
  }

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
    overall = "unknown";
    message = "Waiting for sensor data";
  } else if (values.includes("poor")) {
    overall = "poor";
    const poorCount = values.filter((s) => s === "poor").length;
    message = poorCount === 1
      ? "1 metric is in poor range. Check the readings below."
      : poorCount + " metrics are in poor range. Check the readings below.";
  } else if (values.includes("moderate")) {
    overall = "moderate";
    const warnCount = values.filter((s) => s === "moderate").length;
    message = warnCount === 1
      ? "1 metric needs attention."
      : warnCount + " metrics need attention.";
  } else if (known.length === values.length) {
    overall = "good";
    message = "All sensor readings are within the target range.";
  } else {
    overall = "moderate";
    message = "Some sensor readings are missing.";
  }

  badge.textContent = STATUS_LABELS[overall];
  setStatusClass(badge, overall);
  text.textContent = message;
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
    if (mapFrame) mapFrame.removeAttribute("src");
    if (mapPlaceholder) mapPlaceholder.hidden = false;
    if (mapLink) {
      mapLink.href = "https://www.openstreetmap.org/";
      mapLink.classList.add("map-link-disabled");
      mapLink.setAttribute("aria-disabled", "true");
    }
    setLocationStatus("Waiting for GPS coordinates from ThingSpeak (check latitude/longitude field mapping).");
    return;
  }

  setText("metric-lat", lat.toFixed(6));
  setText("metric-lng", lng.toFixed(6));
  setText("location-updated", updatedAt || "just now");

  const delta = 0.01;
  const left = lng - delta;
  const right = lng + delta;
  const top = lat + delta;
  const bottom = lat - delta;
  const mapUrl =
    "https://www.openstreetmap.org/export/embed.html?bbox=" +
    encodeURIComponent([left, bottom, right, top].join(",")) +
    "&layer=mapnik&marker=" +
    encodeURIComponent(lat + "," + lng);
  const pageUrl =
    "https://www.openstreetmap.org/?mlat=" +
    encodeURIComponent(lat) +
    "&mlon=" +
    encodeURIComponent(lng) +
    "#map=16/" +
    encodeURIComponent(lat) +
    "/" +
    encodeURIComponent(lng);

  if (mapFrame && mapFrame.dataset.mapSrc !== mapUrl) {
    mapFrame.src = mapUrl;
    mapFrame.dataset.mapSrc = mapUrl;
  }
  if (mapPlaceholder) mapPlaceholder.hidden = true;
  if (mapLink) {
    mapLink.href = pageUrl;
    mapLink.classList.remove("map-link-disabled");
    mapLink.setAttribute("aria-disabled", "false");
  }
  setLocationStatus("Showing latest device location.");
}

function setDashboardErrorState() {
  updateHealthSummary({ ph: null, turbidity: null, temperature: null, tds: null });
}

async function refreshMetrics() {
  if (!THINGSPEAK.channelId || THINGSPEAK.channelId === "YOUR_CHANNEL_ID") {
    setStatus("Configure your ThingSpeak channel ID in thingspeak.js to load data.");
    setLocationStatus("Configure your ThingSpeak channel ID in thingspeak.js to load location data.");
    setDashboardErrorState();
    return;
  }

  const params = new URLSearchParams();
  if (THINGSPEAK.readApiKey) params.set("api_key", THINGSPEAK.readApiKey);
  const query = params.toString();
  const url =
    "https://api.thingspeak.com/channels/" +
    encodeURIComponent(THINGSPEAK.channelId) +
    "/feeds/last.json" +
    (query ? "?" + query : "");

  try {
    setStatus("Loading latest readings...");
    setLocationStatus("Loading latest location...");
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("ThingSpeak request failed (" + res.status + ")");
    const data = await res.json();

    // ThingSpeak returns field values as strings (or null).
    const values = {
      ph: setMetric("metric-ph", data["field" + THINGSPEAK.fields.ph], 2),
      turbidity: setMetric("metric-turbidity", data["field" + THINGSPEAK.fields.turbidity], 2),
      temperature: setMetric("metric-temp", data["field" + THINGSPEAK.fields.temperature], 1),
      tds: setMetric("metric-tds", data["field" + THINGSPEAK.fields.tds], 0),
    };
    updateHealthSummary(values);

    const updated = data.created_at ? new Date(data.created_at).toLocaleString() : "just now";
    setStatus("Last updated: " + updated + " (ThingSpeak)");

    const lat = data["field" + THINGSPEAK.fields.latitude];
    const lng = data["field" + THINGSPEAK.fields.longitude];
    updateLocation(lat, lng, updated);
  } catch (err) {
    console.error("Failed to load ThingSpeak data:", err);
    setStatus("Could not load data from ThingSpeak. Check channel ID, privacy, and field mapping.");
    setLocationStatus("Could not load location from ThingSpeak.");
    setDashboardErrorState();
  }
}

function initThingSpeakDashboard() {
  if (!document.getElementById("metric-ph") && !document.getElementById("map-frame")) return;
  refreshMetrics();
  window.setInterval(refreshMetrics, THINGSPEAK.refreshMs);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initThingSpeakDashboard);
} else {
  initThingSpeakDashboard();
}
