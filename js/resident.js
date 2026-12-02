import { inFeature } from './geo.js';
import { STORE_LABELS } from './stores.js';
import { loadLogs, loadRequests, addLog, addRequest, summarize } from './reports.js';

const AREA_ZOOM = 12;
const MILE = 1609.34;

// Store dot colors
const STATUS_COLORS = {
  fresh: '#1f7a4d',
  unknown: '#e0a526',
  none: '#8a8f96',
};

// How a store is reached; driving and getting a ride both mean by car, and "Other" isn't
// shown.
const ACCESS_LABELS = {
  bus: 'by bus',
  walk: 'on foot',
  bike: 'by bike',
  car: 'by car',
  ride: 'by car',
};

const MODE_LABELS = {
  car: 'by car',
  bus: 'by bus',
  walk: 'on foot',
  bike: 'by bike',
  ride: 'by getting a ride',
  other: 'another way',
};

const map = L.map('map', {
  maxBounds: [[28.9, -96.4], [30.6, -94.4]],
  maxBoundsViscosity: 1.0,
  minZoom: 9,
  zoomSnap: 0.5,
}).setView([29.76, -95.37], 10);

L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png?key=cb1_3qz0_1_61b592490d6544930f37ac06', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>&copy; <a href="https://carto.com/attributions">CARTO</a>',
}).addTo(map);

map.createPane('maskPane');
map.getPane('maskPane').style.zIndex = 420;
map.getPane('maskPane').style.pointerEvents = 'none';

map.createPane('storePane');
map.getPane('storePane').style.zIndex = 450;

// Once the page itself is pinch-zoomed on a phone, let pinches / drags
// on the map move the page instead, so people can zoom the page back out.
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    const pageZoomed = window.visualViewport.scale > 1.01;
    for (const handler of [map.dragging, map.touchZoom]) {
      if (pageZoomed) { handler.disable(); } else { handler.enable(); }
    }
  });
}

// What's picked on the map right now
let currentView = 'home';
let selectedStore = null;
let selectedRing = null;
let requestPin = null;

function clearStore() {
  selectedStore = null;
  if (selectedRing) { selectedRing.remove(); }
  selectedRing = null;
  map.closePopup();
  document.getElementById('check-card').hidden = true;
  document.getElementById('log-form').hidden = true;
}

function clearPin() {
  if (requestPin) { requestPin.remove(); }
  requestPin = null;
  document.getElementById('request-card').hidden = true;
}


// Panels: home + the 3 ways to contribute
const views = [...document.querySelectorAll('.view')];
let lastOption = null;

function showView(name) {
  currentView = name;
  for (const view of views) {
    view.hidden = view.id !== `view-${name}`;
  }
  if (name !== 'request') { clearPin(); }
  if (name === 'home' || name === 'request') { clearStore(); }
  if (selectedStore) { selectStore(selectedStore); }
  if (name === 'home') {
    if (lastOption) { lastOption.focus(); }
    return;
  }
  document.getElementById(`${name}-heading`).focus();
}

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => {
    if (button.classList.contains('option')) { lastOption = button; }
    showView(button.dataset.view);
  });
}

// About the data
const about = document.getElementById('about');
document.getElementById('about-open').addEventListener('click', () => about.showModal());
document.getElementById('about-close').addEventListener('click', () => about.close());

// Map data
const statusEl = document.getElementById('map-status');

async function getJson(path) {
  const r = await fetch(path);
  if (!r.ok) { throw new Error(`${path} returned ${r.status}`); }
  return r.json();
}

// If any file fails, say so on the map instead of leaving "Loading" up forever.
let data;
try {
    data = await Promise.all([
    getJson('data/tracts.geojson'),
    getJson('data/stores.geojson'),
    getJson('data/harris-mask.geojson'),
    getJson('data/harris-boundary.geojson'),
    loadLogs(),
    loadRequests(),
  ]);
} catch (err) {
  statusEl.textContent = "The map data didn't load. Check your connection and reload the page.";
  statusEl.classList.add('is-error');
  throw err;
}
statusEl.hidden = true;
const [tracts, stores, mask, boundary, allLogs, allRequests] = data;

