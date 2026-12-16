<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import boundary from '../accra.json';
import { statuses, statusClass } from '../config.js';

const props = defineProps({ reports: Array, selected: Object, location: Array, picking: Boolean, visible: Boolean });
const emit = defineEmits(['select', 'locate']);
const container = ref(null);
const error = ref('');
const loading = ref(true);
let map;
let maplibre;
let starting = false;
let markers = [];
let pin;

function showArea() {
  const { clientHeight, clientWidth } = container.value;
  if (!clientHeight || !clientWidth) return;
  const narrow = clientWidth < 540;
  const padding = {
    top: narrow ? 110 : 48,
    bottom: narrow ? 150 : 100,
    left: 30,
    right: 30,
  };
  map.fitBounds(boundary.bbox, { padding: clientHeight < 320 ? 24 : padding, duration: 0 });
}

function zoomTo(center) {
  map.easeTo({
    center,
    zoom: Math.max(map.getZoom(), 16),
    duration: 500,
  });
}

function renderMarkers() {
  if (!map) return;
  for (const marker of markers) marker.remove();
  markers = [];
  if (props.picking) return;
  for (const report of props.reports) {
    const button = document.createElement('button');
    button.className = 'marker ' + statusClass(report.status);
    if (props.selected?.id === report.id) button.classList.add('selected');
    button.title = [report.category, report.landmark, report.status].join(' · ');
    if (report.sample) button.title = 'Sample · ' + button.title;
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (props.selected?.id === report.id) zoomTo([report.lng, report.lat]);
      else emit('select', report);
    });
    const marker = new maplibre.Marker({ element: button })
      .setLngLat([report.lng, report.lat]).addTo(map);
    markers.push(marker);
  }
}

function clearPin() {
  pin?.remove();
  pin = null;
}

function movePin(coords) {
  if (!map) return;
  clearPin();
  if (coords) {
    const point = document.createElement('div');
    point.className = 'marker location';
    pin = new maplibre.Marker({ element: point, draggable: true }).setLngLat(coords).addTo(map);
    pin.on('dragend', () => emit('locate', pin.getLngLat().toArray()));
    zoomTo(coords);
  }
}

// On phones, wait for the first visible map before downloading MapLibre.
async function startMap() {
  if (map || starting || error.value || !container.value.clientWidth) return;
  starting = true;
  try {
    maplibre = await import('../maplibre.js');
    if (!container.value?.clientWidth) return;
    map = new maplibre.Map({
      container: container.value,
      bounds: boundary.bbox,
      attributionControl: { compact: false },
      style: 'https://tiles.openfreemap.org/styles/positron',
    });
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      map.addSource('pilot', { type: 'geojson', data: boundary });
      map.addLayer({
        id: 'area', type: 'fill', source: 'pilot',
        paint: { 'fill-color': '#00876d', 'fill-opacity': 0.045 },
      });
      map.addLayer({
        id: 'edge', type: 'line', source: 'pilot',
        paint: { 'line-color': '#197866', 'line-width': 2, 'line-dasharray': [4, 3] },
      });
      loading.value = false;
    });
    map.on('click', (event) => emit('locate', event.lngLat.toArray()));
    map.on('error', () => { error.value = 'Some map data is unavailable. You can still use the list and location fields.'; });
    showArea();
    renderMarkers();
    movePin(props.location);
    if (props.selected) zoomTo([props.selected.lng, props.selected.lat]);
  } catch {
    error.value = 'Map unavailable. Use the report list and location fields.';
  } finally {
    starting = false;
  }
}

onMounted(() => {
  startMap();
  window.addEventListener('resize', startMap);
});

watch(() => props.reports, renderMarkers);
watch(() => props.picking, () => {
  clearPin();
  renderMarkers();
});
watch(() => props.selected?.id, () => {
  startMap();
  if (!map) return;
  map.resize();
  renderMarkers();
  if (props.selected) {
    clearPin();
    zoomTo([props.selected.lng, props.selected.lat]);
  } else {
    if (!props.picking) showArea();
  }
}, { flush: 'post' });
watch(() => props.location, movePin);
watch(() => props.visible, () => {
  if (!props.visible) return;
  startMap();
  if (!map) return;
  map.resize();
  if (props.location) map.jumpTo({ center: props.location });
  else if (!props.selected && !pin) showArea();
}, { flush: 'post' });
onBeforeUnmount(() => {
  window.removeEventListener('resize', startMap);
  map?.remove();
});
</script>

<template>
  <section class="map-panel" aria-label="Accra report map">
    <div ref="container" class="map" :class="{ picking }"></div>
    <p v-if="error || loading" class="map-message" role="status">{{ error || 'Loading map…' }}</p>
    <div class="legend">
      <strong v-if="picking">Tap the map or drag the point to set the location</strong>
      <template v-else>
        <span v-for="status in statuses" :key="status" :class="statusClass(status)">
          <i></i>{{ status }}
        </span>
      </template>
    </div>
  </section>
</template>
