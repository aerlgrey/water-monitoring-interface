# Water Monitoring Interface


## Structure

- `index.html` — page markup
- `styles.css` — styles
- `script.js` — basic site/auth behavior
- `thingspeak.js` — ThingSpeak data fetching and dashboard updates


## Data Source (Sensors)
1. pH sensor
2. Turbidity sensor
3. Temperature sensor
4. TDL sensor

## Run locally

This is a static site (no build step). Open `index.html` in a browser, or serve the folder with a simple local server:

```bash
# Python
python -m http.server 8000

# Node (if installed)
npx serve .
```

Then visit `http://localhost:8000`.

## Access control (GitHub Pages)

This site includes a simple client-side access gate (shared password + optional allowed-email list).

1. Open `script.js` and update:
   - `ACCESS.password` — set your predefined password
   - `ACCESS.allowedEmails` — add the specific user emails allowed to sign in (leave empty to allow any email with the correct password)
2. Commit and push the change.

**Important:** GitHub Pages is static hosting. This gate hides the dashboard in the browser, but it is **not real security** (the password and page code are visible in the site source). Do not use it for sensitive data. For real protection, use server-side access control (for example Cloudflare Access, Netlify/Vercel password protection, or a hosted app with authentication).

## ThingSpeak setup (IoT data)

The dashboard reads the latest values from a ThingSpeak channel.

1. Create a ThingSpeak channel with fields for your metrics and GPS (for example: Field 1 = pH, Field 2 = Turbidity, Field 3 = Temperature, Field 4 = TDS, Field 5 = Latitude, Field 6 = Longitude).
2. Open `thingspeak.js` and set:
   - `THINGSPEAK.channelId` to your channel ID
   - `THINGSPEAK.readApiKey` (only if the channel is private)
   - `THINGSPEAK.fields` to match your field numbers
3. Have your IoT device send readings to ThingSpeak (use your **Write API Key** on the device, not in this website):

   ```	ext
   https://api.thingspeak.com/update?api_key=YOUR_WRITE_API_KEY&field1=7.2&field2=1.4&field3=18.5&field4=320&field5=5.4141&field6=100.3288
   ```

The site polls the latest feed every 30 seconds and updates the metric cards and the map/location panel.

## Next steps

- Add charts/history (ThingSpeak feeds API).
- Add alerts/threshold indicators.
- Add a backend if you need private multi-user access.


## Demo simulator (GitHub Actions)

A demo data sender is available at `.github/workflows/demo-simulator.yml`. It posts random sensor/GPS readings to ThingSpeak using `scripts/simulate-thingspeak.ps1`.

### Setup
1. In GitHub repo settings, add **Actions secret** `THINGSPEAK_WRITE_API_KEY` (your ThingSpeak Write API Key).
2. (Optional, for scheduled runs) add **Actions variable** `DEMO_SIMULATOR_ENABLED` = `true`.

### Enable / disable
- **Manual demo run:** GitHub > Actions > **Demo simulator** > **Run workflow** (choose count/interval).
- **Enable scheduled demo:** set `DEMO_SIMULATOR_ENABLED` to `true`.
- **Disable scheduled demo:** set `DEMO_SIMULATOR_ENABLED` to `false` (or delete it).
- **Hard disable everything:** GitHub > Actions > **Demo simulator** > **Disable workflow**.

Notes:
- Scheduled runs use GitHub cron and may be delayed; this is best for periodic demo data, not exact real-time streaming.
- ThingSpeak accepts updates about every 15 seconds (free tier). The workflow/script enforces a 15s minimum.
