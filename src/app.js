import { defaultSession, decodeSession, shareUrl, validLocation } from './session.js';
import { createIsochrone, sharedArea, restaurantsInside } from './spatial.js';
import { fetchRestaurants, cleanRestaurants, parseCSV } from './data.js';
import { createOutdoorLayer } from './outdoors.js';

const $ = (id) => document.getElementById(id);
const L = window.L;
const turf = window.turf;
let session = decodeSession(location.hash);
let activePerson = !validLocation(session.a) ? 'a' : !validLocation(session.b) ? 'b' : null;
let controller = null;
let revision = 0;
let overlap = null;
let allResults = [];
let importedRestaurants = null;
let resultSource = 'NYC Open Data';
let shown = 50;
const colors = { a: '#346bc0', b: '#b75c29', shared: '#176b4b' };

const map = L.map('map', { preferCanvas: true, minZoom: 8 }).setView([40.727, -73.98], 12);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

// Keep origin markers above the two polygons and restaurant points.
map.createPane('origins');
map.getPane('origins').style.zIndex = 650;
const areaLayers = L.layerGroup().addTo(map);
const restaurantLayers = L.layerGroup().addTo(map);
const originLayers = L.layerGroup().addTo(map);
const outdoors = createOutdoorLayer({ map, L, turf });
document.querySelector('.panel').appendChild(
  document.querySelector('.settings'),
);

function status(message, isError = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', isError);
}

function setActive(who) {
  if (session.people === 1 && who === 'b') who = null;
  activePerson = who;
  for (const id of ['a', 'b']) $('pick-' + id).setAttribute('aria-pressed', String(who === id));
  $('map-tip').textContent = who
    ? 'Click the map to choose Participant ' + who.toUpperCase() + "'s location."
    : 'Select “Pick on map” beside a participant to change their starting point.';
  map.getContainer().style.cursor = who ? 'crosshair' : '';
}

function setMethod() {
  session.method = 'preview';
  $('method').value = 'preview';
  const network = session.method === 'network';
  $('key-panel').hidden = !network;
  $('analysis-chip').textContent = network ? 'NETWORK ISOCHRONES' : 'APPROXIMATE PREVIEW';
  $('analysis-chip').classList.toggle('network', network);
  $('method-note').textContent = network
    ? 'Uses estimated network travel time from OpenRouteService. Transit schedules and live traffic are not included.'
    : 'Preview circles do not account for streets, water, traffic or other barriers.';
}

function updateOriginLayers() {
  originLayers.clearLayers();

  for (const who of participantIds()) {
    const person = session[who];
    const valid = validLocation(person);
    $('location-' + who).textContent = valid
      ? person.lat.toFixed(5) + ', ' + person.lng.toFixed(5)
      : 'Choose a location on the map or enter NYC coordinates.';
    if (!valid) continue;
    L.circleMarker([person.lat, person.lng], {
      pane: 'origins', radius: 14, color: '#fff', weight: 3, fillColor: colors[who], fillOpacity: 1,
      bubblingMouseEvents: false,
    }).bindTooltip(who.toUpperCase(), {
      permanent: true, direction: 'center', className: 'origin-label', opacity: 1,
    }).addTo(originLayers);
  }
}

function applySessionToControls() {
  syncPeopleMode();
  for (const who of participantIds()) {
    const person = session[who];
    $('lat-' + who).value = person.lat ?? '';
    $('lng-' + who).value = person.lng ?? '';
    $('mode-' + who).value = person.mode;
    $('time-' + who).value = String(person.time);
  }
  $('method').value = session.method;
  $('grade').value = session.grade;
  setMethod();
  updateOriginLayers();
  setActive(activePerson);
}

function fitOrigins() {
  const coords = participantIds().filter((who) => validLocation(session[who]))
    .map((who) => [session[who].lat, session[who].lng]);
  if (coords.length) map.fitBounds(coords, { padding: [60, 60], maxZoom: 14 });
}

