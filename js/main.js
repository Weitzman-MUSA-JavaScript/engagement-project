import { getRail } from './rail.js';
import { isFirebaseConfigured } from './firebase-config.js';
import {
  connectFirebase,
  listenToStationSignals,
  submitStationSignal,
} from './firebase-client.js';

const stationSearchForm = document.querySelector('#station-search-form');
const stationSearchInput = document.querySelector('#station-search');
const stationOptions = document.querySelector('#station-options');
const searchFeedback = document.querySelector('#search-feedback');
const stationPanel = document.querySelector('#station-panel');
const backButton = document.querySelector('#back-button');
const stationName = document.querySelector('#station-name');
const stationCodes = document.querySelector('#station-codes');
const signalCard = document.querySelector('#signal-card');
const signalTitle = document.querySelector('#signal-title');
const reportButton = document.querySelector('#report-button');
const reportFeedback = document.querySelector('#report-feedback');
const signalSummary = document.querySelector('#signal-summary');
const activityBars = document.querySelector('#activity-bars');
const activityTimeLabels = document.querySelector('#activity-time-labels');
const activitySummary = document.querySelector('#activity-summary');
const activityUpdated = document.querySelector('#activity-updated');
const prototypeNote = document.querySelector('#prototype-note');
const systemStatusPanel = document.querySelector('#system-status-panel');
const systemStatusEmpty = document.querySelector('#system-status-empty');
const systemDisruptionList = document.querySelector('#system-disruption-list');
const systemStatusUpdated = document.querySelector('#system-status-updated');

const activityBucketMs = 15 * 60 * 1000;
const chartWindowMs = 6 * 60 * 60 * 1000;
const chartBucketCount = chartWindowMs / activityBucketMs + 1;
const disruptionPulseLayerId = 'rail-disruption-pulse';
const disruptionCoreLayerId = 'rail-disruption-core';
const disruptionColor = '#d71920';
const defaultStationColor = '#748477';
const stationColorByName = {
  'red': '#d42e12',
  'green': '#009645',
  'yellow': '#fa9e0d',
  'brown': '#9D5B25',
  'blue': '#005ec4',
  'purple': '#9900aa',
  'gray': defaultStationColor,
  'blue-brown': '#005ec4',
  'blue-gray': '#005ec4',
  'blue-green': '#005ec4',
  'green-blue': '#009645',
  'green-green': '#009645',
  'green-purple-brown': '#009645',
  'green-yellow': '#009645',
  'purple-blue': '#9900aa',
  'purple-gray': '#9900aa',
  'purple-yellow': '#9900aa',
  'red-blue': '#d42e12',
  'red-brown': '#d42e12',
  'red-gray': '#d42e12',
  'red-green': '#d42e12',
  'red-purple-yellow': '#d42e12',
  'red-yellow': '#d42e12',
  'red-yellow-brown': '#d42e12',
  'yellow-blue': '#fa9e0d',
  'yellow-brown': '#fa9e0d',
};
const stationColorMatchExpression = [
  'match',
  ['get', 'station_colors'],
  ...Object.entries(stationColorByName).flat(),
  defaultStationColor,
];
const defaultMapCamera = {
  center: [103.8, 1.350],
  zoom: 10.5,
  bearing: 0,
  pitch: 0,
};

const map = new mapboxgl.Map({
  accessToken: 'pk.eyJ1IjoieWp0aSIsImEiOiJjbXR1amNmYm0wbDYxMndvaXN4eTJvMDRkIn0.bNNFtykpp1aHpvlsFUJ3YA',
  container: 'map',
  style: 'mapbox://styles/yjti/cmvfktv2g00jl01s81f3df35r',
  ...defaultMapCamera,
});

let stations = [];
let stationsByCode = new Map();
let selectedStation = null;
let backendConnected = false;
let signalConnectionFailed = false;
let stationSignals = new Map();
let signalExpiryTimer = null;
let systemStatusExpiryTimer = null;
let disruptionAnimationFrame = null;
const previewReports = new Map();

