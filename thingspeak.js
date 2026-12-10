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

function setStatus(text) {
  const el = document.getElementById("data-status");
  if (el) el.textContent = text;
}

function setLocationStatus(text) {
  const el = document.getElementById("location-status");
  if (el) el.textContent = text;
}

function setMetric(id, value, digits) {
  const el = document.getElementById(id);
  if (!el) return;
  if (value === null || value === undefined || value === "") {
    el.textContent = "--";
    return;
  }
  const num = Number(value);
  el.textContent = Number.isFinite(num) ? num.toFixed(digits) : String(value);
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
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

async function refreshMetrics() {
  if (!THINGSPEAK.channelId || THINGSPEAK.channelId === "YOUR_CHANNEL_ID") {
    setStatus("Configure your ThingSpeak channel ID in thingspeak.js to load data.");
    setLocationStatus("Configure your ThingSpeak channel ID in thingspeak.js to load location data.");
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
    setMetric("metric-ph", data["field" + THINGSPEAK.fields.ph], 2);
    setMetric("metric-turbidity", data["field" + THINGSPEAK.fields.turbidity], 2);
    setMetric("metric-temp", data["field" + THINGSPEAK.fields.temperature], 1);
    setMetric("metric-tds", data["field" + THINGSPEAK.fields.tds], 0);

    const updated = data.created_at ? new Date(data.created_at).toLocaleString() : "just now";
    setStatus("Last updated: " + updated + " (ThingSpeak)");

    const lat = data["field" + THINGSPEAK.fields.latitude];
    const lng = data["field" + THINGSPEAK.fields.longitude];
    updateLocation(lat, lng, updated);
  } catch (err) {
    console.error("Failed to load ThingSpeak data:", err);
    setStatus("Could not load data from ThingSpeak. Check channel ID, privacy, and field mapping.");
    setLocationStatus("Could not load location from ThingSpeak.");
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
