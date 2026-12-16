<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import inside from '@turf/boolean-point-in-polygon';
import boundary from '../accra.json';

const emit = defineEmits(['change', 'locate']);
const query = ref('');
const places = ref([]);
const message = ref('');
const searching = ref(false);
const container = ref(null);
const input = ref(null);
let timer;
let searchId = 0;

function dismiss() {
  clearTimeout(timer);
  searchId++;
  searching.value = false;
  places.value = [];
  message.value = '';
}

function outsideClick(event) {
  if (!container.value.contains(event.target)) dismiss();
}

onMounted(() => document.addEventListener('click', outsideClick));
onBeforeUnmount(() => {
  document.removeEventListener('click', outsideClick);
  dismiss();
});

function update(text) {
  dismiss();
  query.value = text;
  emit('change', text.trim());
}

function suggest(text) {
  update(text);
  if (text.trim().length >= 3) timer = setTimeout(search, 400);
}

async function search() {
  const text = query.value.trim();
  if (searching.value || !text) return;
  clearTimeout(timer);
  const id = ++searchId;
  searching.value = true;
  places.value = [];
  message.value = 'Searching Accra…';
  try {
    const url = 'https://photon.komoot.io/api/?q=' + encodeURIComponent(text) +
      '&bbox=' + boundary.bbox.join(',') + '&limit=8&lang=en';
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Search unavailable');
    const data = await response.json();
    // Ignore responses for an earlier search, even if the user retyped the same text.
    if (id !== searchId) return;
    places.value = data.features.filter((place) => inside(place, boundary)).slice(0, 5);
    message.value = places.value.length ? 'Choose a location' : 'No match in the pilot area. Try a nearby landmark or tap the map.';
  } catch {
    if (id === searchId) message.value = 'Search unavailable. Try again or tap the map.';
  } finally {
    if (id === searchId) searching.value = false;
  }
}

function address(place) {
  const { name, housenumber, street, district } = place.properties;
  const road = [housenumber, street].filter(Boolean).join(' ');
  return [name, road, district].filter(Boolean).join(', ') || query.value;
}

function choose(place) {
  update(address(place).slice(0, 90));
  emit('locate', place.geometry.coordinates);
}

function focusResult(index) {
  const results = container.value.querySelectorAll('.address-result');
  if (index < 0) input.value.focus();
  else results[index]?.focus();
}
</script>

<template>
  <div ref="container" class="address-search" @keydown.esc.prevent="dismiss(); input.focus()">
    <label for="landmark">Nearest landmark or address</label>
    <div class="spread">
      <input ref="input" id="landmark" type="search" :value="query" required
        autocomplete="off" maxlength="90" placeholder="e.g. Makola Market"
        @input="suggest($event.target.value)" @keydown.enter.prevent="search"
        @keydown.down.prevent="focusResult(0)">
      <button type="button" class="outline" :disabled="searching || !query.trim()" @click="search">Search</button>
    </div>
    <small role="status">{{ message }}</small>
    <button v-for="(place, index) in places" :key="place.properties.osm_type + place.properties.osm_id"
      @keydown.up.prevent="focusResult(index - 1)" @keydown.down.prevent="focusResult(index + 1)"
      type="button" class="address-result" @click="choose(place)">{{ address(place) }}</button>
  </div>
</template>
