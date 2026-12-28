# Cuba OSINT Situation Map

Interactive **MapLibre GL JS** open-source intelligence (OSINT) map tracking the December 28, 2026 U.S. military strikes on Cuba, airspace restrictions (`MUFH` Havana FIR), pre-strike maritime/aviation force posture, and subsequent developments.

**Live Map (GitHub Pages):** https://mmg327.github.io/cuba-osint-map/

---

## Key Features

- **MapLibre GL JS v5 + Real 3D Data (Zero API Keys):**
  - Instant basemap switching across **Dark Tactical**, **Esri Satellite + Labels**, and **Light Cartographic**.
  - **3D View** toggle (desktop & mobile) activating real **3D Terrain DEM** (AWS/Mapzen Terrarium elevation tiles + hillshade), **3D Extruded Buildings** (OpenFreeMap OpenMapTiles vector tiles with `render_height`), and a 3D tactical strike volume over Casablanca.
- **Keyless NASA FIRMS 48h Thermal Hotspots:** Automatically ingests public NASA FIRMS 48h active-fire CSVs (**VIIRS NOAA-20**, **VIIRS NOAA-21**, **VIIRS Suomi-NPP**, and **MODIS C6.1**) filtered to Cuba—no `MAP_KEY` required. Every thermal dot is clickable with sensor, FRP (MW), brightness temperature, and overpass details.
- **Verification Tiers & Balanced Attribution:** Clearly separates `GEOLOCATED`, `OSINT TRACKED`, `OFFICIAL CLAIM`, `ADVISORY`, `AUTO OSINT`, and `NASA FIRMS` layers with clickable primary sources.
- **Automated 30-Minute Refresh Pipeline:** `.github/workflows/refresh-and-deploy.yml` runs `scripts/refresh_osint.py` every 30 minutes (plus manual `workflow_dispatch`), updates `data/*.geojson` & `data/*.json`, commits to `main`, and redeploys GitHub Pages.
- **Mobile-First Bottom Sheet & Local GeoJSON Overlay:** Starts in a compact peek bar on phones with swipe/tap snap states (`Peek` / `Half` / `Full`), non-colliding bottom detail sheet, and local `.geojson` drop-in support in the **Layers** tab.

---

## Architecture

```text
├── index.html                           # Full-viewport MapLibre UI shell
├── styles.css                           # Vanilla CSS desktop + mobile bottom-sheet styles
├── app.js                               # MapLibre GL JS v5 2D/3D controller & drawers
├── data/
│   ├── curated-events.json              # Hand-verified baseline OSINT incidents (never overwritten)
│   ├── airspace.geojson                 # Havana FIR (MUFH), Casablanca strike footprint, vectors
│   ├── events.geojson                   # Auto-generated merged curated + automated OSINT points
│   ├── feed.json                        # Auto-generated chronological OSINT/news wire
│   ├── thermal.geojson                  # Auto-generated keyless NASA FIRMS 48h Cuba hotspots
│   └── meta.json                        # Refresh timestamp, counts, source health
├── scripts/
│   └── refresh_osint.py                 # Zero-dependency Python 3 ingestion script
└── .github/workflows/
    └── refresh-and-deploy.yml           # 30-minute cron refresh + GitHub Pages deployment
```

---

## Customization

1. **Add Manually Verified Subsequent Strikes:**
   - Append a new entry to `data/curated-events.json` and push to `main`—the workflow automatically rebuilds `data/events.geojson` and redeploys Pages.
2. **Change Refresh Cadence:**
   - Edit the `cron` expression in `.github/workflows/refresh-and-deploy.yml` (default: `*/30 * * * *`).

---

## Local Preview

```bash
python3 scripts/refresh_osint.py
python3 -m http.server 8080
# Open http://localhost:8080
```
