<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import boundaryData from './data/philly-boundary.geojson?raw';
import { isInStudyArea, observationColor, observationLabel, STUDY_BOUNDS } from './observations.js';

const props = defineProps({
  records: { type: Array, required: true },
  position: { type: Object, default: null },
  selected: { type: Object, default: null },
});
const emit = defineEmits(['pick', 'select']);

const STREET_MAX_ZOOM = 19;
const PHILADELPHIA_AERIAL_URL = 'https://tiles.arcgis.com/tiles/fLeGjb7u4uXqeF9q/arcgis/rest/services/CityImagery_2025_3in/MapServer';

const container = ref(null);
const basemapControl = ref(null);
const tileUnavailable = ref(false);
const basemap = ref('street');
const locating = ref(false);
const locationMessage = ref('');
const tileLayers = {};
let map;
let cityBoundary;
let recordsLayer;
let positionLayer;
let resizeObserver;
let locationRequest = 0;
const markers = new Map();

function cancelLocationRequest() {
  locationRequest += 1;
  locating.value = false;
  locationMessage.value = '';
}

function pickLocation(latlng) {
  cancelLocationRequest();
  emit('pick', latlng);
}

function pickCenter() {
  if (map) pickLocation(map.getCenter());
}

function useCurrentLocation() {
  if (!map || locating.value) return;
  if (!navigator.geolocation) {
    locationMessage.value = 'Device location is unavailable. Pick a spot on the map.';
    return;
  }

  const request = ++locationRequest;
  locating.value = true;
  locationMessage.value = 'Finding your location…';
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (request !== locationRequest) return;
      locating.value = false;
      const point = { lat: coords.latitude, lng: coords.longitude };
      if (!isInStudyArea(point)) {
        locationMessage.value = 'Your location is outside the Philadelphia study area. Pick a spot on the map.';
        return;
      }

      emit('pick', point);
      map.setView(point, Math.max(map.getZoom(), 16));
      locationMessage.value = coords.accuracy > 100
        ? 'Your location is approximate. Select another spot on the map to adjust it.'
        : 'Current location selected.';
    },
    ({ code }) => {
      if (request !== locationRequest) return;
      locating.value = false;
      locationMessage.value = code === 1
        ? 'Location permission was denied. Pick a spot on the map instead.'
        : 'Could not find your location. Try again or pick a spot on the map.';
    },
    { enableHighAccuracy: true, timeout: 12000 },
  );
}

function resetView() {
  cancelLocationRequest();
  map?.fitBounds(cityBoundary.getBounds(), { padding: [20, 20], maxZoom: 12 });
}

function switchBasemap(name) {
  if (!map || name === basemap.value) return;
  map.removeLayer(tileLayers[basemap.value]);
  basemap.value = name;
  tileUnavailable.value = false;
  map.setMaxZoom(tileLayers[name].options.maxZoom);
  tileLayers[name].addTo(map);
}

