#!/usr/bin/env python3
"""
Automated OSINT & Open-Source Feed Refresh Pipeline for Cuba OSINT Map.

Zero external dependencies (Python 3.10+ stdlib only) so it runs fast and
reliably in GitHub Actions on a recurring schedule.

Sources:
  1. Hand-curated verified baseline: data/curated-events.json
  2. GDELT 2.0 Doc API (breaking news & OSINT wire)
  3. GDELT 2.0 Geo API (automatically geolocated Cuba conflict mentions)
  4. Google News RSS (Cuba strike / military / NOTAM / airspace updates)
  5. Optional NASA FIRMS VIIRS thermal anomalies (if NASA_FIRMS_MAP_KEY is set)

Outputs:
  - data/events.geojson   (merged curated + automated geolocated incidents)
  - data/feed.json        (chronological live OSINT & news wire)
  - data/thermal.geojson  (NASA FIRMS anomalies, empty if key unset)
  - data/meta.json        (refresh timestamp, counts, source health)
"""

from __future__ import annotations

import csv
import email.utils
import hashlib
import io
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
CURATED_PATH = DATA_DIR / "curated-events.json"
EVENTS_GEOJSON_PATH = DATA_DIR / "events.geojson"
FEED_JSON_PATH = DATA_DIR / "feed.json"
THERMAL_GEOJSON_PATH = DATA_DIR / "thermal.geojson"
META_JSON_PATH = DATA_DIR / "meta.json"

USER_AGENT = "CubaOSINTMapBot/1.0 (+https://github.com/mmg327/cuba-osint-map)"
HTTP_TIMEOUT = 18

# Bounding box for Cuba + Florida Straits + adjacent waters
CUBA_BBOX = (-85.8, 19.0, -73.4, 28.5)

# Gazetteer for automatic geolocation of subsequent OSINT reports
GAZETTEER: list[dict[str, Any]] = [
    {"name": "Casablanca / Port of Havana", "coords": [-82.3418, 23.1489], "patterns": [r"\bcasablanca\b", r"\bregla\b", r"\bnaval shipyard\b", r"\bport of havana\b", r"\bhavana harbor\b", r"\bhavana bay\b"]},
    {"name": "Mariel Port / Special Zone", "coords": [-82.7536, 23.0131], "patterns": [r"\bmariel\b"]},
    {"name": "San Antonio de los Baños Air Base", "coords": [-82.5094, 22.8719], "patterns": [r"\bsan antonio de los ba[nñ]os\b"]},
    {"name": "Matanzas", "coords": [-81.5775, 23.0411], "patterns": [r"\bmatanzas\b"]},
    {"name": "Varadero / Juan Gualberto Gómez Airport", "coords": [-81.2517, 23.1536], "patterns": [r"\bvaradero\b"]},
    {"name": "Cienfuegos", "coords": [-80.4364, 22.1456], "patterns": [r"\bcienfuegos\b"]},
    {"name": "Santa Clara", "coords": [-79.9647, 22.4069], "patterns": [r"\bsanta clara\b", r"\bvilla clara\b"]},
    {"name": "Sancti Spíritus", "coords": [-79.4425, 21.9297], "patterns": [r"\bsancti sp[ií]ritus\b"]},
    {"name": "Ciego de Ávila", "coords": [-78.7619, 21.8400], "patterns": [r"\bciego de [aá]vila\b"]},
    {"name": "Camagüey", "coords": [-77.9169, 21.3808], "patterns": [r"\bcamag[uü]ey\b"]},
    {"name": "Playa Covarrubias (North Coast)", "coords": [-76.5300, 21.4250], "patterns": [r"\bcovarrubias\b"]},
    {"name": "Las Tunas", "coords": [-76.9544, 20.9617], "patterns": [r"\blas tunas\b"]},
    {"name": "Holguín", "coords": [-76.2631, 20.8872], "patterns": [r"\bholgu[ií]n\b"]},
    {"name": "Santiago de Cuba", "coords": [-75.8219, 20.0247], "patterns": [r"\bsantiago de cuba\b"]},
    {"name": "Naval Station Guantánamo Bay", "coords": [-75.0970, 19.9065], "patterns": [r"\bguant[aá]namo bay\b", r"\bgtmo\b"]},
    {"name": "Guantánamo City", "coords": [-75.2092, 20.1444], "patterns": [r"\bguant[aá]namo\b"]},
    {"name": "Baracoa", "coords": [-74.4958, 20.3467], "patterns": [r"\bbaracoa\b"]},
    {"name": "Pinar del Río", "coords": [-83.6978, 22.4175], "patterns": [r"\bpinar del r[ií]o\b"]},
    {"name": "Isla de la Juventud", "coords": [-82.8014, 21.7083], "patterns": [r"\bisla de la juventud\b", r"\bisle of youth\b"]},
    {"name": "NAS Key West, Florida", "coords": [-81.6889, 24.5758], "patterns": [r"\bkey west\b"]},
    {"name": "Homestead Air Reserve Base, FL", "coords": [-80.3836, 25.4886], "patterns": [r"\bhomestead\b"]},
    {"name": "MacDill AFB, Tampa, FL", "coords": [-82.5212, 27.8493], "patterns": [r"\bmacdill\b"]},
    {"name": "Havana (Citywide / Unspecified)", "coords": [-82.3666, 23.1136], "patterns": [r"\bhavana\b", r"\bla habana\b"]},
]