async function registerStationSprites() {
  const response = await fetch('./data/stations.json');
  if (!response.ok) {
    throw new Error(`Failed to load station sprites: ${response.status}`);
  }

  const sprites = await response.json();
  const sheet = new Image();
  sheet.src = './data/stations.png';
  await sheet.decode();

  const canvas = document.createElement('canvas');
  canvas.width = sheet.naturalWidth;
  canvas.height = sheet.naturalHeight;

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Could not create canvas context for station sprites');
  }

  context.drawImage(sheet, 0, 0);

  for (const [code, x, y, width, height] of sprites) {
    map.addImage(code, context.getImageData(x, y, width, height));
  }
}

function getStationLabel(feature) {
  return `${feature.properties.name} (${feature.properties.station_codes})`;
}

function getStationColorBackground(feature) {
  const colors = [...new Set(
    (feature.properties.station_colors || '')
      .split('-')
      .map((color) => stationColorByName[color])
      .filter(Boolean),
  )];

  if (!colors.length) {
    return defaultStationColor;
  }
  if (colors.length === 1) {
    return colors[0];
  }

  const colorStops = colors.flatMap((color, index) => {
    const start = index / colors.length * 100;
    const end = (index + 1) / colors.length * 100;
    return [`${color} ${start}%`, `${color} ${end}%`];
  });
  return `linear-gradient(90deg, ${colorStops.join(', ')})`;
}

function getTimestampMillis(timestamp) {
  return typeof timestamp?.toMillis === 'function' ? timestamp.toMillis() : 0;
}

function getDisruptionStationFilter(stationCodes) {
  return [
    'all',
    ['==', ['get', 'stop_type'], 'station'],
    stationCodes.length
      ? ['in', ['get', 'station_codes'], ['literal', stationCodes]]
      : ['==', ['get', 'station_codes'], ''],
  ];
}

function animateDisruptionPulse(timestamp) {
  const durationMs = 1600;
  const progress = (timestamp % durationMs) / durationMs;
  map.setPaintProperty(disruptionPulseLayerId, 'circle-radius', 7 + progress * 15);
  map.setPaintProperty(disruptionPulseLayerId, 'circle-opacity', 0.45 * (1 - progress));
  disruptionAnimationFrame = requestAnimationFrame(animateDisruptionPulse);
}

function getActiveDisruptions(now) {
  return [...stationSignals.values()]
    .map((signal) => ({
      signal,
      station: stationsByCode.get(signal.stationCode),
    }))
    .filter(({ signal, station }) => (
      station &&
      signal.isDisrupted &&
      getTimestampMillis(signal.disruptionExpiresAt) > now
    ))
    .sort((first, second) => (
      second.signal.reportCount - first.signal.reportCount ||
      first.station.properties.name.localeCompare(second.station.properties.name)
    ));
}

function updateDisruptionLayers(disruptions) {
  const stationCodes = disruptions.map(({ signal }) => signal.stationCode);
  const filter = getDisruptionStationFilter(stationCodes);
  map.setFilter(disruptionPulseLayerId, filter);
  map.setFilter(disruptionCoreLayerId, filter);

  if (!stationCodes.length) {
    if (disruptionAnimationFrame !== null) {
      cancelAnimationFrame(disruptionAnimationFrame);
      disruptionAnimationFrame = null;
    }
    map.setPaintProperty(disruptionPulseLayerId, 'circle-opacity', 0);
    return;
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (disruptionAnimationFrame !== null) {
      cancelAnimationFrame(disruptionAnimationFrame);
      disruptionAnimationFrame = null;
    }
    map.setPaintProperty(disruptionPulseLayerId, 'circle-radius', 14);
    map.setPaintProperty(disruptionPulseLayerId, 'circle-opacity', 0.3);
    return;
  }

  if (disruptionAnimationFrame === null) {
    disruptionAnimationFrame = requestAnimationFrame(animateDisruptionPulse);
  }
}

