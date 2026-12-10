// Basic site script
document.addEventListener("DOMContentLoaded", () => {
  // Set footer year
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Access control (client-side gate for a static GitHub Pages site).
  // IMPORTANT: This is not real security. The password and page source are visible
  // to anyone who opens the site's files. For real protection, use a host with
  // server-side auth (e.g. Cloudflare Access, Netlify/Vercel password protection).
  const ACCESS = {
    password: "ABC123",
    // Restrict access to specific emails. Leave empty [] to allow any email with the correct password.
    allowedUsers: ["05dka25f1069@poliku.mypolycc.edu.my"],
  };

  const AUTH_KEY = "wm_user";
  const REMEMBER_DAYS = 7;

  function getUser() {
    try {
      const raw = localStorage.getItem(AUTH_KEY) || sessionStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const user = JSON.parse(raw);
      if (user && user.expiresAt && Date.now() > user.expiresAt) {
        clearUser();
        return null;
      }
      return user;
    } catch {
      return null;
    }
  }

  function setUser(user, remember) {
    clearUser();
    const storage = remember ? localStorage : sessionStorage;
    const record = { ...user };
    if (remember) {
      record.expiresAt = Date.now() + REMEMBER_DAYS * 24 * 60 * 60 * 1000;
    }
    storage.setItem(AUTH_KEY, JSON.stringify(record));
  }

  function clearUser() {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(AUTH_KEY);
  }

  function getAllowedEmails() {
    const list = Array.isArray(ACCESS.allowedEmails)
      ? ACCESS.allowedEmails
      : Array.isArray(ACCESS.allowedUsers)
        ? ACCESS.allowedUsers
        : [];
    return list.map((e) => String(e).toLowerCase().trim()).filter(Boolean);
  }

  function isAuthorized(user) {
    if (!user || user.access !== true || !user.email) return false;
    const allowed = getAllowedEmails();
    if (allowed.length > 0) {
      return allowed.includes(String(user.email).toLowerCase().trim());
    }
    return true;
  }

  function showMessage(el, text, type) {
    if (!el) return;
    el.textContent = text;
    el.className = "form-message is-visible " + (type || "");
  }

  const isLoginPage = !!document.getElementById("login-form");
  const user = getUser();

  // Protect pages other than the login page.
  if (!isLoginPage && !isAuthorized(user)) {
    window.location.replace("./login.html");
    return;
  }

  // Header auth link
  const navAuthLink = document.getElementById("nav-auth-link");
  if (navAuthLink) {
    if (isAuthorized(user)) {
      navAuthLink.textContent = "Log out";
      navAuthLink.href = "#";
      navAuthLink.addEventListener("click", (e) => {
        e.preventDefault();
        clearUser();
        window.location.href = "./login.html";
      });
    } else {
      navAuthLink.textContent = "Log in";
      navAuthLink.href = "./login.html";
    }
  }

  // Login form handling (client-side gate)
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    const messageEl = document.getElementById("login-message");

    if (isAuthorized(user)) {
      showMessage(messageEl, "You are already logged in as " + user.email + ".", "success");
      const submitBtn = loginForm.querySelector("button[type='submit']");
      if (submitBtn) submitBtn.textContent = "Continue to dashboard";
      loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        window.location.href = "./index.html";
      });
      return;
    }

    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const remember = document.getElementById("remember").checked;

      if (!email || !password) {
        showMessage(messageEl, "Please enter your email and password.", "error");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage(messageEl, "Please enter a valid email address.", "error");
        return;
      }
      if (password !== ACCESS.password) {
        showMessage(messageEl, "Incorrect password.", "error");
        return;
      }
      const allowed = getAllowedEmails();
      if (allowed.length > 0 && !allowed.includes(email.toLowerCase())) {
        showMessage(messageEl, "This email is not authorized to access this site.", "error");
        return;
      }

      setUser({ email: email, signedInAt: new Date().toISOString(), access: true }, remember);
      showMessage(messageEl, "Signed in successfully. Redirecting...", "success");
      window.setTimeout(() => {
        window.location.href = "./index.html";
      }, 400);
    });
  }

  // ThingSpeak integration (public channel read)
  // 1) Create a ThingSpeak channel with fields for pH, turbidity, temperature, TDS, latitude, longitude.
  // 2) Set your channel ID below. Use a Read API key only if the channel is private.
  // 3) If your field order is different, change the field numbers.
  const THINGSPEAK = {
    channelId: "YOUR_CHANNEL_ID",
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
      setStatus("Configure your ThingSpeak channel ID in script.js to load data.");
      setLocationStatus("Configure your ThingSpeak channel ID in script.js to load location data.");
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

  // Only run on pages that show dashboard data.
  if (document.getElementById("metric-ph") || document.getElementById("map-frame")) {
    refreshMetrics();
    window.setInterval(refreshMetrics, THINGSPEAK.refreshMs);
  }
});

