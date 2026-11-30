<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ObservationForm from './ObservationForm.vue';
import ObservationMap from './ObservationMap.vue';
import StreetViewLink from './StreetViewLink.vue';
import { createObservationStore, isDemo } from './observation-store.js';
import { isInStudyArea, observationColor, observationLabel, observationTimeLabel, optionLabel, TEMPERATURES, TRAVEL_MODES, WINDS } from './observations.js';

const records = ref([]);
const temperature = ref('');
const wind = ref('');
const position = ref(null);
const selectedId = ref(null);
const connection = ref('loading');
const busy = ref(false);
const feedback = ref(null);
const submissionVersion = ref(0);
let store;
let unsubscribe;
let active = true;

const visibleRecords = computed(() => records.value.filter((record) =>
  (!temperature.value || record.temperature === temperature.value) &&
  (!wind.value || record.wind === wind.value),
));
const selected = computed(() => visibleRecords.value.find((record) => record.id === selectedId.value));

function selectPosition({ lat, lng }) {
  if (!isInStudyArea({ lat, lng })) {
    feedback.value = { type: 'error', text: 'Choose a location within the Philadelphia study area.' };
    return;
  }
  position.value = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
  feedback.value = null;
}

function resetFilters() {
  temperature.value = '';
  wind.value = '';
}

function reportConnectionError(error) {
  connection.value = error.code === 'permission-denied' ? 'permission-denied' : 'error';
}

async function connect() {
  unsubscribe?.();
  connection.value = 'loading';
  try {
    store ??= await createObservationStore();
    if (!active) return;
    unsubscribe = store.subscribe((updatedRecords) => {
      records.value = updatedRecords;
      connection.value = 'ready';
    }, reportConnectionError);
  } catch (error) {
    reportConnectionError(error);
  }
}

async function submitObservation(fields) {
  if (busy.value) return;
  if (connection.value !== 'ready') {
    feedback.value = { type: 'error', text: 'Wait for the observation store to connect before submitting.' };
    return;
  }

  feedback.value = null;
  busy.value = true;
  try {
    await store.add(fields);
    submissionVersion.value += 1;
    position.value = null;
    resetFilters();
    feedback.value = {
      type: 'success',
      text: isDemo ? 'Observation saved in this browser.' : 'Observation saved to the shared map.',
    };
  } catch (error) {
    let message = 'The observation could not be saved. Your form is still here. Try again.';
    if (error.code === 'permission-denied') message = 'Firestore rejected the submission. Check the project’s published rules.';
    if (error.code === 'auth/operation-not-allowed') message = 'Enable Anonymous sign-in in Firebase Authentication, then try again.';
    feedback.value = { type: 'error', text: message };
  } finally {
    busy.value = false;
  }
}

onMounted(connect);
onBeforeUnmount(() => {
  active = false;
  unsubscribe?.();
});
</script>

<template>
  <main class="page-width">
    <div class="intro">
      <h1>Philadelphia Microclimate Experience Map</h1>
      <ol class="intro-steps">
        <li>Pick a spot on the map.</li>
        <li>Describe what you felt and when.</li>
        <li>Submit your observation.</li>
        <li>Click a marker to see what others felt.</li>
      </ol>
    </div>

    <div v-if="isDemo" class="notice" role="status">Local demo · Observations are saved in this browser.</div>
    <div v-if="connection === 'permission-denied' || connection === 'error'" class="notice notice-error" role="alert">
      <span>{{ connection === 'permission-denied' ? 'Firestore denied access. Publish the project’s Firestore rules, then retry.' : 'Could not connect to observations. Check your connection and Firebase settings.' }}</span>
      <button type="button" class="text-button" @click="connect">Retry</button>
    </div>

    <div class="workspace">
      <section class="panel explore-panel" aria-labelledby="map-heading">
        <div class="panel-heading">
          <h2 id="map-heading">Observation map</h2>
          <span class="record-count" role="status">{{ connection === 'ready' ? `${visibleRecords.length} of ${records.length} shown` : connection === 'loading' ? 'Loading observations…' : 'Observations unavailable' }}</span>
        </div>
        <div class="filters">
          <label><span id="thermal-filter-label">Thermal feeling</span>
            <select v-model="temperature" aria-labelledby="thermal-filter-label">
              <option value="">Any</option>
              <option v-for="option in TEMPERATURES" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <label><span id="wind-filter-label">Wind</span>
            <select v-model="wind" aria-labelledby="wind-filter-label">
              <option value="">Any</option>
              <option v-for="option in WINDS" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <button v-if="temperature || wind" type="button" class="text-button" @click="resetFilters">Clear filters</button>
        </div>

        <ObservationMap :records="visibleRecords" :position="position" :selected="selected" @pick="selectPosition" @select="selectedId = $event" />

        <ul class="legend" aria-label="Map marker colors">
          <li v-for="option in TEMPERATURES" :key="option.value"><span :style="{ '--marker-color': option.color }"></span>{{ option.label }}</li>
          <li><span class="wind-legend"></span>Wind only</li>
          <li><span class="boundary-legend"></span>Philadelphia city limits</li>
          <li v-if="position"><span class="location-legend"></span>Selected location</li>
        </ul>

        <article v-if="selected" class="record-detail" aria-label="Selected observation" aria-live="polite">
          <div class="panel-heading">
            <h3>{{ observationLabel(selected) }}</h3>
            <button type="button" class="text-button" @click="selectedId = null">Close</button>
          </div>
          <p>{{ observationTimeLabel(selected) }}{{ selected.observedAt ? ' (Philadelphia time)' : '' }} · {{ optionLabel(TRAVEL_MODES, selected.travelMode) }}</p>
          <p v-if="selected.comment" class="record-comment">{{ selected.comment }}</p>
          <StreetViewLink :lat="selected.lat" :lng="selected.lng" />
        </article>

        <div class="observations-list">
          <h3>Recent observations</h3>
          <p v-if="connection === 'ready' && !visibleRecords.length" class="empty-message">{{ records.length ? 'No observations match these filters.' : 'There are no observations yet. Add one to get the map started.' }}</p>
          <ul v-else-if="visibleRecords.length">
            <li v-for="record in visibleRecords" :key="record.id">
              <button type="button" :aria-pressed="selectedId === record.id" @click="selectedId = record.id">
                <span class="list-dot" :style="{ '--marker-color': observationColor(record) }" aria-hidden="true"></span>
                <strong>{{ observationLabel(record) }}</strong>
                <component :is="record.observedAt ? 'time' : 'span'" class="observation-time" :datetime="record.observedAt || undefined">{{ observationTimeLabel(record) }}</component>
              </button>
            </li>
          </ul>
        </div>
      </section>

      <section class="panel form-panel" aria-labelledby="form-heading">
        <h2 id="form-heading">Share an observation</h2>
        <p class="form-intro">Record what you felt at a specific place and time.</p>
        <ObservationForm :position="position" :busy="busy" :submission-version="submissionVersion" @submit="submitObservation" @clear-position="position = null" />
        <p v-if="feedback" class="feedback" :class="`feedback-${feedback.type}`" :role="feedback.type === 'error' ? 'alert' : 'status'">{{ feedback.text }}</p>
      </section>
    </div>

    <footer class="site-footer">
      <p>© 2026 Zimu (Mark) Deng</p>
      <p>Observations contributed by map participants. Each point describes someone’s experience at that time.</p>
    </footer>
  </main>
</template>
