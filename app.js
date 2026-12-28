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
    thermalData: null,
    feedData: null,
    metaData: null,
    customGeoJSON: null,
    selectedId: null,
    filters: {
      category: 'all',
      search: '',
      showAuto: true,
      firmsFilter: 'all',
      firmsSort: 'newest',
    },
    layerVisibility: {
      curated: true,
      automated: true,
      fir: true,
      strike_zone: true,
      vectors: true,
      thermal: true,
      buildings3d: true,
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
        mode === 'peek' ? 'Browse ▲' : mode === 'half' ? 'Expand ▲' : 'Map ▼';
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
      top: 76,
      bottom: 54,
      left: sbOpen ? 378 : 20,
      right: inspOpen ? 416 : 64,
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
    try {
      const [eventsRes, airspaceRes, thermalRes, feedRes, metaRes] = await Promise.all([
        fetch(`./data/events.geojson${bust}`),
        fetch(`./data/airspace.geojson${bust}`),
        fetch(`./data/thermal.geojson${bust}`).catch(() => null),
        fetch(`./data/feed.json${bust}`),
        fetch(`./data/meta.json${bust}`),
      ]);

      state.eventsData = await eventsRes.json();
      state.airspaceData = await airspaceRes.json();
      state.thermalData = thermalRes && thermalRes.ok
        ? await thermalRes.json()
        : { type: 'FeatureCollection', features: [] };
      state.feedData = await feedRes.json();
      state.metaData = await metaRes.json();

      // Chronological order for curated timeline tour
      state.timelineOrder = (state.eventsData.features || [])
        .filter((f) => f.properties && f.properties.is_curated)
        .slice()
        .sort((a, b) => (a.properties.timestamp_utc || '').localeCompare(b.properties.timestamp_utc || ''));

      updateTelemetry();
      renderIncidentList();
      renderFirmsList();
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
    $('#stat-curated').textContent = m.counts?.curated_features ?? 0;
    $('#stat-auto').textContent = m.counts?.automated_features ?? 0;
    $('#stat-wire').textContent = m.counts?.live_wire_items ?? 0;
    $('#stat-updated').textContent = formatUtcShort(m.last_refresh_utc);

    const mobileSummary = $('#mobile-sheet-summary');
    if (mobileSummary) {
      const cur = m.counts?.curated_features ?? 0;
      const auto = m.counts?.automated_features ?? 0;
      const wire = m.counts?.live_wire_items ?? 0;
      mobileSummary.innerHTML = `<strong>${cur}</strong> Verified · <strong>${auto}</strong> Auto · <strong>${wire}</strong> Wire`;
    }

    const firms = m.sources?.nasa_firms;
    const firmsBadge = $('#firms-badge');
    const quickFirmsCount = $('#quick-firms-count');
    if (quickFirmsCount && firms) {
      quickFirmsCount.textContent = firms.status === 'ok' ? String(firms.count ?? 0) : '0';
    }
    if (firmsBadge && firms) {
      firmsBadge.textContent =
        firms.status === 'ok'
          ? `(${firms.count} hotspots)`
          : firms.status === 'unconfigured'
            ? '(requires MAP_KEY)'
            : '(unavailable)';
    }

    // Health badges on Live Wire tab
    const healthWrap = $('#health-badges');
    if (healthWrap && m.sources) {
      const labels = {
        google_news_rss: 'News/OSINT RSS',
        gdelt_doc: 'GDELT Doc',
        gdelt_geo: 'GDELT Geo',
        nasa_firms: 'NASA FIRMS',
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
      container.innerHTML = `<div class="empty-state">No OSINT incidents match the current filter.</div>`;
      return;
    }

    container.innerHTML = items
      .map((f) => {
        const p = f.properties;
        const selectedCls = p.id === state.selectedId ? ' selected' : '';
        const verLabel = VERIFICATION_LABELS[p.verification] || p.verification;
        return `
          <button type="button" class="event-card${selectedCls}" data-event-id="${escHtml(p.id)}">
            <div class="card-meta">
              <div class="card-badges">
                <span class="badge badge--${escHtml(p.category)}">${escHtml(p.category)}</span>
                <span class="badge badge--${escHtml(p.verification)}">${escHtml(verLabel)}</span>
              </div>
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
        if (feat) selectFeature(feat, { fly: true });
      });
    });
  }

  function getFilteredThermalFeatures() {
    const all = state.thermalData?.features || [];
    const mode = state.filters.firmsFilter;
    const filtered = all.filter((f) => {
      const p = f.properties || {};
      if (mode === 'recent24' && !p.is_recent_24h) return false;
      if (mode === 'night' && p.daynight !== 'Night') return false;
      if (mode === 'highfrp' && Number(p.frp || 0) < 5) return false;
      return true;
    });

    const sortBy = state.filters.firmsSort;
    return filtered.slice().sort((a, b) => {
      const pa = a.properties || {};
      const pb = b.properties || {};
      if (sortBy === 'nearest') {
        return Number(pa.distance_havana_km ?? 9999) - Number(pb.distance_havana_km ?? 9999);
      }
      if (sortBy === 'frp') {
        return Number(pb.frp ?? 0) - Number(pa.frp ?? 0);
      }
      return (pb.timestamp_utc || '').localeCompare(pa.timestamp_utc || '');
    });
  }

  function thermalCentroidsGeoJSON(pixelFeatures) {
    return {
      type: 'FeatureCollection',
      features: pixelFeatures
        .filter((f) => f.properties?.centroid_lon != null && f.properties?.centroid_lat != null)
        .map((f) => ({
          type: 'Feature',
          id: f.id,
          properties: f.properties,
          geometry: {
            type: 'Point',
            coordinates: [Number(f.properties.centroid_lon), Number(f.properties.centroid_lat)],
          },
        })),
    };
  }

  function inspectThermalPixel(feat, { fly = true } = {}) {
    const tp = feat.properties || {};
    const coords =
      tp.centroid_lon != null && tp.centroid_lat != null
        ? [Number(tp.centroid_lon), Number(tp.centroid_lat)]
        : feat.geometry?.type === 'Point'
          ? feat.geometry.coordinates
          : null;

    if (!state.layerVisibility.thermal) {
      state.layerVisibility.thermal = true;
      applyLayerVisibility();
    }

    const sizeStr = tp.scan_m && tp.track_m ? `${tp.scan_m} m × ${tp.track_m} m` : '375 m nominal';
    const distStr = tp.distance_havana_km != null ? `${tp.distance_havana_km} km from Havana Harbor` : 'Cuba';

    showInspector(
      {
        title: `FIRMS Pixel Footprint (${tp.sensor || tp.satellite || 'VIIRS'})`,
        category: 'thermal',
        status: `${tp.is_recent_24h ? '<24h' : '24–48h'} · ${tp.daynight || 'Pass'}`,
        timestamp_utc: tp.timestamp_utc,
        location_name: `${distStr} · Confidence: ${tp.confidence || 'nominal'}`,
        altitude: `Pixel: ${sizeStr} · FRP: ${tp.frp ?? '—'} MW · ${tp.brightness_k || '—'} K`,
        summary: `Actual ground-projected satellite pixel footprint (${sizeStr}, rotated to orbital track) detected by ${tp.sensor || 'NASA FIRMS'} during a ${tp.daynight || ''} overpass with Fire Radiative Power of ${tp.frp ?? '—'} MW.`,
        counter_claim: 'NASA FIRMS detects thermal anomalies including agricultural burning, industrial sites, and wildfires as well as fires from strikes. Switch to Satellite basemap to inspect the exact ground terrain inside this pixel rectangle.',
        sources: [
          {
            name: 'NASA FIRMS Active Fire Data (Central America & Caribbean)',
            url: 'https://firms.modaps.eosdis.nasa.gov/active_fire/',
          },
          {
            name: 'Raw Cuba thermal.geojson Pixel Polygons',
            url: './data/thermal.geojson',
          },
        ],
      },
      coords
    );

    if (fly && coords) {
      const targetZoom = 14.3;
      map.flyTo({
        center: frameCenterForMobile(coords, targetZoom, true),
        zoom: targetZoom,
        pitch: state.tilt3D ? 56 : 0,
        padding: getMapPadding(true),
        duration: 1050,
      });
    }
  }

  function renderFirmsList() {
    const container = $('#firms-list');
    if (!container) return;
    const items = getFilteredThermalFeatures();
    if (!items.length) {
      container.innerHTML = `<div class="empty-state">No NASA FIRMS satellite pixels match this filter.</div>`;
      return;
    }

    container.innerHTML = items
      .map((f) => {
        const p = f.properties || {};
        const recencyBadge = p.is_recent_24h ? 'badge--strike' : 'badge--thermal';
        const recencyText = p.is_recent_24h ? '<24h' : '24–48h';
        const pixelDim = p.scan_m && p.track_m ? `${p.scan_m}×${p.track_m}m` : '375m';
        return `
          <button type="button" class="event-card" data-firms-id="${escHtml(p.id)}">
            <div class="card-meta">
              <div class="card-badges">
                <span class="badge ${recencyBadge}">${recencyText}</span>
                <span class="badge badge--thermal">${escHtml(p.sensor || 'VIIRS')}</span>
                <span class="badge badge--official_claim">${escHtml(p.daynight || 'Pass')}</span>
              </div>
              <span class="card-time">${escHtml(formatUtcShort(p.timestamp_utc))}</span>
            </div>
            <h3 class="card-title">Pixel ${escHtml(pixelDim)} · FRP ${escHtml(p.frp ?? '—')} MW</h3>
            <div class="card-loc">${escHtml(p.distance_havana_km != null ? `${p.distance_havana_km} km from Havana` : 'Cuba')} · ${escHtml(p.brightness_k || '—')} K · Tap to inspect pixel</div>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.event-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-firms-id');
        const feat = (state.thermalData?.features || []).find((x) => x.properties?.id === id);
        if (feat) inspectThermalPixel(feat, { fly: true });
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
        return `
          <button type="button" class="event-card${selectedCls}" data-tl-index="${idx}">
            <div class="card-meta">
              <div class="card-badges">
                <span class="badge badge--${escHtml(p.category)}">#${idx + 1} · ${escHtml(p.category)}</span>
              </div>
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
    if (playBtn) playBtn.textContent = '▶ Play Tour';
  }

  function toggleTour() {
    if (state.tourTimer) {
      stopTour();
      return;
    }
    const playBtn = $('#tl-play');
    if (playBtn) playBtn.textContent = '⏸ Pause Tour';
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
      container.innerHTML = `<div class="empty-state">No automated wire dispatches cached yet. The GitHub Actions workflow refreshes every 30 minutes.</div>`;
      return;
    }

    container.innerHTML = items
      .map((item) => {
        const hasGeo = Array.isArray(item.coordinates) && item.coordinates.length === 2;
        return `
          <article class="wire-card">
            <div class="card-meta">
              <span class="badge badge--${escHtml(item.category || 'posture')}">${escHtml(item.category || 'osint')}</span>
              <span class="card-time">${escHtml(formatUtcShort(item.timestamp_utc))}</span>
            </div>
            <a href="${escHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escHtml(item.title)}</a>
            <div class="wire-footer">
              <span>${escHtml(item.source || item.feed || 'Open Source')}</span>
              ${
                hasGeo
                  ? `<button type="button" class="fly-mini" data-lon="${item.coordinates[0]}" data-lat="${item.coordinates[1]}" data-loc="${escHtml(item.location_name || '')}">⌖ ${escHtml(item.location_name || 'Fly')}</button>`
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

    const verLabel = VERIFICATION_LABELS[p.verification] || p.status || 'Report';
    badges.innerHTML = `
      ${p.category ? `<span class="badge badge--${escHtml(p.category)}">${escHtml(p.category)}</span>` : ''}
      ${p.verification ? `<span class="badge badge--${escHtml(p.verification)}">${escHtml(verLabel)}</span>` : `<span class="badge badge--advisory">${escHtml(verLabel)}</span>`}
    `;

    const coordStr = coords ? formatCoord(coords[0], coords[1]) : 'Polygon / Regional Layer';
    const rawCoords = coords ? `${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}` : '';

    const sourcesHtml = Array.isArray(p.sources) && p.sources.length
      ? `<div class="insp-section">
           <h3>Sources &amp; Reporting</h3>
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
          <span class="insp-k">Timestamp (UTC)</span>
          <span class="insp-v">${escHtml(p.timestamp_utc ? formatUtcShort(p.timestamp_utc) : p.effective_window || 'Active')}</span>
        </div>
        <div class="insp-kv">
          <span class="insp-k">Coordinates</span>
          <span class="insp-v">${escHtml(coordStr)}</span>
        </div>
        <div class="insp-kv insp-kv--full">
          <span class="insp-k">Location / Sector</span>
          <span class="insp-v">${escHtml(p.location_name || p.notam || 'Cuba Theater')}</span>
        </div>
        ${
          p.local_time_note
            ? `<div class="insp-kv insp-kv--full"><span class="insp-k">Timing Note</span><span class="insp-v">${escHtml(p.local_time_note)}</span></div>`
            : ''
        }
        ${
          p.altitude
            ? `<div class="insp-kv insp-kv--full"><span class="insp-k">Altitude / Scope</span><span class="insp-v">${escHtml(p.altitude)}</span></div>`
            : ''
        }
      </div>

      ${
        coords
          ? `<div class="insp-actions">
               <button type="button" class="action-btn" id="insp-zoom-btn">Zoom to Site</button>
               <button type="button" class="action-btn" id="insp-copy-btn">Copy Lat/Lon</button>
             </div>`
          : ''
      }

      <div class="insp-section">
        <h3>Reported Details</h3>
        <p>${escHtml(p.summary || '')}</p>
      </div>

      ${
        p.counter_claim
          ? `<div class="insp-section insp-callout">
               <h3>Official Responses &amp; Verification Context</h3>
               <p>${escHtml(p.counter_claim)}</p>
             </div>`
          : ''
      }

      ${
        p.casualties
          ? `<div class="insp-section">
               <h3>Reported Casualties / Impact</h3>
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

    const filteredGeoJSON = {
      type: 'FeatureCollection',
      features: getFilteredEvents(),
    };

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
          'fill-opacity': 0.07,
        },
      });
      map.addLayer({
        id: 'fir-outline',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'airspace_fir'],
        paint: {
          'line-color': '#f59e0b',
          'line-width': 2,
          'line-dasharray': [5, 4],
          'line-opacity': 0.85,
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
          'line-width': 2,
          'line-dasharray': [3, 4],
          'line-opacity': 0.78,
        },
      });
      map.addLayer({
        id: 'naval-tracks',
        type: 'line',
        source: 'airspace',
        filter: ['==', ['get', 'layer_type'], 'naval_track'],
        paint: {
          'line-color': '#22b8cf',
          'line-width': 2.2,
          'line-dasharray': [2, 2],
          'line-opacity': 0.88,
        },
      });
    } else {
      map.getSource('airspace').setData(state.airspaceData);
    }

    // 2. NASA FIRMS True-Scale Satellite Pixel Footprints (Polygon) + Low-Zoom Centroids
    const thermalPixelsFC = {
      type: 'FeatureCollection',
      features: getFilteredThermalFeatures(),
    };
    const thermalCentroidsFC = thermalCentroidsGeoJSON(thermalPixelsFC.features);

    if (!map.getSource('thermal')) {
      map.addSource('thermal', { type: 'geojson', data: thermalPixelsFC });
      map.addSource('thermal-centroids', { type: 'geojson', data: thermalCentroidsFC });

      // True-scale VIIRS / MODIS pixel footprint fill (color-coded by recency)
      map.addLayer({
        id: 'thermal-pixel-fill',
        type: 'fill',
        source: 'thermal',
        paint: {
          'fill-color': [
            'case',
            ['==', ['get', 'is_recent_24h'], true],
            '#ff2d20',
            '#ff8c00',
          ],
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8, 0.30,
            12, 0.44,
            15, 0.36,
          ],
        },
      });

      // Razor-sharp satellite pixel footprint border
      map.addLayer({
        id: 'thermal-pixel-outline',
        type: 'line',
        source: 'thermal',
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'is_recent_24h'], true],
            '#ffea70',
            '#ffb347',
          ],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8, 1.0,
            12, 1.8,
            15, 2.5,
          ],
          'line-opacity': 0.95,
        },
      });

      // 3D FRP-scaled thermal pixel column when 3D View is active
      map.addLayer({
        id: 'thermal-pixel-3d',
        type: 'fill-extrusion',
        source: 'thermal',
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': [
            'case',
            ['==', ['get', 'is_recent_24h'], true],
            '#ff2d20',
            '#ff7b00',
          ],
          'fill-extrusion-height': [
            '+',
            35,
            ['*', ['min', ['coalesce', ['to-number', ['get', 'frp']], 2], 40], 10],
          ],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.65,
        },
      });

      // Low-zoom regional indicator dots (fade out cleanly as actual pixel polygons become visible)
      map.addLayer({
        id: 'thermal-centroid-dots',
        type: 'circle',
        source: 'thermal-centroids',
        maxzoom: 11.4,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['coalesce', ['to-number', ['get', 'frp']], 1],
            0, 4.2,
            10, 5.8,
            35, 7.6,
          ],
          'circle-color': [
            'case',
            ['==', ['get', 'is_recent_24h'], true],
            '#ff2d20',
            '#ff8c00',
          ],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 9.6, 0.9, 11.3, 0],
          'circle-stroke-width': 1.2,
          'circle-stroke-color': '#fff3c4',
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 9.6, 0.9, 11.3, 0],
        },
      });
    } else {
      map.getSource('thermal').setData(thermalPixelsFC);
      if (map.getSource('thermal-centroids')) {
        map.getSource('thermal-centroids').setData(thermalCentroidsFC);
      }
    }

    // 3. OSINT Events Source
    if (!map.getSource('events')) {
      map.addSource('events', { type: 'geojson', data: filteredGeoJSON });

      map.addLayer({
        id: 'events-auto-ring',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'is_curated'], false],
        paint: {
          'circle-radius': 7.5,
          'circle-color': 'rgba(251, 146, 60, 0.24)',
          'circle-stroke-width': 1.8,
          'circle-stroke-color': '#fb923c',
        },
      });

      map.addLayer({
        id: 'events-curated-glow',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'is_curated'], true],
        paint: {
          'circle-radius': 13,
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

      bindLayerInteractions();
    } else {
      map.getSource('events').setData(filteredGeoJSON);
    }

    // 4. Optional Local Custom GeoJSON Overlay
    if (state.customGeoJSON) {
      addOrUpdateCustomOverlay(state.customGeoJSON);
    }

    applyLayerVisibility();
    renderStrikePulseMarkers();
  }

  function bindLayerInteractions() {
    if (state.interactionsBound) return;
    state.interactionsBound = true;

    const clickablePointLayers = ['events-curated-core', 'events-auto-ring'];
    clickablePointLayers.forEach((layerId) => {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', layerId, (e) => {
        if (!e.features || !e.features.length) return;
        const clicked = e.features[0];
        const id = clicked.properties?.id;
        const fullFeat =
          (state.eventsData?.features || []).find((f) => f.properties.id === id) || clicked;
        selectFeature(fullFeat, { fly: true });
      });
    });

    // Clickable NASA FIRMS True-Scale Pixel Polygons & Low-Zoom Centroid Dots
    ['thermal-pixel-fill', 'thermal-centroid-dots'].forEach((layerId) => {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', layerId, (e) => {
        const eventHits = map.queryRenderedFeatures(e.point, {
          layers: ['events-curated-core', 'events-auto-ring'].filter((id) => map.getLayer(id)),
        });
        if (eventHits.length || !e.features || !e.features.length) return;
        const clicked = e.features[0];
        const id = clicked.properties?.id;
        const fullFeat =
          (state.thermalData?.features || []).find((f) => f.properties?.id === id) || clicked;
        inspectThermalPixel(fullFeat, { fly: true });
      });
    });

    const clickablePolyLayers = ['strike-zone-fill', 'fir-fill'];
    clickablePolyLayers.forEach((layerId) => {
      map.on('click', layerId, (e) => {
        const pointHits = map.queryRenderedFeatures(e.point, {
          layers: [
            'events-curated-core',
            'events-auto-ring',
            'thermal-pixel-fill',
            'thermal-centroid-dots',
          ].filter((id) => map.getLayer(id)),
        });
        if (pointHits.length) return;
        if (!e.features || !e.features.length) return;
        showInspector(normalizeProps(e.features[0].properties), null);
      });
    });
  }

  function syncQuickLayerButtons() {
    const firmsBtn = $('#btn-quick-firms');
    if (firmsBtn) {
      firmsBtn.classList.toggle('active', state.layerVisibility.thermal);
      firmsBtn.setAttribute('aria-pressed', String(state.layerVisibility.thermal));
    }
    const firBtn = $('#btn-quick-fir');
    if (firBtn) {
      firBtn.classList.toggle('active', state.layerVisibility.fir);
      firBtn.setAttribute('aria-pressed', String(state.layerVisibility.fir));
    }
    const thermalCb = document.querySelector('[data-layer="thermal"]');
    if (thermalCb) thermalCb.checked = state.layerVisibility.thermal;
    const firCb = document.querySelector('[data-layer="fir"]');
    if (firCb) firCb.checked = state.layerVisibility.fir;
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
    setVis(['fir-fill', 'fir-outline'], state.layerVisibility.fir);
    setVis(['strike-zone-fill', 'strike-zone-outline'], state.layerVisibility.strike_zone);
    setVis(['strike-zone-3d'], state.layerVisibility.strike_zone && state.tilt3D);
    setVis(['posture-arcs', 'naval-tracks'], state.layerVisibility.vectors);
    setVis(['thermal-pixel-fill', 'thermal-pixel-outline', 'thermal-centroid-dots'], state.layerVisibility.thermal);
    setVis(['thermal-pixel-3d'], state.layerVisibility.thermal && state.tilt3D);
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

    // One-Tap Floating Quick Layer Pills (FIRMS + MUFH)
    $('#btn-quick-firms')?.addEventListener('click', () => {
      const next = !state.layerVisibility.thermal;
      state.layerVisibility.thermal = next;
      applyLayerVisibility();
      // If turning FIRMS ON while zoomed tightly into a single city, zoom out
      // smoothly to Cuba so all 48h thermal detections across the island are visible.
      if (next && map.getZoom() > 9.2) {
        map.flyTo({
          center: [-79.2, 21.6],
          zoom: isMobileViewport() ? 5.1 : 6.3,
          pitch: state.tilt3D ? 48 : 0,
          padding: getMapPadding(false),
          duration: 1000,
        });
      }
    });

    $('#btn-quick-fir')?.addEventListener('click', () => {
      state.layerVisibility.fir = !state.layerVisibility.fir;
      applyLayerVisibility();
    });

    // Camera Presets
    $$('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-preset');
        const p = PRESETS[key];
        if (!p) return;
        $$('.preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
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

    // Basemap Switcher — toggle raster visibility in unified style (zero teardown)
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

    // FIRMS Pixel Tab Filters & Sort
    $$('#firms-filter-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.filters.firmsFilter = chip.getAttribute('data-firms-filter');
        $$('#firms-filter-chips .chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderFirmsList();
        syncMapSourcesAndLayers(true);
      });
    });

    $$('#firms-sort-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.filters.firmsSort = chip.getAttribute('data-firms-sort');
        $$('#firms-sort-chips .chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderFirmsList();
      });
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
