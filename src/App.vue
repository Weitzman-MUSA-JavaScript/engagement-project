<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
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
const editing = ref(null);
const ownedIds = ref(new Set());
const confirmingDelete = ref(false);
const formHeading = ref(null);
const cancelDeleteButton = ref(null);
const connection = ref('loading');
const busy = ref(false);
const feedback = ref(null);
const recordFeedback = ref(null);
const formVersion = ref(0);
let store;
let unsubscribe;
let stopOwnership;
let active = true;

const visibleRecords = computed(() => records.value.filter((record) =>
  (!temperature.value || record.temperature === temperature.value) &&
  (!wind.value || record.wind === wind.value),
));
const selected = computed(() => visibleRecords.value.find((record) => record.id === selectedId.value));
const canManageSelected = computed(() => selected.value && (isDemo || ownedIds.value.has(selected.value.id)));

function selectRecord(id) {
  selectedId.value = id;
  confirmingDelete.value = false;
  recordFeedback.value = null;
}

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
  stopOwnership?.();
  ownedIds.value = new Set();
  connection.value = 'loading';
  try {
    store ??= await createObservationStore();
    if (!active) return;
    unsubscribe = store.subscribe((updatedRecords) => {
      records.value = updatedRecords;
      connection.value = 'ready';
    }, reportConnectionError);
    stopOwnership = store.subscribeToOwnership?.((ids) => { ownedIds.value = ids; });
  } catch (error) {
    reportConnectionError(error);
  }
}

function resetForm() {
  editing.value = null;
  position.value = null;
  formVersion.value += 1;
}

async function startEditing() {
  if (!canManageSelected.value || editing.value || busy.value) return;
  const record = selected.value;
  editing.value = record;
  position.value = { lat: record.lat, lng: record.lng };
  feedback.value = null;
  recordFeedback.value = null;
  confirmingDelete.value = false;
  formVersion.value += 1;
  await nextTick();
  formHeading.value?.focus();
}

function cancelEditing() {
  resetForm();
  feedback.value = null;
}

async function askToDelete() {
  confirmingDelete.value = true;
  recordFeedback.value = null;
  await nextTick();
  cancelDeleteButton.value?.focus();
}

