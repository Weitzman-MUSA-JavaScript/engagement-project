import { loadSite } from './site.js';
import { initStore } from './store.js';
import { createMap, STATUS_COLORS } from './mapview.js';
import { buildDemo } from './demo.js';
import { sunLayer } from './criteria.js';
import * as explore from './explore.js';
import { icon } from './icons.js';
import { initAuth } from './auth.js';
import { initAccount } from './account.js';
import { me } from './me.js';
import * as teach from './teach.js';
import * as learn from './learn.js';
import * as insights from './insights.js';

const TAB_ORDER = ['teach', 'learn', 'insights'];

let toastTimer = null;
function toast(message, kind = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = 'toast';
  }, 4500);
}

function renderLegend(app) {
  const el = document.getElementById('legend');
  const parts = [];
  const info = app.analysis;
  if (info && info.kind === 'aspect') {
    parts.push(`<div class="legend-block"><strong>${info.label}</strong>
      <div class="ramp aspect-ramp" aria-hidden="true"></div>
      <div class="ramp-labels"><span>N</span><span>E</span><span>S</span><span>W</span><span>N</span></div></div>`);
  } else if (info) {
    const stops = info.ramp.map((c) => `rgb(${c.join(',')})`).join(',');
    const fmt = (v) => Number(v).toFixed(info.decimals ?? 1);
    parts.push(`<div class="legend-block"><strong>${info.label}</strong>
      <div class="ramp" style="background:linear-gradient(90deg,${stops})" aria-hidden="true"></div>
      <div class="ramp-labels"><span>${fmt(info.low)} ${info.unit}</span><span>${fmt(info.high)} ${info.unit}</span></div></div>`);
  }
  if (app.statusLegend) {
    const sw = (k) => `rgba(${STATUS_COLORS[k].slice(0, 3).join(',')},${STATUS_COLORS[k][3]})`;
    parts.push(`<div class="legend-block"><ul class="status-legend">
      <li><span class="swatch" style="background:${sw(2)}"></span><strong>Great</strong> <span class="muted">every need</span></li>
      <li><span class="swatch" style="background:${sw(1)}"></span><strong>OK</strong> <span class="muted">Required needs</span></li>
      <li><span class="swatch" style="background:${sw(3)}"></span><strong>Taken</strong> <span class="muted">booked then</span></li>
      <li><span class="swatch" style="background:${sw(0)}"></span><strong>No</strong> <span class="muted">misses a Required need</span></li></ul></div>`);
  }
  if (app.extraLegend) {
    parts.push(app.extraLegend);
  }
  el.innerHTML = parts.join('');
  document.getElementById('legend-box').hidden = parts.length === 0;
}

