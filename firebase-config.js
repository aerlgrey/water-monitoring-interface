// Firebase web app configuration.
//
// This file is served publicly, and a Firebase web API key is not a secret.
// Still, restrict the key to your site's domains:
// Google Cloud Console -> APIs & Services -> Credentials -> your browser key
// -> Application restrictions -> HTTP referrers.
//
// Get these values from:
// Firebase console -> Project settings -> Your apps -> SDK setup and configuration.

window.FIREBASE_CONFIG = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID",
};

// Firestore collection used as the access allowlist.
// Document ID must be the user's lower-cased email address.
// Fields: email (string), role ("admin" | "viewer"), active (boolean).
window.FIREBASE_ALLOWLIST_COLLECTION = "allowed_users";
