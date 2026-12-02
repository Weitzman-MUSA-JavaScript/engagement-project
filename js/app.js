import {
  startAnonymousSession,
  subscribeToIntersections,
  createIntersectionIdea,
  upvoteIntersection,
  getCurrentUserId,
} from './firebase.js';

const PHILADELPHIA_CENTER = [39.9526, -75.1636];
const INTERSECTIONS_PATH = './data/intersections.json';
const CITY_LIMITS_PATH = './data/city-limits.geojson';
const MAX_SEARCH_RESULTS = 8;
const SNAP_DISTANCE_METERS = 40;
const MIN_SNAP_ZOOM = 16;
const MAX_IDEAS_PER_BROWSER = 5;
const MAX_INTERVENTION_TYPES = 6;
const INTRO_SEEN_KEY = 'daylighting-intro-seen-v2';

function initializeIntroduction() {
  const overlay = document.querySelector('#intro-overlay');
  const slides = [...document.querySelectorAll('[data-intro-slide]')];
  const openButton = document.querySelector('#open-intro');
  const closeButton = document.querySelector('#intro-close');
  const dialog = overlay.querySelector('.intro-dialog');
  const pageContent = [...document.querySelectorAll('.skip-link, .site-header, main, .site-footer')];
  let activeSlide = 0;
  const finishButton = document.querySelector('[data-intro-finish]');
  let previousFocus = null;

  function showSlide(index, moveFocus = false) {
    activeSlide = Math.max(0, Math.min(index, slides.length - 1));
    slides.forEach((slide, slideIndex) => {
      slide.hidden = slideIndex !== activeSlide;
    });
    const heading = slides[activeSlide].querySelector('h2');
    overlay.setAttribute('aria-labelledby', heading.id);
    if (moveFocus) {
      dialog.scrollTop = 0;
      heading.focus({ preventScroll: true });
    }
  }

  function markIntroductionSeen() {
    try {
      localStorage.setItem(INTRO_SEEN_KEY, 'true');
    } catch (error) {
      console.warn('Could not save the introduction preference:', error);
    }
  }

  function closeIntroduction() {
    overlay.hidden = true;
    pageContent.forEach((element) => { element.inert = false; });
    document.body.classList.remove('intro-open');
    markIntroductionSeen();
    const target =
      previousFocus && previousFocus !== document.body
        ? previousFocus
        : openButton;
    if (target) target.focus();
  }

  function openIntroduction() {
    previousFocus = document.activeElement;
    overlay.hidden = false;
    pageContent.forEach((element) => { element.inert = true; });
    document.body.classList.add('intro-open');
    showSlide(0, true);
  }

  closeButton.addEventListener('click', closeIntroduction);
  overlay.querySelectorAll('[data-intro-next]').forEach((button) => {
    button.addEventListener('click', () => showSlide(activeSlide + 1, true));
  });
  overlay.querySelectorAll('[data-intro-previous]').forEach((button) => {
    button.addEventListener('click', () => showSlide(activeSlide - 1, true));
  });
  finishButton.addEventListener('click', closeIntroduction);
  openButton.addEventListener('click', openIntroduction);

  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeIntroduction();
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = [...overlay.querySelectorAll(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
    )].filter((element) => !element.closest('[hidden]'));

    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  let alreadySeen = false;
  try {
    alreadySeen = localStorage.getItem(INTRO_SEEN_KEY) === 'true';
  } catch (error) {
    console.warn('Could not read the introduction preference:', error);
  }

  if (!alreadySeen) openIntroduction();
}

initializeIntroduction();

const map = L.map('map', {
  scrollWheelZoom: true,
  minZoom: 9,
  maxZoom: 19,
  maxBounds: [[39.45, -75.8], [40.55, -74.45]],
  maxBoundsViscosity: 1,
}).setView(PHILADELPHIA_CENTER, 12);

const basemapStatus = document.querySelector('#basemap-status');

function addMapboxAttribution() {
  const mapboxLogo = L.control({ position: 'bottomleft' });
  mapboxLogo.onAdd = () => {
    const link = L.DomUtil.create('a', 'mapbox-brand');
    link.href = 'https://www.mapbox.com/';
    const logo = document.createElement('img');
    logo.src = './images/mapbox-logo.svg';
    logo.alt = 'Mapbox';
    logo.width = 88;
    logo.height = 23;
    link.append(logo);
    L.DomEvent.disableClickPropagation(link);
    return link;
  };
  mapboxLogo.addTo(map);

  function updateMapboxFeedback() {
    const link = map.getContainer().querySelector('.mapbox-feedback');
    const center = map.getCenter();
    if (link) link.href = 'https://apps.mapbox.com/feedback/#/' + center.lng + '/' + center.lat + '/' + map.getZoom();
  }
  map.on('moveend', updateMapboxFeedback);
  updateMapboxFeedback();
}