// Input a planner has hidden stays off the public map.
const logs = allLogs.filter((log) => !log.hidden);
const requests = allRequests.filter((request) => !request.hidden);
const maskRenderer = L.svg({ padding: 3, pane: 'maskPane' });

L.geoJSON(mask, {
  pane: 'maskPane',
  renderer: maskRenderer,
  interactive: false,
  style: { stroke: false, fillColor: '#e9ebe6', fillOpacity: 0.85 },
}).addTo(map);

const county = L.geoJSON(boundary, {
  pane: 'maskPane',
  renderer: maskRenderer,
  interactive: false,
  style: { color: 'rgb(18 26 22 / 45%)', weight: 1.25, fill: false },
}).addTo(map);

map.fitBounds(county.getBounds(), { padding: [8, 8] });


// Finding tracts, source: Claude Opus 5.5. 

// The box around each tract, so finding the tract a point is in only runs
// the exact test on the few tracts whose box contains the point.
function boxOf(feature) {
  const { type, coordinates } = feature.geometry;
  const polygons = type === 'Polygon' ? [coordinates] : coordinates;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const rings of polygons) {
    for (const [lon, lat] of rings[0]) {
      box[0] = Math.min(box[0], lon);
      box[1] = Math.min(box[1], lat);
      box[2] = Math.max(box[2], lon);
      box[3] = Math.max(box[3], lat);
    }
  }
  return box;
}

const tractBoxes = tracts.features.map((feature) => ({ feature, box: boxOf(feature) }));

function tractAt(lon, lat) {
  const hit = tractBoxes.find(({ feature, box }) => lon >= box[0] && lon <= box[2] &&
    lat >= box[1] && lat <= box[3] && inFeature(lon, lat, feature));
  return hit ? hit.feature : null;
}

// Stores

// Every store starts as unknown. Residents' reports will change that once
// they are saved. The id is the store's place in the data file, which
// doesn't change, so saved reports can point back to the right store.
const storeList = stores.features.map((feature, i) => {
  const { name, addr, cat } = feature.properties;
  const [lon, lat] = feature.geometry.coordinates;
  const tract = tractAt(lon, lat);
  return {
    id: `store-${i}`,
    name,
    addr,
    cat,
    lat,
    lon,
    hood: tract ? tract.properties.hood : null,
    logs: [],
    status: 'unknown',
  };
});


const storesById = new Map(storeList.map((store) => [store.id, store]));
for (const log of logs) {
  const store = storesById.get(log.storeId);
  if (store) { store.logs.push(log); }
}

const storeRenderer = L.canvas({ pane: 'storePane' });

// Smaller dots when zoomed out, so the county view isn't a solid blob.
function dotRadius(store) {
  const zoom = map.getZoom();
  const base = zoom < 11 ? 2.5 : zoom < 13 ? 4 : 6;
  return store.cat === 'grocery' ? base + 1 : base;
}

function refreshStore(store) {
  store.status = summarize(store.logs).status;
  const opacity = store.status === 'unknown' ? 0.35 : 1;
  store.marker.setStyle({ fillColor: STATUS_COLORS[store.status], fillOpacity: opacity, opacity });
}

for (const store of storeList) {
  store.marker = L.circleMarker([store.lat, store.lon], {
    renderer: storeRenderer,
    pane: 'storePane',
    radius: dotRadius(store),
    color: '#fff',
    weight: 1,
    fillColor: STATUS_COLORS[store.status],
    fillOpacity: 1,
    bubblingMouseEvents: false,
  })
    .bindTooltip(`<b>${store.name}</b><span class="tip-type">${STORE_LABELS[store.cat]}, ${store.addr}</span>`)
    .on('click', () => onStoreClick(store))
    .addTo(map);
  refreshStore(store);
}

map.on('zoomend', () => {
  for (const store of storeList) { store.marker.setRadius(dotRadius(store)); }
});

