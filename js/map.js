/* global mapboxgl */
import campusBoundaryUrl from '../432.geojson?url';
import {
  Timestamp,
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from './firebase.js';

const accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

mapboxgl.accessToken = accessToken;

const map = new mapboxgl.Map({
  container: 'map',
  style: 'mapbox://styles/ctrac/cmxatogdc013g01s5hg4ech4r',
  center: [-75.1935, 39.9470],
  zoom: 14.5,
  pitch: 0,
  bearing: 0,
  zoomWheel: true,
});

map.addControl(new mapboxgl.NavigationControl(), 'top-left');
map.addControl(
  new mapboxgl.GeolocateControl({
    positionOptions: {
      enableHighAccuracy: true,
    },
    trackUserLocation: true,
    showUserHeading: true,
  }),
  'top-left',
);

const welcomeScreen = document.querySelector('#welcome-screen');
const listingsPanel = document.querySelector('#listings-panel');
const submitPanel = document.querySelector('#submit');
const sightingDetailsPanel = document.querySelector('#sighting-details');
const viewListingsButton = document.querySelector('#view-listings');
const navViewListingsButton = document.querySelector('#nav-view-listings');
const aboutLink = document.querySelector('#nav-about');
const startReportButton = document.querySelector('#start-report');
const openSubmitForm = document.querySelector('#open-submit-form');
const returnToListings = document.querySelector('#return-to-listings');
const sightingForm = document.querySelector('#sighting-form');
const availableUntilInput = document.querySelector('#available-until');
const customAvailability = document.querySelector('#custom-availability');
const availabilityToggle = document.querySelector('#toggle-availability');
const availabilityStatus = document.querySelector('#availability-status');
const amountLeftInput = document.querySelector('#amount-left');
const amountLeftValue = document.querySelector('#amount-left-value');
const locationStatus = document.querySelector('#location-status');
const formStatus = document.querySelector('#form-status');
const submissionSuccessDialog = document.querySelector('#submission-success-dialog');
const listingsStatus = document.querySelector('#listings-status');
const emptyListings = document.querySelector('#empty-listings');
const sightingList = document.querySelector('#sighting-list');
const submitButton = document.querySelector('#submit-sighting');
const sightingMarkers = new Map();
const sightingExpirations = new Map();
const currentSightings = new Map();
const maxAvailabilityMs = 7 * 24 * 60 * 60 * 1000;
const amountLeftLabels = {
  1: 'Only a little bit left',
  2: 'A decent amount',
  3: 'So much food',
};
let selectedLocation = null;
let selectionMarker = null;
let displayedSightingId = null;
let customAvailabilityEnabled = false;

function toLocalDateTimeValue(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function getDefaultAvailability() {
  const tomorrowAtEight = new Date();
  tomorrowAtEight.setDate(tomorrowAtEight.getDate() + 1);
  tomorrowAtEight.setHours(8, 0, 0, 0);
  return tomorrowAtEight;
}

function updateAvailabilityLimits() {
  const now = Date.now();
  availableUntilInput.min = toLocalDateTimeValue(new Date(now + 60_000));
  availableUntilInput.max = toLocalDateTimeValue(new Date(now + maxAvailabilityMs - 60_000));
}

function clearSelectedLocation() {
  selectedLocation = null;
  selectionMarker?.remove();
  selectionMarker = null;
  locationStatus.textContent = 'No location selected.';
}

function showPanel(panel) {
  if (panel !== submitPanel && !submitPanel.hidden) {
    clearSelectedLocation();
  }
  [welcomeScreen, listingsPanel, submitPanel, sightingDetailsPanel].forEach((view) => {
    view.hidden = view !== panel;
  });
  [
    { element: aboutLink, panels: [welcomeScreen] },
    { element: openSubmitForm, panels: [submitPanel] },
    { element: navViewListingsButton, panels: [listingsPanel, sightingDetailsPanel] },
  ].forEach(({ element, panels }) => {
    if (panels.includes(panel)) {
      element.setAttribute('aria-current', 'page');
    } else {
      element.removeAttribute('aria-current');
    }
  });
}

function setCustomAvailability(enabled) {
  customAvailabilityEnabled = enabled;
  customAvailability.hidden = !enabled;
  availableUntilInput.required = enabled;
  availabilityToggle.setAttribute('aria-pressed', String(enabled));
  availabilityToggle.textContent = enabled
    ? 'Use default expiration (8 AM tomorrow)'
    : 'Set a specific expiration time';
  availabilityStatus.textContent = enabled
    ? 'Choose an expiration time within the next 7 days.'
    : 'Expires at 8:00 AM tomorrow.';

  if (enabled) {
    if (!availableUntilInput.value) {
      availableUntilInput.value = toLocalDateTimeValue(getDefaultAvailability());
    }
    updateAvailabilityLimits();
    availableUntilInput.focus();
  }
}

function updateAmountLeftValue() {
  const amountLeft = Number(amountLeftInput.value);
  const description = amountLeftLabels[amountLeft];
  amountLeftValue.textContent = `${amountLeft} - ${description}`;
  amountLeftInput.setAttribute('aria-valuetext', `${amountLeft}: ${description}`);
}

function showSightingDetails(id, sighting) {
  showPanel(sightingDetailsPanel);
  displayedSightingId = id;
  document.querySelector('#sighting-detail-title').textContent = sighting.title;
  document.querySelector('#sighting-detail-food-type').textContent = sighting.foodType;
  document.querySelector('#sighting-detail-location').textContent = sighting.locationName;
  document.querySelector('#sighting-detail-description').textContent = sighting.description || 'No additional details.';
  document.querySelector('#sighting-detail-amount-left').textContent = amountLeftLabels[sighting.amountLeft] || 'Not reported';
  document.querySelector('#sighting-detail-availability').textContent = sighting.availableUntil.toDate().toLocaleString();
  returnToListings.focus();
}

function hideSightingDetails() {
  showPanel(listingsPanel);
  displayedSightingId = null;
  document.querySelector('#listings-title').focus();
}

function selectLocation(location) {
  selectedLocation = location;
  if (!selectionMarker) {
    const markerElement = document.createElement('div');
    markerElement.className = 'location-picker-marker';
    markerElement.setAttribute('role', 'img');
    markerElement.setAttribute('aria-label', 'Selected report location');

    selectionMarker = new mapboxgl.Marker({
      anchor: 'center',
      element: markerElement,
    }).setLngLat([location.lng, location.lat]).addTo(map);
  } else {
    selectionMarker.setLngLat([location.lng, location.lat]);
  }
  locationStatus.textContent = 'Location selected.';
}

function renderListings() {
  const listings = [...currentSightings.values()]
    .sort((first, second) => first.sighting.availableUntil.toMillis() - second.sighting.availableUntil.toMillis());

  listingsStatus.textContent = `${listings.length} current listing${listings.length === 1 ? '' : 's'}.`;
  emptyListings.hidden = listings.length !== 0;
  sightingList.replaceChildren();

  listings.forEach(({ id, sighting }) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'listing-card';
    button.type = 'button';
    button.setAttribute('aria-label', `View listing: ${sighting.title}`);

    const title = document.createElement('strong');
    title.textContent = sighting.title;
    button.append(title);

    const foodAndLocation = document.createElement('span');
    foodAndLocation.textContent = `${sighting.foodType} - ${sighting.locationName}`;
    button.append(foodAndLocation);

    const amountLeft = document.createElement('span');
    amountLeft.textContent = amountLeftLabels[sighting.amountLeft] || 'Amount not reported';
    button.append(amountLeft);

    const expiration = document.createElement('span');
    expiration.textContent = `Available until ${sighting.availableUntil.toDate().toLocaleString()}`;
    button.append(expiration);

    button.addEventListener('click', () => showSightingDetails(id, sighting));
    item.append(button);
    sightingList.append(item);
  });
}

function removeExpiredSightings() {
  const now = Date.now();
  sightingExpirations.forEach((expiration, id) => {
    if (expiration <= now) {
      sightingMarkers.get(id)?.remove();
      sightingMarkers.delete(id);
      sightingExpirations.delete(id);
      currentSightings.delete(id);
      if (displayedSightingId === id) {
        hideSightingDetails();
      }
    }
  });
  renderListings();
}

function addSightingMarker(id, sighting) {
  if (
    typeof sighting.title !== 'string' ||
    typeof sighting.foodType !== 'string' ||
    typeof sighting.locationName !== 'string' ||
    typeof sighting.description !== 'string' ||
    !Number.isFinite(sighting.latitude) ||
    sighting.latitude < -90 ||
    sighting.latitude > 90 ||
    !Number.isFinite(sighting.longitude) ||
    sighting.longitude < -180 ||
    sighting.longitude > 180 ||
    sighting.status !== 'active' ||
    typeof sighting.availableUntil?.toDate !== 'function'
  ) {
    console.warn(`Skipping malformed sighting ${id}.`);
    return false;
  }

  const expiresAt = sighting.availableUntil.toMillis();
  if (expiresAt <= Date.now()) {
    return false;
  }

  const markerElement = document.createElement('button');
  markerElement.className = 'sighting-map-marker';
  markerElement.type = 'button';
  markerElement.setAttribute('aria-label', `View sighting: ${sighting.title}`);
  markerElement.addEventListener('click', (event) => {
    event.stopPropagation();
    showSightingDetails(id, sighting);
  });

  const marker = new mapboxgl.Marker({
    anchor: 'bottom',
    element: markerElement,
  })
    .setLngLat([sighting.longitude, sighting.latitude])
    .addTo(map);

  sightingMarkers.set(id, marker);
  sightingExpirations.set(id, expiresAt);
  return true;
}

function listenForSightings() {
  const sightingsQuery = query(
    collection(db, 'sightings'),
    where('availableUntil', '>', Timestamp.now()),
    orderBy('availableUntil'),
    limit(100),
  );

  onSnapshot(sightingsQuery, (snapshot) => {
    const activeIds = new Set();
    currentSightings.clear();
    snapshot.docs.forEach((document) => {
      const sighting = document.data();
      if (sightingMarkers.has(document.id)) {
        if (sightingExpirations.get(document.id) > Date.now()) {
          activeIds.add(document.id);
          currentSightings.set(document.id, { id: document.id, sighting });
        }
      } else if (addSightingMarker(document.id, sighting)) {
        activeIds.add(document.id);
        currentSightings.set(document.id, { id: document.id, sighting });
      }
    });

    sightingMarkers.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        sightingMarkers.delete(id);
        sightingExpirations.delete(id);
      }
    });

    renderListings();
  }, (error) => {
    console.error('Could not load sightings from Firestore.', error);
    listingsStatus.textContent = 'Could not load listings. Check your connection and Firestore rules.';
  });
}