async function initializeBasemap() {
  let token = '';
  try {
    const response = await fetch('./data/mapbox-config.json');
    if (response.ok) {
      const config = await response.json();
      if (typeof config.publicToken === 'string' && config.publicToken.startsWith('pk.')) {
        token = config.publicToken;
      }
    }
  } catch (error) {
    console.warn('Could not load basemap configuration:', error);
  }

  if (!token) {
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      noWrap: true,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    basemapStatus.textContent = 'Mapbox is not configured; showing the OpenStreetMap basemap.';
    return;
  }

  const basemap = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/light-v11/tiles/512/{z}/{x}/{y}?access_token={accessToken}', {
    accessToken: token,
    tileSize: 512,
    zoomOffset: -1,
    maxZoom: 19,
    noWrap: true,
    attribution: '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <a class="mapbox-feedback" href="https://apps.mapbox.com/feedback/">Improve this map</a>',
  });
  basemap.on('tileerror', () => {
    basemapStatus.textContent = 'Some basemap tiles could not load. Check your connection or Mapbox token settings.';
  });
  basemap.on('loading', () => { basemapStatus.textContent = ''; });
  basemap.addTo(map);
  addMapboxAttribution();
}

initializeBasemap();

map.createPane('cityMask');
map.getPane('cityMask').style.zIndex = '350';
map.getPane('cityMask').style.pointerEvents = 'none';
const boundaryLayer = L.layerGroup().addTo(map);
const ideasLayer = L.layerGroup().addTo(map);
const ideaMarkers = new Map();
let highlightedIdeaId = null;
let cityPolygons = [];
let cityBounds = null;
let boundaryPromise = null;
let selectedMarker = null;
let selectedCoordinates = null;
let mapSelectionRequest = 0;
let mapSelectionPending = false;
let autoLocationName = '';
let unsubscribeIdeas = null;

const form = document.querySelector('#suggestion-form');
const submitButton = document.querySelector('#submit-suggestion');
const resetMapButton = document.querySelector('#reset-map');
const boundaryStatus = document.querySelector('#boundary-status');
const selectionStatus = document.querySelector('#selection-status');
const formStatus = document.querySelector('#form-status');
const ideasList = document.querySelector('#ideas-list');
const ideaCount = document.querySelector('#idea-count');
const suggestPanel = document.querySelector('#suggest-panel');
const ideasPanel = document.querySelector('#ideas-panel');
const showSuggest = document.querySelector('#show-suggest');
const showIdeas = document.querySelector('#show-ideas');
const formSelection = document.querySelector('#form-selection');
const formClear = document.querySelector('#clear-form-location');
const voteStatus = document.querySelector('#vote-status');
const searchArea = document.querySelector('#intersection-search');
const searchInput = document.querySelector('#intersection-query');
const searchStatus = document.querySelector('#search-status');
const searchResults = document.querySelector('#search-results');
let sessionReady = false;
let submitting = false;
const votedIdeas = new Set();
const pendingVotes = new Set();
const interventionOptions = document.querySelector('#intervention-options');
const interventionInputs = [...interventionOptions.querySelectorAll('input[name="intervention"]')];
const interventionCount = document.querySelector('#intervention-count');
const interventionLabels = new Map(interventionInputs.map((input) => [
  input.value,
  input.closest('label').textContent.trim(),
]));
// Preserve the category wording of older submissions without changing stored data.
interventionLabels.set('Planters or green stormwater infrastructure', 'Planters / Green Stormwater Infrastructure');

function clearFieldError(id, controls) {
  const error = document.getElementById(id);
  error.hidden = true;
  error.textContent = '';
  controls.forEach((control) => control.removeAttribute('aria-invalid'));
}

function showFieldError(id, message, control) {
  const error = document.getElementById(id);
  error.textContent = message;
  error.hidden = false;
  control.setAttribute('aria-invalid', 'true');
  control.focus();
}

function clearValidationErrors() {
  clearFieldError('location-error', [searchInput]);
  clearFieldError('intervention-error', interventionInputs);
  clearFieldError('address-error', [form.elements.homeAddress, form.elements.addressConsent]);
}

form.elements.homeAddress.addEventListener('input', () => clearFieldError('address-error', [form.elements.homeAddress, form.elements.addressConsent]));
form.elements.addressConsent.addEventListener('change', () => clearFieldError('address-error', [form.elements.homeAddress, form.elements.addressConsent]));

function setFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.style.color = isError ? '#a12626' : '#285b38';
}

function switchPanel(panel) {
  const showingIdeas = panel === 'ideas';
  if (!showingIdeas) highlightIdea(null);
  if (showingIdeas) {
    cancelMapSelection();
    closeIntersectionDropdown();
  }
  suggestPanel.hidden = showingIdeas;
  ideasPanel.hidden = !showingIdeas;
  showSuggest.setAttribute('aria-pressed', String(!showingIdeas));
  showIdeas.setAttribute('aria-pressed', String(showingIdeas));
}

showSuggest.addEventListener('click', () => switchPanel('suggest'));
showIdeas.addEventListener('click', () => switchPanel('ideas'));

function updateSubmitButton() {
  submitButton.disabled = !sessionReady || submitting || mapSelectionPending;
}

function validCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= 39.6 && latitude <= 40.2 &&
    longitude >= -75.4 && longitude <= -74.9;
}

// The local City Limits polygon is used for both map clicks and street search.
// Cache edge buckets by latitude to keep the first autocomplete search fast.
const ringCache = new WeakMap();

function indexRing(ring) {
  const bucketCount = 128;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const point of ring) {
    minLat = Math.min(minLat, point[1]);
    maxLat = Math.max(maxLat, point[1]);
  }
  const span = maxLat - minLat;
  const buckets = Array.from({ length: bucketCount }, () => []);
  const bucketFor = (latitude) => Math.max(0, Math.min(bucketCount - 1, Math.floor((latitude - minLat) / (span || 1) * bucketCount)));
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const low = bucketFor(Math.min(yi, yj));
    const high = bucketFor(Math.max(yi, yj));
    for (let b = low; b <= high; b += 1) {
      buckets[b].push([xi, yi, xj, yj]);
    }
  }
  const indexed = { minLat, maxLat, buckets, bucketFor };
  ringCache.set(ring, indexed);
  return indexed;
}

function ringContains(ring, longitude, latitude) {
  const indexed = ringCache.get(ring) || indexRing(ring);
  if (latitude < indexed.minLat || latitude > indexed.maxLat) return false;
  let inside = false;
  for (const [xi, yi, xj, yj] of indexed.buckets[indexed.bucketFor(latitude)]) {
    if ((yi > latitude) !== (yj > latitude)) {
      const crossing = (xj - xi) * (latitude - yi) / (yj - yi) + xi;
      if (longitude < crossing) inside = !inside;
    }
  }
  return inside;
}

function boundaryPolygons(data) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('Invalid City Limits data.');
  }
  const polygons = [];
  for (const feature of data.features) {
    const geometry = feature.geometry;
    if (geometry?.type === 'Polygon') polygons.push(geometry.coordinates);
    else if (geometry?.type === 'MultiPolygon') polygons.push(...geometry.coordinates);
  }
  if (!polygons.length) throw new Error('City Limits data has no polygons.');
  return polygons;
}

function pointInCity(polygons, latitude, longitude) {
  return validCoordinates(latitude, longitude) && polygons.some((polygon) => (
    ringContains(polygon[0], longitude, latitude) &&
    !polygon.slice(1).some((ring) => ringContains(ring, longitude, latitude))
  ));
}

// Even-odd fill leaves Philadelphia transparent, including shaded interior holes.
function cityMaskRings(polygons) {
  const world = [[-85, -180], [-85, 180], [85, 180], [85, -180], [-85, -180]];
  return [world, ...polygons.flatMap((polygon) => polygon.map((ring) =>
    ring.map(([longitude, latitude]) => [latitude, longitude]),
  ))];
}

function loadCityBoundary() {
  if (cityPolygons.length) return Promise.resolve(cityPolygons);
  if (!boundaryPromise) {
    boundaryPromise = fetch(CITY_LIMITS_PATH)
      .then((response) => {
        if (!response.ok) throw new Error('Could not load City Limits.');
        return response.json();
      })
      .then((data) => {
        const polygons = boundaryPolygons(data);
        const layer = L.geoJSON(data, {
          interactive: false,
          style: { color: '#263b73', weight: 2, opacity: 1, fill: false, smoothFactor: 0 },
        });
        const mask = L.polygon(cityMaskRings(polygons), {
          pane: 'cityMask',
          interactive: false,
          stroke: false,
          fill: true,
          fillRule: 'evenodd',
          fillColor: '#717b84',
          fillOpacity: 0.48,
          smoothFactor: 0,
        });
        boundaryLayer.clearLayers();
        mask.addTo(boundaryLayer);
        layer.addTo(boundaryLayer);
        layer.bringToBack();
        cityBounds = layer.getBounds();
        cityPolygons = polygons;
        boundaryStatus.textContent = '';
        return polygons;
      })
      .catch((error) => {
        boundaryStatus.textContent = 'City boundary could not load. Location selection will retry when you search or click.';
        throw error;
      })
      .finally(() => { boundaryPromise = null; });
  }
  return boundaryPromise;
}

function resetMapView() {
  cancelMapSelection();
  highlightIdea(null);
  if (cityBounds?.isValid()) {
    map.fitBounds(cityBounds, { padding: [18, 18], animate: false });
  } else {
    map.setView(PHILADELPHIA_CENTER, 12, { animate: false });
  }
}

resetMapButton.addEventListener('click', resetMapView);

function selectLocation(latitude, longitude, name = '') {
  if (!pointInCity(cityPolygons, latitude, longitude)) {
    setFormStatus('Choose an intersection within Philadelphia city limits.', true);
    return false;
  }
  clearFieldError('location-error', [searchInput]);
  selectedCoordinates = { lat: latitude, lng: longitude };

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
  }

  selectedMarker = L.marker([latitude, longitude], {
    icon: L.divIcon({ className: 'selected-map-marker', iconSize: [20, 20] }),
    interactive: false,
    keyboard: false,
  }).addTo(map);

  const locationText = name || latitude.toFixed(5) + ', ' + longitude.toFixed(5);
  selectionStatus.textContent = 'Selected location: ' + locationText + '.';
  formSelection.textContent = selectionStatus.textContent;
  if (name) {
    autoLocationName = name.slice(0, 120);
    form.elements.title.value = autoLocationName;
  } else if (autoLocationName && form.elements.title.value === autoLocationName) {
    form.elements.title.value = '';
    autoLocationName = '';
  }
  updateSubmitButton();
  return true;
}