function renderSystemStatus() {
  if (systemStatusExpiryTimer) {
    clearTimeout(systemStatusExpiryTimer);
    systemStatusExpiryTimer = null;
  }

  if (!backendConnected) {
    systemStatusEmpty.hidden = false;
    systemStatusEmpty.textContent = !isFirebaseConfigured
      ? 'Live status is unavailable'
      : signalConnectionFailed
        ? 'Could not load live status'
        : 'Connecting to live status...';
    systemDisruptionList.hidden = true;
    systemDisruptionList.replaceChildren();
    systemStatusUpdated.textContent = !isFirebaseConfigured
      ? 'Firebase is not configured'
      : signalConnectionFailed
        ? 'Please try again later'
        : 'Waiting for live data';
    updateDisruptionLayers([]);
    return;
  }

  const now = Date.now();
  const disruptions = getActiveDisruptions(now);
  systemStatusEmpty.hidden = disruptions.length > 0;
  systemStatusEmpty.textContent = 'No disruptions reported';
  systemDisruptionList.hidden = disruptions.length === 0;
  systemDisruptionList.replaceChildren(...disruptions.map(({ signal, station }) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const stationInfo = document.createElement('span');
    const name = document.createElement('span');
    const code = document.createElement('span');
    const divider = document.createElement('span');
    const reportCount = document.createElement('span');
    const status = document.createElement('span');
    const count = signal.reportCount || 0;

    button.className = 'system-disruption-link';
    button.type = 'button';
    button.dataset.stationCode = signal.stationCode;
    button.setAttribute(
      'aria-label',
      `${station.properties.name} (${signal.stationCode}), ${count} reports, disrupted`,
    );
    stationInfo.className = 'system-disruption-station';
    name.className = 'system-disruption-name';
    name.textContent = station.properties.name;
    code.className = 'system-disruption-code';
    code.textContent = signal.stationCode;
    code.style.background = getStationColorBackground(station);
    divider.className = 'system-disruption-divider';
    divider.setAttribute('aria-hidden', 'true');
    reportCount.className = 'system-disruption-count';
    reportCount.textContent = `${count} report${count === 1 ? '' : 's'}`;
    status.className = 'system-disruption-badge';
    status.textContent = 'Disrupted';

    stationInfo.append(name, code);
    button.append(stationInfo, divider, reportCount, status);
    item.append(button);
    return item;
  }));
  systemStatusUpdated.textContent = `Last updated: ${formatActivityTime(now)}`;
  updateDisruptionLayers(disruptions);

  const nextExpiry = disruptions.reduce(
    (earliest, { signal }) => Math.min(
      earliest,
      getTimestampMillis(signal.disruptionExpiresAt),
    ),
    Infinity,
  );
  if (Number.isFinite(nextExpiry)) {
    systemStatusExpiryTimer = setTimeout(
      renderSystemStatus,
      nextExpiry - now + 50,
    );
  }
}

function updateSignalCard(state, title, summary) {
  signalCard.dataset.state = state;
  signalTitle.textContent = title;
  signalSummary.textContent = summary;
}

function formatActivityTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  }).toLocaleLowerCase().replace(/\s/g, '');
}

function renderActivityChart(activityBuckets = [], updatedAt = null) {
  const now = Date.now();
  const currentBucketStartMs = Math.floor(now / activityBucketMs) * activityBucketMs;
  const firstBucketStartMs = currentBucketStartMs - chartWindowMs;
  const buckets = Array.from({ length: chartBucketCount }, (_, index) => {
    const bucketStartMs = firstBucketStartMs + index * activityBucketMs;
    const storedBucket = activityBuckets.find(
      (bucket) => bucket.bucketStartMs === bucketStartMs,
    );
    return {
      bucketStartMs,
      searchCount: storedBucket?.searchCount || 0,
      reportCount: storedBucket?.reportCount || 0,
    };
  });
  const maxCount = Math.max(
    1,
    ...buckets.flatMap((bucket) => [bucket.searchCount, bucket.reportCount]),
  );
  const bars = document.createDocumentFragment();

  for (const bucket of buckets) {
    const column = document.createElement('div');
    const pair = document.createElement('div');
    const searchBar = document.createElement('span');
    const reportBar = document.createElement('span');
    const timeLabel = formatActivityTime(bucket.bucketStartMs);

    column.className = 'activity-column';
    column.setAttribute(
      'aria-label',
      `${timeLabel}: ${bucket.searchCount} searches, ${bucket.reportCount} reports`,
    );
    pair.className = 'activity-bar-pair';
    searchBar.className = 'activity-bar search';
    reportBar.className = 'activity-bar report';
    searchBar.style.height = `${bucket.searchCount / maxCount * 84}px`;
    reportBar.style.height = `${bucket.reportCount / maxCount * 84}px`;
    searchBar.title = `${bucket.searchCount} searches at ${timeLabel}`;
    reportBar.title = `${bucket.reportCount} reports at ${timeLabel}`;
    pair.append(searchBar, reportBar);
    column.append(pair);
    bars.append(column);
  }
  activityBars.replaceChildren(bars);

  const labels = buckets.map((bucket, index) => {
    const label = document.createElement('span');
    if (index === 0 || index === Math.floor((chartBucketCount - 1) / 2)) {
      label.textContent = formatActivityTime(bucket.bucketStartMs);
    } else if (index === chartBucketCount - 1) {
      label.textContent = 'Now';
    }
    return label;
  });
  activityTimeLabels.replaceChildren(...labels);

  const totalSearches = buckets.reduce((total, bucket) => total + bucket.searchCount, 0);
  const totalReports = buckets.reduce((total, bucket) => total + bucket.reportCount, 0);
  const searchLabel = `search${totalSearches === 1 ? '' : 'es'}`;
  const reportLabel = `report${totalReports === 1 ? '' : 's'}`;
  activitySummary.textContent =
    `Last six hours: ${totalSearches} ${searchLabel} and ${totalReports} ${reportLabel}.`;
  activityUpdated.textContent = updatedAt
    ? `Last updated ${updatedAt.toDate().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })}`
    : 'No activity yet';
}