function renderRecords() {
  if (!recordsLayer) return;
  recordsLayer.clearLayers();
  markers.clear();
  for (const record of props.records) {
    const icon = L.divIcon({
      className: 'observation-marker',
      html: `<span class="map-dot" style="--marker-color: ${observationColor(record)}"></span>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    const label = observationLabel(record) || 'Microclimate observation';
    const marker = L.marker([record.lat, record.lng], { icon, title: label })
      .on('click', () => emit('select', record.id))
      .addTo(recordsLayer);
    marker.getElement()?.setAttribute('aria-label', label);
    markers.set(record.id, marker);
  }
  highlightSelection();
}

function highlightSelection() {
  for (const [id, marker] of markers) {
    marker.getElement()?.classList.toggle('is-selected', id === props.selected?.id);
  }
}

function renderPosition() {
  if (!positionLayer) return;
  positionLayer.clearLayers();
  if (!props.position) return;
  L.circleMarker([props.position.lat, props.position.lng], {
    radius: 9,
    color: '#1a2c46',
    fillColor: '#facabd',
    fillOpacity: 1,
    weight: 3,
    interactive: false,
  }).addTo(positionLayer);
}

onMounted(() => {
  map = L.map(container.value, { scrollWheelZoom: true, minZoom: 10, maxZoom: STREET_MAX_ZOOM });
  map.attributionControl.setPrefix(false);
  map.zoomControl.setPosition('bottomright');
  const control = L.control({ position: 'bottomright' });
  control.onAdd = () => {
    const element = L.DomUtil.create('div');
    L.DomEvent.disableClickPropagation(element);
    L.DomEvent.disableScrollPropagation(element);
    basemapControl.value = element;
    return element;
  };
  control.addTo(map);
  tileLayers.street = L.tileLayer(import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: STREET_MAX_ZOOM,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  tileLayers.satellite = L.tileLayer(`${PHILADELPHIA_AERIAL_URL}/tile/{z}/{y}/{x}`, {
    maxZoom: 22,
    bounds: STUDY_BOUNDS,
    attribution: '<a href="https://www.pasda.psu.edu/uci/FullMetadataDisplay.aspx?file=PhiladelphiaImagery2025.xml">© City of Philadelphia, 2025 aerial imagery</a>',
  });
  for (const [name, tiles] of Object.entries(tileLayers)) {
    tiles.on('tileerror', () => {
      if (basemap.value === name) tileUnavailable.value = true;
    });
    tiles.on('tileload', () => {
      if (basemap.value === name) tileUnavailable.value = false;
    });
  }
  tileLayers.street.addTo(map);

  const boundary = JSON.parse(boundaryData);
  L.geoJSON(boundary, { style: { color: '#fff', weight: 5, opacity: 0.85, fill: false, interactive: false } }).addTo(map);
  cityBoundary = L.geoJSON(boundary, {
    style: { color: '#294873', weight: 2.5, dashArray: '7 5', fill: false, interactive: false, className: 'city-boundary' },
  }).addTo(map);
  recordsLayer = L.layerGroup().addTo(map);
  positionLayer = L.layerGroup().addTo(map);
  map.on('click', ({ latlng }) => pickLocation(latlng));
  map.setMaxBounds(L.latLngBounds(STUDY_BOUNDS).pad(0.45));
  resetView();
  resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
  resizeObserver.observe(container.value);
  renderRecords();
  renderPosition();
});

onBeforeUnmount(() => {
  locationRequest += 1;
  resizeObserver?.disconnect();
  map?.remove();
});

watch(() => props.records, renderRecords);
watch(() => props.selected, highlightSelection);
watch(() => props.position, (position) => {
  if (!position) cancelLocationRequest();
  renderPosition();
});
</script>

<template>
  <div class="map-frame">
    <div ref="container" class="map" aria-label="Philadelphia observations map"></div>
    <div class="map-actions">
      <div class="map-action-buttons">
        <button class="map-button" type="button" :disabled="locating" @click="useCurrentLocation">
          {{ locating ? 'Locating…' : 'Use current location' }}
        </button>
        <button class="map-button" type="button" @click="pickCenter">Use map center</button>
        <button class="map-button" type="button" @click="resetView">Reset view</button>
      </div>
      <p class="map-location-status" role="status">{{ locationMessage }}</p>
    </div>
    <Teleport v-if="basemapControl" :to="basemapControl">
      <div class="basemap-options" role="group" aria-label="Basemap">
        <button class="map-button" type="button" :aria-pressed="basemap === 'street'" @click="switchBasemap('street')">Street</button>
        <button class="map-button" type="button" :aria-pressed="basemap === 'satellite'" @click="switchBasemap('satellite')">Satellite</button>
      </div>
    </Teleport>
    <span class="map-crosshair" aria-hidden="true">+</span>
    <p v-if="tileUnavailable" class="tile-error" role="status">Some basemap tiles could not load.</p>
  </div>
</template>
