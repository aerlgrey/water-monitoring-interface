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
  apiKey: "AIzaSyDCFMkRP8XztQPo_TFszSgXzLg8eKsVCJY",
  authDomain: "water-monitoring-dashboa-f7a67.firebaseapp.com",
  projectId: "water-monitoring-dashboa-f7a67",
  storageBucket: "water-monitoring-dashboa-f7a67.firebasestorage.app",
  messagingSenderId: "252295225174",
  appId: "1:252295225174:web:561e34ab50ae133b1a40f7",
  measurementId: "G-EN2E3PNDLX",
};

// Firestore collection used as the access allowlist.
// Document ID must be the user's lower-cased email address.
// Fields: email (string), role ("admin" | "viewer"), active (boolean).
window.FIREBASE_ALLOWLIST_COLLECTION = "allowed_users";