# Keywords used to classify automated OSINT / news items
STRIKE_KEYWORDS = re.compile(
    r"\b(airstrike|airstrikes|strike|strikes|bomb|bombed|bombing|explosion|explosions|missile|missiles|drone|drones|attack|attacked|hit|shelling|retaliat|blast)\b",
    re.I,
)
AIRSPACE_KEYWORDS = re.compile(
    r"\b(notam|airspace|faa|easa|flight|flights|airline|airlines|mufh|overfly|overflight|aviation|airport|grounded|rerout)\b",
    re.I,
)
NAVAL_KEYWORDS = re.compile(
    r"\b(warship|navy|naval|ship|vessel|carrier|destroyer|frigate|submarine|sea base|hershel|blockade|coast guard|maritime|ais)\b",
    re.I,
)
DIPLOMATIC_KEYWORDS = re.compile(
    r"\b(embassy|diplomat|diplomatic|un security council|unsc|condemn|sanction|shelter in place|expel|ambassador|foreign minister|rubio|diaz-canel|d[ií]az-canel)\b",
    re.I,
)
RELEVANCE_KEYWORDS = re.compile(
    r"\b(cuba|cuban|havana|habana|casablanca|guant[aá]namo|mufh)\b",
    re.I,
)
MILITARY_CONTEXT = re.compile(
    r"\b(strike|airstrike|attack|military|pentagon|southcom|f-35|drone|missile|shipyard|warship|navy|notam|airspace|embassy|diplomat|retaliat|explosion|sanction|blockade|troop|tanker)\b",
    re.I,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def stable_id(prefix: str, value: str) -> str:
    digest = hashlib.sha256(value.strip().lower().encode("utf-8")).hexdigest()[:12]
    return f"{prefix}-{digest}"


def http_get_text(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json, application/xml, text/xml, text/csv, */*",
        },
    )
    with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        return raw.decode(charset, errors="replace")


def parse_gdelt_date(raw: str | None) -> str:
    if not raw:
        return iso_utc(utc_now())
    s = raw.strip()
    for fmt in ("%Y%m%dT%H%M%SZ", "%Y%m%d%H%M%S", "%Y-%m-%dT%H:%M:%SZ"):
        try:
            dt = datetime.strptime(s, fmt).replace(tzinfo=timezone.utc)
            return iso_utc(dt)
        except ValueError:
            continue
    return iso_utc(utc_now())


def parse_rss_date(raw: str | None) -> str:
    if not raw:
        return iso_utc(utc_now())
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return iso_utc(dt)
    except Exception:
        return iso_utc(utc_now())


def classify_category(text: str) -> str:
    if AIRSPACE_KEYWORDS.search(text) and not re.search(r"\b(airstrike|bombed|explosion|destroyed)\b", text, re.I):
        return "airspace"
    if NAVAL_KEYWORDS.search(text) and not re.search(r"\b(shipyard|struck|bombed|explosion)\b", text, re.I):
        return "naval"
    if DIPLOMATIC_KEYWORDS.search(text) and not re.search(r"\b(explosion|airstrike|bombed|missile)\b", text, re.I):
        return "diplomatic"
    if STRIKE_KEYWORDS.search(text):
        return "strike"
    return "posture"


def extract_location(text: str) -> tuple[str, list[float]] | None:
    for entry in GAZETTEER:
        for pat in entry["patterns"]:
            if re.search(pat, text, re.I):
                return entry["name"], list(entry["coords"])
    return None


def deterministic_offset(coords: list[float], seed_str: str, radius_deg: float = 0.018) -> list[float]:
    """Spread overlapping automated pins neatly around a location without randomness."""
    h = int(hashlib.md5(seed_str.encode("utf-8")).hexdigest()[:8], 16)
    angle = (h % 360) * (math.pi / 180.0)
    ring = 0.45 + ((h >> 8) % 100) / 180.0
    lon = round(coords[0] + math.cos(angle) * radius_deg * ring, 5)
    lat = round(coords[1] + math.sin(angle) * radius_deg * ring * 0.85, 5)
    return [lon, lat]


def fetch_gdelt_doc() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    query = "(cuba OR havana) (strike OR airstrike OR military OR missile OR drone OR notam OR airspace OR shipyard OR embassy)"
    params = urllib.parse.urlencode(
        {
            "query": query,
            "mode": "ArtList",
            "maxrecords": "40",
            "timespan": "48h",
            "format": "json",
            "sort": "DateDesc",
        }
    )
    url = f"https://api.gdeltproject.org/api/v2/doc/doc?{params}"
    items: list[dict[str, Any]] = []
    try:
        payload = json.loads(http_get_text(url))
        for art in payload.get("articles", []) or []:
            title = (art.get("title") or "").strip()
            link = (art.get("url") or "").strip()
            domain = (art.get("domain") or "").strip()
            if not title or not link:
                continue
            if not (RELEVANCE_KEYWORDS.search(title) and MILITARY_CONTEXT.search(title)):
                continue
            items.append(
                {
                    "id": stable_id("gdelt", link),
                    "title": title,
                    "url": link,
                    "source": domain or "GDELT",
                    "feed": "GDELT Doc API",
                    "timestamp_utc": parse_gdelt_date(art.get("seendate")),
                    "language": art.get("language") or "English",
                    "category": classify_category(title),
                }
            )
        return items, {"status": "ok", "count": len(items), "error": None}
    except Exception as exc:
        return [], {"status": "error", "count": 0, "error": str(exc)[:180]}


def fetch_gdelt_geo() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    query = "(cuba OR havana) (strike OR airstrike OR explosion OR missile OR drone OR shipyard OR military)"
    params = urllib.parse.urlencode(
        {
            "query": query,
            "mode": "pointdata",
            "timespan": "48h",
            "format": "geojson",
            "maxpoints": "50",
        }
    )
    url = f"https://api.gdeltproject.org/api/v2/geo/geo?{params}"
    points: list[dict[str, Any]] = []
    try:
        payload = json.loads(http_get_text(url))
        min_lon, min_lat, max_lon, max_lat = CUBA_BBOX
        for feat in payload.get("features", []) or []:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            if geom.get("type") != "Point" or len(coords) < 2:
                continue
            lon, lat = float(coords[0]), float(coords[1])
            if not (min_lon <= lon <= max_lon and min_lat <= lat <= max_lat):
                continue
            props = feat.get("properties") or {}
            name = (props.get("name") or "Cuba Location").strip()
            html_blob = props.get("html") or ""
            m_link = re.search(r'href="([^"]+)"[^>]*>([^<]+)</a>', html_blob, re.I)
            link = m_link.group(1) if m_link else ""
            headline = re.sub(r"\s+", " ", m_link.group(2)).strip() if m_link else f"GDELT Geo Cluster: {name}"
            if not RELEVANCE_KEYWORDS.search(f"{name} {headline}"):
                continue
            points.append(
                {
                    "id": stable_id("gdeltgeo", f"{name}:{headline}:{round(lon,2)}:{round(lat,2)}"),
                    "title": headline,
                    "location_name": name,
                    "coordinates": [round(lon, 5), round(lat, 5)],
                    "timestamp_utc": iso_utc(utc_now()),
                    "category": classify_category(headline),
                    "source_name": "GDELT Geo 2.0",
                    "source_url": link or "https://www.gdeltproject.org/",
                    "mention_count": props.get("count", 1),
                }
            )
        return points, {"status": "ok", "count": len(points), "error": None}
    except Exception as exc:
        return [], {"status": "error", "count": 0, "error": str(exc)[:180]}


def fetch_google_news_rss() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    rss_feeds: list[tuple[str, str]] = [
        (
            "Google News RSS",
            "https://news.google.com/rss/search?"
            + urllib.parse.urlencode(
                {
                    "q": '("US strike Cuba" OR "U.S. strikes Cuba" OR "Havana shipyard" OR "Cuba airstrike") when:2d',
                    "hl": "en-US",
                    "gl": "US",
                    "ceid": "US:en",
                }
            ),
        ),
        (
            "Google News RSS",
            "https://news.google.com/rss/search?"
            + urllib.parse.urlencode(
                {
                    "q": '("Cuba NOTAM" OR "Havana FIR" OR "Cuba airspace" OR "US Cuba military") when:2d',
                    "hl": "en-US",
                    "gl": "US",
                    "ceid": "US:en",
                }
            ),
        ),
        ("The Guardian RSS", "https://www.theguardian.com/world/cuba/rss"),
        ("Al Jazeera RSS", "https://www.aljazeera.com/xml/rss/all.xml"),
    ]
    items: list[dict[str, Any]] = []
    seen_links: set[str] = set()
    errors: list[str] = []

    for feed_label, rss_url in rss_feeds:
        try:
            xml_text = http_get_text(rss_url)
            root = ET.fromstring(xml_text)
            for item in root.findall(".//item")[:30]:
                title_raw = (item.findtext("title") or "").strip()
                link = (item.findtext("link") or "").strip()
                pub_date = item.findtext("pubDate")
                source_el = item.find("source")
                source_name = (
                    (source_el.text or "").strip()
                    if source_el is not None and source_el.text
                    else feed_label.replace(" RSS", "")
                )
                if not title_raw or not link or link in seen_links:
                    continue
                title = (
                    re.sub(r"\s+-\s+[^-]+$", "", title_raw).strip() or title_raw
                    if feed_label == "Google News RSS"
                    else title_raw
                )
                if not (RELEVANCE_KEYWORDS.search(title) and MILITARY_CONTEXT.search(title)):
                    continue
                seen_links.add(link)
                items.append(
                    {
                        "id": stable_id("rss", title),
                        "title": title,
                        "url": link,
                        "source": source_name,
                        "feed": feed_label,
                        "timestamp_utc": parse_rss_date(pub_date),
                        "language": "English",
                        "category": classify_category(title),
                    }
                )
        except Exception as exc:
            errors.append(f"{feed_label}: {str(exc)[:90]}")

    if items:
        return items, {"status": "ok", "count": len(items), "error": errors[0] if errors else None}
    if errors:
        return [], {"status": "error", "count": 0, "error": errors[0]}
    return [], {"status": "ok", "count": 0, "error": None}


def pixel_footprint_polygon(
    lon: float,
    lat: float,
    scan_km: float,
    track_km: float,
    daynight: str = "D",
) -> list[list[list[float]]]:
    """
    Build a true-scale ground-footprint Polygon for a VIIRS/MODIS active-fire pixel
    from its FIRMS centroid (lon, lat) and along-scan / along-track dimensions (km).

    Sun-synchronous polar orbiters (NOAA-20/21, S-NPP, Terra/Aqua) cross ~21°N at
    ~10° off true north (~-10° ascending daytime, ~+10° descending nighttime).
    """
    half_scan = max(scan_km, 0.25) / 2.0
    half_track = max(track_km, 0.25) / 2.0
    # Slight orbital inclination rotation (~10 degrees)
    theta = math.radians(10.0 if daynight == "N" else -10.0)
    cos_t = math.cos(theta)
    sin_t = math.sin(theta)

    km_per_deg_lat = 110.74
    km_per_deg_lon = 111.32 * max(math.cos(math.radians(lat)), 0.1)

    local_corners = [
        (-half_scan, -half_track),
        (half_scan, -half_track),
        (half_scan, half_track),
        (-half_scan, half_track),
        (-half_scan, -half_track),
    ]
    ring: list[list[float]] = []
    for dx, dy in local_corners:
        rx = dx * cos_t - dy * sin_t
        ry = dx * sin_t + dy * cos_t
        ring.append([round(lon + rx / km_per_deg_lon, 6), round(lat + ry / km_per_deg_lat, 6)])
    return [ring]


def haversine_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 1)


def fetch_nasa_firms() -> tuple[dict[str, Any], dict[str, Any]]:
    """Keyless public NASA FIRMS 48h active-fire CSV feeds emitted as true-scale pixel polygons."""
    firms_feeds = [
        (
            "VIIRS-NOAA20",
            0.375,
            "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Central_America_48h.csv",
        ),
        (
            "VIIRS-NOAA21",
            0.375,
            "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Central_America_48h.csv",
        ),
        (
            "VIIRS-SNPP",
            0.375,
            "https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Central_America_48h.csv",
        ),
        (
            "MODIS-C6.1",
            1.0,
            "https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Central_America_48h.csv",
        ),
    ]

    features: list[dict[str, Any]] = []
    seen: set[str] = set()
    errors: list[str] = []
    min_lon, min_lat, max_lon, max_lat = -85.05, 19.45, -73.95, 23.45
    havana_lon, havana_lat = -82.3418, 23.1489
    now = utc_now()

    for sensor, default_km, url in firms_feeds:
        try:
            csv_text = http_get_text(url)
            reader = csv.DictReader(io.StringIO(csv_text))
            for row in reader:
                try:
                    lat = float(row["latitude"])
                    lon = float(row["longitude"])
                except (KeyError, ValueError):
                    continue
                if not (min_lon <= lon <= max_lon and min_lat <= lat <= max_lat):
                    continue
                acq_date = (row.get("acq_date") or "").strip()
                acq_time = (row.get("acq_time") or "").strip().zfill(4)
                ts = (
                    f"{acq_date}T{acq_time[:2]}:{acq_time[2:]}:00Z"
                    if acq_date and len(acq_time) == 4
                    else iso_utc(now)
                )
                dedup_key = f"{sensor}:{round(lat, 4)}:{round(lon, 4)}:{acq_date}:{acq_time}"
                if dedup_key in seen:
                    continue
                seen.add(dedup_key)

                bright = row.get("bright_ti4") or row.get("brightness") or ""
                try:
                    frp_val = round(float(row.get("frp") or 0), 2)
                except ValueError:
                    frp_val = 0.0
                try:
                    scan_km = float(row.get("scan") or default_km)
                except ValueError:
                    scan_km = default_km
                try:
                    track_km = float(row.get("track") or default_km)
                except ValueError:
                    track_km = default_km

                dn_code = (row.get("daynight") or "D").strip().upper()
                try:
                    dt_obs = datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
                    age_hours = round(max(0.0, (now - dt_obs).total_seconds() / 3600.0), 1)
                except Exception:
                    age_hours = 24.0

                fid = stable_id("firms", dedup_key)
                features.append(
                    {
                        "type": "Feature",
                        "id": fid,
                        "properties": {
                            "id": fid,
                            "layer_type": "thermal_pixel",
                            "sensor": sensor,
                            "satellite": row.get("satellite") or sensor,
                            "brightness_k": bright,
                            "frp": frp_val,
                            "scan_m": int(round(scan_km * 1000)),
                            "track_m": int(round(track_km * 1000)),
                            "confidence": row.get("confidence", ""),
                            "timestamp_utc": ts,
                            "age_hours": age_hours,
                            "is_recent_24h": age_hours <= 24.0,
                            "daynight": "Night" if dn_code == "N" else "Day",
                            "centroid_lon": round(lon, 5),
                            "centroid_lat": round(lat, 5),
                            "distance_havana_km": haversine_km(lon, lat, havana_lon, havana_lat),
                        },
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": pixel_footprint_polygon(lon, lat, scan_km, track_km, dn_code),
                        },
                    }
                )
        except Exception as exc:
            errors.append(f"{sensor}: {str(exc)[:80]}")

    features.sort(key=lambda f: f["properties"].get("timestamp_utc", ""), reverse=True)
    status = "ok" if (features or not errors) else "error"
    return {"type": "FeatureCollection", "features": features}, {
        "status": status,
        "count": len(features),
        "error": errors[0] if errors and not features else None,
    }


def load_previous_feed() -> list[dict[str, Any]]:
    if not FEED_JSON_PATH.exists():
        return []
    try:
        data = json.loads(FEED_JSON_PATH.read_text(encoding="utf-8"))
        return data.get("items", []) or []
    except Exception:
        return []


def curated_to_feature(ev: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "Feature",
        "id": ev["id"],
        "properties": {
            "id": ev["id"],
            "title": ev["title"],
            "category": ev["category"],
            "verification": ev["verification"],
            "is_curated": True,
            "timestamp_utc": ev["timestamp_utc"],
            "local_time_note": ev.get("local_time_note", ""),
            "location_name": ev["location_name"],
            "precision": ev.get("precision", "approximate"),
            "actors": ev.get("actors", []),
            "summary": ev["summary"],
            "counter_claim": ev.get("counter_claim", ""),
            "casualties": ev.get("casualties"),
            "sources": ev.get("sources", []),
        },
        "geometry": {
            "type": "Point",
            "coordinates": ev["coordinates"],
        },
    }


def main() -> int:
    now = utc_now()
    now_iso = iso_utc(now)

    if not CURATED_PATH.exists():
        print(f"ERROR: Missing {CURATED_PATH}", file=sys.stderr)
        return 1

    curated_doc = json.loads(CURATED_PATH.read_text(encoding="utf-8"))
    curated_events = curated_doc.get("events", [])

    # Fetch live open-source feeds
    gdelt_items, gdelt_health = fetch_gdelt_doc()
    gdelt_geo_pts, gdelt_geo_health = fetch_gdelt_geo()
    rss_items, rss_health = fetch_google_news_rss()
    thermal_fc, firms_health = fetch_nasa_firms()

    # Merge & deduplicate live wire items (keep recent items up to 72h if feeds fail)
    cutoff = now - timedelta(hours=72)
    merged_wire: dict[str, dict[str, Any]] = {}

    # Seed from previous wire first so transient network failures don't blank the panel
    for old in load_previous_feed():
        ts_str = old.get("timestamp_utc", "")
        try:
            dt = datetime.strptime(ts_str, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
            if dt >= cutoff:
                key = re.sub(r"[^a-z0-9]+", "", (old.get("title") or "").lower())[:72]
                if key:
                    merged_wire[key] = old
        except Exception:
            continue

    for item in gdelt_items + rss_items:
        key = re.sub(r"[^a-z0-9]+", "", item["title"].lower())[:72]
        if not key:
            continue
        loc = extract_location(item["title"])
        item["location_name"] = loc[0] if loc else None
        item["coordinates"] = loc[1] if loc else None
        merged_wire[key] = item

    wire_list = sorted(
        merged_wire.values(),
        key=lambda x: x.get("timestamp_utc", ""),
        reverse=True,
    )[:60]

    # Build GeoJSON FeatureCollection: curated baseline + auto-geolocated OSINT points
    features: list[dict[str, Any]] = [curated_to_feature(ev) for ev in curated_events]
    seen_auto_keys: set[str] = set()
    auto_count = 0

    # 1) Add GDELT Geo points (clearly marked as automated_osint)
    for pt in gdelt_geo_pts[:18]:
        dedup = re.sub(r"[^a-z0-9]+", "", pt["title"].lower())[:60]
        if dedup in seen_auto_keys:
            continue
        seen_auto_keys.add(dedup)
        coords = deterministic_offset(pt["coordinates"], pt["id"], radius_deg=0.014)
        features.append(
            {
                "type": "Feature",
                "id": pt["id"],
                "properties": {
                    "id": pt["id"],
                    "title": pt["title"],
                    "category": pt["category"],
                    "verification": "automated_osint",
                    "is_curated": False,
                    "timestamp_utc": pt["timestamp_utc"],
                    "local_time_note": "Auto-ingested via GDELT Geo 2.0",
                    "location_name": pt["location_name"],
                    "precision": "automated_geocoder",
                    "actors": ["Automated OSINT Ingestion (Unverified)"],
                    "summary": f"Automatically geolocated media/OSINT report referencing {pt['location_name']}. Treat coordinates and claims as unverified until corroborated by primary imagery or official reporting.",
                    "counter_claim": "Automated feed item — click source link to verify.",
                    "casualties": None,
                    "sources": [{"name": pt["source_name"], "url": pt["source_url"]}],
                },
                "geometry": {"type": "Point", "coordinates": coords},
            }
        )
        auto_count += 1

    # 2) Add gazetteer-matched items from wire (up to 15 newest distinct reports)
    for item in wire_list:
        if auto_count >= 25:
            break
        if not item.get("coordinates") or not item.get("location_name"):
            continue
        dedup = re.sub(r"[^a-z0-9]+", "", item["title"].lower())[:60]
        if dedup in seen_auto_keys:
            continue
        seen_auto_keys.add(dedup)
        coords = deterministic_offset(item["coordinates"], item["id"], radius_deg=0.022)
        features.append(
            {
                "type": "Feature",
                "id": item["id"],
                "properties": {
                    "id": item["id"],
                    "title": item["title"],
                    "category": item["category"],
                    "verification": "automated_osint",
                    "is_curated": False,
                    "timestamp_utc": item["timestamp_utc"],
                    "local_time_note": f"Auto-ingested via {item.get('feed', 'OSINT Wire')}",
                    "location_name": item["location_name"],
                    "precision": "gazetteer_match",
                    "actors": ["Automated OSINT Ingestion (Unverified)"],
                    "summary": f"Automated news/OSINT dispatch from {item.get('source', 'open source')} matched to {item['location_name']}. Verify independently via the linked primary source.",
                    "counter_claim": "Automated feed item — independent geolocation pending.",
                    "casualties": None,
                    "sources": [{"name": item.get("source", "Source"), "url": item["url"]}],
                },
                "geometry": {"type": "Point", "coordinates": coords},
            }
        )
        auto_count += 1

    # Sort all features newest first
    features.sort(key=lambda f: f["properties"].get("timestamp_utc", ""), reverse=True)

    events_fc = {
        "type": "FeatureCollection",
        "generated_utc": now_iso,
        "features": features,
    }

    feed_doc = {
        "generated_utc": now_iso,
        "count": len(wire_list),
        "items": wire_list,
    }

    category_counts: dict[str, int] = {}
    verification_counts: dict[str, int] = {}
    for feat in features:
        cat = feat["properties"].get("category", "other")
        ver = feat["properties"].get("verification", "automated_osint")
        category_counts[cat] = category_counts.get(cat, 0) + 1
        verification_counts[ver] = verification_counts.get(ver, 0) + 1

    meta_doc = {
        "project": "Cuba OSINT Situation Map",
        "last_refresh_utc": now_iso,
        "curated_updated_utc": curated_doc.get("curated_updated_utc"),
        "refresh_interval_minutes": 30,
        "counts": {
            "total_map_features": len(features),
            "curated_features": len(curated_events),
            "automated_features": auto_count,
            "live_wire_items": len(wire_list),
            "thermal_anomalies": len(thermal_fc.get("features", [])),
            "by_category": category_counts,
            "by_verification": verification_counts,
        },
        "sources": {
            "gdelt_doc": gdelt_health,
            "gdelt_geo": gdelt_geo_health,
            "google_news_rss": rss_health,
            "nasa_firms": firms_health,
        },
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    EVENTS_GEOJSON_PATH.write_text(json.dumps(events_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    FEED_JSON_PATH.write_text(json.dumps(feed_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    THERMAL_GEOJSON_PATH.write_text(json.dumps(thermal_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    META_JSON_PATH.write_text(json.dumps(meta_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"Refresh complete @ {now_iso} | curated={len(curated_events)} "
        f"auto_pins={auto_count} wire={len(wire_list)} thermal={len(thermal_fc['features'])}"
    )
    print("Source health:", json.dumps(meta_doc["sources"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