function cancelMapSelection() {
  mapSelectionRequest += 1;
  if (mapSelectionPending) {
    mapSelectionPending = false;
    selectionStatus.textContent = formSelection.textContent;
    updateSubmitButton();
  }
}

function clearSelectedLocation() {
  cancelMapSelection();
  resetIntersectionSearch();
  selectedCoordinates = null;
  if (autoLocationName && form.elements.title.value === autoLocationName) form.elements.title.value = '';
  autoLocationName = '';

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
    selectedMarker = null;
  }

  selectionStatus.textContent = 'No location selected yet.';
  formSelection.textContent = selectionStatus.textContent;
  updateSubmitButton();
}

function mapSelectionMessage(message) {
  selectionStatus.textContent = selectedCoordinates
    ? message + ' Current selection unchanged.'
    : message;
}

map.on('click', async (event) => {
  if (submitting) return;
  cancelMapSelection();
  if (map.getZoom() < MIN_SNAP_ZOOM) {
    mapSelectionMessage('Zoom in closer to select an intersection.');
    return;
  }

  switchPanel('suggest');
  closeIntersectionDropdown();
  const request = ++mapSelectionRequest;
  mapSelectionPending = true;
  updateSubmitButton();
  selectionStatus.textContent = 'Finding the nearest intersection…';

  try {
    await loadIntersectionIndex();
    if (request !== mapSelectionRequest) return;
    if (!pointInCity(cityPolygons, event.latlng.lat, event.latlng.lng)) {
      mapSelectionMessage('Choose a location within Philadelphia city limits.');
      return;
    }
    const nearest = findNearestIntersection(snapNodes, event.latlng.lat, event.latlng.lng);
    if (!nearest) {
      mapSelectionMessage('No named intersection within 40 meters. Click closer to an intersection or search by street name.');
      return;
    }
    if (selectLocation(nearest.lat, nearest.lng, nearest.name)) {
      searchInput.value = nearest.name;
      searchStatus.textContent = 'Selected ' + nearest.name + '.';
      setFormStatus('');
    }
  } catch (error) {
    console.warn('Could not select an intersection:', error);
    if (request === mapSelectionRequest) {
      mapSelectionMessage('Could not load intersection data. Click again or try street-name search.');
    }
  } finally {
    if (request === mapSelectionRequest) {
      mapSelectionPending = false;
      updateSubmitButton();
    }
  }
});

formClear.addEventListener('click', clearSelectedLocation);

function selectFoundLocation(latitude, longitude, name = '') {
  if (selectLocation(latitude, longitude, name)) {
    map.setView([latitude, longitude], Math.max(map.getZoom(), 16), { animate: false });
    setFormStatus('');
    return true;
  }
  return false;
}

// Local, searchable copy of Philadelphia's Street Nodes dataset.
let intersectionIndex = null;
let snapNodes = [];
let indexPromise = null;
let dropdownMatches = [];
let activeOption = -1;
let searchRequested = false;

const STREET_WORDS = {
  STREET: 'ST', AVENUE: 'AVE', BOULEVARD: 'BLVD', ROAD: 'RD',
  DRIVE: 'DR', PLACE: 'PL', LANE: 'LN', COURT: 'CT',
  TERRACE: 'TER', PARKWAY: 'PKWY', HIGHWAY: 'HWY',
  EXPRESSWAY: 'EXPY', CIRCLE: 'CIR',
};
const DIRECTIONS = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
const intersectionCollator = new Intl.Collator('en', { numeric: true });