function renderStationSignal() {
  if (!selectedStation) {
    return;
  }

  if (!backendConnected) {
    updateSignalCard(
      'connecting',
      'Community signal',
      isFirebaseConfigured
        ? 'Connecting to the shared report service.'
        : 'Firebase is not set up yet, so shared reports are not available.',
    );
    renderActivityChart();
    return;
  }

  if (signalExpiryTimer) {
    clearTimeout(signalExpiryTimer);
    signalExpiryTimer = null;
  }

  const signal = stationSignals.get(selectedStation.properties.station_codes);
  if (!signal) {
    updateSignalCard(
      'clear',
      'No active disruption reported',
      'Heng ah! There are no recent searches or delay reports for this station.',
    );
    renderActivityChart();
    return;
  }

  const now = Date.now();
  const nextActivityBucketMs =
    Math.floor(now / activityBucketMs) * activityBucketMs + activityBucketMs;
  const futureExpirations = [
    nextActivityBucketMs,
    signal.disruptionExpiresAt?.toMillis(),
    signal.reportExpiresAt?.toMillis(),
    signal.searchExpiresAt?.toMillis(),
    signal.searchSurgeExpiresAt?.toMillis(),
  ]
    .filter((timestamp) => timestamp > now);
  if (futureExpirations.length) {
    signalExpiryTimer = setTimeout(
      renderStationSignal,
      Math.min(...futureExpirations) - now + 50,
    );
  }

  const disruptionIsActive = signal.isDisrupted &&
    signal.disruptionExpiresAt?.toMillis() > now;
  const searchSurgeIsActive = signal.searchSurgeExpiresAt?.toMillis() > now;
  const searchesAreRecent = signal.searchExpiresAt?.toMillis() > now;
  const reportsAreRecent = signal.reportExpiresAt?.toMillis() > now;
  const searchCount = searchesAreRecent ? signal.searchCount : 0;
  const reportCount = reportsAreRecent ? signal.reportCount : 0;
  const updatedAt = signal.updatedAt?.toDate().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  renderActivityChart(signal.activityBuckets || [], signal.updatedAt);

  if (disruptionIsActive) {
    updateSignalCard(
      'disruption',
      'Station disrupted',
      `Multiple delay reports received from at least 3 users in the last 15 minutes. Last updated ${updatedAt}.`,
    );
  } else if (searchSurgeIsActive) {
    updateSignalCard(
      'search-surge',
      'Possible disruption',
      `Search activity has surged: at least 15 users searched this station in the last 15 minutes. Last updated ${updatedAt}.`,
    );
  } else {
    const searchLabel = `search${searchCount === 1 ? '' : 'es'}`;
    const reportLabel = `report${reportCount === 1 ? '' : 's'}`;
    updateSignalCard(
      'clear',
      'No active disruption reported',
      `Heng ah! Last checked ${updatedAt}: ${searchCount} ${searchLabel} and ${reportCount} ${reportLabel} in the latest 15 minutes.`,
    );
  }
}

