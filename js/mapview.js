// Leaflet map of the site in its own drawing coordinates (CRS.Simple):
// x = east, y = north, in the units of the Rhino model.

import { LAYER_INFO } from './config.js';

const RAMPS = {
  slope: [[248, 240, 224], [196, 140, 82], [102, 52, 22]],
  sun: [[45, 62, 110], [196, 120, 90], [250, 214, 92]],
  sun_morning: [[45, 62, 110], [196, 120, 90], [250, 214, 92]],
  sun_afternoon: [[45, 62, 110], [196, 120, 90], [250, 214, 92]],
  wind: [[240, 246, 244], [110, 172, 170], [22, 82, 96]],
  runoff: [[244, 248, 252], [120, 170, 220], [18, 62, 140]],
};

export const STATUS_COLORS = {
  2: [0, 224, 255, 0.82],
  1: [255, 214, 0, 0.78],
  0: [10, 10, 14, 0.45],
  3: [255, 64, 160, 0.75],
};

function lerp(stops, t) {
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const k = Math.min(Math.floor(x), stops.length - 2);
  const f = x - k;
  return stops[k].map((v, j) => Math.round(v + (stops[k + 1][j] - v) * f));
}

function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

// Model coordinates <-> map coordinates. Without georeferencing the map
// uses the model's own plane; with it, a point anchored by latitude and
// longitude (model +Y = north) places the site on real imagery.
function makeProjection(site) {
  const g = site.geo;
  if (!g) {
    return {
      geo: false,
      project: (x, y) => L.latLng(y, x),
      unproject: (ll) => [ll.lng, ll.lat],
    };
  }
  const mLat = 111320;
  const mLon = 111320 * Math.cos((g.lat * Math.PI) / 180);
  return {
    geo: true,
    project: (x, y) => L.latLng(g.lat + ((y - g.y) * g.metersPerUnit) / mLat, g.lon + ((x - g.x) * g.metersPerUnit) / mLon),
    unproject: (ll) => [g.x + ((ll.lng - g.lon) * mLon) / g.metersPerUnit, g.y + ((ll.lat - g.lat) * mLat) / g.metersPerUnit],
  };
}