function normalizeStreet(value) {
  const words = value.toUpperCase().replace(/[.'’]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/);
  const normalized = words.map((word) => STREET_WORDS[word] || word);
  if (normalized.length > 1 && !Object.values(STREET_WORDS).includes(normalized[1])) {
    normalized[0] = DIRECTIONS[normalized[0]] || normalized[0];
  }
  return normalized.join(' ');
}

function displayIntersection(name) {
  return name.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function buildIntersectionIndex(data, polygons) {
  if (!Array.isArray(data?.columns) || !Array.isArray(data?.intersections)) {
    throw new Error('Invalid intersection dataset.');
  }
  const columns = ['node_id', 'name', 'lat', 'lng'].map((column) => data.columns.indexOf(column));
  if (columns.some((column) => column < 0)) throw new Error('Intersection dataset columns are missing.');
  const groups = new Map();
  const nodes = [];
  for (const row of data.intersections) {
    if (!Array.isArray(row)) continue;
    const [id, name, lat, lng] = columns.map((column) => row[column]);
    if (typeof name !== 'string' || !pointInCity(polygons, lat, lng)) continue;
    const sides = name.split(/\s*&\s*/).map(normalizeStreet);
    if (sides.length !== 2 || sides.some((side) => !side || /^DEAD END\b/.test(side))) continue;
    const key = [...sides].sort().join(' & ');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ id, name, lat, lng, sides });
    nodes.push({ id, name: displayIntersection(name), lat, lng });
  }
  const index = [];
  for (const rows of groups.values()) {
    // Retain real node coordinates; combine only nearby nodes with the same name.
    rows.sort((a, b) => a.id - b.id);
    const locations = [];
    for (const row of rows) {
      if (!locations.some((location) => Math.hypot(
        (location.lat - row.lat) * 111000,
        (location.lng - row.lng) * 85000,
      ) <= 60)) locations.push(row);
    }
    locations.sort((a, b) => b.lat - a.lat || a.lng - b.lng);
    locations.forEach((location, i) => {
      const name = displayIntersection(location.name);
      const label = locations.length > 1 ? name + ' — Location ' + (i + 1) + ' of ' + locations.length + ' (north to south)' : name;
      index.push({ ...location, name, label, words: location.sides.join(' ').split(' ') });
    });
  }
  if (index.length === 0) throw new Error('No usable intersections in the dataset.');
  return { index, nodes };
}

// Haversine distance in meters; both map clicks and nodes use WGS84 coordinates.
function intersectionDistance(latA, lngA, latB, lngB) {
  const radians = Math.PI / 180;
  const deltaLat = (latB - latA) * radians;
  const deltaLng = (lngB - lngA) * radians;
  const a = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latA * radians) * Math.cos(latB * radians) * Math.sin(deltaLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestIntersection(nodes, latitude, longitude) {
  let nearest = null;
  let nearestDistance = SNAP_DISTANCE_METERS;
  for (const node of nodes) {
    // Cheap bounding check avoids unnecessary distance calculations.
    if (Math.abs(node.lat - latitude) > 0.001 || Math.abs(node.lng - longitude) > 0.001) continue;
    const distance = intersectionDistance(latitude, longitude, node.lat, node.lng);
    if (distance <= nearestDistance) {
      nearest = node;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function loadIntersectionIndex() {
  if (intersectionIndex) return Promise.resolve(intersectionIndex);
  if (!indexPromise) {
    indexPromise = Promise.all([loadCityBoundary(), fetch(INTERSECTIONS_PATH)])
      .then(async ([polygons, response]) => {
        if (!response.ok) throw new Error('Could not load intersection data.');
        return buildIntersectionIndex(await response.json(), polygons);
      })
      .then(({ index, nodes }) => {
        intersectionIndex = index;
        snapNodes = nodes;
        return intersectionIndex;
      })
      .finally(() => { indexPromise = null; });
  }
  return indexPromise;
}

function streetScore(side, part) {
  const undirected = side.replace(/^[NSEW] /, '');
  if (side === part || undirected === part) return 0;
  if (side.startsWith(part) || undirected.startsWith(part)) return 1;
  const words = side.split(' ');
  return part.split(' ').every((token) => words.some((word) => word.startsWith(token))) ? 2 : Infinity;
}

function findIntersectionMatches(index, query) {
  const parts = query.split(/\s*(?:&|@)\s*|\s+and\s+/i).map(normalizeStreet).filter(Boolean);
  if (parts.length === 0 || parts.length > 2 || parts.join('').length < 2) return [];
  const scored = [];
  for (const location of index) {
    const [a, b] = location.sides;
    let score;
    if (parts.length === 2) {
      score = Math.min(
        streetScore(a, parts[0]) + streetScore(b, parts[1]),
        streetScore(b, parts[0]) + streetScore(a, parts[1]),
      );
    } else {
      score = Math.min(streetScore(a, parts[0]), streetScore(b, parts[0]));
      if (!Number.isFinite(score) && parts[0].split(' ').every((token) => location.words.some((word) => word.startsWith(token)))) {
        score = 3;
      }
    }
    if (Number.isFinite(score)) scored.push({ location, score });
  }
  scored.sort((a, b) => a.score - b.score || intersectionCollator.compare(a.location.label, b.location.label));
  return scored.slice(0, MAX_SEARCH_RESULTS).map((match) => match.location);
}

function closeIntersectionDropdown() {
  searchRequested = false;
  dropdownMatches = [];
  activeOption = -1;
  searchInput.setAttribute('aria-expanded', 'false');
  searchInput.removeAttribute('aria-activedescendant');
  searchResults.hidden = true;
  searchResults.replaceChildren();
}

function resetIntersectionSearch() {
  closeIntersectionDropdown();
  searchInput.value = '';
  searchStatus.textContent = '';
}

function setActiveOption(index) {
  if (!dropdownMatches.length) return;
  activeOption = (index + dropdownMatches.length) % dropdownMatches.length;
  [...searchResults.children].forEach((option, i) => {
    option.setAttribute('aria-selected', String(i === activeOption));
  });
  const option = searchResults.children[activeOption];
  searchInput.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

function chooseIntersection(location) {
  if (!location || submitting) return;
  cancelMapSelection();
  if (selectFoundLocation(location.lat, location.lng, location.name)) {
    closeIntersectionDropdown();
    searchInput.value = location.label;
    searchStatus.textContent = 'Selected ' + location.label + '.';
    searchInput.focus();
  }
}

function renderIntersectionMatches(matches) {
  searchResults.replaceChildren();
  activeOption = -1;
  searchInput.removeAttribute('aria-activedescendant');
  dropdownMatches = matches;
  matches.forEach((location, i) => {
    const option = document.createElement('li');
    option.id = 'intersection-option-' + i;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.textContent = location.label;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => chooseIntersection(location));
    searchResults.append(option);
  });
  searchResults.hidden = matches.length === 0;
  searchInput.setAttribute('aria-expanded', String(matches.length > 0));
  searchStatus.textContent = matches.length
    ? 'Showing ' + matches.length + ' matching intersections. Use the arrow keys and Enter, or select a result.'
    : 'No matching intersections. Try different street names.';
}

async function updateIntersectionMatches() {
  closeIntersectionDropdown();
  if (searchInput.value.trim().length < 2) {
    searchStatus.textContent = 'Type at least two characters.';
    return;
  }
  searchRequested = true;
  if (!intersectionIndex) searchStatus.textContent = 'Loading intersection data…';
  try {
    const index = await loadIntersectionIndex();
    // A later keystroke may have changed the query while the file was loading.
    if (!searchRequested || document.activeElement !== searchInput) return;
    renderIntersectionMatches(findIntersectionMatches(index, searchInput.value));
  } catch (error) {
    console.warn('Could not load local intersections:', error);
    if (searchRequested) searchStatus.textContent = 'Could not load intersections. Type again to retry or click a named intersection on the map.';
  }
}

searchInput.addEventListener('input', () => {
  clearFieldError('location-error', [searchInput]);
  cancelMapSelection();
  if (selectedCoordinates) {
    const query = searchInput.value;
    clearSelectedLocation();
    searchInput.value = query;
  }
  updateIntersectionMatches();
});

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (searchRequested || !searchResults.hidden) {
      event.preventDefault();
      closeIntersectionDropdown();
      searchStatus.textContent = '';
    }
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (searchInput.value.trim().length < 2) return;
    event.preventDefault();
    if (searchResults.hidden) {
      updateIntersectionMatches().then(() => {
        if (dropdownMatches.length) setActiveOption(event.key === 'ArrowDown' ? 0 : dropdownMatches.length - 1);
      });
    } else {
      const next = event.key === 'ArrowDown' ? activeOption + 1 : activeOption - 1;
      setActiveOption(activeOption < 0 && event.key === 'ArrowUp' ? dropdownMatches.length - 1 : next);
    }
  } else if (event.key === 'Enter' && !searchResults.hidden) {
    event.preventDefault();
    if (activeOption >= 0) chooseIntersection(dropdownMatches[activeOption]);
  } else if (event.key === 'Tab') {
    closeIntersectionDropdown();
  }
});

document.addEventListener('pointerdown', (event) => {
  if (!searchArea.contains(event.target)) closeIntersectionDropdown();
});

document.addEventListener('focusin', (event) => {
  if (!searchArea.contains(event.target)) closeIntersectionDropdown();
});

function getLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return 0;

  const key = 'daylighting-submission-count-' + uid;
  return Number.parseInt(localStorage.getItem(key) || '0', 10);
}

function incrementLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return;

  const key = 'daylighting-submission-count-' + uid;
  localStorage.setItem(key, String(getLocalSubmissionCount() + 1));
}

