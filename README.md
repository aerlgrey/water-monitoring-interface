# Water Monitoring Interface


## Structure

- `index.html` — dashboard markup
- `styles.css` — styles
- `script.js` — shared footer, auth gate, and login-page behavior
- `auth.js` — Firebase Authentication + Firestore allowlist checks
- `firebase-config.js` — public Firebase web app configuration (fill this in)
- `firestore.rules` — Firestore security rules for the allowlist
- `thingspeak.js` — ThingSpeak data fetching and dashboard updates


## Data Source (Sensors)
1. pH sensor
2. Turbidity sensor
3. Temperature sensor
4. TDS sensor

## Run locally

This is a static site (no build step). Open `index.html` in a browser, or serve the folder with a simple local server:

```bash
# Python
python -m http.server 8000

# Node (if installed)
npx serve .
```

Then visit `http://localhost:8000`.

## Access control (Firebase Authentication + Firestore)

The site uses Firebase Authentication with a Firestore allowlist.

- Sign-in methods: **Google** and **email/password**.
- Only emails present in the `allowed_users` Firestore collection can view the site.
- Each allowlist document can carry a `role` field (`admin` or `viewer`).

### 1. Create the Firebase side
1. Create a Firebase project and add a **Web app**.
2. In **Authentication → Sign-in method**, enable **Google** and **Email/Password**.
3. In **Authentication → Settings → Authorized domains**, keep `localhost` and add your GitHub Pages host, e.g. `your-username.github.io` (no path).
4. Copy the web app config from **Project settings → Your apps** into `firebase-config.js`.
5. Create a **Firestore Database** (production mode).
6. Publish `firestore.rules`: paste it into **Firestore Database → Rules**, or run
   `firebase deploy --only firestore:rules` after `firebase use --add`.

**This repo’s project:** `water-monitoring-dashboa-f7a67`. The Pages host is `aerlgrey.github.io`, so that domain must be authorized. The login page shows “Could not reach Firestore” until the Firestore database exists; create it before deploying.

Useful console links:
- Auth users: <https://console.firebase.google.com/project/water-monitoring-dashboa-f7a67/authentication/users>
- Auth settings (authorized domains): <https://console.firebase.google.com/project/water-monitoring-dashboa-f7a67/authentication/settings>
- Firestore data: <https://console.firebase.google.com/project/water-monitoring-dashboa-f7a67/firestore/databases/-default-/data>
- Firestore rules: <https://console.firebase.google.com/project/water-monitoring-dashboa-f7a67/firestore/databases/-default-/rules>

### 2. Add allowed users
Create documents in the `allowed_users` collection:

| Field | Type | Value |
| --- | --- | --- |
| Document ID | — | the user's **lower-cased** email, e.g. `user@example.com` |
| `email` | string | the same email |
| `role` | string | `admin` or `viewer` |
| `active` | boolean | `true` (or omit; only `false` blocks access) |

Example: `allowed_users/user@example.com` → `{ email: "user@example.com", role: "viewer", active: true }`.

For **email/password** users, also create the account in **Authentication → Users**. Google users do not need an account created in advance — just add their email to `allowed_users`. Users can reset email/password accounts with the **Forgot password?** link on the login page.

The `admin` role is stored for future admin-only features; user management is currently done in the Firebase console.

### Important security note
The site is still static hosting. The auth gate decides what the browser shows, but the HTML/CSS/JS files remain public and anything in the ThingSpeak channel should be treated as public data. For real protection of private data, use server-side access control (for example Cloudflare Access, a backend proxy, or a hosted app with authentication).

## ThingSpeak setup (IoT data)

The dashboard reads the latest values from a ThingSpeak channel.

1. Create a ThingSpeak channel with fields for your metrics and GPS (for example: Field 1 = pH, Field 2 = Turbidity, Field 3 = Temperature, Field 4 = TDS, Field 5 = Latitude, Field 6 = Longitude).
2. Open `thingspeak.js` and set:
   - `THINGSPEAK.channelId` to your channel ID
   - `THINGSPEAK.readApiKey` (only if the channel is private)
   - `THINGSPEAK.fields` to match your field numbers
3. Have your IoT device send readings to ThingSpeak (use your **Write API Key** on the device, not in this website):

   ```text
   https://api.thingspeak.com/update?api_key=YOUR_WRITE_API_KEY&field1=7.2&field2=1.4&field3=18.5&field4=320&field5=5.4141&field6=100.3288
   ```

The site polls the latest feed every 20 seconds and updates the metric cards and the map/location panel.

## Next steps

- Add charts/history (ThingSpeak feeds API).
- Add alerts/threshold indicators.
- Add a backend if you need private multi-user access.


## Demo simulator (GitHub Actions)

A demo data sender posts random sensor/GPS readings to ThingSpeak using `scripts/simulate-thingspeak.ps1`. Two workflows use it:

- **`Demo simulator`** (`.github/workflows/demo-simulator.yml`) — manual test runs.
- **`Demo simulator (scheduled)`** (`.github/workflows/demo-simulator-schedule.yml`) — the on/off switch.

### Setup
Add the **Actions secret** `THINGSPEAK_WRITE_API_KEY` (your ThingSpeak Write API Key) under Settings > Secrets and variables > Actions.

### The on/off switch
Use the native workflow toggle — no variables to edit:

- **Turn scheduled demo data on/off:** GitHub > **Actions** > **Demo simulator (scheduled)** > **⋯** (top right) > **Disable workflow** / **Enable workflow**.
- **Send a one-off batch:** GitHub > Actions > **Demo simulator** > **Run workflow** (choose count/interval). This works whether the schedule is on or off.
- **Stop everything:** disable the scheduled workflow and do not run the manual one.

Notes:
- GitHub cron is heavily delayed on this repo, so the workflow **keeps itself going**: each run streams for about **5 hours 40 minutes** (every 20s) and, while the workflow is enabled, queues the next run at the end. Data stays continuous without waiting for cron.
- A 6-hour cron entry remains as a fallback starter if a chain ever stops.
- **Turning the switch off stops data quickly:** the running job checks the workflow state every 20s and exits as soon as the workflow is disabled (it keeps its last reading). No next run is queued, and any run already queued exits immediately when it starts.
- **Want data right now?** Open **Demo simulator (scheduled)** > **Run workflow**. Leave `max_seconds` at `0` for a full stream, or set e.g. `60` for a quick test. **Demo simulator** is for a short batch.
- Manual runs honor `count` / `interval_seconds`; `count = 0` runs until the 15-minute job limit. Manual runs start immediately and the long scheduled run pauses while they run, so readings never collide with ThingSpeak's one-update-per-15s limit.
- ThingSpeak accepts updates about every 15 seconds (free tier). The workflow/script enforces a 15s minimum.
- GitHub can auto-disable schedules on repos with no activity for ~60 days; re-enable if the demo goes quiet.

### Troubleshooting
- **`Missing Write API key`:** the `THINGSPEAK_WRITE_API_KEY` secret is missing or empty. The repo used by Pages is `aerlgrey/water-monitoring-interface`; add the secret there (Settings > Secrets and variables > Actions).
- **No data after turning the switch on:** the workflow was disabled (or auto-disabled after inactivity). Re-enable it, then click **Run workflow** on **Demo simulator (scheduled)** to restart the stream; do not wait for cron.
- **All updates rejected:** wrong/rotated write key, or the channel was deleted. The job fails with an explicit error.
