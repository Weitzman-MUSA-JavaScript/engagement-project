// Resident input step: what residents logged or requested, for planners
// to review, hide if needed, and see on the map.

import { loadLogs, loadRequests, setHidden, summarize } from './reports.js';
import { findFeature } from './geo.js';

const STATUS_COLORS = { fresh: '#1f7a4d', unknown: '#e0a526', none: '#8a8f96' };
const DEMAND_COLOR = '#7b3fa0';
const QUARTER_MILE = 402;

function statusText(summary) {
  if (summary.status === 'fresh') { return 'Sells fresh food'; }
  if (summary.status === 'none') { return 'No fresh food'; }
  return summary.total ? 'Reports disagree' : 'Not logged yet';
}

function shortDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

async function createResidentInput({ map, tracts, stores, stops, onRequestsChange }) {
  const rowsEl = document.getElementById('review-rows');
  const countEl = document.getElementById('review-count');
  const emptyEl = document.getElementById('review-empty');
  const demandEl = document.getElementById('demand-list');

  // true: planners get hidden input so they can review and manage it.
  const [logs, requests] = await Promise.all([loadLogs(true), loadRequests(true)]);

  // Same ids as the resident page
  const storeList = stores.features.map((feature, i) => {
    const { name, addr, cat } = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    return { id: `store-${i}`, name, addr, cat, lat, lon, logs: [] };
  });
  const storesById = new Map(storeList.map((store) => [store.id, store]));

  // Only stores someone logged need a neighborhood, so look them up as needed.
  function hoodOf(store) {
    if (store.hood === undefined) {
      const tract = findFeature(store.lon, store.lat, tracts);
      store.hood = tract ? tract.properties.hood : 'Outside Harris County';
    }
    return store.hood;
  }

  // Stops are [lon, lat]. The quick box check skips most of them before
  // measuring the actual distances to save time.
  function nearBus(lat, lon) {
    return stops.some(([sLon, sLat]) => Math.abs(sLat - lat) < 0.005 && Math.abs(sLon - lon) < 0.006 &&
      map.distance([lat, lon], [sLat, sLon]) <= QUARTER_MILE);
  }

  // One row per log or request; newest first
  const rows = [];
  for (const log of logs) {
    const store = storesById.get(log.storeId);
    if (!store) { continue; }
    rows.push({
      kind: 'log',
      item: log,
      type: 'Store log',
      where: hoodOf(store),
      note: `${store.name}, ${log.fresh === 'yes' ? 'sells fresh food' : 'no fresh food'}`,
      lat: store.lat,
      lon: store.lon,
    });
  }
  for (const request of requests) {
    rows.push({
      kind: 'request',
      item: request,
      type: 'Request',
      where: request.hood,
      note: nearBus(request.lat, request.lon) ? 'Near a bus stop' : 'No bus stop within ¼ mile',
      lat: request.lat,
      lon: request.lon,
    });
  }
  rows.sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt));

  // Every store colored by what residents said and a purple
  // dot for each store request.
  const storeLayer = L.layerGroup();
  const demandLayer = L.layerGroup();
  const renderer = L.canvas({ pane: 'storePane' });
  let ring = null;

  // Stores no one has logged are small so the ones residents
  // did log + the requests stand out at the full map view.
  function dotRadius(store) {
    const zoom = map.getZoom();
    const base = zoom < 11 ? 1.5 : zoom < 13 ? 2.5 : 4;
    return store.logs.length ? base + 2.5 : base;
  }

  for (const store of storeList) {
    store.marker = L.circleMarker([store.lat, store.lon], {
      renderer,
      pane: 'storePane',
      color: '#fff',
      weight: 1,
      bubblingMouseEvents: false,
    }).addTo(storeLayer);
  }

  function drawStores() {
    for (const store of storeList) { store.logs = []; }
    for (const log of logs) {
      const store = storesById.get(log.storeId);
      if (store && !log.hidden) { store.logs.push(log); }
    }
    for (const store of storeList) {
      const summary = summarize(store.logs);
      const opacity = summary.status === 'unknown' ? 0.35 : 1;
      const logged = summary.total ? `, logged by ${summary.total}` : '';
      store.marker
        .setStyle({ fillColor: STATUS_COLORS[summary.status], fillOpacity: opacity, opacity })
        .setRadius(dotRadius(store))
        .bindTooltip(`<b>${store.name}</b><span class="tip-type">${statusText(summary)}${logged}</span>`);
      if (summary.total && map.hasLayer(storeLayer)) { store.marker.bringToFront(); }
    }
  }

  map.on('zoomend', () => {
    for (const store of storeList) { store.marker.setRadius(dotRadius(store)); }
  });

  function drawDemand() {
    demandLayer.clearLayers();
    for (const row of rows) {
      if (row.kind !== 'request' || row.item.hidden) { continue; }
      L.circleMarker([row.lat, row.lon], {
        renderer,
        pane: 'storePane',
        radius: 6,
        color: '#fff',
        weight: 1.5,
        fillColor: DEMAND_COLOR,
        fillOpacity: 0.9,
        bubblingMouseEvents: false,
      })
        .bindTooltip(`<b>Store request</b><span class="tip-type">${row.where}, ${row.note.toLowerCase()}</span>`)
        .addTo(demandLayer);
    }
  }

  function drawTable() {
    const shown = rows.filter((row) => !row.item.hidden).length;
    countEl.textContent = `(${shown})`;
    emptyEl.hidden = rows.length > 0;
    rowsEl.innerHTML = rows.map((row, i) => `
      <tr class="${row.item.hidden ? 'is-hidden' : ''}">
        <td>${row.type}<span class="review-date">${shortDate(row.item.createdAt)}</span></td>
        <td><button class="review-where" type="button" data-row="${i}">${row.where}</button></td>
        <td>${row.note}</td>
        <td><button class="btn small" type="button" data-hide="${i}">${row.item.hidden ? 'Show' : 'Hide'}</button></td>
      </tr>`).join('');
  }

  // Requests grouped by neighborhood with most requested first.
  function drawDemandList() {
    const byHood = new Map();
    for (const row of rows) {
      if (row.kind !== 'request' || row.item.hidden) { continue; }
      if (!byHood.has(row.where)) { byHood.set(row.where, []); }
      byHood.get(row.where).push(row);
    }
    if (!byHood.size) {
      demandEl.innerHTML = '<p class="note">No store requests yet.</p>';
      return;
    }
    demandEl.innerHTML = [...byHood]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([hood, list]) => `
        <details class="demand">
          <summary><span class="demand-hood">${hood}</span>${list.length} ${list.length === 1 ? 'request' : 'requests'}</summary>
          <ol>${list.map((row) => `<li>${row.note}, ${shortDate(row.item.createdAt)}</li>`).join('')}</ol>
        </details>`).join('');
  }

  function refresh() {
    drawStores();
    drawDemand();
    drawTable();
    drawDemandList();
  }
  rowsEl.addEventListener('click', async (e) => {
    const where = e.target.closest('[data-row]');
    const hide = e.target.closest('[data-hide]');
    if (where) {
      const row = rows[where.dataset.row];
      const zoom = Math.max(map.getZoom(), 14);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        map.setView([row.lat, row.lon], zoom, { animate: false });
      } else {
        map.flyTo([row.lat, row.lon], zoom, { duration: 0.6 });
      }
      if (ring) { ring.remove(); }
      ring = L.circleMarker([row.lat, row.lon], {
        pane: 'storePane',
        radius: 12,
        color: '#1a211d',
        weight: 2,
        fill: false,
        interactive: false,
      }).addTo(demandLayer);
    }
    if (hide) {
      const row = rows[hide.dataset.hide];
      // Save first so the row only changes once Firestore has it
      const hidden = !row.item.hidden;
      await setHidden(row.kind, row.item.id, hidden);
      row.item.hidden = hidden;
      refresh();
      if (row.kind === 'request') { onRequestsChange(shownRequests()); }
      rowsEl.querySelector(`[data-hide="${hide.dataset.hide}"]`).focus();
    }
  });

  function show(visible) {
    if (visible) {
      storeLayer.addTo(map);
      // Logged stores draw on top of the faded ones, and requests on top of both.
      for (const store of storeList) {
        if (store.logs.length) { store.marker.bringToFront(); }
      }
      demandLayer.addTo(map);
    } else {
      storeLayer.remove();
      demandLayer.remove();
    }
  }

  function shownRequests() {
    return requests.filter((request) => !request.hidden);
  }

  refresh();
  return { show, requests: shownRequests };
}

export { createResidentInput, STATUS_COLORS, DEMAND_COLOR };
