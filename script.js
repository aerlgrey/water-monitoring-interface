// Basic site script
function onReady(fn) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fn);
  } else {
    fn();
  }
}

onReady(() => {
  // Shared footer (single source of truth across pages)
  const FOOTER = {
    projectName: "Water Monitoring Dashboard",
    note: "Research prototype",
    dataSource: "ThingSpeak",
    mapAttribution: "Map: \u00A9 OpenStreetMap contributors",
  };

  function renderFooter() {
    const footer = document.getElementById("site-footer");
    if (!footer) return;
    const year = new Date().getFullYear();
    footer.innerHTML =
      '<p>&copy; <span id="year">' + year + '</span> ' + FOOTER.projectName + ' <span class="muted">\u00B7 ' + FOOTER.note + '</span></p>' +
      '<p class="muted">Data: ' + FOOTER.dataSource + ' \u00B7 ' + FOOTER.mapAttribution + '</p>';
  }

  renderFooter();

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
});

