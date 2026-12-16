<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { displayDate, statusClass } from '../config.js';
import { watchRecords } from '../reports.js';
import PhotoInput from './PhotoInput.vue';
import ReportPhoto from './ReportPhoto.vue';
import ReviewerPanel from './ReviewerPanel.vue';

const props = defineProps({
  report: Object, drafting: Boolean, reviewer: Boolean, busy: Boolean, failure: String, success: String,
});
const emit = defineEmits(['back', 'support', 'follow', 'observe', 'publish', 'photoLoaded']);
const message = ref('');
const photo = ref('');
const preparing = ref(false);
const observations = ref([]);
const loadError = ref(false);
let stopObservations;

function loadObservations() {
  stopObservations?.();
  loadError.value = false;
  stopObservations = watchRecords('observations', (rows) => {
    observations.value = rows;
  }, () => { loadError.value = true; }, props.report.id);
}

onMounted(loadObservations);
onBeforeUnmount(() => stopObservations?.());

const history = computed(() => {
  return [...props.report.reviews, ...observations.value].sort((a, b) => b.created.localeCompare(a.created));
});

function sendObservation() {
  if (!message.value) return;
  emit('observe', { message: message.value, photo: photo.value });
}
</script>

<template>
  <div class="stack">
    <button class="back" :disabled="busy" @click="emit('back')">{{ drafting ? 'Back to draft' : 'Back to reports' }}</button>
    <p v-if="success" class="notice" role="status">{{ success }}</p>
    <div class="spread">
      <small>{{ report.id }} · {{ report.sample ? 'Sample' : 'Resident report' }}</small>
      <span class="badge" :class="statusClass(report.status)">{{ report.status }}</span>
    </div>
    <div>
      <h2>{{ report.category }}</h2>
      <p>{{ report.landmark }} · {{ displayDate(report.observed) }}</p>
      <small>{{ report.lat }}, {{ report.lng }}</small>
    </div>
    <p>{{ report.description }}</p>
    <ReportPhoto v-if="report.hasPhoto || report.photo" path="reports" :record="report"
      :alt="report.category + ' at ' + report.landmark" @loaded="emit('photoLoaded', $event)" />
    <dl>
      <dt>Observed impact</dt><dd>{{ report.impact }}</dd>
      <dt>Support</dt><dd>{{ report.support }} people</dd>
      <dt>Team</dt><dd>{{ report.team || 'Unassigned' }}</dd>
      <dt>Priority</dt><dd>{{ report.priority || 'Awaiting assessment' }}</dd>
    </dl>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <ReviewerPanel v-if="reviewer" :report="report" :busy="busy" @publish="emit('publish', $event)" />
    <template v-else>
      <button class="primary" :disabled="busy" :aria-pressed="report.supported" @click="emit('support')">
        {{ report.supported ? 'Withdraw support' : 'This affects me too' }}
      </button>
      <button class="outline" :disabled="busy" :aria-pressed="report.followed" @click="emit('follow')">
        {{ report.followed ? 'Unfollow report' : 'Follow report' }}
      </button>
    </template>
    <h3>Report history</h3>
    <p v-if="loadError" role="alert">Could not load observations. <button @click="loadObservations">Retry</button></p>
    <ol class="history">
      <li v-for="item in history" :key="item.id || item.created">
        <small>{{ displayDate(item.created) }} · {{ item.status ? 'Demo reviewer' : 'Resident' }} · {{ item.author === 'Sample reviewer' ? 'Sample' : item.author.slice(0, 6) }}</small>
        <strong v-if="item.status">{{ item.previous }} to {{ item.status }}</strong>
        <p>{{ item.message }}</p>
        <small v-if="item.reason">{{ item.team }} · {{ item.priority }} priority · {{ item.reason }}</small>
        <ReportPhoto v-if="item.hasPhoto || item.photo" path="observations" :record="item" alt="Photo with this observation" />
      </li>
      <li><small>{{ displayDate(report.created) }}</small><strong>Submitted</strong></li>
    </ol>
    <form v-if="!reviewer" class="stack" @submit.prevent="sendObservation">
      <label>Add an observation
        <textarea v-model.trim="message" required maxlength="600" placeholder="Has anything changed?"></textarea>
      </label>
      <PhotoInput @photo="photo = $event" @busy="preparing = $event" />
      <button class="primary" :disabled="busy || preparing || !message">{{ busy ? 'Saving…' : 'Post observation' }}</button>
    </form>
  </div>
</template>
