# Cuba OSINT Situation Map

Interactive **MapLibre GL JS** open-source intelligence (OSINT) map tracking the December 28, 2026 U.S. military strikes on Cuba, airspace restrictions (`MUFH` Havana FIR), pre-strike maritime/aviation force posture, and subsequent developments.

**Live Map (GitHub Pages):** https://mmg327.github.io/cuba-osint-map/

---

## Key Features

- **MapLibre GL JS v5** with zero-API-key basemap switching (**Dark Tactical**, **Esri Satellite Imagery**, and **Light Cartographic**) plus **3D perspective tilt** and quick camera presets (`Theater`, `Havana Harbor`, `MUFH Airspace`, `Guantánamo`).
- **Verification Tiers & Balanced Attribution:** Every marker distinguishes between:
  - `GEOLOCATED` — Confirmed via satellite imagery, verified video, or major newsroom geolocation.
  - `OSINT TRACKED` — Observed in ADS-B aviation or AIS maritime feeds.
  - `OFFICIAL CLAIM` — Statements by U.S. or Cuban officials without independent visual verification.
  - `ADVISORY` — Formal aviation NOTAMs/CZIBs or embassy security directives.
  - `AUTO OSINT` — Automatically ingested reports from GDELT 2.0 and RSS news feeds (clearly flagged as unverified until reviewed).
- **Automated 30-Minute Refresh Pipeline:** `.github/workflows/refresh-and-deploy.yml` runs `scripts/refresh_osint.py` every 30 minutes (and on manual `workflow_dispatch`), updates `data/events.geojson`, `data/feed.json`, `data/thermal.geojson`, and `data/meta.json`, commits back to `main`, and redeploys GitHub Pages.
- **Chronological Timeline Tour & Live Wire:** Step through the Dec 24–28 escalation sequence with synchronized camera flight, or monitor incoming ungeolocated wire reports.
- **Local GeoJSON Overlay:** Drop any local `.geojson` file into the **Layers** tab to inspect custom overlays privately in your browser.

---

## Architecture

```text
├── index.html                           # Full-viewport MapLibre UI shell
├── styles.css                           # Vanilla CSS cartographic dark theme
├── app.js                               # MapLibre GL JS controller & interactive drawers
├── data/
│   ├── curated-events.json              # Hand-verified baseline OSINT incidents (never overwritten)
│   ├── airspace.geojson                 # Havana FIR (MUFH), Casablanca strike footprint, vectors
│   ├── events.geojson                   # Auto-generated merged curated + automated OSINT points
│   ├── feed.json                        # Auto-generated chronological OSINT/news wire
│   ├── thermal.geojson                  # Optional NASA FIRMS VIIRS thermal anomalies
│   └── meta.json                        # Refresh timestamp, counts, source health
├── scripts/
│   └── refresh_osint.py                 # Zero-dependency Python 3 ingestion script
└── .github/workflows/
    └── refresh-and-deploy.yml           # 30-minute cron refresh + GitHub Pages deployment
```

---

## Optional Enhancements

1. **Enable NASA FIRMS Satellite Thermal Hotspots:**
   - Obtain a free `MAP_KEY` from [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/api/area/).
   - Add it as a repository secret named `NASA_FIRMS_MAP_KEY` under **Settings → Secrets and variables → Actions**.
   - On the next 30-minute refresh, VIIRS thermal anomalies over Cuba (`-85.0,19.5,-74.0,23.5`) will populate `data/thermal.geojson` automatically.
2. **Add Manually Verified Subsequent Strikes:**
   - Append a new entry to `data/curated-events.json` and push to `main`—the workflow automatically rebuilds `data/events.geojson` and redeploys Pages.
3. **Change Refresh Cadence:**
   - Edit the `cron` expression in `.github/workflows/refresh-and-deploy.yml` (default: `*/30 * * * *`).

---

## Local Preview

```bash
python3 scripts/refresh_osint.py
python3 -m http.server 8080
# Open http://localhost:8080
```