function clearRestaurants(message = 'Restaurants will appear after an overlapping area is calculated.') {
  restaurantLayers.clearLayers();
  $('result-list').replaceChildren();
  $('count').textContent = '—';
  $('result-info').textContent = message;
  $('more').hidden = true;
  $('selection').hidden = true;
}

function invalidate(message = 'Preferences changed. Find the common dining area again.') {
  outdoors.clear(); // NEW LINE

  revision++;
  if (controller) controller.abort();

  controller = null;
  $('calculate').disabled = false;
  overlap = null;
  allResults = [];
  areaLayers.clearLayers();
  clearRestaurants();
  status(message);
}

function readCoordinates(who) {
  const lat = $('lat-' + who).value.trim();
  const lng = $('lng-' + who).value.trim();
  const person = session[who];
  person.lat = lat ? Number(lat) : null;
  person.lng = lng ? Number(lng) : null;
  if (validLocation(person)) {
    person.lat = Number(person.lat.toFixed(5));
    person.lng = Number(person.lng.toFixed(5));
  }
  invalidate(validLocation(person) ? 'Location updated. Find the common dining area when ready.' : 'Enter both coordinates within the NYC study extent.');
  updateOriginLayers();
}

for (const who of ['a', 'b']) {
  $('pick-' + who).addEventListener('click', () => {
    setActive(who);
    map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  for (const name of ['lat', 'lng']) $(name + '-' + who).addEventListener('change', () => readCoordinates(who));
  $('mode-' + who).addEventListener('change', (e) => { session[who].mode = e.target.value; invalidate(); });
  $('time-' + who).addEventListener('change', (e) => { session[who].time = Number(e.target.value); invalidate(); });
}

map.on('click', (e) => {
  if (!activePerson) return;
  const who = activePerson;
  const point = { lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) };
  if (!validLocation(point)) {
    status('Please choose a location in the NYC study extent.', true);
    return;
  }
  Object.assign(session[who], point);
  $('lat-' + who).value = point.lat;
  $('lng-' + who).value = point.lng;
  invalidate('Participant ' + who.toUpperCase() + ' added.');
  updateOriginLayers();
  setActive(!validLocation(session.a) ? 'a' : !validLocation(session.b) ? 'b' : null);
});

$('method').addEventListener('change', (e) => {
  session.method = e.target.value;
  setMethod();
  invalidate();
});

function addArea(polygon, kind) {
  return L.geoJSON(polygon, {
    interactive: false,
    style: {
      color: colors[kind], weight: kind === 'shared' ? 2.4 : 1.5,
      fillColor: colors[kind], fillOpacity: kind === 'shared' ? 0.42 : 0.17,
      dashArray: session.method === 'preview' && kind !== 'shared' ? '5 4' : undefined,
    },
  }).addTo(areaLayers);
}

function renderCuisineOptions() {
  const options = [...new Set(allResults.map((r) => r.cuisine))].sort((a, b) => a.localeCompare(b));
  // Preserve a preference included in a shared link even if it has no matches.
  if (session.cuisine && !options.includes(session.cuisine)) options.push(session.cuisine);
  const select = $('cuisine');
  select.replaceChildren(new Option('All cuisines', ''), ...options.map((s) => new Option(s, s)));
  select.value = session.cuisine;
}

function restaurantPopup(r) {
  // Restaurant names and addresses from external data are always rendered as text,
  // not interpolated as HTML.
  const el = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = r.name;
  el.append(title);
  for (const line of [r.cuisine, r.address + (r.borough ? ', ' + r.borough : ''),
    r.grade ? 'Recorded grade: ' + r.grade + ' (' + r.gradeDate + ')' : 'No dated grade available']) {
    const p = document.createElement('p');
    p.textContent = line;
    p.style.margin = '5px 0';
    el.append(p);
  }
  return el;
}

function filteredResults() {
  return allResults.filter((r) =>
    (!session.cuisine || r.cuisine === session.cuisine) &&
    (!session.grade || (session.grade === 'unknown' ? !['A', 'B', 'C'].includes(r.grade) : r.grade === session.grade)),
  ).sort((a, b) => a.name.localeCompare(b.name));
}

function showSelection(r) {
  const el = $('selection');
  el.textContent = 'Selected: ' + r.name + ' · ' + r.cuisine + ' · ' + r.address + ' · ' + (r.grade ? 'Recorded grade ' + r.grade : 'No dated grade');
  el.hidden = false;
}

function renderResults() {
  if (!overlap) return;
  const matches = filteredResults();
  restaurantLayers.clearLayers();
  $('result-list').replaceChildren();
  $('selection').hidden = true;
  $('count').textContent = matches.length.toLocaleString();
  const source = resultSource;
  $('result-info').textContent = matches.length
    ? matches.length.toLocaleString() + ' of ' + allResults.length.toLocaleString() + ' unique restaurants in the shared area (' + source + '). Select a result to locate it.'
    : 'No restaurants match your current filters in the shared area.';
  const markers = new Map();
  for (const r of matches) {
    const marker = L.circleMarker([r.lat, r.lng], {
      radius: 4.5, color: '#fff', weight: 1, fillColor: colors.shared, fillOpacity: 0.95,
      bubblingMouseEvents: false,
    }).bindPopup(() => restaurantPopup(r)).addTo(restaurantLayers);
    marker.on('click', () => showSelection(r));
    markers.set(r.id, marker);
  }
  for (const r of matches.slice(0, shown)) {
    const li = document.createElement('li');
    li.className = 'restaurant';
    const button = document.createElement('button');
    button.textContent = r.name;
    const detail = document.createElement('small');
    detail.textContent = [r.cuisine, r.address].filter(Boolean).join(' · ');
    button.append(detail);
    button.addEventListener('click', () => {
      map.setView([r.lat, r.lng], Math.max(map.getZoom(), 16));
      markers.get(r.id).openPopup();
      showSelection(r);
      map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const badge = document.createElement('span');
    badge.className = 'grade';
    badge.textContent = r.grade || 'N/A';
    badge.title = r.gradeDate ? 'Recorded ' + r.gradeDate : 'No dated grade';
    li.append(button, badge);
    $('result-list').append(li);
  }
  $('more').hidden = matches.length <= shown;
}

async function calculate(useExampleSnapshot = false) {
  if (
    !validLocation(session.a) ||
    (session.people === 2 && !validLocation(session.b))
  ) {
    status(
      session.people === 1
        ? 'Please choose your starting location.'
        : 'Please choose starting locations for both participants.',
      true,
    );
    return;
  }
  const key = $('api-key').value.trim();
  if (session.method === 'network' && !key) {
    status('Enter your OpenRouteService API key, or choose Preview to test the interface.', true);
    $('api-key').focus();
    return;
  }
  invalidate();
  const job = revision;
  const requestController = new AbortController();
  controller = requestController;
  const signal = requestController.signal;
  $('calculate').disabled = true;
  status(session.method === 'network' ? 'Calculating network isochrones…' : 'Calculating approximate areas…');
  const snapshot = structuredClone(session);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; requestController.abort(); }, 90000);
  try {
    const areas = await Promise.all(
      (snapshot.people === 1 ? ['a'] : ['a', 'b'])
        .map((who) => createIsochrone(
          snapshot[who],
          snapshot.method,
          key,
          turf,
          signal,
        )),
    );

    if (job !== revision) return;

    map.fitBounds(
      L.geoJSON(turf.featureCollection(areas)).getBounds(),
      { padding: [34, 34] },
    );

    if (snapshot.people === 1) {
      overlap = areas[0];
    } else {
      addArea(areas[0], 'a');
      addArea(areas[1], 'b');
      overlap = sharedArea(areas[0], areas[1], turf);
    }

    if (!overlap) {
      status('No common area. Try increasing travel time.');
      return;
    }

    addArea(overlap, 'shared');

    void outdoors.load(overlap);

    status('Accessible area found. Loading destinations...');
    let candidates;
    let source;
    if (importedRestaurants) {
      candidates = importedRestaurants;
      source = 'imported CSV';
    } else if (useExampleSnapshot && snapshot.people === 2) {
      const response = await fetch('./data/example-inspections.json', { signal });
      if (!response.ok) throw new Error('Example data unavailable. Press Find common dining area to use the live source.');
      candidates = cleanRestaurants(await response.json());
      source = 'NYC Open Data example snapshot, Dec 18, 2026';
    } else {
      candidates = await fetchRestaurants(turf.bbox(overlap), signal, (total) => {
        if (job === revision) status('Loading inspection records… ' + total.toLocaleString());
      });
      source = 'NYC Open Data live API';
    }
    if (job !== revision) return;
    resultSource = source;
    allResults = restaurantsInside(candidates, overlap, turf);
    renderCuisineOptions();
    shown = 50;
    renderResults();
    status((snapshot.method === 'preview' ? 'Approximate shared area: ' : 'Estimated network shared area: ') +
      (turf.area(overlap) / 1e6).toFixed(2) + ' km². ' + allResults.length.toLocaleString() + ' restaurants found.');
    if (!allResults.length) $('result-info').textContent = 'No restaurants found in the shared area. Try a different time or location.';
  } catch (error) {
    if (job !== revision) return;
    if (error.name === 'AbortError' && !timedOut) return;
    const message = timedOut ? 'The request timed out. Please try again or use an exported NYC CSV.' : error.message;
    status(message, true);
    if (overlap) clearRestaurants('The shared area is ready, but restaurants could not be loaded. Import the official CSV below or retry.');
  } finally {
    clearTimeout(timer);
    if (job === revision) {
      controller = null;
      $('calculate').disabled = false;
    }
  }
}

$('calculate').addEventListener('click', () => calculate());
$('cuisine').addEventListener('change', (e) => { session.cuisine = e.target.value; shown = 50; renderResults(); });
$('grade').addEventListener('change', (e) => { session.grade = e.target.value; shown = 50; renderResults(); });
$('more').addEventListener('click', () => { shown += 50; renderResults(); });

$('example').addEventListener('click', () => {
  invalidate();
  session = defaultSession();
  Object.assign(session.a, { lat: 40.73586, lng: -73.99108, time: 15 });
  Object.assign(session.b, { lat: 40.73082, lng: -73.99733, time: 15 });
  activePerson = null;
  $('cuisine').replaceChildren(new Option('All cuisines', ''));
  applySessionToControls();
  fitOrigins();
  status('Example locations added. Calculating a preview…');
  calculate(true);
});

$('reset').addEventListener('click', () => {
  invalidate('Choose starting locations for A and B.');
  session = defaultSession();
  activePerson = 'a';
  $('api-key').value = '';
  $('cuisine').replaceChildren(new Option('All cuisines', ''));
  applySessionToControls();
  map.setView([40.727, -73.98], 12);
  history.replaceState(null, '', location.pathname + location.search);
});

$('csv').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  $('data-status').textContent = 'Reading CSV…';
  try {
    importedRestaurants = cleanRestaurants(parseCSV(await file.text()));
    $('data-status').textContent = importedRestaurants.length.toLocaleString() + ' unique restaurant locations loaded from CSV.';
    $('clear-csv').hidden = false;
    invalidate('CSV loaded. Calculate the shared area to use the imported restaurant data.');
  } catch (error) {
    $('data-status').textContent = 'CSV error: ' + error.message;
  }
});
$('clear-csv').addEventListener('click', () => {
  importedRestaurants = null;
  $('csv').value = '';
  $('clear-csv').hidden = true;
  $('data-status').textContent = 'Using NYC Open Data API.';
  invalidate('Live source restored. Calculate the shared area again.');
});