const storesByHood = new Map();
for (const store of storeList) {
  if (store.hood) {
    if (!storesByHood.has(store.hood)) { storesByHood.set(store.hood, []); }
    storesByHood.get(store.hood).push(store);
  }
}


// Picking a store

function statusText(summary) {
  if (summary.status === 'fresh') { return 'Sells fresh food'; }
  if (summary.status === 'none') { return 'No fresh food'; }
  return summary.total ? 'Reports disagree' : 'Not logged yet';
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

function listWords(words) {
  if (words.length < 2) { return words.join(''); }
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

function reachableBy(modes) {
  const ways = [...new Set(modes.map((mode) => ACCESS_LABELS[mode]).filter(Boolean))];
  return ways.length ? `Reachable ${listWords(ways)}` : '';
}

function mostCommon(list) {
  const counts = new Map();
  for (const value of list) { counts.set(value, (counts.get(value) || 0) + 1); }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

function selectStore(store) {
  selectedStore = store;
  const latlng = [store.lat, store.lon];
  const summary = summarize(store.logs);

  if (selectedRing) { selectedRing.remove(); }
  selectedRing = L.circleMarker(latlng, {
    pane: 'storePane',
    radius: 11,
    color: '#1a211d',
    weight: 2.5,
    fill: false,
    interactive: false,
  }).addTo(map);

  const logged = summary.total ? `, logged by ${summary.total}` : '';
  L.popup({ offset: [0, -6], autoPan: false })
    .setLatLng(latlng)
    .setContent(`<b>${store.name}</b><span class="tip-type">${statusText(summary)}${logged}</span>`)
    .openOn(map);

  if (currentView === 'check') { showCheckCard(store, summary); }
  if (currentView === 'shop') { showLogForm(store); }
}

function onStoreClick(store) {
  if (currentView === 'request') {
    placePin(L.latLng(store.lat, store.lon));
    return;
  }
  // From the home panel, a store click opens Check a store
  if (currentView === 'home') {
    lastOption = document.querySelector('.option[data-view="check"]');
    selectedStore = store;
    showView('check');
    return;
  }
  selectStore(store);
}

// Finding a store by name, for anyone who can't or would rather not use the map
const storesByLabel = new Map();
for (const store of storeList) {
  const label = `${store.name}, ${store.addr}`;
  if (!storesByLabel.has(label)) { storesByLabel.set(label, store); }
}
document.getElementById('store-list').innerHTML = [...storesByLabel.keys()]
  .map((label) => `<option value="${label}"></option>`)
  .join('');

for (const input of [document.getElementById('check-store'), document.getElementById('shop-store')]) {
  input.addEventListener('change', () => {
    const store = storesByLabel.get(input.value);
    if (!store) { return; }
    selectStore(store);
    map.flyTo([store.lat, store.lon], Math.max(map.getZoom(), 15));
  });
}

// Check a store

const checkCard = document.getElementById('check-card');

// Squares, green if they said the store sells fresh
// fruits or vegetables, gray if not. 
// At 10 or more, it rounds to "X out of 10" so the row stays short.
function freshTally(summary) {
  const rounded = summary.total >= 10;
  const out = rounded ? 10 : summary.total;
  const yes = rounded ? Math.round((summary.fresh / summary.total) * 10) : summary.fresh;
  const squares = '<span class="yes"></span>'.repeat(yes) + '<span class="no"></span>'.repeat(out - yes);
  const says = out === 1 ? 'says' : 'say';

  return `
    <div class="tally" aria-hidden="true">${squares}</div>
    <p class="note"><b>${yes} out of ${plural(out, 'neighbor', 'neighbors')}</b> ${says} it sells fresh fruits or vegetables</p>`;
}

function showCheckCard(store, summary) {
  const counts = (obj, labels) => Object.entries(obj)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => `${labels[key]} (${n})`)
    .join(', ');
  const items = counts(summary.items, { meat: 'Fresh meat', milk: 'Milk', eggs: 'Eggs' });
  const takes = counts(summary.takes, { snap: 'SNAP', wic: 'WIC' });
  const reach = reachableBy(summary.modes);

  let facts = '<p class="note">No one has logged this store yet.</p>';
  if (summary.total) {
      facts = `
      ${freshTally(summary)}
      <ul class="facts">
        ${summary.total >= 10 ? `<li>Logged by ${summary.total} neighbors</li>` : ''}
        ${items ? `<li>Also sells: ${items}</li>` : ''}
        ${takes ? `<li>Takes: ${takes}</li>` : ''}
        ${reach ? `<li>${reach}</li>` : ''}
        <li>Most get there ${MODE_LABELS[mostCommon(summary.modes)]}</li>
      </ul>`;
  }

  checkCard.innerHTML = `
    <p class="card-title">${store.name}</p>
    <p class="note">${STORE_LABELS[store.cat]}, ${store.addr}</p>
    ${facts}
    <button class="btn" type="button" id="check-log">Log this store</button>`;
  checkCard.hidden = false;

  document.getElementById('check-log').addEventListener('click', () => {
    lastOption = document.querySelector('.option[data-view="shop"]');
    showView('shop');
  });
}

// Log where you shop

const logForm = document.getElementById('log-form');
const logStore = document.getElementById('log-store');
const logThanks = document.getElementById('log-thanks');

function showLogForm(store) {
  logForm.reset();
  logStore.innerHTML = `<p class="card-title">${store.name}</p><p class="note">${STORE_LABELS[store.cat]}, ${store.addr}</p>`;
  logForm.hidden = false;
  logThanks.hidden = true;
}

// The browser checks the required questions before this runs.
// The button is off while saving, so a double click can't save twice.
logForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const store = selectedStore;
  const answers = new FormData(logForm);
  const button = logForm.querySelector('button[type="submit"]');
  button.disabled = true;
  let saved;
  try {
    saved = await addLog({
      storeId: store.id,
      fresh: answers.get('fresh'),
      items: answers.getAll('items'),
      takes: answers.getAll('takes'),
      mode: answers.get('mode'),
      time: answers.get('time'),
    });
  } catch {
    window.alert("Your answers didn't save. Check your connection and try again.");
    return;
  } finally {
    button.disabled = false;
  }
  store.logs.push(saved);
  refreshStore(store);
  updateArea();
  // Updates the popup with the new count. This also reopens the form,
  // so the thank-you note replaces it after.
  selectStore(store);

  logForm.hidden = true;
  document.getElementById('log-thanks-text').textContent =
    `Thanks! ${store.name} has now been logged by ${plural(store.logs.length, 'neighbor', 'neighbors')}.`;
  logThanks.hidden = false;
});

