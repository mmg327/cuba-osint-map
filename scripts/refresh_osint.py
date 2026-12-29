#!/usr/bin/env python3
"""
Automated OSINT & Open-Source Feed Refresh Pipeline for Cuba OSINT Map.

Runs on a 30-minute GitHub Actions schedule with zero API keys required
(Python 3.10+ stdlib + optional `h3` for GPSJam hex polygon boundaries).

Sources:
  1. Hand-curated verified baseline: data/curated-events.json
  2. GDELT 2.0 Doc & Geo APIs (breaking news & auto-geolocated reports)
  3. Google News / Guardian / Al Jazeera RSS (Cuba strike / military / NOTAM)
  4. adsb.fi Open Military ADS-B API (live regional military aircraft)
  5. FAA TFR GeoServer WFS + TFR List API (live security/VIP airspace polygons)
  6. Georgia Tech IODA v2 API (live Cuba BGP + active-probing outage telemetry)
  7. GPSJam daily H3-4 dataset (ADS-B NIC GPS/GNSS interference hexes)
  8. USGS Earthquake/Blast GeoJSON API (Cuba seismic/explosion feed)

Outputs:
  - data/events.geojson   (merged curated + automated geolocated incidents)
  - data/feed.json        (chronological live OSINT & news wire)
  - data/aircraft.geojson (live regional military ADS-B tracks)
  - data/tfrs.geojson     (live FAA security/VIP TFR polygons)
  - data/ioda.json        (Cuba 48h internet/grid connectivity telemetry)
  - data/gpsjam.geojson   (daily regional GPS/GNSS interference H3 polygons)
  - data/seismic.geojson  (14-day Cuba USGS seismic / blast feed)
  - data/meta.json        (refresh timestamp, counts, source health)
"""

from __future__ import annotations

import csv
import email.utils
import hashlib
import io
import json
import math
import re
import statistics
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

try:
    import h3  # type: ignore
except ImportError:
    h3 = None

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
CURATED_PATH = DATA_DIR / "curated-events.json"
EVENTS_GEOJSON_PATH = DATA_DIR / "events.geojson"
FEED_JSON_PATH = DATA_DIR / "feed.json"
AIRCRAFT_GEOJSON_PATH = DATA_DIR / "aircraft.geojson"
TFRS_GEOJSON_PATH = DATA_DIR / "tfrs.geojson"
IODA_JSON_PATH = DATA_DIR / "ioda.json"
GPSJAM_GEOJSON_PATH = DATA_DIR / "gpsjam.geojson"
SEISMIC_GEOJSON_PATH = DATA_DIR / "seismic.geojson"
META_JSON_PATH = DATA_DIR / "meta.json"

USER_AGENT = "CubaOSINTMapBot/1.0 (+https://github.com/mmg327/cuba-osint-map)"
HTTP_TIMEOUT = 20

# Bounding box for Cuba + Florida Straits + adjacent waters (events/seismic)
CUBA_BBOX = (-85.8, 19.0, -73.4, 28.5)
# Wider Florida–Cuba–Caribbean operational theater (military ADS-B, FAA TFRs, GPSJam)
THEATER_BBOX = (-87.5, 16.5, -64.5, 31.5)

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


def load_previous_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def load_previous_feed() -> list[dict[str, Any]]:
    data = load_previous_json(FEED_JSON_PATH, {})
    return data.get("items", []) or []