function selectedInterventionTypes() {
  return interventionInputs.filter((input) => input.checked)
    .map((input) => input.value);
}

function updateInterventionLimit() {
  const count = selectedInterventionTypes().length;
  const limitReached = count >= MAX_INTERVENTION_TYPES;

  interventionInputs.forEach((input) => {
    input.disabled = limitReached && !input.checked;
  });

  const message = `${count} of ${MAX_INTERVENTION_TYPES} selected.` +
    (limitReached ? ' Deselect an option to choose another.' : '');
  if (interventionCount.textContent !== message) {
    interventionCount.textContent = message;
  }
}

interventionOptions.addEventListener('change', () => {
  clearFieldError('intervention-error', interventionInputs);
  updateInterventionLimit();
});
window.addEventListener('pageshow', updateInterventionLimit);
updateInterventionLimit();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting || !sessionReady || mapSelectionPending) return;
  clearValidationErrors();
  setFormStatus('');

  if (!selectedCoordinates) {
    showFieldError('location-error', 'Select an intersection from the map or street-name suggestions.', searchInput);
    return;
  }

  if (getLocalSubmissionCount() >= MAX_IDEAS_PER_BROWSER) {
    setFormStatus('This browser has reached the five-suggestion limit.', true);
    formStatus.focus();
    return;
  }

  const title = form.elements.title.value.trim();
  const description = form.elements.description.value.trim();
  const interventionTypes = selectedInterventionTypes();
  const homeAddress = form.elements.homeAddress.value.trim();
  const addressConsent = form.elements.addressConsent.checked;

  if (interventionTypes.length === 0) {
    showFieldError('intervention-error', 'Select at least one intervention type.', interventionInputs[0]);
    return;
  }

  if (interventionTypes.length > MAX_INTERVENTION_TYPES) {
    showFieldError('intervention-error', 'Select no more than six intervention types.', interventionInputs.find((input) => input.checked) || interventionInputs[0]);
    return;
  }

  if (homeAddress && !addressConsent) {
    showFieldError('address-error', 'Check the consent box or remove the home address.', form.elements.addressConsent);
    return;
  }

  if (!homeAddress && addressConsent) {
    showFieldError('address-error', 'Enter a home address or uncheck the consent box.', form.elements.homeAddress);
    return;
  }

  if (!pointInCity(cityPolygons, selectedCoordinates.lat, selectedCoordinates.lng)) {
    showFieldError('location-error', 'Choose an intersection within Philadelphia city limits.', searchInput);
    return;
  }
  submitting = true;
  updateSubmitButton();
  submitButton.textContent = 'Submitting…';

  try {
    const privateResidencyDetails = homeAddress
      ? { homeAddress, addressConsent }
      : null;

    // The public suggestion and any private resident details are written in
    // one Firestore batch, so a failed private write cannot leave a partial
    // public submission behind.
    await createIntersectionIdea(
      {
        lat: selectedCoordinates.lat,
        lng: selectedCoordinates.lng,
        title,
        description,
        interventionTypes,
      },
      privateResidencyDetails,
    );

    incrementLocalSubmissionCount();
    form.reset();
    updateInterventionLimit();
    clearSelectedLocation();
    setFormStatus('Thank you. Your suggestion has been added to the map.');
    if (document.activeElement === document.body) formStatus.focus();
  } catch (error) {
    console.error('Could not complete suggestion submission:', error);
    setFormStatus(
      'We could not complete every part of your submission. Check your connection and Firebase rules. If this happened after saving the public suggestion, check the database before submitting again.',
      true,
    );
    if (document.activeElement === document.body) formStatus.focus();
  } finally {
    submitButton.textContent = 'Submit Suggestion';
    submitting = false;
    updateSubmitButton();
  }
});

