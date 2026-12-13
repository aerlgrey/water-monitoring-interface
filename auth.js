// Firebase Authentication + Firestore allowlist.
// Loaded after the Firebase compat SDKs and firebase-config.js.
(function () {
  "use strict";

  const config = window.FIREBASE_CONFIG || {};
  const collectionName = window.FIREBASE_ALLOWLIST_COLLECTION || "allowed_users";
  const placeholderPattern = /^PASTE_/;
  const READY_TIMEOUT_MS = 20000;
  const REASON_KEY = "wm_auth_reason_v1";

  let auth = null;
  let db = null;
  let resolved = false;
  let readyResolve = null;
  let currentState = { status: "initializing", user: null, profile: null };

  const ready = new Promise((resolve) => {
    readyResolve = resolve;
  });

  function isConfigured() {
    return Boolean(
      config.apiKey &&
        !placeholderPattern.test(config.apiKey) &&
        config.projectId &&
        !placeholderPattern.test(config.projectId) &&
        config.appId &&
        !placeholderPattern.test(config.appId)
    );
  }

  function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function summarizeUser(user) {
    if (!user) return null;
    return {
      uid: user.uid,
      email: normalizeEmail(user.email),
      displayName: user.displayName || "",
    };
  }

  function publish(state) {
    currentState = state;
    if (!resolved) {
      resolved = true;
      readyResolve(state);
    }
    try {
      window.dispatchEvent(new CustomEvent("wm:auth", { detail: state }));
    } catch {
      // CustomEvent is not available in very old browsers; ignore.
    }
  }

  function notConfiguredError() {
    const error = new Error("Authentication is not configured yet.");
    error.code = "wm/not-configured";
    return error;
  }

  async function loadProfile(user) {
    if (!user) return null;
    const email = normalizeEmail(user.email);
    if (!email) return null;

    let snapshot;
    try {
      snapshot = await db.collection(collectionName).doc(email).get();
    } catch (error) {
      const causeCode = error && error.code;
      let message =
        "Could not verify access. Check your connection and that the Firestore allowlist rules are deployed.";
      if (causeCode === "unavailable" || /offline/i.test((error && error.message) || "")) {
        message =
          "Could not reach Firestore. Create the Firestore database in the Firebase console, then reload this page.";
      } else if (causeCode === "permission-denied") {
        message =
          "Firestore denied the access check. Publish the rules from firestore.rules in the Firebase console.";
      }
      const wrapped = new Error(message);
      wrapped.code = "wm/allowlist-check-failed";
      wrapped.cause = error;
      throw wrapped;
    }

    if (!snapshot.exists) return null;

    const data = snapshot.data() || {};
    if (data.active === false) return null;

    return {
      email: email,
      role: String(data.role || "").toLowerCase() === "admin" ? "admin" : "viewer",
      active: true,
      data: data,
    };
  }

  async function stateForUser(user) {
    if (!user) return { status: "signed-out", user: null, profile: null };

    const profile = await loadProfile(user);
    if (!profile) {
      return { status: "denied", user: summarizeUser(user), profile: null };
    }

    return { status: "authorized", user: summarizeUser(user), profile: profile };
  }

  function init() {
    if (!isConfigured()) {
      publish({ status: "unconfigured", user: null, profile: null });
      return;
    }

    if (!window.firebase || typeof window.firebase.initializeApp !== "function") {
      const error = new Error("The Firebase SDK could not be loaded.");
      error.code = "wm/firebase-sdk-missing";
      publish({ status: "error", user: null, profile: null, error: error });
      return;
    }

    try {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(config);
      }
      auth = window.firebase.auth();
      db = window.firebase.firestore();
    } catch (error) {
      publish({ status: "error", user: null, profile: null, error: error });
      return;
    }

    auth.onAuthStateChanged(
      async (user) => {
        try {
          const state = await stateForUser(user);
          // Ignore a slow allowlist check that finished after a newer auth change.
          const currentUid = auth.currentUser ? auth.currentUser.uid : null;
          const checkedUid = user ? user.uid : null;
          if (currentUid !== checkedUid) return;
          publish(state);
        } catch (error) {
          publish({ status: "error", user: summarizeUser(user), profile: null, error: error });
        }
      },
      (error) => {
        publish({ status: "error", user: null, profile: null, error: error });
      }
    );
  }

  async function setPersistence(remember) {
    if (!auth) return;
    const persistence = remember
      ? window.firebase.auth.Auth.Persistence.LOCAL
      : window.firebase.auth.Auth.Persistence.SESSION;
    await auth.setPersistence(persistence);
  }

  async function requireProfile(user) {
    let profile;
    try {
      profile = await loadProfile(user);
    } catch (error) {
      await auth.signOut().catch(() => {});
      throw error;
    }

    if (!profile) {
      await auth.signOut().catch(() => {});
      const error = new Error("This account is not authorized to access this site.");
      error.code = "wm/not-authorized";
      throw error;
    }

    return profile;
  }

  async function signInWithGoogle(remember) {
    if (!auth) throw notConfiguredError();
    await setPersistence(Boolean(remember));

    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    const credential = await auth.signInWithPopup(provider);
    const profile = await requireProfile(credential.user);
    return { user: summarizeUser(credential.user), profile: profile };
  }

  async function signInWithEmail(email, password, remember) {
    if (!auth) throw notConfiguredError();
    await setPersistence(Boolean(remember));

    const credential = await auth.signInWithEmailAndPassword(email, password);
    const profile = await requireProfile(credential.user);
    return { user: summarizeUser(credential.user), profile: profile };
  }

  async function sendPasswordReset(email) {
    if (!auth) throw notConfiguredError();
    await auth.sendPasswordResetEmail(String(email || "").trim());
  }

  async function signOut() {
    if (auth) await auth.signOut();
    publish({ status: "signed-out", user: null, profile: null });
  }

  window.WMAuth = {
    ready: ready,
    get state() {
      return currentState;
    },
    isConfigured: isConfigured,
    signInWithGoogle: signInWithGoogle,
    signInWithEmail: signInWithEmail,
    sendPasswordReset: sendPasswordReset,
    signOut: signOut,
    reasonKey: REASON_KEY,
    readyTimeoutMs: READY_TIMEOUT_MS,
  };

  init();
})();
