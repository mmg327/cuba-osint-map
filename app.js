/* ==========================================================================
   Cuba OSINT Situation Map — MapLibre GL JS Controller
   ========================================================================== */

(function () {
  'use strict';

  // Camera Presets
  const PRESETS = {
    theater: { center: [-79.6, 23.6], zoom: 5.5, pitch: 0, bearing: 0 },
    havana: { center: [-82.344, 23.148], zoom: 13.2, pitch: 40, bearing: -14 },
    airspace: { center: [-79.8, 21.8], zoom: 5.9, pitch: 0, bearing: 0 },
    guantanamo: { center: [-75.15, 20.02], zoom: 9.8, pitch: 25, bearing: 0 },
  };

  // Single unified MapLibre style with all three zero-API-key Esri basemaps.
  // Switching basemaps toggles raster layer visibility — zero style teardown,
  // instant switching, and GeoJSON overlays never detach.
  const BASEMAP_LAYERS = {
    dark: ['esri-dark-base', 'esri-dark-ref'],
    satellite: ['esri-imagery', 'esri-ref-labels'],
    light: ['esri-light-base', 'esri-light-ref'],
  };

  const BASEMAP_BG = {
    dark: '#0b0f14',
    satellite: '#090d12',
    light: '#dfe4ea',
  };

  function buildUnifiedStyle() {
    return {
      version: 8,
      name: 'Cuba OSINT Unified Tactical',
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        darkbase: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Tiles © Esri — Esri, HERE, Garmin, OpenStreetMap',
        },
        darkref: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Reference © Esri',
        },
        esri: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
        },
        satlabels: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: 'Reference © Esri',
        },
        lightbase: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Tiles © Esri',
        },
        lightref: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Reference © Esri',
        },
        'terrain-dem': {
          type: 'raster-dem',
          tiles: [
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
          ],
          tileSize: 256,
          maxzoom: 14,
          encoding: 'terrarium',
          attribution: 'Elevation © AWS Open Data / Mapzen',
        },
        openfreemap: {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': BASEMAP_BG.dark } },
        { id: 'esri-dark-base', type: 'raster', source: 'darkbase', layout: { visibility: 'visible' } },
        { id: 'esri-dark-ref', type: 'raster', source: 'darkref', layout: { visibility: 'visible' } },
        { id: 'esri-imagery', type: 'raster', source: 'esri', layout: { visibility: 'none' } },
        { id: 'esri-ref-labels', type: 'raster', source: 'satlabels', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.92 } },
        { id: 'esri-light-base', type: 'raster', source: 'lightbase', layout: { visibility: 'none' } },
        { id: 'esri-light-ref', type: 'raster', source: 'lightref', layout: { visibility: 'none' } },
        {
          id: 'terrain-hillshade',
          type: 'hillshade',
          source: 'terrain-dem',
          layout: { visibility: 'none' },
          paint: {
            'hillshade-exaggeration': 0.45,
            'hillshade-shadow-color': '#05080d',
            'hillshade-highlight-color': '#94a8c2',
            'hillshade-accent-color': '#1e2c3e',
          },
        },
        {
          id: '3d-buildings',
          type: 'fill-extrusion',
          source: 'openfreemap',
          'source-layer': 'building',
          minzoom: 12,
          layout: { visibility: 'none' },
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 8],
              0, '#243040',
              25, '#33465d',
              70, '#4d6584',
            ],
            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12, 0,
              12.8, ['coalesce', ['get', 'render_height'], 8],
            ],
            'fill-extrusion-base': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12, 0,
              12.8, ['coalesce', ['get', 'render_min_height'], 0],
            ],
            'fill-extrusion-opacity': 0.82,
          },
        },
      ],
    };
  }

  const CATEGORY_COLORS = {
    strike: '#e5484d',
    airspace: '#f59e0b',
    naval: '#22b8cf',
    posture: '#60a5fa',
    diplomatic: '#eab308',
  };

  const VERIFICATION_LABELS = {
    geolocated: 'Geolocated',
    osint_tracked: 'OSINT Tracked',
    official_claim: 'Official Claim',
    advisory: 'Advisory',
    automated_osint: 'Auto OSINT · Unverified',
  };

  const state = {
    basemap: 'dark',
    tilt3D: false,
    eventsData: null,
    airspaceData: null,
    aircraftData: null,
    tfrsData: null,
    iodaData: null,
    gpsjamData: null,
    seismicData: null,
    infraData: null,
    feedData: null,
    metaData: null,
    customGeoJSON: null,
    selectedId: null,
    filters: {
      category: 'all',
      search: '',
      showAuto: true,
    },
    layerVisibility: {
      curated: true,
      automated: true,
      aircraft: true,
      tfrs: true,
      seismic: true,
      fir: true,
      strike_zone: true,
      vectors: true,
      buildings3d: true,
      infrastructure: false,
      gpsjam: false,
    },
    pulseMarkers: [],
    timelineOrder: [],
    timelineIndex: -1,
    tourTimer: null,
    interactionsBound: false,
    styleReady: false,
    mobileSheet: 'peek',
  };

  // DOM helpers
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function isMobileViewport() {
    return window.innerWidth <= 780;
  }

  function setMobileSheet(mode) {
    if (!['peek', 'half', 'full'].includes(mode)) return;
    state.mobileSheet = mode;
    const sb = $('#sidebar');
    if (sb) sb.setAttribute('data-sheet', mode);
    document.body.classList.toggle('sheet-expanded', mode !== 'peek');
    const cta = $('#mobile-sheet-cta');
    if (cta) {
      cta.textContent =
        mode === 'peek' ? 'Explore' : mode === 'half' ? 'Full' : 'Map';
    }
  }

  // On mobile, NEVER apply persistent camera padding (persistent padding shifts
  // MapLibre's zoom/pinch anchor away from your fingers). Instead, use
  // frameCenterForMobile() to offset the target latitude cleanly above sheets.
  function getMapPadding(expectInspectorOpen = null) {
    if (isMobileViewport()) {
      return { top: 0, bottom: 0, left: 0, right: 0 };
    }
    const inspOpen =
      expectInspectorOpen !== null
        ? expectInspectorOpen
        : !$('#inspector')?.classList.contains('hidden');
    const sbOpen = !$('#sidebar')?.classList.contains('collapsed');
    return {
      top: 72,
      bottom: 58,
      left: sbOpen ? 396 : 24,
      right: inspOpen ? 404 : 64,
    };
  }

  function frameCenterForMobile(coords, targetZoom, shiftUpForBottomSheet = false) {
    if (!isMobileViewport() || !shiftUpForBottomSheet || !coords) return coords;
    const [lon, lat] = coords;
    // Shift map center slightly south so the target sits cleanly in the upper
    // visible half above the 58dvh detail sheet while keeping padding at 0.
    const pxShift = Math.round(window.innerHeight * 0.24);
    const degPerPx = (360 / (512 * Math.pow(2, targetZoom))) * Math.cos((lat * Math.PI) / 180);
    return [lon, lat - pxShift * degPerPx];
  }

  function configureTouchInteractions() {
    // Enable pinch-to-zoom around the exact two-finger midpoint (never 'center')
    map.touchZoomRotate.enable();
    if (state.tilt3D) {
      map.touchZoomRotate.enableRotation();
      if (map.touchPitch) map.touchPitch.enable();
    } else {
      // In 2D mode, disable competing two-finger twist & pitch so pinch-zoom is crisp
      map.touchZoomRotate.disableRotation();
      if (map.touchPitch) map.touchPitch.disable();
    }
  }

  function registerCustomMapIcons() {
    if (map.hasImage('mil-jet')) return;
    const size = 40;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Crisp tactical jet silhouette pointing North (0 deg) so MapLibre icon-rotate matches heading
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    ctx.moveTo(0, -15);     // nose
    ctx.lineTo(2.8, -5);
    ctx.lineTo(14, 3);      // right wingtip
    ctx.lineTo(14, 6.2);
    ctx.lineTo(2.8, 3.2);
    ctx.lineTo(2.2, 10.5);
    ctx.lineTo(6.5, 13.5);  // right tailplane
    ctx.lineTo(6.5, 15.5);
    ctx.lineTo(0, 13.6);
    ctx.lineTo(-6.5, 15.5); // left tailplane
    ctx.lineTo(-6.5, 13.5);
    ctx.lineTo(-2.2, 10.5);
    ctx.lineTo(-2.8, 3.2);
    ctx.lineTo(-14, 6.2);   // left wingtip
    ctx.lineTo(-14, 3);
    ctx.lineTo(-2.8, -5);
    ctx.closePath();

    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#07131f';
    ctx.lineJoin = 'round';
    ctx.stroke();

    const imgData = ctx.getImageData(0, 0, size, size);
    map.addImage('mil-jet', imgData, { pixelRatio: 2 });
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatUtcShort(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${hh}:${mm}Z`;
  }

  function formatCoord(lon, lat) {
    const ns = lat >= 0 ? 'N' : 'S';
    const ew = lon >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lon).toFixed(4)}°${ew}`;
  }

  function normalizeProps(rawProps) {
    const p = { ...rawProps };
    for (const key of ['sources', 'actors']) {
      if (typeof p[key] === 'string') {
        try {
          p[key] = JSON.parse(p[key]);
        } catch {
          p[key] = [];
        }
      }
    }
    return p;
  }

  async function fetchJsonSafe(url, fallback) {
    try {
      const res = await fetch(url);
      if (!res.ok) return fallback;
      return await res.json();
    } catch {
      return fallback;
    }
  }

  // Initialize MapLibre GL JS
  const map = new maplibregl.Map({
    container: 'map',
    style: buildUnifiedStyle(),
    center: PRESETS.theater.center,
    zoom: PRESETS.theater.zoom,
    pitch: 0,
    bearing: 0,
    maxPitch: 65,
    attributionControl: false,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

  map.on('mousemove', (e) => {
    const el = $('#coord-readout');
    if (el) el.textContent = formatCoord(e.lngLat.lng, e.lngLat.lat);
  });

  // Fetch all JSON/GeoJSON datasets with cache-busting
  async function loadAllData(showSpin = false) {
    const icon = $('#btn-refresh .refresh-icon');
    const label = $('#refresh-label');
    if (showSpin && icon) {
      icon.classList.add('spinning');
      if (label) label.textContent = 'Syncing';
    }

    const bust = `?t=${Date.now()}`;
    const emptyFC = { type: 'FeatureCollection', features: [] };
    try {
      const [eventsRes, airspaceRes, feedRes, metaRes, aircraft, tfrs, ioda, gpsjam, seismic, infra] = await Promise.all([
        fetch(`./data/events.geojson${bust}`),
        fetch(`./data/airspace.geojson${bust}`),
        fetch(`./data/feed.json${bust}`),
        fetch(`./data/meta.json${bust}`),
        fetchJsonSafe(`./data/aircraft.geojson${bust}`, emptyFC),
        fetchJsonSafe(`./data/tfrs.geojson${bust}`, emptyFC),
        fetchJsonSafe(`./data/ioda.json${bust}`, null),
        fetchJsonSafe(`./data/gpsjam.geojson${bust}`, emptyFC),
        fetchJsonSafe(`./data/seismic.geojson${bust}`, emptyFC),
        fetchJsonSafe(`./data/infrastructure.geojson${bust}`, emptyFC),
      ]);

      state.eventsData = await eventsRes.json();
      state.airspaceData = await airspaceRes.json();
      state.feedData = await feedRes.json();
      state.metaData = await metaRes.json();
      state.aircraftData = aircraft;
      state.tfrsData = tfrs;
      state.iodaData = ioda;
      state.gpsjamData = gpsjam;
      state.seismicData = seismic;
      state.infraData = infra;

      // Chronological order for curated timeline tour
      state.timelineOrder = (state.eventsData.features || [])
        .filter((f) => f.properties && f.properties.is_curated)
        .slice()
        .sort((a, b) => (a.properties.timestamp_utc || '').localeCompare(b.properties.timestamp_utc || ''));

      updateTelemetry();
      renderIodaWidget();
      renderIncidentList();
      renderTimelineList();
      renderLiveWire();
      syncMapSourcesAndLayers(true);
    } catch (err) {
      console.error('Failed to load OSINT data:', err);
      const updated = $('#stat-updated');
      if (updated) updated.textContent = 'Load error — retry';
    } finally {
      if (icon) icon.classList.remove('spinning');
      if (label) label.textContent = 'Sync';
    }
  }

  function updateTelemetry() {
    const m = state.metaData;
    if (!m) return;
    const acCount = state.aircraftData?.features?.length ?? m.counts?.military_aircraft ?? 0;
    const tfrCount = state.tfrsData?.features?.length ?? m.counts?.faa_tfrs ?? 0;
    const gpsCount = state.gpsjamData?.features?.length ?? m.counts?.gpsjam_hexes ?? 0;
    const seisCount = state.seismicData?.features?.length ?? m.counts?.seismic_events ?? 0;
    const infraCount = state.infraData?.features?.length ?? 20;

    if ($('#stat-curated')) $('#stat-curated').textContent = m.counts?.curated_features ?? 0;
    if ($('#stat-aircraft')) $('#stat-aircraft').textContent = acCount;
    if ($('#stat-wire')) $('#stat-wire').textContent = m.counts?.live_wire_items ?? 0;
    const updatedShort = formatUtcShort(m.last_refresh_utc);
    if ($('#stat-updated')) $('#stat-updated').textContent = updatedShort;
    if ($('#top-updated-meta')) $('#top-updated-meta').textContent = updatedShort;

    if ($('#qp-aircraft-count')) $('#qp-aircraft-count').textContent = acCount;
    if ($('#count-aircraft')) $('#count-aircraft').textContent = `${acCount} live`;
    if ($('#count-tfrs')) $('#count-tfrs').textContent = `${tfrCount} active`;
    if ($('#count-seismic')) $('#count-seismic').textContent = `${seisCount} events`;
    if ($('#count-infra')) $('#count-infra').textContent = `${infraCount} sites`;
    if ($('#count-gpsjam')) {
      const d = state.gpsjamData?.date ? ` · ${state.gpsjamData.date}` : '';
      $('#count-gpsjam').textContent = `${gpsCount} cells${d}`;
    }

    const mobileSummary = $('#mobile-sheet-summary');
    if (mobileSummary) {
      const cur = m.counts?.curated_features ?? 0;
      const wire = m.counts?.live_wire_items ?? 0;
      const iodaStatus = state.iodaData?.status;
      const netTag =
        iodaStatus === 'outage'
          ? ' · <strong style="color:#e5484d">Net outage</strong>'
          : iodaStatus === 'degraded'
            ? ' · <strong style="color:#d97706">Net degraded</strong>'
            : '';
      mobileSummary.innerHTML = `<strong>${cur}</strong> verified · <strong>${acCount}</strong> aircraft · <strong>${wire}</strong> wire${netTag}`;
    }

    // Health badges on Live Wire tab
    const healthWrap = $('#health-badges');
    if (healthWrap && m.sources) {
      const labels = {
        google_news_rss: 'News RSS',
        gdelt_doc: 'GDELT Doc',
        gdelt_geo: 'GDELT Geo',
        adsb_mil: 'ADS-B Mil',
        faa_tfr: 'FAA TFR',
        ioda_cuba: 'IODA CU',
        gpsjam: 'GPSJam',
        usgs_seismic: 'USGS',
      };
      healthWrap.innerHTML = Object.entries(m.sources)
        .map(([k, v]) => {
          const cls = `health-pill health-pill--${v.status || 'unconfigured'}`;
          const detail = v.status === 'ok' ? `${v.count}` : v.status;
          return `<span class="${cls}" title="${escHtml(v.error || 'Operational')}">${escHtml(labels[k] || k)}: ${escHtml(detail)}</span>`;
        })
        .join('');
    }
  }

  function buildSparklinePath(points, width, height, padY = 6) {
    if (!Array.isArray(points) || points.length < 2) return '';
    const vals = points.map((p) => Number(p.v)).filter((v) => Number.isFinite(v));
    if (vals.length < 2) return '';
    const maxV = Math.max(...vals, 1);
    const minV = 0; // Anchor at zero so real outages show true drops instead of exaggerated noise
    const span = Math.max(maxV - minV, 1e-6);
    const usableH = height - padY * 2;
    return points
      .map((pt, i) => {
        const x = (i / (points.length - 1)) * width;
        const y = height - padY - ((Number(pt.v) - minV) / span) * usableH;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  function renderIodaWidget() {
    const badge = $('#ioda-status-badge');
    const chartWrap = $('#ioda-sparkline');
    const metrics = $('#ioda-metrics');
    const doc = state.iodaData;
    if (!badge || !chartWrap || !metrics) return;

    if (!doc || !doc.signals) {
      badge.className = 'ioda-badge ioda-badge--unknown';
      badge.textContent = 'Unavailable';
      chartWrap.innerHTML = '<span style="font-size:11px;color:var(--text-muted)">No IODA telemetry cached</span>';
      return;
    }

    const st = doc.status || 'unknown';
    badge.className = `ioda-badge ioda-badge--${st}`;
    badge.textContent =
      st === 'nominal' ? 'Nominal' : st === 'degraded' ? 'Degraded' : st === 'outage' ? 'Outage' : 'Unavailable';

    const bgp = doc.signals.bgp || {};
    const ping = doc.signals.ping_slash24 || {};
    const W = 280;
    const H = 48;
    const bgpPath = buildSparklinePath(bgp.points || [], W, H, 6);
    const pingPath = buildSparklinePath(ping.points || [], W, H, 6);

    chartWrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="48-hour Cuba BGP and active probing connectivity chart">
        <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="rgba(128,138,152,0.18)" stroke-dasharray="3,3" stroke-width="1" />
        ${bgpPath ? `<path d="${bgpPath}" fill="none" stroke="#10b981" stroke-width="1.9" stroke-linecap="round" />` : ''}
        ${pingPath ? `<path d="${pingPath}" fill="none" stroke="#38bdf8" stroke-width="1.7" stroke-linecap="round" stroke-opacity="0.9" />` : ''}
      </svg>
    `;

    const fmtDelta = (d) => (typeof d === 'number' ? `${d >= 0 ? '+' : ''}${d.toFixed(0)}%` : '');
    const bgpVal = bgp.latest != null ? `${Math.round(bgp.latest)} (${fmtDelta(bgp.delta_pct)})` : '—';
    const pingVal = ping.latest != null ? `${Math.round(ping.latest)} (${fmtDelta(ping.delta_pct)})` : '—';
    const alertsVal = doc.alerts_count ?? 0;

    metrics.innerHTML = `
      <span><i class="ioda-dot" style="background:#10b981"></i>BGP <strong>${escHtml(bgpVal)}</strong></span>
      <span><i class="ioda-dot" style="background:#38bdf8"></i>Ping <strong>${escHtml(pingVal)}</strong></span>
      <span>Alerts <strong>${escHtml(alertsVal)}</strong></span>
    `;
  }

  const CATEGORY_LABELS = {
    strike: 'Strike',
    airspace: 'Airspace',
    naval: 'Naval',
    posture: 'Force posture',
    diplomatic: 'Diplomatic',
    aircraft: 'Military aircraft',
    tfr: 'FAA TFR',
    gpsjam: 'GPS interference',
    seismic: 'Seismic',
    infrastructure: 'Infrastructure',
  };

  function getFilteredEvents() {
    const all = state.eventsData?.features || [];
    const q = state.filters.search.trim().toLowerCase();
    const filtered = all.filter((f) => {
      const p = f.properties || {};
      if (!state.filters.showAuto && !p.is_curated) return false;
      if (state.filters.category !== 'all' && p.category !== state.filters.category) return false;
      if (q) {
        const hay = [
          p.title,
          p.location_name,
          p.summary,
          p.counter_claim,
          ...(Array.isArray(p.actors) ? p.actors : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // Curated verified reports first (newest -> oldest), followed by auto-ingested OSINT
    return filtered.sort((a, b) => {
      const ca = a.properties?.is_curated ? 1 : 0;
      const cb = b.properties?.is_curated ? 1 : 0;
      if (ca !== cb) return cb - ca;
      return (b.properties?.timestamp_utc || '').localeCompare(a.properties?.timestamp_utc || '');
    });
  }

  function renderIncidentList() {
    const container = $('#incident-list');
    if (!container) return;
    const items = getFilteredEvents();
    if (!items.length) {
      container.innerHTML = `<div class="empty-state">No incidents match your current filter.</div>`;
      return;
    }

    container.innerHTML = items
      .map((f) => {
        const p = f.properties;
        const selectedCls = p.id === state.selectedId ? ' selected' : '';
        const catLabel = CATEGORY_LABELS[p.category] || p.category;
        const verLabel = VERIFICATION_LABELS[p.verification] || p.verification;
        return `
          <button type="button" class="event-card${selectedCls}" data-event-id="${escHtml(p.id)}">
            <div class="card-meta">
              <span class="card-kicker">
                <i class="kicker-dot kicker-dot--${escHtml(p.category)}"></i>
                <span>${escHtml(catLabel)} · ${escHtml(verLabel)}</span>
              </span>
              <span class="card-time">${escHtml(formatUtcShort(p.timestamp_utc))}</span>
            </div>
            <h3 class="card-title">${escHtml(p.title)}</h3>
            <div class="card-loc">${escHtml(p.location_name)}</div>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.event-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-event-id');
        const feat = (state.eventsData?.features || []).find((x) => x.properties.id === id);
        if (feat) {
          if (isMobileViewport()) setMobileSheet('peek');
          selectFeature(feat, { fly: true });
        }
      });
    });
  }

  function renderTimelineList() {
    const container = $('#timeline-list');
    const counter = $('#timeline-counter');
    if (!container) return;
    const items = state.timelineOrder;
    if (counter) {
      counter.textContent = `${Math.max(0, state.timelineIndex + 1)} / ${items.length}`;
    }

    container.innerHTML = items
      .map((f, idx) => {
        const p = f.properties;
        const selectedCls = idx === state.timelineIndex ? ' selected' : '';
        const catLabel = CATEGORY_LABELS[p.category] || p.category;
        return `
          <button type="button" class="event-card${selectedCls}" data-tl-index="${idx}">
            <div class="card-meta">
              <span class="card-kicker">
                <i class="kicker-dot kicker-dot--${escHtml(p.category)}"></i>
                <span>#${idx + 1} · ${escHtml(catLabel)}</span>
              </span>
              <span class="card-time">${escHtml(formatUtcShort(p.timestamp_utc))}</span>
            </div>
            <h3 class="card-title">${escHtml(p.title)}</h3>
            <div class="card-loc">${escHtml(p.location_name)}</div>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.event-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopTour();
        const idx = Number(btn.getAttribute('data-tl-index'));
        if (isMobileViewport()) setMobileSheet('peek');
        jumpToTimeline(idx);
      });
    });
  }

  function jumpToTimeline(idx) {
    if (!state.timelineOrder.length) return;
    const bounded = (idx + state.timelineOrder.length) % state.timelineOrder.length;
    state.timelineIndex = bounded;
    const feat = state.timelineOrder[bounded];
    selectFeature(feat, { fly: true });
    renderTimelineList();
  }

  function stopTour() {
    if (state.tourTimer) {
      clearInterval(state.tourTimer);
      state.tourTimer = null;
    }
    const playBtn = $('#tl-play');
    if (playBtn) playBtn.textContent = 'Play tour';
  }

  function toggleTour() {
    if (state.tourTimer) {
      stopTour();
      return;
    }
    const playBtn = $('#tl-play');
    if (playBtn) playBtn.textContent = 'Pause tour';
    if (isMobileViewport()) setMobileSheet('peek');
    jumpToTimeline(state.timelineIndex < 0 ? 0 : state.timelineIndex + 1);
    state.tourTimer = setInterval(() => {
      if (state.timelineIndex >= state.timelineOrder.length - 1) {
        stopTour();
        return;
      }
      jumpToTimeline(state.timelineIndex + 1);
    }, 5200);
  }

  function renderLiveWire() {
    const container = $('#wire-list');
    if (!container) return;
    const items = state.feedData?.items || [];
    if (!items.length) {
      container.innerHTML = `<div class="empty-state">No automated wire dispatches cached yet. Feeds refresh every 30 minutes.</div>`;
      return;
    }

    container.innerHTML = items
      .map((item) => {
        const hasGeo = Array.isArray(item.coordinates) && item.coordinates.length === 2;
        const cat = item.category || 'posture';
        const catLabel = CATEGORY_LABELS[cat] || cat;
        return `
          <article class="wire-card">
            <div class="card-meta">
              <span class="card-kicker">
                <i class="kicker-dot kicker-dot--${escHtml(cat)}"></i>
                <span>${escHtml(catLabel)}</span>
              </span>
              <span class="card-time">${escHtml(formatUtcShort(item.timestamp_utc))}</span>
            </div>
            <a href="${escHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escHtml(item.title)}</a>
            <div class="wire-footer">
              <span>${escHtml(item.source || item.feed || 'Open source')}</span>
              ${
                hasGeo
                  ? `<button type="button" class="fly-mini" data-lon="${item.coordinates[0]}" data-lat="${item.coordinates[1]}" data-loc="${escHtml(item.location_name || '')}">Locate · ${escHtml(item.location_name || 'Map')}</button>`
                  : `<span>Ungeolocated</span>`
              }
            </div>
          </article>
        `;
      })
      .join('');

    container.querySelectorAll('.fly-mini').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lon = Number(btn.getAttribute('data-lon'));
        const lat = Number(btn.getAttribute('data-lat'));
        if (isMobileViewport()) setMobileSheet('peek');
        map.flyTo({ center: [lon, lat], zoom: 11.5, padding: getMapPadding(false), duration: 1100 });
      });
    });
  }

  function selectFeature(feature, { fly = true } = {}) {
    const p = normalizeProps(feature.properties || {});
    state.selectedId = p.id || null;
    renderIncidentList();

    const coords = feature.geometry?.type === 'Point' ? feature.geometry.coordinates : null;
    showInspector(p, coords);

    if (fly && coords) {
      const targetZoom = Math.max(
        map.getZoom(),
        p.category === 'strike' && p.is_curated ? 13.6 : p.category === 'airspace' ? 6.2 : 9.4
      );
      map.flyTo({
        center: frameCenterForMobile(coords, targetZoom, true),
        zoom: targetZoom,
        pitch: state.tilt3D ? 56 : 0,
        padding: getMapPadding(true),
        duration: 1100,
      });
    }
  }

  function showInspector(p, coords) {
    const inspector = $('#inspector');
    const badges = $('#inspector-badges');
    const body = $('#inspector-body');
    if (!inspector || !badges || !body) return;

    const cat = p.category || 'airspace';
    const catLabel = CATEGORY_LABELS[cat] || cat;
    const verLabel = VERIFICATION_LABELS[p.verification] || p.status || 'Report';
    badges.innerHTML = `
      <span class="pill-tag"><i class="kicker-dot kicker-dot--${escHtml(cat)}"></i>${escHtml(catLabel)}</span>
      <span class="pill-tag">${escHtml(verLabel)}</span>
    `;

    const coordStr = coords ? formatCoord(coords[0], coords[1]) : 'Polygon / Regional area';
    const rawCoords = coords ? `${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}` : '';

    const sourcesHtml = Array.isArray(p.sources) && p.sources.length
      ? `<div class="insp-section">
           <h3>Sources &amp; references</h3>
           <ul class="source-list">
             ${p.sources
               .map(
                 (s) =>
                   `<li><a href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer"><span>${escHtml(s.name)}</span><span>↗</span></a></li>`
               )
               .join('')}
           </ul>
         </div>`
      : '';

    body.innerHTML = `
      <h2 class="insp-title">${escHtml(p.title || p.name)}</h2>

      <div class="insp-grid">
        <div class="insp-kv">
          <span class="insp-k">Time (UTC)</span>
          <span class="insp-v">${escHtml(p.timestamp_utc ? formatUtcShort(p.timestamp_utc) : p.effective_window || 'Active')}</span>
        </div>
        <div class="insp-kv">
          <span class="insp-k">Coordinates</span>
          <span class="insp-v${coords ? ' insp-v--mono' : ''}">${escHtml(coordStr)}</span>
        </div>
        <div class="insp-kv insp-kv--full">
          <span class="insp-k">Location / Sector</span>
          <span class="insp-v">${escHtml(p.location_name || p.notam || 'Cuba theater')}</span>
        </div>
        ${
          p.local_time_note
            ? `<div class="insp-kv insp-kv--full"><span class="insp-k">Details</span><span class="insp-v">${escHtml(p.local_time_note)}</span></div>`
            : ''
        }
        ${
          p.altitude
            ? `<div class="insp-kv insp-kv--full"><span class="insp-k">Telemetry / Scope</span><span class="insp-v">${escHtml(p.altitude)}</span></div>`
            : ''
        }
      </div>

      ${
        coords
          ? `<div class="insp-actions">
               <button type="button" class="btn-soft" id="insp-zoom-btn">Zoom in</button>
               <button type="button" class="btn-soft" id="insp-copy-btn">Copy coords</button>
             </div>`
          : ''
      }

      <div class="insp-section">
        <h3>Summary</h3>
        <p>${escHtml(p.summary || '')}</p>
      </div>

      ${
        p.counter_claim
          ? `<div class="insp-section insp-callout">
               <h3>Official responses &amp; verification context</h3>
               <p>${escHtml(p.counter_claim)}</p>
             </div>`
          : ''
      }

      ${
        p.casualties
          ? `<div class="insp-section">
               <h3>Reported impact</h3>
               <p>${escHtml(p.casualties)}</p>
             </div>`
          : ''
      }

      ${sourcesHtml}
    `;

    inspector.classList.remove('hidden');
    document.body.classList.add('inspector-open');

    if (coords) {
      const zoomBtn = $('#insp-zoom-btn');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', () => {
          const z = 14.5;
          map.flyTo({
            center: frameCenterForMobile(coords, z, true),
            zoom: z,
            pitch: state.tilt3D ? 56 : 0,
            padding: getMapPadding(true),
            duration: 950,
          });
        });
      }
      const copyBtn = $('#insp-copy-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(rawCoords);
            copyBtn.textContent = 'Copied!';
            setTimeout(() => (copyBtn.textContent = 'Copy Lat/Lon'), 1400);
          } catch {
            copyBtn.textContent = rawCoords;
          }
        });
      }
    }
  }

  function clearPulseMarkers() {
    state.pulseMarkers.forEach((m) => m.remove());
    state.pulseMarkers = [];
  }

  function renderStrikePulseMarkers() {
    clearPulseMarkers();
    if (!state.layerVisibility.curated || !state.eventsData) return;

    const curatedStrikes = getFilteredEvents().filter(
      (f) => f.properties.is_curated && f.properties.category === 'strike'
    );

    for (const feat of curatedStrikes) {
      const el = document.createElement('div');
      el.className = 'strike-pulse';
      el.title = feat.properties.title;
      el.innerHTML = '<span class="strike-pulse-core"></span>';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        selectFeature(feat, { fly: true });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(feat.geometry.coordinates)
        .addTo(map);
      state.pulseMarkers.push(marker);
    }
  }

  function syncMapSourcesAndLayers(force = false) {
    if ((!force && !state.styleReady && !map.isStyleLoaded()) || !state.eventsData || !state.airspaceData) {
      return;
    }

    registerCustomMapIcons();

    const emptyFC = { type: 'FeatureCollection', features: [] };
    const filteredGeoJSON = {
      type: 'FeatureCollection',
      features: getFilteredEvents(),
    };

    // 0. GPS / GNSS Interference H3 Hexes (Off by default — beneath airspace & pins)
    const gpsjamFC = state.gpsjamData || emptyFC;
    if (!map.getSource('gpsjam')) {
      map.addSource('gpsjam', { type: 'geojson', data: gpsjamFC });
      map.addLayer({
        id: 'gpsjam-fill',
        type: 'fill',
        source: 'gpsjam',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': [
            'match',
            ['get', 'severity'],
            'high', '#dc2626',
            'medium', '#f59e0b',
            '#eab308',
          ],
          'fill-opacity': [
            'match',
            ['get', 'severity'],
            'high', 0.38,
            'medium', 0.26,
            0.16,
          ],
        },
      });
      map.addLayer({
        id: 'gpsjam-outline',
        type: 'line',
        source: 'gpsjam',
        layout: { visibility: 'none' },
        paint: {
          'line-color': [
            'match',
            ['get', 'severity'],
            'high', '#f87171',
            'medium', '#fbbf24',
            '#fde047',
          ],
          'line-width': 1,
          'line-opacity': 0.55,
        },
      });
    } else {
      map.getSource('gpsjam').setData(gpsjamFC);
    }

    // 1. Airspace & Tactical Vectors Source
    if (!map.getSource('airspace')) {
      map.addSource('airspace', { type: 'geojson', data: state.airspaceData });

      // Havana FIR (MUFH) Fill & Outline
      map.addLayer({
        id: 'fir-fill',
        type: 'fill',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'airspace_fir'],
        paint: {
          'fill-color': '#f59e0b',
          'fill-opacity': 0.06,
        },
      });
      map.addLayer({
        id: 'fir-outline',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'airspace_fir'],
        paint: {
          'line-color': '#f59e0b',
          'line-width': 1.8,
          'line-dasharray': [5, 4],
          'line-opacity': 0.82,
        },
      });

      // Casablanca Strike Zone Footprint
      map.addLayer({
        id: 'strike-zone-fill',
        type: 'fill',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'strike_zone'],
        paint: {
          'fill-color': '#e5484d',
          'fill-opacity': 0.26,
        },
      });
      map.addLayer({
        id: 'strike-zone-outline',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'strike_zone'],
        paint: {
          'line-color': '#ff6b70',
          'line-width': 2.2,
          'line-opacity': 0.95,
        },
      });
      map.addLayer({
        id: 'strike-zone-3d',
        type: 'fill-extrusion',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'strike_zone'],
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': '#e5484d',
          'fill-extrusion-height': 95,
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.22,
        },
      });

      // Staging Reference Corridor & Naval Track
      map.addLayer({
        id: 'posture-arcs',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'posture_arc'],
        paint: {
          'line-color': '#60a5fa',
          'line-width': 1.8,
          'line-dasharray': [3, 4],
          'line-opacity': 0.72,
        },
      });
      map.addLayer({
        id: 'naval-tracks',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'naval_track'],
        paint: {
          'line-color': '#22b8cf',
          'line-width': 2,
          'line-dasharray': [2, 2],
          'line-opacity': 0.84,
        },
      });
    } else {
      map.getSource('airspace').setData(state.airspaceData);
    }

    // 1b. Live FAA Temporary Flight Restrictions (TFR Polygons)
    const tfrsFC = state.tfrsData || emptyFC;
    if (!map.getSource('tfrs')) {
      map.addSource('tfrs', { type: 'geojson', data: tfrsFC });
      map.addLayer({
        id: 'tfr-fill',
        type: 'fill',
        source: 'tfrs',
        paint: {
          'fill-color': '#ea580c',
          'fill-opacity': 0.14,
        },
      });
      map.addLayer({
        id: 'tfr-outline',
        type: 'line',
        source: 'tfrs',
        paint: {
          'line-color': '#fb923c',
          'line-width': 1.7,
          'line-dasharray': [3, 2],
          'line-opacity': 0.9,
        },
      });
    } else {
      map.getSource('tfrs').setData(tfrsFC);
    }

    // 1c. Strategic Military, Naval & Energy Infrastructure (Off by default)
    const infraFC = state.infraData || emptyFC;
    if (!map.getSource('infrastructure')) {
      map.addSource('infrastructure', { type: 'geojson', data: infraFC });
      map.addLayer({
        id: 'infra-points',
        type: 'circle',
        source: 'infrastructure',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4.5, 4, 9, 6.5],
          'circle-color': [
            'match',
            ['get', 'facility_type'],
            'airbase', '#94a3b8',
            'naval', '#14b8a6',
            'energy', '#f59e0b',
            'us_base', '#60a5fa',
            '#cbd5e1',
          ],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#0b0f14',
          'circle-opacity': 0.92,
        },
      });
      map.addLayer({
        id: 'infra-labels',
        type: 'symbol',
        source: 'infrastructure',
        minzoom: 7.4,
        layout: {
          visibility: 'none',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
          'text-max-width': 12,
        },
        paint: {
          'text-color': '#e2e8f0',
          'text-halo-color': 'rgba(10, 14, 20, 0.9)',
          'text-halo-width': 1.4,
        },
      });
    } else {
      map.getSource('infrastructure').setData(infraFC);
    }

    // 1d. USGS Seismic / Blast Feed (14d)
    const seismicFC = state.seismicData || emptyFC;
    if (!map.getSource('seismic')) {
      map.addSource('seismic', { type: 'geojson', data: seismicFC });
      map.addLayer({
        id: 'seismic-ring',
        type: 'circle',
        source: 'seismic',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'mag'], 2.5], 2, 10, 5, 18, 7, 26],
          'circle-color': 'rgba(20, 184, 166, 0.14)',
          'circle-stroke-width': 1.6,
          'circle-stroke-color': '#2dd4bf',
          'circle-stroke-opacity': 0.85,
        },
      });
      map.addLayer({
        id: 'seismic-core',
        type: 'circle',
        source: 'seismic',
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#2dd4bf',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#0b0f14',
        },
      });
    } else {
      map.getSource('seismic').setData(seismicFC);
    }

    // 2. OSINT Events Source
    if (!map.getSource('events')) {
      map.addSource('events', { type: 'geojson', data: filteredGeoJSON });

      map.addLayer({
        id: 'events-auto-ring',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'is_curated'], false],
        paint: {
          'circle-radius': 7,
          'circle-color': 'rgba(251, 146, 60, 0.22)',
          'circle-stroke-width': 1.7,
          'circle-stroke-color': '#fb923c',
        },
      });

      map.addLayer({
        id: 'events-curated-glow',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'is_curated'], true],
        paint: {
          'circle-radius': 12.5,
          'circle-color': [
            'match',
            ['get', 'category'],
            'strike', CATEGORY_COLORS.strike,
            'airspace', CATEGORY_COLORS.airspace,
            'naval', CATEGORY_COLORS.naval,
            'posture', CATEGORY_COLORS.posture,
            'diplomatic', CATEGORY_COLORS.diplomatic,
            '#94a3b8',
          ],
          'circle-opacity': 0.24,
        },
      });

      map.addLayer({
        id: 'events-curated-core',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'is_curated'], true],
        paint: {
          'circle-radius': 6.5,
          'circle-color': [
            'match',
            ['get', 'category'],
            'strike', CATEGORY_COLORS.strike,
            'airspace', CATEGORY_COLORS.airspace,
            'naval', CATEGORY_COLORS.naval,
            'posture', CATEGORY_COLORS.posture,
            'diplomatic', CATEGORY_COLORS.diplomatic,
            '#94a3b8',
          ],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
    } else {
      map.getSource('events').setData(filteredGeoJSON);
    }

    // 3. Live Military Aviation (ADS-B via adsb.fi)
    const aircraftFC = state.aircraftData || emptyFC;
    if (!map.getSource('aircraft')) {
      map.addSource('aircraft', { type: 'geojson', data: aircraftFC });
      map.addLayer({
        id: 'aircraft-icons',
        type: 'symbol',
        source: 'aircraft',
        layout: {
          'icon-image': 'mil-jet',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 4.5, 0.62, 8.5, 0.88],
          'icon-rotate': ['coalesce', ['get', 'track'], 0],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
      map.addLayer({
        id: 'aircraft-labels',
        type: 'symbol',
        source: 'aircraft',
        minzoom: 7.2,
        layout: {
          'text-field': ['concat', ['get', 'callsign'], ' · ', ['get', 'aircraft_type']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10.5,
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: {
          'text-color': '#bae6fd',
          'text-halo-color': 'rgba(7, 14, 24, 0.92)',
          'text-halo-width': 1.4,
        },
      });
    } else {
      map.getSource('aircraft').setData(aircraftFC);
    }

    bindLayerInteractions();

    // 4. Optional Local Custom GeoJSON Overlay
    if (state.customGeoJSON) {
      addOrUpdateCustomOverlay(state.customGeoJSON);
    }

    applyLayerVisibility();
    renderStrikePulseMarkers();
  }

  function inspectAircraft(feat) {
    const p = feat.properties || {};
    const coords = feat.geometry?.coordinates || null;
    const speedStr = p.groundspeed_kt != null ? `${p.groundspeed_kt} kt` : 'Unknown';
    const trackStr = p.track != null ? `${Math.round(Number(p.track))}°` : '—';
    showInspector(
      {
        title: `${p.callsign || 'Military Aircraft'} (${p.aircraft_type || 'MIL'})`,
        category: 'aircraft',
        verification: 'osint_tracked',
        timestamp_utc: p.timestamp_utc,
        location_name: `${p.description || 'Military / State Aircraft'}${p.registration ? ` · Reg ${p.registration}` : ''}`,
        altitude: `${p.altitude_display || 'Unknown'} · GS ${speedStr} · HDG ${trackStr}`,
        local_time_note: `ICAO Hex: ${(p.hex || '').toUpperCase()}${p.squawk ? ` · Squawk ${p.squawk}` : ''}`,
        summary:
          'Live open-source military/state Mode-S & ADS-B transponder broadcast ingested from adsb.fi. Transponder presence alone does not confirm mission or operational involvement.',
        sources: p.tracking_url ? [{ name: 'Track Live on globe.adsb.fi', url: p.tracking_url }] : [],
      },
      coords
    );
  }

  function inspectTfr(feat) {
    const p = feat.properties || {};
    showInspector(
      {
        title: p.title || `FAA TFR ${p.notam_id || ''}`,
        category: 'tfr',
        verification: 'advisory',
        location_name: `${p.facility || 'FAA'}${p.state ? ` · ${p.state}` : ''} (${p.tfr_type || 'SECURITY'})`,
        effective_window: p.creation_date ? `Issued ${p.creation_date}` : 'Active FAA TFR',
        summary: p.description || 'Active FAA Temporary Flight Restriction polygon ingested from FAA GeoServer WFS.',
        sources: p.faa_url ? [{ name: `FAA TFR Detail (${p.notam_id || 'NOTAM'})`, url: p.faa_url }] : [],
      },
      null
    );
  }

  function inspectGpsJam(feat) {
    const p = feat.properties || {};
    const coords =
      p.center_lon != null && p.center_lat != null ? [Number(p.center_lon), Number(p.center_lat)] : null;
    showInspector(
      {
        title: `GPS / GNSS Interference Cell (${p.pct_bad ?? 0}% degraded)`,
        category: 'gpsjam',
        verification: 'osint_tracked',
        effective_window: p.date ? `Daily UTC Grid · ${p.date}` : 'Daily UTC Grid',
        location_name: `H3 Res-4 Hex ${p.hex || ''}`,
        local_time_note: `${p.bad_aircraft ?? 0} degraded of ${p.total_aircraft ?? 0} aircraft (${p.good_aircraft ?? 0} nominal)`,
        summary:
          'Derived from commercial aircraft ADS-B Navigation Integrity Category (NIC) reports via GPSJam.org. Elevated percentages can indicate electronic warfare / GPS jamming or local RF interference.',
        sources: p.source_url ? [{ name: 'View Cell on GPSJam.org', url: p.source_url }] : [],
      },
      coords
    );
  }

  function inspectInfrastructure(feat) {
    const p = feat.properties || {};
    const coords = feat.geometry?.coordinates || null;
    const typeLabel = {
      airbase: 'Military Airbase',
      naval: 'Naval Base / Strategic Port',
      energy: 'Critical Energy Infrastructure',
      us_base: 'U.S. Regional Staging Base',
    }[p.facility_type] || 'Strategic Facility';
    showInspector(
      {
        title: p.name || 'Strategic Facility',
        category: 'infrastructure',
        verification: 'geolocated',
        effective_window: typeLabel,
        location_name: p.location_name || 'Cuba Theater',
        local_time_note: p.operator || '',
        summary: p.summary || '',
        sources: [],
      },
      coords
    );
  }

  function inspectSeismic(feat) {
    const p = feat.properties || {};
    const coords = feat.geometry?.coordinates || null;
    showInspector(
      {
        title: p.title || `M${p.mag ?? '?'} Seismic Event`,
        category: 'seismic',
        verification: 'automated_osint',
        timestamp_utc: p.timestamp_utc,
        location_name: p.place || 'Cuba Region',
        altitude: p.depth_km != null ? `Depth: ${p.depth_km} km · Type: ${p.event_type || 'earthquake'}` : `Type: ${p.event_type || 'earthquake'}`,
        summary:
          'Automated seismic event ingested from the USGS Earthquake Hazards feed (14-day Cuba theater window). Natural tectonic earthquakes typically occur at 10+ km depth, whereas large surface explosions register near 0 km depth.',
        sources: p.source_url ? [{ name: 'USGS Event Page', url: p.source_url }] : [],
      },
      coords
    );
  }

  function bindLayerInteractions() {
    if (state.interactionsBound) return;
    state.interactionsBound = true;

    const allPointLayers = [
      'events-curated-core',
      'aircraft-icons',
      'seismic-core',
      'infra-points',
      'events-auto-ring',
    ];

    allPointLayers.forEach((layerId) => {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
    });

    ['events-curated-core', 'events-auto-ring'].forEach((layerId) => {
      map.on('click', layerId, (e) => {
        if (!e.features || !e.features.length) return;
        const clicked = e.features[0];
        const id = clicked.properties?.id;
        const fullFeat =
          (state.eventsData?.features || []).find((f) => f.properties.id === id) || clicked;
        selectFeature(fullFeat, { fly: true });
      });
    });

    map.on('click', 'aircraft-icons', (e) => {
      if (!e.features || !e.features.length) return;
      const topHits = map.queryRenderedFeatures(e.point, {
        layers: ['events-curated-core'].filter((id) => map.getLayer(id)),
      });
      if (topHits.length) return;
      inspectAircraft(e.features[0]);
    });

    map.on('click', 'infra-points', (e) => {
      if (!e.features || !e.features.length) return;
      const topHits = map.queryRenderedFeatures(e.point, {
        layers: ['events-curated-core', 'aircraft-icons', 'events-auto-ring'].filter((id) => map.getLayer(id)),
      });
      if (topHits.length) return;
      inspectInfrastructure(e.features[0]);
    });

    map.on('click', 'seismic-core', (e) => {
      if (!e.features || !e.features.length) return;
      const topHits = map.queryRenderedFeatures(e.point, {
        layers: ['events-curated-core', 'aircraft-icons'].filter((id) => map.getLayer(id)),
      });
      if (topHits.length) return;
      inspectSeismic(e.features[0]);
    });

    const clickablePolyLayers = ['strike-zone-fill', 'tfr-fill', 'gpsjam-fill', 'fir-fill'];
    clickablePolyLayers.forEach((layerId) => {
      map.on('click', layerId, (e) => {
        const pointHits = map.queryRenderedFeatures(e.point, {
          layers: allPointLayers.filter((id) => map.getLayer(id)),
        });
        if (pointHits.length) return;
        // Let higher-priority polygons (strike zone > TFR > GPSJam > FIR) win
        const priorityIdx = clickablePolyLayers.indexOf(layerId);
        const higherPolys = clickablePolyLayers.slice(0, priorityIdx).filter((id) => map.getLayer(id));
        if (higherPolys.length && map.queryRenderedFeatures(e.point, { layers: higherPolys }).length) {
          return;
        }
        if (!e.features || !e.features.length) return;
        const feat = e.features[0];
        if (layerId === 'tfr-fill') {
          inspectTfr(feat);
        } else if (layerId === 'gpsjam-fill') {
          inspectGpsJam(feat);
        } else {
          showInspector(normalizeProps(feat.properties), null);
        }
      });
    });
  }

  function syncQuickLayerButtons() {
    const syncPair = (btnSel, key) => {
      const btn = $(btnSel);
      if (btn) {
        btn.classList.toggle('active', state.layerVisibility[key]);
        btn.setAttribute('aria-pressed', String(state.layerVisibility[key]));
      }
      const cb = document.querySelector(`[data-layer="${key}"]`);
      if (cb) cb.checked = state.layerVisibility[key];
    };
    syncPair('#btn-quick-fir', 'fir');
    syncPair('#btn-quick-aircraft', 'aircraft');
  }

  function applyLayerVisibility() {
    const setVis = (ids, visible) => {
      ids.forEach((id) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
        }
      });
    };

    const show3D = state.tilt3D && state.layerVisibility.buildings3d;
    setVis(['events-curated-glow', 'events-curated-core'], state.layerVisibility.curated);
    setVis(['events-auto-ring'], state.layerVisibility.automated && state.filters.showAuto);
    setVis(['aircraft-icons', 'aircraft-labels'], state.layerVisibility.aircraft);
    setVis(['tfr-fill', 'tfr-outline'], state.layerVisibility.tfrs);
    setVis(['seismic-ring', 'seismic-core'], state.layerVisibility.seismic);
    setVis(['infra-points', 'infra-labels'], state.layerVisibility.infrastructure);
    setVis(['gpsjam-fill', 'gpsjam-outline'], state.layerVisibility.gpsjam);
    setVis(['fir-fill', 'fir-outline'], state.layerVisibility.fir);
    setVis(['strike-zone-fill', 'strike-zone-outline'], state.layerVisibility.strike_zone);
    setVis(['strike-zone-3d'], state.layerVisibility.strike_zone && state.tilt3D);
    setVis(['posture-arcs', 'naval-tracks'], state.layerVisibility.vectors);
    setVis(['terrain-hillshade', '3d-buildings'], show3D);
    syncQuickLayerButtons();

    try {
      map.setTerrain(show3D ? { source: 'terrain-dem', exaggeration: 1.8 } : null);
    } catch (err) {
      console.warn('Terrain toggle warning:', err);
    }
  }

  function update3DBuildingPalette(mode) {
    if (!map.getLayer('3d-buildings')) return;
    const ramp =
      mode === 'light'
        ? [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 8],
            0, '#cbd5e1',
            25, '#94a3b8',
            70, '#64748b',
          ]
        : [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 8],
            0, '#243040',
            25, '#33465d',
            70, '#4d6584',
          ];
    map.setPaintProperty('3d-buildings', 'fill-extrusion-color', ramp);
  }

  function set3DView(enabled) {
    state.tilt3D = enabled;
    $('#btn-tilt')?.setAttribute('aria-pressed', String(enabled));
    applyLayerVisibility();
    configureTouchInteractions();
    try {
      if (typeof map.setSky === 'function') {
        map.setSky(
          enabled
            ? {
                'sky-color': state.basemap === 'light' ? '#a6c8eb' : '#0b1422',
                'horizon-color': state.basemap === 'light' ? '#dbe7f3' : '#1b293d',
                'sky-horizon-blend': 0.55,
              }
            : undefined
        );
      }
    } catch {
      // Ignore if sky spec unsupported
    }
    map.easeTo({
      pitch: enabled ? 58 : 0,
      bearing: enabled ? -20 : 0,
      duration: 850,
    });
  }

  function addOrUpdateCustomOverlay(geojson) {
    if (!state.styleReady && !map.isStyleLoaded()) return;
    if (!map.getSource('custom-overlay')) {
      map.addSource('custom-overlay', { type: 'geojson', data: geojson });
      map.addLayer({
        id: 'custom-overlay-fill',
        type: 'fill',
        source: 'custom-overlay',
        filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-color': '#34d399', 'fill-opacity': 0.18 },
      });
      map.addLayer({
        id: 'custom-overlay-line',
        type: 'line',
        source: 'custom-overlay',
        paint: { 'line-color': '#34d399', 'line-width': 2 },
      });
      map.addLayer({
        id: 'custom-overlay-point',
        type: 'circle',
        source: 'custom-overlay',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 6,
          'circle-color': '#34d399',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#0b0f14',
        },
      });
    } else {
      map.getSource('custom-overlay').setData(geojson);
    }
  }

  function removeCustomOverlay() {
    state.customGeoJSON = null;
    ['custom-overlay-point', 'custom-overlay-line', 'custom-overlay-fill'].forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource('custom-overlay')) map.removeSource('custom-overlay');
  }

  // UI Event Bindings
  function bindUI() {
    // Toggle sidebar (desktop)
    $('#btn-toggle-sidebar').addEventListener('click', () => {
      const sb = $('#sidebar');
      const collapsed = sb.classList.toggle('collapsed');
      document.body.classList.toggle('sidebar-collapsed', collapsed);
      $('#btn-toggle-sidebar').setAttribute('aria-expanded', String(!collapsed));
    });

    // One-Tap Floating Quick Layer Pills (MUFH + Mil Air)
    $('#btn-quick-fir')?.addEventListener('click', () => {
      state.layerVisibility.fir = !state.layerVisibility.fir;
      applyLayerVisibility();
    });

    $('#btn-quick-aircraft')?.addEventListener('click', () => {
      state.layerVisibility.aircraft = !state.layerVisibility.aircraft;
      applyLayerVisibility();
    });

    // Camera Presets (synced across desktop & mobile strips)
    $$('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-preset');
        const p = PRESETS[key];
        if (!p) return;
        $$('.preset-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-preset') === key));
        if (isMobileViewport()) {
          setMobileSheet('peek');
          $('#inspector')?.classList.add('hidden');
          document.body.classList.remove('inspector-open');
        }
        const mobileZoomDelta = !isMobileViewport()
          ? 0
          : key === 'theater'
            ? -0.8
            : key === 'airspace'
              ? -0.9
              : key === 'havana'
                ? -0.5
                : 0;
        map.flyTo({
          center: p.center,
          zoom: p.zoom + mobileZoomDelta,
          pitch: state.tilt3D ? Math.max(p.pitch, 54) : 0,
          bearing: state.tilt3D ? p.bearing : 0,
          padding: getMapPadding(false),
          duration: 1100,
        });
      });
    });

    // Mobile 3-State Bottom Sheet Tap & Vertical Swipe
    const handleBar = $('#sheet-handle-bar');
    if (handleBar) {
      let touchStartY = null;
      let swiped = false;

      const cycleSheet = () => {
        const next =
          state.mobileSheet === 'peek'
            ? 'half'
            : state.mobileSheet === 'half'
              ? 'full'
              : 'peek';
        setMobileSheet(next);
      };

      handleBar.addEventListener('click', () => {
        if (swiped) {
          swiped = false;
          return;
        }
        cycleSheet();
      });

      handleBar.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cycleSheet();
        }
      });

      handleBar.addEventListener(
        'touchstart',
        (e) => {
          touchStartY = e.touches[0].clientY;
          swiped = false;
        },
        { passive: true }
      );

      handleBar.addEventListener(
        'touchend',
        (e) => {
          if (touchStartY === null) return;
          const dy = e.changedTouches[0].clientY - touchStartY;
          touchStartY = null;
          if (Math.abs(dy) < 28) return;
          swiped = true;
          if (dy < 0) {
            // Swipe up -> expand
            setMobileSheet(state.mobileSheet === 'peek' ? 'half' : 'full');
          } else {
            // Swipe down -> collapse
            setMobileSheet(state.mobileSheet === 'full' ? 'half' : 'peek');
          }
        },
        { passive: true }
      );
    }

    // Swipe down on mobile detail sheet header to close
    const inspEl = $('#inspector');
    const inspHeader = inspEl?.querySelector('.inspector-header');
    const inspGrab = inspEl?.querySelector('.inspector-grab');
    [inspHeader, inspGrab].forEach((el) => {
      if (!el) return;
      let startY = null;
      el.addEventListener('touchstart', (e) => { startY = e.touches[0].clientY; }, { passive: true });
      el.addEventListener('touchend', (e) => {
        if (startY === null) return;
        const dy = e.changedTouches[0].clientY - startY;
        startY = null;
        if (dy > 40 && isMobileViewport()) {
          closeInspector();
        }
      }, { passive: true });
    });

    // Basemap Switcher — toggle raster visibility in unified style + adapt UI theme
    $$('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-basemap');
        if (mode === state.basemap || !BASEMAP_LAYERS[mode]) return;
        state.basemap = mode;
        $$('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        Object.entries(BASEMAP_LAYERS).forEach(([key, layerIds]) => {
          const vis = key === mode ? 'visible' : 'none';
          layerIds.forEach((id) => {
            if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
          });
        });
        if (map.getLayer('bg')) {
          map.setPaintProperty('bg', 'background-color', BASEMAP_BG[mode]);
        }
        const uiTheme = mode === 'light' ? 'light' : 'dark';
        document.body.setAttribute('data-theme', uiTheme);
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', uiTheme === 'light' ? '#ffffff' : '#141619');
        update3DBuildingPalette(mode);
      });
    });

    // 3D Terrain & Buildings View Toggle
    $('#btn-tilt').addEventListener('click', () => {
      set3DView(!state.tilt3D);
    });

    // Manual Refresh Sync
    $('#btn-refresh').addEventListener('click', () => loadAllData(true));

    // Sidebar Tabs
    $$('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        $$('.tab-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        $$('.tab-pane').forEach((pane) => {
          pane.classList.toggle('active', pane.id === `pane-${tab}`);
        });
      });
    });

    // Search & Category Filters
    $('#search-input').addEventListener('input', (e) => {
      state.filters.search = e.target.value;
      renderIncidentList();
      syncMapSourcesAndLayers(true);
    });

    $$('#category-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.filters.category = chip.getAttribute('data-cat');
        $$('#category-chips .chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderIncidentList();
        syncMapSourcesAndLayers(true);
      });
    });

    $('#toggle-show-auto').addEventListener('change', (e) => {
      state.filters.showAuto = e.target.checked;
      renderIncidentList();
      syncMapSourcesAndLayers(true);
    });

    // Timeline controls
    $('#tl-prev').addEventListener('click', () => {
      stopTour();
      jumpToTimeline(state.timelineIndex <= 0 ? state.timelineOrder.length - 1 : state.timelineIndex - 1);
    });
    $('#tl-next').addEventListener('click', () => {
      stopTour();
      jumpToTimeline(state.timelineIndex + 1);
    });
    $('#tl-play').addEventListener('click', toggleTour);

    // Layer Toggles
    $$('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const key = cb.getAttribute('data-layer');
        state.layerVisibility[key] = e.target.checked;
        applyLayerVisibility();
        renderStrikePulseMarkers();
      });
    });

    // Local GeoJSON Import
    $('#geojson-upload').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const statusEl = $('#upload-status');
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || (parsed.type !== 'FeatureCollection' && parsed.type !== 'Feature')) {
          throw new Error('File must be a valid GeoJSON Feature or FeatureCollection.');
        }
        const fc =
          parsed.type === 'Feature'
            ? { type: 'FeatureCollection', features: [parsed] }
            : parsed;
        state.customGeoJSON = fc;
        addOrUpdateCustomOverlay(fc);
        $('#btn-clear-custom').disabled = false;
        statusEl.textContent = `Loaded ${fc.features.length} feature(s) from ${file.name}`;
      } catch (err) {
        statusEl.textContent = `Error: ${err.message}`;
      }
      e.target.value = '';
    });

    $('#btn-clear-custom').addEventListener('click', () => {
      removeCustomOverlay();
      $('#btn-clear-custom').disabled = true;
      $('#upload-status').textContent = 'Overlay removed.';
    });

    // Close Inspector
    function closeInspector() {
      $('#inspector').classList.add('hidden');
      document.body.classList.remove('inspector-open');
      state.selectedId = null;
      renderIncidentList();
    }

    $('#btn-close-inspector').addEventListener('click', closeInspector);
  }

  // Boot
  bindUI();
  setMobileSheet('peek');
  map.on('load', () => {
    state.styleReady = true;
    configureTouchInteractions();
    const mobile = isMobileViewport();
    if (mobile) {
      document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    }
    map.jumpTo({
      center: mobile ? [-79.4, 21.9] : PRESETS.theater.center,
      zoom: mobile ? 4.7 : PRESETS.theater.zoom,
      padding: getMapPadding(false),
    });
    loadAllData(false);
  });

  // Automatically re-fetch updated JSON every 15 minutes while tab is open
  setInterval(() => {
    loadAllData(false);
  }, 15 * 60 * 1000);
})();