async function copySession() {
  const input = $('share-url');
  try {
    await navigator.clipboard.writeText(input.value);
    $('copy-status').textContent = 'Copied. Send the link to your friend.';
  } catch {
    input.focus();
    input.select();
    $('copy-status').textContent = 'Select the URL and press Ctrl+C (Windows) or Command+C (Mac).';
  }
}
$('share').addEventListener('click', () => {
  $('share-url').value = shareUrl(session, location.href);
  // Saving explicitly updates the local address too, so refresh preserves the snapshot.
  history.replaceState(null, '', $('share-url').value);
  $('copy-status').textContent = '';
  $('share-dialog').showModal();
});
$('copy-url').addEventListener('click', copySession);
applySessionToControls();
fitOrigins();
if (validLocation(session.a) || validLocation(session.b)) status('Shared session loaded. Add or edit preferences, then calculate.');

function setupAddressSearch(who) {
  const input = $('address-' + who);
  const button = $('search-' + who);
  const matches = $('matches-' + who);

  let results = [];

  async function searchAddress() {
    const address = input.value.trim();

    if (!address) {
      status('Please enter an NYC address.', true);
      return;
    }

    button.disabled = true;
    button.textContent = 'Searching...';
    matches.hidden = true;

    try {
      const url =
        'https://geosearch.planninglabs.nyc/v2/search?text=' +
        encodeURIComponent(address) +
        '&size=5';

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error('Address service unavailable');
      }

      const data = await response.json();

      results = (data.features || []).filter((feature) => {
        if (feature.geometry?.type !== 'Point') {
          return false;
        }

        const [lng, lat] = feature.geometry.coordinates;

        return validLocation({ lat, lng });
      });

      if (!results.length) {
        status('No matching NYC address found.', true);
        return;
      }

      matches.replaceChildren(
        new Option('Select an address', ''),
      );

      results.forEach((result, index) => {
        matches.add(
          new Option(result.properties.label, index),
        );
      });

      matches.hidden = false;

      status('Select the correct address from the results.');
    } catch (error) {
      status('Unable to search for this address. Please try again.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Search';
    }
  }

  matches.addEventListener('change', () => {
    if (matches.value === '') return;

    const result = results[Number(matches.value)];
    const [lng, lat] = result.geometry.coordinates;

    Object.assign(session[who], {
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    });

    $('lat-' + who).value = session[who].lat;
    $('lng-' + who).value = session[who].lng;

    input.value = result.properties.label;
    matches.hidden = true;

    invalidate();
    updateOriginLayers();

    $('location-' + who).textContent =
      result.properties.label;

    map.setView([lat, lng], 15);

    setActive(
      !validLocation(session.a)
        ? 'a' :
          !validLocation(session.b) ? 'b' : null,
    );

    status('Address successfully selected.');
  });

  button.addEventListener('click', searchAddress);

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      searchAddress();
    }
  });
}

