// Basic site script: shared footer, Firebase auth gate, and login page behavior.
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

  const isLoginPage = !!document.getElementById("login-form");
  const messageEl = document.getElementById("login-message");
  const loginForm = document.getElementById("login-form");

  function revealPage() {
    document.documentElement.classList.remove("auth-checking");
  }

  function showMessage(text, type) {
    if (!messageEl) return;
    messageEl.textContent = text;
    messageEl.className = "form-message is-visible " + (type || "");
  }

  function safeNext(value) {
    if (!value) return null;
    // Only allow same-origin absolute paths, never protocol-relative URLs.
    if (!value.startsWith("/") || value.startsWith("//")) return null;
    return value;
  }

  function readReason() {
    try {
      const reason = sessionStorage.getItem("wm_auth_reason_v1") || "";
      sessionStorage.removeItem("wm_auth_reason_v1");
      return reason;
    } catch {
      return "";
    }
  }

  function rememberReason(status) {
    if (status !== "denied" && status !== "error" && status !== "unconfigured") return;
    try {
      sessionStorage.setItem("wm_auth_reason_v1", status);
    } catch {
      // Ignore storage failures (private mode, etc.).
    }
  }

  function friendlyAuthError(error) {
    const code = error && error.code;
    switch (code) {
      case "wm/not-authorized":
        return error.message || "This account is not authorized to access this site.";
      case "wm/not-configured":
        return "Authentication is not configured yet. Add your Firebase web app config to firebase-config.js (see README).";
      case "wm/allowlist-check-failed":
        return error.message;
      case "wm/firebase-sdk-missing":
        return "The Firebase SDK could not be loaded. Check your connection and refresh the page.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/user-disabled":
        return "This account has been disabled.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Incorrect email or password.";
      case "auth/too-many-requests":
        return "Too many attempts. Wait a minute and try again.";
      case "auth/network-request-failed":
        return "Cannot reach Firebase. Check your internet connection and try again.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Google sign-in was cancelled.";
      case "auth/popup-blocked":
        return "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.";
      case "auth/operation-not-allowed":
        return "This sign-in method is not enabled in Firebase.";
      case "auth/invalid-api-key":
      case "auth/api-key-not-valid":
        return "Firebase rejected the web API key. Check firebase-config.js.";
      case "auth/configuration-not-found":
        return "Firebase Authentication is not configured for this project.";
      case "auth/unauthorized-domain":
        return "This domain is not authorized in Firebase Authentication settings.";
      case "auth/account-exists-with-different-credential":
        return "An account with this email already uses a different sign-in method.";
      case "permission-denied":
      case "firestore/permission-denied":
        return "Firestore denied the access check. Make sure the allowed_users rules are deployed.";
      case "unavailable":
      case "firestore/unavailable":
        return "Cannot reach Firebase. Check your internet connection and try again.";
      default:
        return (error && error.message) || "Sign-in failed. Please try again.";
    }
  }

  function setupSignedInNav(state) {
    const navAuthLink = document.getElementById("nav-auth-link");
    if (!navAuthLink) return;

    const label = state.user && state.user.email ? state.user.email : "signed in";
    navAuthLink.textContent = "Log out";
    navAuthLink.href = "#";
    navAuthLink.title = "Signed in as " + label + (state.profile && state.profile.role ? " (" + state.profile.role + ")" : "");

    navAuthLink.addEventListener("click", async (event) => {
      event.preventDefault();
      navAuthLink.textContent = "Signing out\u2026";
      try {
        await window.WMAuth.signOut();
      } catch {
        // Redirect anyway; Firebase will clear the local session on next load.
      }
      window.location.href = "./login.html";
    });
  }

  function setupLoginPage(state) {
    const submitBtn = loginForm.querySelector("button[type='submit']");
    const googleBtn = document.getElementById("google-signin");
    const forgotBtn = document.getElementById("forgot-password");
    const switchBtn = document.getElementById("switch-account");
    const emailEl = document.getElementById("email");
    const passwordEl = document.getElementById("password");
    const rememberEl = document.getElementById("remember");
    const nextUrl = safeNext(new URLSearchParams(window.location.search).get("next")) || "./index.html";

    function setBusy(busy, label) {
      if (submitBtn) {
        submitBtn.disabled = busy;
        submitBtn.textContent = busy ? label || "Please wait\u2026" : "Log in";
      }
      if (googleBtn) googleBtn.disabled = busy;
      if (forgotBtn) forgotBtn.disabled = busy;
      if (emailEl) emailEl.disabled = busy;
      if (passwordEl) passwordEl.disabled = busy;
      if (rememberEl) rememberEl.disabled = busy;
    }

    function disableForm(text) {
      showMessage(text, "error");
      setBusy(true, "Unavailable");
      if (googleBtn) googleBtn.hidden = true;
      if (forgotBtn) forgotBtn.hidden = true;
    }

    const reason = readReason();

    if (state.status === "authorized") {
      const email = (state.user && state.user.email) || "your account";
      const role = state.profile && state.profile.role ? " (" + state.profile.role + ")" : "";
      showMessage("You are already signed in as " + email + role + ".", "success");
      if (submitBtn) submitBtn.textContent = "Continue to dashboard";
      if (googleBtn) googleBtn.hidden = true;
      if (forgotBtn) forgotBtn.hidden = true;
      if (switchBtn) {
        switchBtn.hidden = false;
        switchBtn.addEventListener("click", async () => {
          switchBtn.disabled = true;
          switchBtn.textContent = "Signing out\u2026";
          try {
            await window.WMAuth.signOut();
          } catch {
            // Reload anyway.
          }
          window.location.reload();
        });
      }
      loginForm.addEventListener("submit", (event) => {
        event.preventDefault();
        window.location.href = nextUrl;
      });
      return;
    }

    if (state.status === "unconfigured") {
      disableForm(
        "Authentication is not configured yet. Add your Firebase web app config to firebase-config.js (see README), then reload this page."
      );
      return;
    }

    if (state.status === "denied") {
      const email = state.user && state.user.email ? " (" + state.user.email + ")" : "";
      showMessage("This account" + email + " is not on the allowlist. Ask the site owner to add your email.", "error");
      window.WMAuth.signOut().catch(() => {});
    } else if (state.status === "error") {
      showMessage(
        friendlyAuthError(state.error) +
          " If this keeps happening, confirm that Firestore is enabled and the allowlist rules are deployed.",
        "error"
      );
    } else if (reason === "denied") {
      showMessage("That account is not on the allowlist. Ask the site owner to add your email.", "error");
    } else if (reason === "error") {
      showMessage("Access could not be verified right now. Check your connection and try again.", "error");
    } else if (reason === "unconfigured") {
      disableForm("Authentication is not configured yet. Add your Firebase web app config to firebase-config.js (see README).");
      return;
    }

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = emailEl.value.trim();
      const password = passwordEl.value;
      const remember = Boolean(rememberEl && rememberEl.checked);

      if (!email || !password) {
        showMessage("Please enter your email and password.", "error");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage("Please enter a valid email address.", "error");
        return;
      }

      setBusy(true, "Signing in\u2026");
      try {
        await window.WMAuth.signInWithEmail(email, password, remember);
        showMessage("Signed in. Redirecting\u2026", "success");
        window.location.href = nextUrl;
      } catch (error) {
        showMessage(friendlyAuthError(error), "error");
        setBusy(false);
      }
    });

    if (googleBtn) {
      googleBtn.addEventListener("click", async () => {
        const remember = Boolean(rememberEl && rememberEl.checked);
        setBusy(true, "Signing in\u2026");
        try {
          await window.WMAuth.signInWithGoogle(remember);
          showMessage("Signed in. Redirecting\u2026", "success");
          window.location.href = nextUrl;
        } catch (error) {
          showMessage(friendlyAuthError(error), "error");
          setBusy(false);
        }
      });
    }

    if (forgotBtn) {
      forgotBtn.addEventListener("click", async () => {
        const email = emailEl.value.trim();
        if (!email) {
          showMessage("Enter your email address first, then choose Forgot password.", "error");
          emailEl.focus();
          return;
        }
        setBusy(true, "Sending reset email\u2026");
        try {
          await window.WMAuth.sendPasswordReset(email);
          showMessage("Password reset email sent to " + email + ". Check your inbox.", "success");
        } catch (error) {
          showMessage(friendlyAuthError(error), "error");
        } finally {
          setBusy(false);
        }
      });
    }
  }

  if (!window.WMAuth) {
    revealPage();
    if (isLoginPage) {
      showMessage("The authentication script could not be loaded. Refresh the page and try again.", "error");
    }
    return;
  }

  const auth = window.WMAuth;
  const timeout = new Promise((resolve) => {
    window.setTimeout(() => {
      resolve({ status: "error", user: null, profile: null, error: new Error("Authentication timed out.") });
    }, auth.readyTimeoutMs || 20000);
  });

  Promise.race([auth.ready, timeout])
    .then((state) => {
      revealPage();

      if (isLoginPage) {
        setupLoginPage(state);
        return;
      }

      if (state.status === "authorized") {
        setupSignedInNav(state);
        return;
      }

      rememberReason(state.status);
      const next = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
      window.location.replace("./login.html?next=" + next);
    })
    .catch((error) => {
      revealPage();
      if (isLoginPage) {
        showMessage(friendlyAuthError(error), "error");
      } else {
        window.location.replace("./login.html");
      }
    });
});