function showStation(feature) {
  selectedStation = feature;
  stationPanel.hidden = false;
  systemStatusPanel.hidden = true;
  stationName.textContent = feature.properties.name;
  stationCodes.textContent = feature.properties.station_codes;
  searchFeedback.textContent = '';
  renderStationSignal();
  const reportCount = previewReports.get(feature.properties.station_codes) || 0;
  if (backendConnected) {
    reportFeedback.textContent = 'Anonymous reporting connected';
  } else if (!isFirebaseConfigured) {
    reportFeedback.textContent = reportCount
      ? `Preview only: ${reportCount} report${reportCount === 1 ? '' : 's'} from this tab. Not shared.`
      : 'Preview only: reports are not shared with other riders yet.';
  }
  map.flyTo({
    center: feature.geometry.coordinates,
    zoom: Math.max(map.getZoom(), 14),
    bearing: 0,
    pitch: 55,
    speed: 1.2,
  });
}

backButton.addEventListener('click', () => {
  selectedStation = null;
  if (signalExpiryTimer) {
    clearTimeout(signalExpiryTimer);
    signalExpiryTimer = null;
  }
  stationPanel.hidden = true;
  systemStatusPanel.hidden = false;
  stationSearchInput.value = '';
  searchFeedback.textContent = '';
  map.flyTo({
    ...defaultMapCamera,
    speed: 1.2,
  });
});

function populateStationSearch(rail) {
  stations = rail.features
    .filter((feature) => (
      feature.geometry.type === 'Point' &&
      feature.properties.stop_type === 'station' &&
      feature.properties.name &&
      feature.properties.station_codes
    ))
    .sort((first, second) => first.properties.name.localeCompare(second.properties.name));
  stationsByCode = new Map(
    stations.map((feature) => [feature.properties.station_codes, feature]),
  );

  const options = document.createDocumentFragment();
  for (const feature of stations) {
    const option = document.createElement('option');
    option.value = getStationLabel(feature);
    options.append(option);
  }
  stationOptions.replaceChildren(options);
}

systemDisruptionList.addEventListener('click', async (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const button = event.target.closest('button[data-station-code]');
  if (!(button instanceof HTMLButtonElement)) {
    return;
  }

  const station = stationsByCode.get(button.dataset.stationCode);
  if (!station) {
    return;
  }

  showStation(station);
  if (backendConnected) {
    try {
      await submitStationSignal(station.properties.station_codes, 'search');
    } catch (error) {
      console.error('Could not record status panel station selection', error);
      searchFeedback.textContent = 'Station selected, but the search signal could not be recorded.';
    }
  }
});

stationSearchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = stationSearchInput.value.trim().toLocaleLowerCase();
  const station = stations.find((feature) => (
    getStationLabel(feature).toLocaleLowerCase() === query ||
    feature.properties.name.toLocaleLowerCase() === query ||
    feature.properties.station_codes.toLocaleLowerCase() === query
  ));

  if (!station) {
    searchFeedback.textContent = 'Choose a station from the suggestions to continue';
    return;
  }

  searchFeedback.textContent = '';
  showStation(station);
  if (isFirebaseConfigured && !backendConnected) {
    searchFeedback.textContent = 'Station found, but Firebase is not connected, so this search was not counted.';
    return;
  }

  if (backendConnected) {
    try {
      const result = await submitStationSignal(station.properties.station_codes, 'search');
      searchFeedback.textContent = result.accepted
        ? 'Search activity recorded anonymously'
        : 'You are at the searched station';
    } catch (error) {
      console.error('Could not record station search', error);
      searchFeedback.textContent = 'Station found, but the search signal could not be recorded';
    }
  }
});

reportButton.addEventListener('click', async () => {
  if (!selectedStation) {
    return;
  }

  if (isFirebaseConfigured && !backendConnected) {
    reportFeedback.textContent = 'Firebase is not connected, so this report was not sent';
    return;
  }

  if (backendConnected) {
    reportButton.disabled = true;
    try {
      const result = await submitStationSignal(
        selectedStation.properties.station_codes,
        'report',
      );
      reportFeedback.textContent = result.accepted
        ? 'Thanks. Your anonymous report was shared with the community'
        : 'Don\'t kanchiong! You have already reported this station within the last 15 minutes';
    } catch (error) {
      console.error('Could not submit delay report', error);
      reportFeedback.textContent = 'Your report could not be sent. Please try again later';
    } finally {
      reportButton.disabled = false;
    }
    return;
  }

  const stationCode = selectedStation.properties.station_codes;
  const reportCount = (previewReports.get(stationCode) || 0) + 1;
  previewReports.set(stationCode, reportCount);
  reportFeedback.textContent = `Preview only: ${reportCount} report${reportCount === 1 ? '' : 's'} from this tab. Not shared.`;
});