setupAddressSearch('a');
setupAddressSearch('b');
function participantIds() {
  return session.people === 1 ? ['a'] : ['a', 'b'];
}

function syncPeopleMode() {
  const solo = session.people === 1;

  $('people-count').value = solo ? '1' : '2';

  document.querySelector('.participant.b').hidden = solo;

  $('title-a').textContent = solo
    ? 'Your location'
    : 'Participant A';

  $('calculate').textContent = solo
    ? 'Find nearby destinations'
    : 'Find common meeting area';

  for (const who of ['a', 'b']) {
    const swatch = document.querySelector('.legend .swatch.' + who);
    if (swatch) swatch.parentElement.hidden = solo;
  }

  const shared = document.querySelector('.legend .swatch.shared');

  if (shared) {
    shared.parentElement.replaceChildren(
      shared,
      document.createTextNode(solo ? 'Accessible area' : 'Shared area'),
    );
  }
}

$('people-count').addEventListener('change', (e) => {
  session.people = Number(e.target.value);

  invalidate();
  syncPeopleMode();
  updateOriginLayers();

  setActive(
    !validLocation(session.a)
      ? 'a' :
      session.people === 2 && !validLocation(session.b)
        ? 'b' :
        null,
  );

  fitOrigins();
});

syncPeopleMode();
