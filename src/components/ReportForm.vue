<script setup>
import { ref, computed, watch } from 'vue';
import distance from '@turf/distance';
import inside from '@turf/boolean-point-in-polygon';
import boundary from '../accra.json';
import { categories, displayDate } from '../config.js';
import PhotoInput from './PhotoInput.vue';
import AddressSearch from './AddressSearch.vue';

const props = defineProps({ location: Array, reports: Array, busy: Boolean, user: String, failure: String });
const emit = defineEmits(['locate', 'select', 'submit', 'login', 'cancel', 'step']);
const category = ref('');
const impact = ref('');
const landmark = ref('');
const description = ref('');
const today = new Date().toISOString().slice(0, 10);
const observed = ref(today);
const photo = ref('');
const preparing = ref(false);
const review = ref(false);
const coordinates = ref('');
const locationError = ref('');
const locating = ref(false);
const invalid = ref(false);
const reference = 'AMA-' + crypto.randomUUID().slice(0, 13).replace('-', '').toUpperCase();

watch(() => props.location, (coords) => {
  if (!coords) return;
  coordinates.value = `${coords[1]}, ${coords[0]}`;
  locationError.value = '';
  review.value = false;
}, { immediate: true });

const point = computed(() => {
  const parts = coordinates.value.split(',');
  if (parts.length !== 2 || parts.some((part) => !part.trim())) return null;
  const [lat, lng] = parts.map(Number);
  // MapLibre and Turf expect longitude first.
  return Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : null;
});

const inArea = computed(() => point.value && inside(point.value, boundary));

const nearby = computed(() => {
  if (!inArea.value) return [];
  return props.reports.filter((report) => {
    return report.category === category.value &&
      report.status !== 'Resolved' &&
      distance(point.value, [report.lng, report.lat], { units: 'meters' }) <= 200;
  });
});

function manualLocation() {
  locationError.value = coordinates.value && !point.value ? 'Enter latitude, longitude (for example, 5.5481, -0.2071).' : '';
  emit('locate', inArea.value ? point.value : null);
}

function findMe() {
  if (!navigator.geolocation) {
    locationError.value = 'Location is unavailable. Tap the map or enter coordinates.';
    return;
  }
  locating.value = true;
  navigator.geolocation.getCurrentPosition((position) => {
    locating.value = false;
    const { longitude, latitude } = position.coords;
    if (inside([longitude, latitude], boundary)) emit('locate', [longitude, latitude]);
    else locationError.value = 'Your location is outside the pilot area. Choose a point within the dashed line.';
  }, () => {
    locating.value = false;
    locationError.value = 'Location unavailable. Tap the map or enter coordinates.';
  }, { timeout: 10000 });
}

function submit() {
  if (!inArea.value || !description.value || !landmark.value) {
    invalid.value = true;
    return;
  }
  invalid.value = false;
  if (!review.value) {
    review.value = true;
    emit('step');
    return;
  }
  if (!props.user) {
    emit('login');
    return;
  }
  emit('submit', reference, {
    category: category.value, impact: impact.value, photo: photo.value,
    landmark: landmark.value, description: description.value, observed: observed.value,
    lat: point.value[1], lng: point.value[0],
  });
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <div class="spread">
      <h2>{{ review ? 'Review report' : 'Report an issue' }}</h2>
      <button type="button" :disabled="busy" @click="emit('cancel')">Discard report</button>
    </div>
    <fieldset v-show="!review" :disabled="review || busy" class="stack">
      <label>Category
        <select v-model="category" required @change="impact = ''">
          <option value="" disabled>Choose a category</option>
          <option v-for="name in Object.keys(categories)" :key="name">{{ name }}</option>
        </select>
      </label>
      <PhotoInput @photo="photo = $event" @busy="preparing = $event" />
      <AddressSearch @change="landmark = $event" @locate="emit('locate', $event)" />
      <div>
        <p>Tap inside the dashed line on the map or enter coordinates.</p>
        <button type="button" class="outline" :disabled="locating" @click="findMe">{{ locating ? 'Locating…' : 'Use my location' }}</button>
      </div>
      <label>Latitude, longitude
        <input v-model="coordinates" placeholder="5.5481, -0.2071" required @input="locationError = ''" @change="manualLocation">
      </label>
      <p v-if="locationError" role="alert">{{ locationError }}</p>
      <p v-else-if="point && !inArea" role="alert">Choose a point inside the Accra pilot area.</p>
      <div v-if="nearby.length" class="notice">
        <strong>Already reported within 200 m?</strong>
        <button v-for="report in nearby" :key="report.id" type="button" @click="emit('select', report)">
          {{ report.landmark }} · {{ report.id }}
          <span v-if="report.sample" class="badge sample">Sample</span>
        </button>
      </div>
      <label>Description<textarea v-model.trim="description" rows="3" maxlength="600" required placeholder="What did you see?"></textarea></label>
      <label>Date observed<input v-model="observed" type="date" :max="today" required></label>
      <label v-if="category">What impact did you observe?
        <select v-model="impact" required>
          <option disabled value="">Choose an answer</option>
          <option v-for="answer in categories[category]" :key="answer">{{ answer }}</option>
          <option>I'm not sure</option>
        </select>
      </label>
    </fieldset>
    <template v-if="review">
      <strong>{{ category }} · {{ landmark }}</strong>
      <p>{{ coordinates }} · {{ displayDate(observed) }}</p>
      <p>{{ description }}</p>
      <p>Impact · {{ impact }}</p>
      <img v-if="photo" :src="photo" alt="Photo to include with your report">
      <p class="notice">Your report and location will be visible in this demo. No report is sent to the assembly.</p>
      <button type="button" class="outline" :disabled="busy" @click="review = false; emit('step')">Edit details</button>
    </template>
    <p v-if="invalid" role="alert">Check the location and enter a landmark and description.</p>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <button class="primary" :disabled="busy || preparing || locating">
      <template v-if="busy">{{ photo ? 'Uploading photo and report…' : 'Saving report…' }}</template>
      <template v-else-if="!review">Review report</template>
      <template v-else-if="!user">Sign in to submit</template>
      <template v-else>{{ failure ? 'Retry submission' : 'Submit report' }}</template>
    </button>
  </form>
</template>
