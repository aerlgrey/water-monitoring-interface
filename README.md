# Water Monitoring Interface

Simple static website boilerplate for a water monitoring dashboard.

## Structure

- `index.html` — page markup
- `styles.css` — styles
- `script.js` — basic client-side behavior

## Run locally

This is a static site (no build step). Open `index.html` in a browser, or serve the folder with a simple local server:

```bash
# Python
python -m http.server 8000

# Node (if installed)
npx serve .
```

Then visit `http://localhost:8000`.

## Next steps

- Replace the sample metric cards with real data.
- Connect `script.js` to your data source/API.
- Add charts, alerts, or additional pages as needed.