async function start() {
  const site = await loadSite();
  const store = await initStore();
  const mapView = createMap(document.getElementById('map'), site);

  const app = {
    site,
    store,
    mapView,
    toast,
    currentTab: null,
    analysisLayer: '',
    analysisSlot: 'midday',
    statusLegend: false,
    extraLegend: '',
    views: {},
    refreshLegend: () => renderLegend(app),
    setAnalysisSlot(slot) {
      app.analysisSlot = slot;
      if (app.analysisLayer === 'sun') {
        app.analysis = mapView.showAnalysis('sun', sunLayer(site, slot));
        renderLegend(app);
      }
    },
    showTab,
  };

  try {
    await store.seed(buildDemo(site));
  } catch (err) {
    console.warn('Could not add the demo data.', err);
  }

  const auth = await initAuth(store);
  me.bind(store, auth);
  app.auth = auth;
  initAccount(app, auth);
  if (store.warning) {
    toast(store.warning, 'warn');
  }

  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
  });
  app.views.teach = teach.init(app, document.getElementById('view-teach'));
  app.views.insights = insights.init(app, document.getElementById('view-insights'));
  app.views.learn = learnTab(app);

  mapView.onCellClick((cell, latlng) => {
    const view = app.views[app.currentTab];
    if (view && view.onMapClick) {
      view.onMapClick(cell, latlng);
    }
  });

  const baseSelect = document.getElementById('base-select');
  const baseIds = Object.keys(mapView.bases);
  baseSelect.innerHTML = baseIds.map((id) => `<option value="${id}" ${id === mapView.defaultBase ? 'selected' : ''}>${mapView.bases[id]}</option>`).join('');
  document.getElementById('base-control').hidden = baseIds.length < 2;
  baseSelect.addEventListener('change', () => mapView.setBase(baseSelect.value));

  const select = document.getElementById('layer-select');
  select.addEventListener('change', () => {
    app.analysisLayer = select.value;
    app.analysis = mapView.showAnalysis(select.value, sunLayer(site, app.analysisSlot));
    renderLegend(app);
  });

  const tabs = TAB_ORDER.map((id) => document.getElementById(`tab-${id}`));
  tabs.forEach((tab, k) => {
    tab.addEventListener('click', () => showTab(TAB_ORDER[k]));
    tab.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        const next = TAB_ORDER[(k + step + TAB_ORDER.length) % TAB_ORDER.length];
        showTab(next);
        document.getElementById(`tab-${next}`).focus();
      }
    });
  });

  function clearMap() {
    mapView.showStatus(null);
    mapView.showSelection(null);
    mapView.showHeat(null);
    ['areas', 'classes', 'requests', 'notes', 'pick', 'heat'].forEach((k) => mapView.setMarkers(k, []));
  }
  app.clearMap = clearMap;

  function showTab(id, options = {}) {
    if (app.currentTab && app.views[app.currentTab].deactivate) {
      app.views[app.currentTab].deactivate();
    }
    mapView.showStatus(null);
    mapView.showSelection(null);
    mapView.showHeat(null);
    clearMap();
    mapView.map.closePopup();
    app.statusLegend = false;
    app.extraLegend = '';
    TAB_ORDER.forEach((t) => {
      const tab = document.getElementById(`tab-${t}`);
      const panel = document.getElementById(`view-${t}`);
      const on = t === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
    });
    app.currentTab = id;
    app.views[id].activate(options);
    renderLegend(app);
    document.getElementById('panel').scrollTop = 0;
    window.scrollTo({ top: 0 });
  }

  const about = document.getElementById('about');
  document.getElementById('about-btn').addEventListener('click', () => about.showModal());
  document.getElementById('sources-btn').addEventListener('click', () => about.showModal());
  about.querySelector('[data-close]').addEventListener('click', () => about.close());

  // Map settings and the key: compact on phones.
  const settings = document.getElementById('map-settings');
  document.addEventListener('click', (e) => {
    if (settings.open && !settings.contains(e.target)) {
      settings.open = false;
    }
  });
  settings.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settings.open) {
      settings.open = false;
      settings.querySelector('summary').focus();
    }
  });
  document.getElementById('legend-box').open = window.matchMedia('(width > 820px)').matches;

  window.addEventListener('resize', () => mapView.invalidate());
  showTab('teach');
  requestAnimationFrame(() => {
    mapView.invalidate();
    mapView.map.fitBounds(mapView.bounds, { padding: [12, 12] });
  });
  document.body.classList.add('ready');
}

// The Learn tab holds two parts: joining classes (with site notes) and
// asking for a class.
function learnTab(app) {
  const parts = {
    join: explore.init(app, document.getElementById('learn-join')),
    ask: learn.init(app, document.getElementById('learn-ask')),
  };
  let current = 'join';
  let active = false;
  function show(part, options = {}) {
    if (active) {
      parts[current].deactivate();
      app.clearMap();
    }
    current = part;
    document.getElementById('learn-join').hidden = part !== 'join';
    document.getElementById('learn-ask').hidden = part !== 'ask';
    document.getElementById('seg-join').setAttribute('aria-pressed', String(part === 'join'));
    document.getElementById('seg-ask').setAttribute('aria-pressed', String(part === 'ask'));
    if (active) {
      parts[current].activate(options);
    }
  }
  document.getElementById('seg-join').addEventListener('click', () => show('join'));
  document.getElementById('seg-ask').addEventListener('click', () => show('ask'));
  return {
    activate(options = {}) {
      active = true;
      show(options.part || current, options);
    },
    deactivate() {
      parts[current].deactivate();
      active = false;
    },
    onMapClick(cell, latlng) {
      if (parts[current].onMapClick) {
        parts[current].onMapClick(cell, latlng);
      }
    },
  };
}

start().catch((err) => {
  console.error(err);
  const panel = document.getElementById('panel');
  panel.insertAdjacentHTML('afterbegin', `<p class="error" role="alert">The site data could not be loaded: ${err.message}</p>`);
});
