# Cuba Situation Map

Interactive **MapLibre GL JS** open-source intelligence (OSINT) map tracking the December 2026 U.S.–Cuba escalation, live regional military aviation, FAA airspace restrictions, Cuba internet/grid connectivity, and subsequent developments.

**Live Map (GitHub Pages):** https://mmg327.github.io/cuba-osint-map/

---

## Keyless Live Data Layers

Every feed refreshes automatically every 30 minutes via GitHub Actions with **zero API keys required**:

- **Curated & Automated OSINT Incidents (`data/events.geojson`):** Hand-verified geolocated strikes, advisories, and force-posture baseline merged with automated GDELT 2.0 + News/OSINT RSS feeds.
- **Live Military Aviation (`data/aircraft.geojson`):** Keyless military Mode-S / ADS-B tracks across the Florida–Cuba–Caribbean theater from `opendata.adsb.fi/api/v2/mil` with heading-rotated icons and click-to-inspect telemetry.
- **Active FAA TFR Polygons (`data/tfrs.geojson`):** Exact EPSG:4326 security/VIP airspace restriction polygons from FAA GeoServer WFS (`TFR:V_TFR_LOC`) joined with FAA NOTAM metadata.
- **Cuba Internet & Grid Telemetry (`data/ioda.json`):** 48-hour BGP routing, active probing, and outage alerts for Cuba (`CU`) from Georgia Tech IODA v2, displayed as a compact sparkline in the **Wire** tab.
- **GPS / GNSS Interference Hexes (`data/gpsjam.geojson`):** Daily H3 resolution-4 interference cells from `gpsjam.org` (off by default to keep the map uncluttered; toggleable in **Layers**).
- **Strategic Military, Naval & Energy Infrastructure (`data/infrastructure.geojson`):** 20 verified Cuban and U.S. regional airbases, ports, refineries, and thermal power plants (off by default; toggleable in **Layers**).
- **USGS Seismic / Major Blast Feed (`data/seismic.geojson`):** 14-day Cuba seismic/explosion GeoJSON feed from `earthquake.usgs.gov`.
- **Real 3D Terrain & Buildings:** AWS/Mapzen Terrarium 3D DEM + OpenFreeMap extruded 3D buildings via the **3D** toggle, plus adaptive Light/Dark UI matching Esri Dark, Satellite, and Light basemaps.

---

## Local Preview

```bash
pip install h3
python3 scripts/refresh_osint.py
python3 -m http.server 8080
# Open http://localhost:8080
```