def fetch_military_adsb(now_iso: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch live keyless military ADS-B tracks from adsb.fi filtered to the Florida–Cuba–Caribbean theater."""
    url = "https://opendata.adsb.fi/api/v2/mil"
    min_lon, min_lat, max_lon, max_lat = THEATER_BBOX
    try:
        payload = json.loads(http_get_text(url))
        features: list[dict[str, Any]] = []
        for ac in payload.get("ac", []) or []:
            lat = ac.get("lat")
            lon = ac.get("lon")
            if lat is None or lon is None:
                continue
            lat_f, lon_f = float(lat), float(lon)
            if not (min_lat <= lat_f <= max_lat and min_lon <= lon_f <= max_lon):
                continue
            hex_code = (ac.get("hex") or "").strip().lower()
            callsign = (ac.get("flight") or "").strip() or (ac.get("r") or "").strip() or hex_code.upper()
            alt_raw = ac.get("alt_baro")
            if alt_raw == "ground":
                alt_display = "Ground"
                alt_ft = 0
            elif isinstance(alt_raw, (int, float)):
                alt_ft = int(round(alt_raw))
                alt_display = f"{alt_ft:,} ft"
            else:
                alt_ft = None
                alt_display = "Unknown"
            gs = ac.get("gs")
            track = ac.get("track")
            features.append(
                {
                    "type": "Feature",
                    "id": f"adsb-{hex_code or stable_id('ac', callsign)}",
                    "properties": {
                        "id": f"adsb-{hex_code or stable_id('ac', callsign)}",
                        "hex": hex_code,
                        "callsign": callsign,
                        "aircraft_type": (ac.get("t") or "MIL").strip(),
                        "description": (ac.get("desc") or "Military / State Aircraft").strip(),
                        "registration": (ac.get("r") or "").strip(),
                        "altitude_ft": alt_ft,
                        "altitude_display": alt_display,
                        "groundspeed_kt": round(float(gs), 1) if isinstance(gs, (int, float)) else None,
                        "track": round(float(track), 1) if isinstance(track, (int, float)) else 0.0,
                        "squawk": str(ac.get("squawk") or ""),
                        "category": str(ac.get("category") or ""),
                        "timestamp_utc": now_iso,
                        "tracking_url": f"https://globe.adsb.fi/?icao={hex_code}" if hex_code else "https://globe.adsb.fi/",
                    },
                    "geometry": {
                        "type": "Point",
                        "coordinates": [round(lon_f, 5), round(lat_f, 5)],
                    },
                }
            )
        features.sort(key=lambda f: f["properties"]["callsign"])
        fc = {
            "type": "FeatureCollection",
            "generated_utc": now_iso,
            "source": "opendata.adsb.fi/api/v2/mil",
            "features": features,
        }
        return fc, {"status": "ok", "count": len(features), "error": None}
    except Exception as exc:
        prev = load_previous_json(
            AIRCRAFT_GEOJSON_PATH,
            {"type": "FeatureCollection", "generated_utc": now_iso, "features": []},
        )
        return prev, {"status": "error", "count": len(prev.get("features", [])), "error": str(exc)[:180]}


def _first_lon_lat(coords: Any) -> tuple[float, float] | None:
    c = coords
    while isinstance(c, list) and c and isinstance(c[0], list):
        c = c[0]
    if isinstance(c, list) and len(c) >= 2:
        return float(c[0]), float(c[1])
    return None


def fetch_faa_tfrs(now_iso: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch live FAA TFR polygons in EPSG:4326 from FAA GeoServer WFS joined with TFR List metadata."""
    wfs_url = (
        "https://tfr.faa.gov/geoserver/TFR/ows?service=WFS&version=1.1.0"
        "&request=GetFeature&typeName=TFR:V_TFR_LOC&maxFeatures=300"
        "&outputFormat=application/json&srsname=EPSG:4326"
    )
    list_url = "https://tfr.faa.gov/tfrapi/exportTfrList"
    min_lon, min_lat, max_lon, max_lat = THEATER_BBOX
    try:
        wfs = json.loads(http_get_text(wfs_url))
        meta_by_notam: dict[str, dict[str, Any]] = {}
        try:
            tfr_list = json.loads(http_get_text(list_url))
            for item in tfr_list or []:
                nid = (item.get("notam_id") or "").strip()
                if nid:
                    meta_by_notam[nid] = item
        except Exception:
            pass

        features: list[dict[str, Any]] = []
        for idx, feat in enumerate(wfs.get("features", []) or []):
            geom = feat.get("geometry")
            if not geom or not geom.get("coordinates"):
                continue
            pt = _first_lon_lat(geom["coordinates"])
            if not pt:
                continue
            lon, lat = pt
            if not (min_lat <= lat <= max_lat and min_lon <= lon <= max_lon):
                continue

            props = feat.get("properties") or {}
            title = (props.get("TITLE") or "FAA TFR").strip()
            # Filter out routine theme-park TFRs to keep operational airspace uncluttered
            if re.search(r"\b(disney|universal studios|theme park)\b", title, re.I):
                continue

            notam_key = (props.get("NOTAM_KEY") or "").strip()
            notam_id = notam_key.split("-")[0] if notam_key else f"TFR-{idx}"
            meta = meta_by_notam.get(notam_id, {})
            tfr_type = (meta.get("type") or props.get("LEGAL") or "SECURITY").strip()
            state_code = (meta.get("state") or props.get("STATE") or "").strip()
            facility = (meta.get("facility") or props.get("CNS_LOCATION_ID") or "").strip()
            description = (meta.get("description") or title).strip()
            slug = notam_id.replace("/", "_")
            features.append(
                {
                    "type": "Feature",
                    "id": f"tfr-{slug}-{idx}",
                    "properties": {
                        "id": f"tfr-{slug}-{idx}",
                        "notam_id": notam_id,
                        "notam_key": notam_key,
                        "title": f"FAA TFR {notam_id} — {title}",
                        "tfr_type": tfr_type,
                        "state": state_code,
                        "facility": facility,
                        "description": description,
                        "creation_date": meta.get("creation_date") or "",
                        "last_modified": props.get("LAST_MODIFICATION_DATETIME") or "",
                        "faa_url": f"https://tfr.faa.gov/tfr3/?page=detail_{slug}",
                    },
                    "geometry": geom,
                }
            )
        fc = {
            "type": "FeatureCollection",
            "generated_utc": now_iso,
            "source": "tfr.faa.gov WFS",
            "features": features,
        }
        return fc, {"status": "ok", "count": len(features), "error": None}
    except Exception as exc:
        prev = load_previous_json(
            TFRS_GEOJSON_PATH,
            {"type": "FeatureCollection", "generated_utc": now_iso, "features": []},
        )
        return prev, {"status": "error", "count": len(prev.get("features", [])), "error": str(exc)[:180]}


def _downsample_numeric(values: list[Any], start_ts: int, step: int, target_points: int = 48) -> list[dict[str, Any]]:
    pairs: list[tuple[int, float]] = []
    for i, v in enumerate(values or []):
        if isinstance(v, (int, float)) and not math.isnan(v):
            pairs.append((start_ts + i * step, float(v)))
    if not pairs:
        return []
    if len(pairs) <= target_points:
        return [{"ts": ts, "v": round(val, 4)} for ts, val in pairs]
    stride = len(pairs) / target_points
    out: list[dict[str, Any]] = []
    for k in range(target_points):
        lo = int(k * stride)
        hi = max(lo + 1, int((k + 1) * stride))
        chunk = pairs[lo:hi]
        out.append({"ts": chunk[-1][0], "v": round(sum(x[1] for x in chunk) / len(chunk), 4)})
    return out


def fetch_ioda_cuba(now: datetime, now_iso: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch 48h Cuba internet/grid connectivity signals & outage alerts from Georgia Tech IODA v2."""
    until_ts = int(now.timestamp())
    from_ts = until_ts - 48 * 3600
    sig_url = f"https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/CU?from={from_ts}&until={until_ts}"
    alerts_url = f"https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?entityType=country&entityCode=CU&from={from_ts}&until={until_ts}"
    try:
        sig_payload = json.loads(http_get_text(sig_url))
        raw_series = (sig_payload.get("data") or [[]])[0] or []
        by_ds: dict[str, dict[str, Any]] = {}
        for s in raw_series:
            ds = s.get("datasource")
            if ds:
                by_ds[ds] = s

        def extract(ds_name: str) -> dict[str, Any]:
            s = by_ds.get(ds_name) or {}
            pts = _downsample_numeric(s.get("values") or [], int(s.get("from") or from_ts), int(s.get("step") or 300), 48)
            vals = [p["v"] for p in pts]
            latest = vals[-1] if vals else None
            baseline = round(statistics.median(vals), 4) if vals else None
            pct_vs_baseline = (
                round(((latest - baseline) / baseline) * 100.0, 1)
                if latest is not None and baseline and baseline > 0
                else 0.0
            )
            return {
                "latest": latest,
                "baseline_48h": baseline,
                "delta_pct": pct_vs_baseline,
                "points": pts,
            }

        bgp = extract("bgp")
        ping = extract("ping-slash24")
        gtr = extract("gtr-norm")

        alerts_clean: list[dict[str, Any]] = []
        try:
            al_payload = json.loads(http_get_text(alerts_url))
            for a in (al_payload.get("data") or [])[:10]:
                alerts_clean.append(
                    {
                        "datasource": a.get("datasource"),
                        "level": a.get("level"),
                        "time": a.get("time"),
                        "value": a.get("value"),
                    }
                )
        except Exception:
            pass

        # Classify overall Cuba connectivity health
        bgp_drop = -(bgp["delta_pct"] or 0.0)
        ping_drop = -(ping["delta_pct"] or 0.0)
        if any(a.get("level") == "critical" for a in alerts_clean) or bgp_drop >= 20.0 or ping_drop >= 25.0:
            status_level = "outage"
            status_label = "OUTAGE DETECTED"
        elif alerts_clean or bgp_drop >= 8.0 or ping_drop >= 12.0:
            status_level = "degraded"
            status_label = "DEGRADED"
        else:
            status_level = "nominal"
            status_label = "NOMINAL"

        doc = {
            "generated_utc": now_iso,
            "country": "CU",
            "status": status_level,
            "status_label": status_label,
            "window_hours": 48,
            "dashboard_url": "https://ioda.inetintel.cc.gatech.edu/country/CU",
            "alerts_count": len(alerts_clean),
            "alerts": alerts_clean,
            "signals": {
                "bgp": bgp,
                "ping_slash24": ping,
                "gtr_norm": gtr,
            },
        }
        return doc, {"status": "ok", "count": len(bgp["points"]), "error": None}
    except Exception as exc:
        prev = load_previous_json(
            IODA_JSON_PATH,
            {
                "generated_utc": now_iso,
                "country": "CU",
                "status": "unknown",
                "status_label": "UNAVAILABLE",
                "dashboard_url": "https://ioda.inetintel.cc.gatech.edu/country/CU",
                "alerts_count": 0,
                "alerts": [],
                "signals": {},
            },
        )
        return prev, {"status": "error", "count": 0, "error": str(exc)[:180]}


def fetch_gpsjam(now_iso: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch latest daily GPS/GNSS interference H3-4 hex polygons from gpsjam.org for Cuba/Caribbean."""
    if h3 is None:
        prev = load_previous_json(
            GPSJAM_GEOJSON_PATH,
            {"type": "FeatureCollection", "generated_utc": now_iso, "date": None, "features": []},
        )
        return prev, {"status": "unconfigured", "count": len(prev.get("features", [])), "error": "h3 package not installed"}

    min_lon, min_lat, max_lon, max_lat = THEATER_BBOX
    try:
        manifest_lines = [
            ln.strip()
            for ln in http_get_text("https://gpsjam.org/data/manifest.csv").splitlines()
            if ln.strip() and not ln.startswith("date")
        ]
        if not manifest_lines:
            raise ValueError("Empty GPSJam manifest")
        latest_date = manifest_lines[-1].split(",")[0].strip()
        csv_text = http_get_text(f"https://gpsjam.org/data/{latest_date}-h3_4.csv")
        reader = csv.DictReader(io.StringIO(csv_text))

        features: list[dict[str, Any]] = []
        monitored_cells = 0
        for row in reader:
            cell = (row.get("hex") or "").strip()
            if not cell:
                continue
            lat, lon = h3.cell_to_latlng(cell)
            if not (min_lat <= lat <= max_lat and min_lon <= lon <= max_lon):
                continue
            monitored_cells += 1
            good = int(row.get("count_good_aircraft") or 0)
            bad = int(row.get("count_bad_aircraft") or 0)
            if bad <= 0:
                continue
            total = good + bad
            pct_bad = round((100.0 * bad) / max(1, total), 2)
            severity = "high" if pct_bad >= 10.0 else "medium" if pct_bad >= 2.0 else "low"
            boundary = h3.cell_to_boundary(cell)
            ring = [[round(pt_lon, 5), round(pt_lat, 5)] for pt_lat, pt_lon in boundary]
            if ring and ring[0] != ring[-1]:
                ring.append(ring[0])
            features.append(
                {
                    "type": "Feature",
                    "id": f"gpsjam-{cell}",
                    "properties": {
                        "id": f"gpsjam-{cell}",
                        "hex": cell,
                        "date": latest_date,
                        "good_aircraft": good,
                        "bad_aircraft": bad,
                        "total_aircraft": total,
                        "pct_bad": pct_bad,
                        "severity": severity,
                        "center_lat": round(lat, 4),
                        "center_lon": round(lon, 4),
                        "source_url": f"https://gpsjam.org/?lat={lat:.3f}&lon={lon:.3f}&z=6&date={latest_date}",
                    },
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [ring],
                    },
                }
            )
        features.sort(key=lambda f: f["properties"]["pct_bad"], reverse=True)
        fc = {
            "type": "FeatureCollection",
            "generated_utc": now_iso,
            "date": latest_date,
            "monitored_cells": monitored_cells,
            "source": "gpsjam.org",
            "features": features,
        }
        return fc, {"status": "ok", "count": len(features), "date": latest_date, "error": None}
    except Exception as exc:
        prev = load_previous_json(
            GPSJAM_GEOJSON_PATH,
            {"type": "FeatureCollection", "generated_utc": now_iso, "date": None, "features": []},
        )
        return prev, {"status": "error", "count": len(prev.get("features", [])), "error": str(exc)[:180]}


def fetch_usgs_seismic(now: datetime, now_iso: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fetch 14-day USGS seismic / large-blast GeoJSON feed over Cuba."""
    start_date = (now - timedelta(days=14)).strftime("%Y-%m-%d")
    params = urllib.parse.urlencode(
        {
            "format": "geojson",
            "starttime": start_date,
            "minlatitude": "18.5",
            "maxlatitude": "24.8",
            "minlongitude": "-85.8",
            "maxlongitude": "-73.0",
            "minmagnitude": "2.0",
        }
    )
    url = f"https://earthquake.usgs.gov/fdsnws/event/1/query?{params}"
    try:
        payload = json.loads(http_get_text(url))
        features: list[dict[str, Any]] = []
        for feat in payload.get("features", []) or []:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            if len(coords) < 2:
                continue
            props = feat.get("properties") or {}
            ts_ms = props.get("time")
            ts_iso = (
                iso_utc(datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc))
                if isinstance(ts_ms, (int, float))
                else now_iso
            )
            mag = props.get("mag")
            depth_km = round(float(coords[2]), 1) if len(coords) >= 3 and coords[2] is not None else None
            features.append(
                {
                    "type": "Feature",
                    "id": f"usgs-{feat.get('id') or stable_id('eq', str(ts_ms))}",
                    "properties": {
                        "id": f"usgs-{feat.get('id') or stable_id('eq', str(ts_ms))}",
                        "title": props.get("title") or f"M{mag} Seismic Event",
                        "mag": round(float(mag), 1) if isinstance(mag, (int, float)) else None,
                        "place": props.get("place") or "Cuba Region",
                        "depth_km": depth_km,
                        "event_type": props.get("type") or "earthquake",
                        "timestamp_utc": ts_iso,
                        "source_url": props.get("url") or "https://earthquake.usgs.gov/",
                    },
                    "geometry": {
                        "type": "Point",
                        "coordinates": [round(float(coords[0]), 4), round(float(coords[1]), 4)],
                    },
                }
            )
        fc = {
            "type": "FeatureCollection",
            "generated_utc": now_iso,
            "window_days": 14,
            "source": "earthquake.usgs.gov",
            "features": features,
        }
        return fc, {"status": "ok", "count": len(features), "error": None}
    except Exception as exc:
        prev = load_previous_json(
            SEISMIC_GEOJSON_PATH,
            {"type": "FeatureCollection", "generated_utc": now_iso, "features": []},
        )
        return prev, {"status": "error", "count": len(prev.get("features", [])), "error": str(exc)[:180]}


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
    aircraft_fc, adsb_health = fetch_military_adsb(now_iso)
    tfrs_fc, tfr_health = fetch_faa_tfrs(now_iso)
    ioda_doc, ioda_health = fetch_ioda_cuba(now, now_iso)
    gpsjam_fc, gpsjam_health = fetch_gpsjam(now_iso)
    seismic_fc, seismic_health = fetch_usgs_seismic(now, now_iso)

    # Merge & deduplicate live wire items (keep recent items up to 72h if feeds fail)
    cutoff = now - timedelta(hours=72)
    merged_wire: dict[str, dict[str, Any]] = {}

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
            "military_aircraft": len(aircraft_fc.get("features", [])),
            "faa_tfrs": len(tfrs_fc.get("features", [])),
            "gpsjam_hexes": len(gpsjam_fc.get("features", [])),
            "seismic_events": len(seismic_fc.get("features", [])),
            "ioda_status": ioda_doc.get("status", "unknown"),
            "by_category": category_counts,
            "by_verification": verification_counts,
        },
        "sources": {
            "gdelt_doc": gdelt_health,
            "gdelt_geo": gdelt_geo_health,
            "google_news_rss": rss_health,
            "adsb_mil": adsb_health,
            "faa_tfr": tfr_health,
            "ioda_cuba": ioda_health,
            "gpsjam": gpsjam_health,
            "usgs_seismic": seismic_health,
        },
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    EVENTS_GEOJSON_PATH.write_text(json.dumps(events_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    FEED_JSON_PATH.write_text(json.dumps(feed_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    AIRCRAFT_GEOJSON_PATH.write_text(json.dumps(aircraft_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    TFRS_GEOJSON_PATH.write_text(json.dumps(tfrs_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    IODA_JSON_PATH.write_text(json.dumps(ioda_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    GPSJAM_GEOJSON_PATH.write_text(json.dumps(gpsjam_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    SEISMIC_GEOJSON_PATH.write_text(json.dumps(seismic_fc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    META_JSON_PATH.write_text(json.dumps(meta_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"Refresh complete @ {now_iso} | curated={len(curated_events)} "
        f"auto_pins={auto_count} wire={len(wire_list)} "
        f"mil_air={len(aircraft_fc.get('features', []))} tfrs={len(tfrs_fc.get('features', []))} "
        f"gpsjam={len(gpsjam_fc.get('features', []))} seismic={len(seismic_fc.get('features', []))} "
        f"ioda={ioda_doc.get('status')}"
    )
    print("Source health:", json.dumps(meta_doc["sources"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