document.getElementById('log-again').addEventListener('click', () => {
  logThanks.hidden = true;
  clearStore();
  const input = document.getElementById('shop-store');
  input.value = '';
  input.focus();
});

// Request a store

const requestCard = document.getElementById('request-card');
const requestSubmit = document.getElementById('request-submit');
const requestThanks = document.getElementById('request-thanks');

const pinIcon = L.divIcon({ className: 'request-pin', html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 31] });

function within(latlng, list, toLatLng) {
  return list.filter((item) => map.distance(latlng, toLatLng(item)) <= MILE);
}

function placePin(latlng) {
  clearPin();
  requestPin = L.marker(latlng, { icon: pinIcon, keyboard: false, interactive: false }).addTo(map);

  const tract = tractAt(latlng.lng, latlng.lat);
  const near = within(latlng, storeList, (s) => [s.lat, s.lon]);
  const fresh = near.filter((s) => s.status === 'fresh').length;
  const asked = within(latlng, requests, (r) => [r.lat, r.lon]).length;

  document.getElementById('request-place').textContent = tract
    ? `Near ${tract.properties.hood}`
    : 'Outside Harris County';
  document.getElementById('request-nearby').textContent = tract
    ? `${plural(near.length, 'store', 'stores')} that take SNAP within 1 mile, ${fresh} logged as selling fresh food. ` +
    `${plural(asked, 'neighbor has', 'neighbors have')} asked for a store within a mile of here.`
    : 'Requests need to be inside Harris County.';
  requestSubmit.hidden = !tract;
  requestCard.hidden = false;
  requestThanks.hidden = true;
}