function openReportForm() {
  showPanel(submitPanel);
  displayedSightingId = null;
  updateAvailabilityLimits();
  document.querySelector('#sighting-title').focus();
}

function openListings() {
  showPanel(listingsPanel);
  document.querySelector('#listings-title').focus();
}

viewListingsButton.addEventListener('click', openListings);
navViewListingsButton.addEventListener('click', openListings);
aboutLink.addEventListener('click', () => {
  showPanel(welcomeScreen);
});

document.querySelector('#back-to-welcome').addEventListener('click', () => {
  showPanel(welcomeScreen);
  viewListingsButton.focus();
});

startReportButton.addEventListener('click', openReportForm);
openSubmitForm.addEventListener('click', openReportForm);
document.querySelector('#submit-from-listings').addEventListener('click', openReportForm);
returnToListings.addEventListener('click', hideSightingDetails);

map.on('click', (event) => {
  if (!submitPanel.hidden) {
    selectLocation(event.lngLat);
  }
});

availableUntilInput.addEventListener('focus', updateAvailabilityLimits);
availabilityToggle.addEventListener('click', () => {
  setCustomAvailability(!customAvailabilityEnabled);
});
amountLeftInput.addEventListener('input', updateAmountLeftValue);
updateAmountLeftValue();

sightingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formStatus.textContent = '';

  if (!selectedLocation) {
    formStatus.textContent = 'Choose a location on the map before submitting.';
    return;
  }

  const formData = new FormData(sightingForm);
  const availableUntil = customAvailabilityEnabled
    ? new Date(String(formData.get('availableUntil') ?? ''))
    : getDefaultAvailability();
  const now = Date.now();
  if (
    !Number.isFinite(availableUntil.getTime()) ||
    availableUntil.getTime() <= now ||
    availableUntil.getTime() > now + maxAvailabilityMs - 60_000
  ) {
    formStatus.textContent = 'Choose an expiration time within the next 7 days.';
    updateAvailabilityLimits();
    return;
  }

  const title = String(formData.get('title') ?? '').trim();
  const foodType = String(formData.get('foodType') ?? '').trim();
  const locationName = String(formData.get('locationName') ?? '').trim();
  const amountLeft = Number(formData.get('amountLeft'));
  if (!title || !foodType || !locationName) {
    formStatus.textContent = 'Enter a food or event name, food type, and location.';
    return;
  }

  if (!Object.hasOwn(amountLeftLabels, amountLeft)) {
    formStatus.textContent = 'Choose how much food is left.';
    return;
  }

  const sighting = {
    title,
    description: String(formData.get('description') ?? '').trim(),
    amountLeft,
    foodType,
    locationName,
    latitude: selectedLocation.lat,
    longitude: selectedLocation.lng,
    reportedAt: serverTimestamp(),
    availableUntil: Timestamp.fromDate(availableUntil),
    status: 'active',
  };

  submitButton.disabled = true;
  formStatus.textContent = 'Submitting Sighting...';
  try {
    await addDoc(collection(db, 'sightings'), sighting);
    formStatus.textContent = '';
    sightingForm.reset();
    setCustomAvailability(false);
    updateAmountLeftValue();
    clearSelectedLocation();
    submissionSuccessDialog.showModal();
    updateAvailabilityLimits();
  } catch (error) {
    console.error('Could not submit sighting to Firestore.', error);
    formStatus.textContent = 'Sorry! Your sighting could not be submitted. Check your connection and try again!';
  } finally {
    submitButton.disabled = false;
  }
});

window.setInterval(removeExpiredSightings, 60_000);

map.on('load', () => {
  map.addSource('campus-boundary', {
    type: 'geojson',
    data: campusBoundaryUrl,
  });

  map.addLayer({
    id: 'campus-boundary-line',
    type: 'line',
    source: 'campus-boundary',
    paint: {
      'line-color': '#123d69',
      'line-width': 2,
      'line-opacity': 0.9,
    },
  });

  map.fitBounds([
    [-75.2044407, 39.9398131],
    [-75.183441, 39.9555813],
  ], {
    padding: 40,
    maxZoom: 15,
  });

  listenForSightings();
});
