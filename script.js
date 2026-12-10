// Basic site script
document.addEventListener("DOMContentLoaded", () => {
  // Set footer year
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  const AUTH_KEY = "wm_user";

  function getUser() {
    try {
      const raw = localStorage.getItem(AUTH_KEY) || sessionStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setUser(user, remember) {
    clearUser();
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(AUTH_KEY, JSON.stringify(user));
  }

  function clearUser() {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(AUTH_KEY);
  }

  function showMessage(el, text, type) {
    if (!el) return;
    el.textContent = text;
    el.className = "form-message is-visible " + (type || "");
  }

  // Header auth link (on index page)
  const navAuthLink = document.getElementById("nav-auth-link");
  const user = getUser();
  if (navAuthLink) {
    if (user && user.email) {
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

  // Login form handling (demo-only, client-side)
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    const messageEl = document.getElementById("login-message");

    if (user && user.email) {
      showMessage(messageEl, "You are already logged in as " + user.email + ".", "success");
      loginForm.querySelector("button[type='submit']").textContent = "Continue to dashboard";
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

      if (!email || !password) {
        showMessage(messageEl, "Please enter your email and password.", "error");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage(messageEl, "Please enter a valid email address.", "error");
        return;
      }

      // Demo auth: store the email locally. Replace with a real auth call.
      const remember = document.getElementById("remember").checked;
      setUser({ email: email, signedInAt: new Date().toISOString() }, remember);
      showMessage(messageEl, "Signed in successfully. Redirecting...", "success");
      window.setTimeout(() => {
        window.location.href = "./index.html";
      }, 500);
    });
  }

  // Placeholder: replace with real data fetching/updating logic.
  // Example:
  // async function refreshMetrics() {
  //   const res = await fetch("/api/metrics");
  //   const data = await res.json();
  //   document.getElementById("metric-ph").textContent = data.ph;
  // }
});