async function deleteObservation() {
  if (!confirmingDelete.value || !canManageSelected.value || editing.value || busy.value || connection.value !== 'ready') return;
  const id = selected.value.id;
  busy.value = true;
  recordFeedback.value = null;
  try {
    await store.remove(id);
    if (selectedId.value === id) selectRecord(null);
    recordFeedback.value = { type: 'success', text: 'Observation deleted.' };
  } catch (error) {
    const text = error.code === 'permission-denied'
      ? 'You no longer have permission to delete this observation.'
      : 'The observation could not be deleted. Try again.';
    recordFeedback.value = { type: 'error', text };
  } finally {
    busy.value = false;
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
  const record = editing.value;
  try {
    if (record) await store.update(record, fields);
    const id = record ? record.id : await store.add(fields);
    resetForm();
    resetFilters();
    selectRecord(id);
    feedback.value = {
      type: 'success',
      text: record ? 'Observation updated.' : isDemo ? 'Observation saved in this browser.' : 'Observation saved to the shared map.',
    };
  } catch (error) {
    let message = 'The observation could not be saved. Your form is still here. Try again.';
    if (error.code === 'observation-changed') message = 'This observation changed or was deleted. Cancel editing and reopen it to see the latest version.';
    if (error.code === 'permission-denied') message = record
      ? 'You no longer have permission to edit this observation.'
      : 'Firestore rejected the submission. Check the project’s published rules.';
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
  stopOwnership?.();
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

        <ObservationMap id="map-location-picker" :records="visibleRecords" :position="position" :selected="selected" @pick="selectPosition" @select="selectRecord" />

        <ul class="legend" aria-label="Map marker colors">
          <li v-for="option in TEMPERATURES" :key="option.value"><span :style="{ '--marker-color': option.color }"></span>{{ option.label }}</li>
          <li><span class="wind-legend"></span>Wind only</li>
          <li><span class="boundary-legend"></span>Philadelphia city limits</li>
          <li v-if="position"><span class="location-legend"></span>Selected location</li>
        </ul>

        <article v-if="selected" class="record-detail" aria-label="Selected observation" aria-live="polite">
          <div class="panel-heading">
            <h3>{{ observationLabel(selected) }}</h3>
            <button type="button" class="text-button" @click="selectRecord(null)">Close</button>
          </div>
          <p>{{ observationTimeLabel(selected) }}{{ selected.observedAt ? ' (Philadelphia time)' : '' }} · {{ optionLabel(TRAVEL_MODES, selected.travelMode) }}</p>
          <p v-if="selected.comment" class="record-comment">{{ selected.comment }}</p>
          <StreetViewLink :lat="selected.lat" :lng="selected.lng" />
          <div v-if="canManageSelected" class="record-actions">
            <template v-if="confirmingDelete">
              <p>Delete this observation from the map?</p>
              <button ref="cancelDeleteButton" type="button" class="text-button" :disabled="busy" @click="confirmingDelete = false">Cancel</button>
              <button type="button" class="text-button delete-button" :disabled="busy || connection !== 'ready'" @click="deleteObservation">Confirm deletion</button>
            </template>
            <template v-else>
              <button type="button" class="text-button" :disabled="busy || Boolean(editing)" @click="startEditing">Edit observation</button>
              <button type="button" class="text-button delete-button" :disabled="busy || Boolean(editing)" @click="askToDelete">Delete observation</button>
            </template>
          </div>
        </article>
        <p v-if="recordFeedback" class="record-feedback feedback" :class="`feedback-${recordFeedback.type}`" :role="recordFeedback.type === 'error' ? 'alert' : 'status'">{{ recordFeedback.text }}</p>

        <div class="observations-list">
          <h3>Recent observations</h3>
          <p v-if="connection === 'ready' && !visibleRecords.length" class="empty-message">{{ records.length ? 'No observations match these filters.' : 'There are no observations yet. Add one to get the map started.' }}</p>
          <ul v-else-if="visibleRecords.length">
            <li v-for="record in visibleRecords" :key="record.id">
              <button type="button" :aria-pressed="selectedId === record.id" @click="selectRecord(record.id)">
                <span class="list-dot" :style="{ '--marker-color': observationColor(record) }" aria-hidden="true"></span>
                <strong>{{ observationLabel(record) }}</strong>
                <component :is="record.observedAt ? 'time' : 'span'" class="observation-time" :datetime="record.observedAt || undefined">{{ observationTimeLabel(record) }}</component>
              </button>
            </li>
          </ul>
        </div>
      </section>

      <section class="panel form-panel" aria-labelledby="form-heading">
        <h2 id="form-heading" ref="formHeading" tabindex="-1">{{ editing ? 'Edit observation' : 'Share an observation' }}</h2>
        <p v-if="editing" class="form-intro"><a href="#map-location-picker">Pick a new location on the map</a> or update the details below.</p>
        <p v-else class="form-intro">Record what you felt at a specific place and time.</p>
        <ObservationForm :key="formVersion" :position="position" :observation="editing" :busy="busy" @submit="submitObservation" @clear-position="position = null" @cancel="cancelEditing" />
        <p v-if="feedback" class="feedback" :class="`feedback-${feedback.type}`" :role="feedback.type === 'error' ? 'alert' : 'status'">{{ feedback.text }}</p>
      </section>
    </div>

    <footer class="site-footer">
      <p>© 2026 Zimu (Mark) Deng</p>
      <p>Observations contributed by map participants. Each point describes someone’s experience at that time.</p>
    </footer>
  </main>
</template>