map.on('click', (e) => {
  if (currentView === 'request') { placePin(e.latlng); }
});

document.getElementById('request-center').addEventListener('click', () => placePin(map.getCenter()));

// The pin is rounded to about 100 meters, so a request can't point to someone's home.
requestSubmit.addEventListener('click', async () => {
  const { lat, lng } = requestPin.getLatLng();
  const tract = tractAt(lng, lat);
  requestSubmit.disabled = true;
  let saved;
  try {
    saved = await addRequest({
      lat: Math.round(lat * 1000) / 1000,
      lon: Math.round(lng * 1000) / 1000,
      hood: tract.properties.hood,
    });
  } catch {
    window.alert("Your request didn't save. Check your connection and try again.");
    return;
  } finally {
    requestSubmit.disabled = false;
  }
  requests.push(saved);
  const asked = within(L.latLng(saved.lat, saved.lon), requests, (r) => [r.lat, r.lon]).length;

  clearPin();
  requestCard.hidden = true;
  document.getElementById('request-thanks-text').textContent =
    `Thanks! ${plural(asked, 'neighbor has', 'neighbors have')} now asked for a store within a mile of there.`;
  requestThanks.hidden = false;
  updateArea();
});

// Neighborhood search
const hoods = new Map();
for (const feature of tracts.features) {
  const { hood } = feature.properties;
  if (!hoods.has(hood)) { hoods.set(hood, []); }
  hoods.get(hood).push(feature);
}

const hoodNames = [...hoods.keys()].sort((a, b) => a.localeCompare(b));
document.getElementById('hood-list').innerHTML = hoodNames
  .map((name) => `<option value="${name}"></option>`)
  .join('');

// Exact name first, then the first name that starts with or contains the text.
function matchHood(text) {
  const q = text.trim().toLowerCase();
  if (!q) { return null; }
  return hoodNames.find((n) => n.toLowerCase() === q) ||
    hoodNames.find((n) => n.toLowerCase().startsWith(q)) ||
    hoodNames.find((n) => n.toLowerCase().includes(q)) ||
    null;
}

const searchInput = document.getElementById('search-input');
const searchMessage = document.getElementById('search-message');

document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = matchHood(searchInput.value);
  if (!name) {
    searchMessage.textContent = searchInput.value.trim()
      ? `No neighborhood matches "${searchInput.value.trim()}". Try a name from the list.`
      : '';
    return;
  }
  searchMessage.textContent = '';
  searchInput.value = name;
  const bounds = L.geoJSON({ type: 'FeatureCollection', features: hoods.get(name) }).getBounds();
  map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
});

// Name the neighborhood at the middle of the map once zoomed in
const areaName = document.getElementById('area-name');
const areaBody = document.getElementById('area-body');

function updateArea() {
  const center = map.getCenter();
  const tract = map.getZoom() >= AREA_ZOOM ? tractAt(center.lng, center.lat) : null;
  if (!tract) {
    areaName.hidden = true;
    areaBody.textContent = 'Search for your neighborhood or zoom in on the map to see what neighbors have reported.';
    return;
  }
  const { hood } = tract.properties;
  const hoodStores = storesByHood.get(hood) || [];
  const logged = hoodStores.filter((s) => s.logs.length).length;
  const fresh = hoodStores.filter((s) => s.status === 'fresh').length;
  const asked = requests.filter((r) => r.hood === hood).length;

  let text = hoodStores.length
    ? `${plural(hoodStores.length, 'store', 'stores')} that take SNAP. `
    : 'No stores that take SNAP here yet. ';
  text += logged
    ? `${logged} logged, ${fresh} selling fresh food.`
    : 'None logged yet. Log where you shop to add one.';
  if (asked) { text += ` ${plural(asked, 'neighbor has', 'neighbors have')} asked for a new store.`; }

  areaName.hidden = false;
  areaName.textContent = hood;
  areaBody.textContent = text;
}

map.on('moveend', updateArea);
updateArea();