async function connectToSharedSignals() {
  if (!isFirebaseConfigured) {
    renderSystemStatus();
    return;
  }

  try {
    backendConnected = await connectFirebase();
    if (!backendConnected) {
      signalConnectionFailed = true;
      renderSystemStatus();
      return;
    }

    signalConnectionFailed = false;
    reportFeedback.textContent = 'Anonymous reporting is connected';
    prototypeNote.textContent = 'Note: Community signals are not official service updates. 3 users must report a delay within 15 minutes to create a disruption signal. Search surges are shown separately and do not count as reports';
    listenToStationSignals(
      (signals) => {
        stationSignals = new Map(signals.map((signal) => [signal.stationCode, signal]));
        renderSystemStatus();
        renderStationSignal();
      },
      (error) => {
        console.error('Could not load station signals', error);
        backendConnected = false;
        signalConnectionFailed = true;
        renderSystemStatus();
        signalSummary.textContent = 'Live station signals are temporarily unavailable';
        reportFeedback.textContent = 'Firebase could not load. Reports are not being stored';
        prototypeNote.textContent = 'Firebase could not connect, so shared searches and reports are unavailable';
      },
    );
  } catch (error) {
    console.error('Could not connect to Firebase', error);
    signalConnectionFailed = true;
    renderSystemStatus();
    reportFeedback.textContent = 'Firebase could not connect. Reports will not be shared';
    signalSummary.textContent = 'Firebase could not connect, so shared signals are unavailable';
    prototypeNote.textContent = 'Firebase could not connect, so shared searches and reports are unavailable';
  }
}

map.on('load', async () => {
  try {
    await registerStationSprites();
    const rail = await getRail();

    map.addSource('rail', {
      type: 'geojson',
      data: rail,
    });

    populateStationSearch(rail);

    map.addLayer({
      id: 'rail-lines',
      type: 'line',
      source: 'rail',
      filter: ['==', '$type', 'LineString'],
      paint: {
        'line-color': ['get', 'line_color'],
        'line-width': 3,
        'line-opacity': 0.8,
      },
    });

    map.addLayer({
      id: 'rail-stations-overview',
      type: 'circle',
      source: 'rail',
      filter: ['==', ['get', 'stop_type'], 'station'],
      maxzoom: 13,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.5, 13, 4],
        'circle-color': stationColorMatchExpression,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1,
      },
    });

    map.addLayer({
      id: 'rail-stations-detail',
      type: 'symbol',
      source: 'rail',
      filter: ['==', ['get', 'stop_type'], 'station'],
      minzoom: 13,
      layout: {
        'icon-image': ['get', 'station_codes'],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.3, 15, 0.65],
        'icon-allow-overlap': true,
        'text-field': ['get', 'name'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 16, 15],
        'text-anchor': 'bottom',
        'text-offset': [0, -1.2],
        'text-optional': true,
      },
    });

    map.addLayer({
      id: disruptionPulseLayerId,
      type: 'circle',
      source: 'rail',
      filter: getDisruptionStationFilter([]),
      paint: {
        'circle-radius': 7,
        'circle-color': disruptionColor,
        'circle-opacity': 0,
      },
    });

    map.addLayer({
      id: disruptionCoreLayerId,
      type: 'circle',
      source: 'rail',
      filter: getDisruptionStationFilter([]),
      paint: {
        'circle-radius': 6,
        'circle-color': disruptionColor,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    });

    await connectToSharedSignals();

    for (const layerId of ['rail-stations-overview', 'rail-stations-detail']) {
      map.on('click', layerId, async (event) => {
        const feature = event.features?.[0];
        if (feature) {
          showStation(feature);
          if (backendConnected) {
            try {
              await submitStationSignal(feature.properties.station_codes, 'search');
            } catch (error) {
              console.error('Could not record map station selection', error);
              searchFeedback.textContent = 'Station selected, but the search signal could not be recorded.';
            }
          }
        }
      });

      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });

      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
    }
  } catch (error) {
    console.error(error);
  }
});