function highlightIdea(id) {
  highlightedIdeaId = id;
  for (const [ideaId, marker] of ideaMarkers) {
    const active = ideaId === id;
    marker.setStyle({
      color: active ? '#263b73' : '#14566a',
      weight: active ? 5 : 3,
      fillColor: active ? '#c5d5ff' : '#56a7b7',
      fillOpacity: 1,
    });
    if (active) marker.bringToFront();
  }
  for (const card of ideasList.children) {
    card.classList.toggle('idea-highlighted', Boolean(id) && card.dataset.ideaId === id);
  }
}

function makeIdeaCard(idea) {
  const card = document.createElement('article');
  card.className = 'idea-card';
  card.tabIndex = -1;
  card.dataset.ideaId = idea.id;

  const title = document.createElement('h3');
  title.textContent = idea.title || 'Unnamed Intersection';
  card.append(title);

  const types = document.createElement('p');
  types.textContent = Array.isArray(idea.interventionTypes)
    ? idea.interventionTypes.map((type) => interventionLabels.get(type) ?? type).join(', ')
    : 'Intervention Not Specified';
  card.append(types);

  if (idea.description) {
    const description = document.createElement('p');
    description.textContent = idea.description;
    card.append(description);
  }

  const coordinates = document.createElement('p');
  coordinates.className = 'idea-meta';
  coordinates.textContent =
    Number(idea.lat).toFixed(4) + ', ' + Number(idea.lng).toFixed(4);
  card.append(coordinates);

  const actions = document.createElement('div');
  actions.className = 'idea-actions';

  const count = document.createElement('span');
  count.className = 'idea-meta';
  count.textContent = (Number(idea.upvotes) || 0) + ' upvotes';
  actions.append(count);

  if (validCoordinates(idea.lat, idea.lng)) {
    const viewButton = document.createElement('button');
    viewButton.className = 'vote-button';
    viewButton.type = 'button';
    viewButton.dataset.action = 'view';
    viewButton.textContent = 'View on Map';
    viewButton.setAttribute('aria-label', 'View on Map: ' + title.textContent);
    viewButton.addEventListener('click', () => {
      highlightIdea(idea.id);
      map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16), { animate: false });
      voteStatus.textContent = 'Map centered on ' + title.textContent + '.';
      document.querySelector('#map').scrollIntoView({ block: 'nearest' });
      document.querySelector('#map').focus({ preventScroll: true });
    });
    actions.append(viewButton);
  }

  const voteButton = document.createElement('button');
  voteButton.className = 'vote-button';
  voteButton.type = 'button';
  voteButton.dataset.action = 'vote';
  voteButton.setAttribute('aria-disabled', String(votedIdeas.has(idea.id) || pendingVotes.has(idea.id)));
  voteButton.textContent = votedIdeas.has(idea.id) ? 'Supported' : pendingVotes.has(idea.id) ? 'Saving…' : 'Support this Idea';
  voteButton.setAttribute('aria-label', voteButton.textContent + ': ' + title.textContent);
  voteButton.addEventListener('click', async () => {
    if (pendingVotes.has(idea.id) || votedIdeas.has(idea.id)) return;
    pendingVotes.add(idea.id);
    voteButton.setAttribute('aria-disabled', 'true');
    voteButton.textContent = 'Saving…';
    voteButton.setAttribute('aria-label', 'Saving support for ' + title.textContent);

    try {
      await upvoteIntersection(idea.id);
      votedIdeas.add(idea.id);
      voteStatus.textContent = 'Thank you for supporting ' + title.textContent + '.';
    } catch (error) {
      console.error('Could not record vote:', error);
      voteButton.setAttribute('aria-disabled', 'false');
      voteButton.textContent = 'Try Again';
      voteStatus.textContent = error.code === 'permission-denied'
        ? 'You may already have supported this idea.'
        : 'Could not record your support. Please try again.';
    } finally {
      pendingVotes.delete(idea.id);
      const currentCard = [...ideasList.children].find((element) => element.dataset.ideaId === idea.id);
      const currentButton = currentCard?.querySelector('[data-action="vote"]');
      if (currentButton) {
        currentButton.setAttribute('aria-disabled', String(votedIdeas.has(idea.id)));
        currentButton.textContent = votedIdeas.has(idea.id) ? 'Supported' : 'Try Again';
        currentButton.setAttribute('aria-label', currentButton.textContent + ': ' + title.textContent);
      }
    }
  });
  actions.append(voteButton);
  card.append(actions);

  return card;
}