export function createMap(el, site) {
  const [x0, y0, x1, y1] = site.bounds;
  const proj = makeProjection(site);
  const bounds = L.latLngBounds(proj.project(x0, y0), proj.project(x1, y1));
  let planBounds = null;
  if (site.plan) {
    const [px0, py0, px1, py1] = site.plan.bounds;
    planBounds = L.latLngBounds(proj.project(px0, py0), proj.project(px1, py1));
  }
  let terrainBounds = bounds;
  if (site.terrain) {
    const [tx0, ty0, tx1, ty1] = site.terrain.bounds;
    terrainBounds = L.latLngBounds(proj.project(tx0, ty0), proj.project(tx1, ty1));
  }
  const context = L.latLngBounds(bounds.getSouthWest(), bounds.getNorthEast()).extend(terrainBounds);
  if (planBounds) {
    context.extend(planBounds);
  }
  let options = { crs: L.CRS.Simple, minZoom: -4, maxZoom: 2, maxBounds: context.pad(0.3) };
  if (proj.geo) {
    options = { minZoom: 13, maxZoom: 20, maxBounds: context.pad(2) };
  }
  const map = L.map(el, { ...options, zoomSnap: 0.25, keyboard: true });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  map.attributionControl.addAttribution(`Site analysis: studio project${site.source === 'simulated' ? ' (simulated)' : ', model coordinates in ' + site.units}`);
  map.fitBounds(bounds, { padding: [12, 12] });

  ['analysis', 'status', 'selection'].forEach((name, k) => {
    map.createPane(name).style.zIndex = String(405 + k * 5);
  });

  const bases = {
    terrain: { label: 'Terrain', layer: L.imageOverlay('data/terrain.png', terrainBounds, { alt: 'Shaded terrain with contours' }) },
  };
  if (site.plan) {
    bases.plan = { label: 'Site plan', layer: L.imageOverlay(site.plan.file, planBounds, { alt: 'Site plan' }) };
  }
  if (proj.geo) {
    bases.satellite = {
      label: 'Satellite',
      layer: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 20,
        maxNativeZoom: 19,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      }),
    };
    bases.light = {
      label: 'Light map (roads)',
      layer: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 20,
        maxNativeZoom: 19,
        className: 'light-tiles',
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }),
    };
  }
  let currentBase = null;
  function setBase(id) {
    if (currentBase) {
      currentBase.remove();
    }
    currentBase = bases[id].layer.addTo(map);
    if (currentBase.bringToBack) {
      currentBase.bringToBack();
    }
  }
  const defaultBase = proj.geo ? 'satellite' : (site.plan ? 'plan' : 'terrain');
  setBase(defaultBase);

  if (site.outline && site.outline.length) {
    L.polygon(site.outline.map((ring) => ring.map(([x, y]) => proj.project(x, y))), {
      color: '#1d1a16', weight: 1.5, dashArray: '6 4', fill: false, interactive: false,
    }).addTo(map);
  }

  addNorthArrow(map);
  const scale = proj.geo ? addGeoScale(map) : addScaleBar(map, site);

  const overlays = {};
  const markerLayers = {};

  function gridImage(colorAt) {
    const canvas = document.createElement('canvas');
    canvas.width = site.cols;
    canvas.height = site.rows;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(site.cols, site.rows);
    for (let i = 0; i < site.count; i += 1) {
      const rgba = site.valid[i] ? colorAt(i) : null;
      if (!rgba) {
        continue;
      }
      const c = i % site.cols;
      const r = site.rows - 1 - Math.floor(i / site.cols);
      const p = (r * site.cols + c) * 4;
      img.data[p] = rgba[0];
      img.data[p + 1] = rgba[1];
      img.data[p + 2] = rgba[2];
      img.data[p + 3] = Math.round((rgba[3] ?? 1) * 255);
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }

  function setGrid(key, pane, colorAt, opacity = 1) {
    if (overlays[key]) {
      overlays[key].remove();
      delete overlays[key];
    }
    if (!colorAt) {
      return;
    }
    overlays[key] = L.imageOverlay(gridImage(colorAt), bounds, {
      pane, opacity, className: 'grid-overlay', interactive: false,
    }).addTo(map);
  }

  const api = {
    map,
    bounds,
    bases: Object.fromEntries(Object.entries(bases).map(([id, b]) => [id, b.label])),
    defaultBase,
    setBase,
    toLatLng: (x, y) => proj.project(x, y),
    cellLatLng(i) {
      const [x, y] = site.center(i);
      return proj.project(x, y);
    },
    // Colour cells by one analysis layer; returns legend info.
    showAnalysis(layer, sunLayerName) {
      if (!layer) {
        setGrid('analysis', 'analysis', null);
        return null;
      }
      const name = layer === 'sun' ? sunLayerName : layer;
      const values = site.layers[name];
      const st = site.stats[name];
      if (name === 'aspect') {
        setGrid('analysis', 'analysis', (i) => (site.layers.slope[i] < 1 ? [200, 200, 200, 0.5] : [...hsl(values[i], 0.55, 0.55), 0.7]));
        return { name, label: LAYER_INFO.aspect.label, kind: 'aspect' };
      }
      const logScale = name === 'runoff';
      const lo = logScale ? Math.log(st.min) : st.p10;
      const hi = logScale ? Math.log(st.max) : st.p90;
      const ramp = RAMPS[name] || RAMPS.slope;
      setGrid('analysis', 'analysis', (i) => {
        const v = logScale ? Math.log(values[i]) : values[i];
        return [...lerp(ramp, (v - lo) / (hi - lo || 1)), 0.72];
      });
      const info = LAYER_INFO[name] || { label: name, unit: '' };
      return {
        name,
        label: info.label,
        unit: info.unit,
        low: logScale ? st.min : st.p10,
        high: logScale ? st.max : st.p90,
        ramp,
        decimals: info.decimals,
      };
    },
    showStatus(status) {
      setGrid('status', 'status', status ? (i) => STATUS_COLORS[status[i]] || null : null);
    },
    showSelection(cells, color = [27, 58, 140, 0.75]) {
      const set = cells ? new Set(cells) : null;
      setGrid('selection', 'selection', set ? (i) => (set.has(i) ? color : null) : null);
    },
    // Paint chosen cells with their own colours (a Map of cell -> rgba).
    showCellColors(colorByCell) {
      setGrid('selection', 'selection', colorByCell ? (i) => colorByCell.get(i) || null : null);
    },
    showHeat(counts) {
      if (!counts) {
        setGrid('heat', 'status', null);
        return;
      }
      const max = Math.max(1, ...counts);
      setGrid('heat', 'status', (i) => (counts[i] ? [...lerp([[255, 222, 160], [222, 110, 40], [128, 30, 20]], counts[i] / max), 0.75] : null));
    },
    setMarkers(key, markers) {
      if (markerLayers[key]) {
        markerLayers[key].remove();
      }
      markerLayers[key] = L.layerGroup(markers || []).addTo(map);
      return markerLayers[key];
    },
    onCellClick(handler) {
      map.on('click', (e) => {
        const [x, y] = proj.unproject(e.latlng);
        handler(site.cellAt(x, y), e.latlng);
      });
    },
    invalidate() {
      map.invalidateSize();
      scale.update();
    },
  };
  return api;
}

export function pinIcon(color, text, extraClass = '') {
  const size = extraClass.includes('act-pin') ? 38 : 30;
  return L.divIcon({
    className: `pin-icon ${extraClass}`,
    html: `<span class="pin" style="--pin:${color}">${text}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function addNorthArrow(map) {
  const North = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const div = L.DomUtil.create('div', 'north-arrow');
      div.setAttribute('aria-label', 'North is up');
      div.innerHTML = '<svg viewBox="0 0 24 32" width="22" height="30" aria-hidden="true"><path d="M12 2 L20 26 L12 20 L4 26 Z" fill="currentColor"/></svg><span>N</span>';
      return div;
    },
  });
  new North().addTo(map);
}

function addGeoScale(map) {
  const ctl = L.control.scale({ position: 'bottomleft', imperial: true, metric: true });
  ctl.addTo(map);
  return { update() {} };
}

function addScaleBar(map, site) {
  const Scale = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd() {
      this.div = L.DomUtil.create('div', 'scale-bar');
      map.on('zoomend', () => this.update());
      setTimeout(() => this.update(), 0);
      return this.div;
    },
    update() {
      if (!this.div) {
        return;
      }
      const pxPerUnit = 2 ** map.getZoom();
      const nice = [10, 20, 50, 100, 200, 500, 1000, 2000];
      const len = nice.find((n) => n * pxPerUnit >= 60) || nice.at(-1);
      this.div.innerHTML = `<span class="scale-line" style="width:${Math.round(len * pxPerUnit)}px"></span>${len} ${site.units}`;
    },
  });
  const ctl = new Scale();
  ctl.addTo(map);
  return ctl;
}