function renderIdeas(ideas) {
  const focused = document.activeElement;
  const focusedId = focused?.closest('.idea-card')?.dataset.ideaId;
  const focusedAction = focused?.dataset.action;
  ideasLayer.clearLayers();
  ideaMarkers.clear();
  ideasList.replaceChildren();
  ideaCount.textContent = String(ideas.length);
  ideaCount.setAttribute('aria-label', ideas.length + ' community suggestions');

  if (ideas.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'muted';
    emptyMessage.textContent = 'No suggestions yet. Be the first to add one!';
    ideasList.append(emptyMessage);
    return;
  }

  ideas.forEach((idea) => {
    if (validCoordinates(idea.lat, idea.lng)) {
      const marker = L.circleMarker([idea.lat, idea.lng], {
        radius: Math.min(10 + Math.sqrt(Math.max(0, Number(idea.upvotes) || 0)), 20),
        bubblingMouseEvents: false,
        color: '#14566a',
        weight: 3,
        fillColor: '#56a7b7',
        fillOpacity: 1,
      }).addTo(ideasLayer);

      const tooltip = document.createElement('span');
      tooltip.textContent = (idea.title || 'Community Suggestion') + ' — ' + (Number(idea.upvotes) || 0) + ' upvotes';
      ideaMarkers.set(idea.id, marker);
      marker.bindTooltip(tooltip);
      marker.on('click', () => {
        switchPanel('ideas');
        highlightIdea(idea.id);
        map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16), { animate: false });
        const card = [...ideasList.children].find((element) => element.dataset.ideaId === idea.id);
        card?.focus();
      });
    }

    ideasList.append(makeIdeaCard(idea));
  });
  highlightIdea(ideaMarkers.has(highlightedIdeaId) ? highlightedIdeaId : null);
  if (focusedId && !ideasPanel.hidden) {
    const card = [...ideasList.children].find((element) => element.dataset.ideaId === focusedId);
    const button = focusedAction && card?.querySelector('[data-action="' + focusedAction + '"]');
    if (button && !button.disabled) button.focus({ preventScroll: true });
    else card?.focus({ preventScroll: true });
  }
}

async function initializeApp() {
  try {
    await startAnonymousSession();
    sessionReady = true;
    updateSubmitButton();

    unsubscribeIdeas = subscribeToIntersections(
      renderIdeas,
      (error) => {
        console.error('Firestore subscription failed:', error);
        ideasList.textContent =
          'Could not load suggestions. Check the Firebase configuration and Firestore rules.';
      },
    );
  } catch (error) {
    console.error('Firebase initialization failed:', error);
    ideasList.textContent =
      'The app could not connect to Firebase. Follow the setup instructions in README-SETUP.md.';
    setFormStatus('Firebase is not configured yet.', true);
  }
}

window.addEventListener('beforeunload', () => {
  if (typeof unsubscribeIdeas === 'function') {
    unsubscribeIdeas();
  }
});

// Load the boundary immediately, independently of Firebase. Keep the user's view if they have already moved the map.
let mapMoved = false;
map.once('movestart', () => { mapMoved = true; });
loadCityBoundary().then(() => {
  if (!mapMoved) resetMapView();
}).catch((error) => console.warn('Could not display city boundary:', error));

initializeApp();
