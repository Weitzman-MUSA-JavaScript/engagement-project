<script setup>
import { reactive, ref, watch } from 'vue';
import StreetViewLink from './StreetViewLink.vue';
import { coarseObservationTime, COMMENT_LIMIT, DAY_PERIODS, MONTHS, philadelphiaNow, TEMPERATURES, TRAVEL_MODES, WINDS } from './observations.js';

const props = defineProps({
  position: { type: Object, default: null },
  observation: { type: Object, default: null },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits(['submit', 'clear-position', 'cancel']);
const error = ref('');
const initialTime = coarseObservationTime(props.observation?.observedAt);
const fields = reactive({
  temperature: props.observation?.temperature ?? '',
  wind: props.observation?.wind ?? '',
  observedMonth: props.observation?.observedMonth ?? initialTime?.observedMonth ?? null,
  observedPeriod: props.observation?.observedPeriod ?? initialTime?.observedPeriod ?? '',
  observedAt: props.observation?.observedAt ?? '',
  travelMode: props.observation?.travelMode ?? '',
  comment: props.observation?.comment ?? '',
});

watch(() => fields.observedAt, (value) => {
  const coarseTime = coarseObservationTime(value);
  if (coarseTime) Object.assign(fields, coarseTime);
});

function submit() {
  error.value = '';
  if (!props.position) {
    error.value = 'Select a location on the map first.';
    return;
  }
  if (!fields.temperature && !fields.wind) {
    error.value = 'Choose a thermal feeling or wind rating.';
    return;
  }
  if (!fields.observedMonth || !fields.observedPeriod) {
    error.value = 'Choose a month and time of day.';
    return;
  }
  if (fields.observedAt) {
    const coarseTime = coarseObservationTime(fields.observedAt);
    if (!coarseTime || fields.observedAt > philadelphiaNow()) {
      error.value = 'Enter an observation date and time that has already passed in Philadelphia.';
      return;
    }
    if (coarseTime.observedMonth !== fields.observedMonth || coarseTime.observedPeriod !== fields.observedPeriod) {
      error.value = 'Match the month and time of day to the exact date and time, or clear the exact time.';
      return;
    }
  }
  emit('submit', { ...props.position, ...fields, comment: fields.comment.trim() });
}
</script>

<template>
  <form class="observation-form" @submit.prevent="submit">
    <fieldset class="form-fields" :disabled="busy">
      <legend class="sr-only">Observation details</legend>
      <div class="location-field" :class="{ 'has-position': position }">
        <span class="location-symbol" aria-hidden="true"><span class="target-icon"></span></span>
        <div>
          <strong>{{ position ? 'Location selected' : 'Select a location' }}</strong>
          <p class="location-caption">{{ position ? `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}` : 'Pick a spot on the map or use your current location.' }}</p>
        </div>
        <button v-if="position" type="button" class="text-button" @click="emit('clear-position')">Clear</button>
        <StreetViewLink v-if="position" :lat="position.lat" :lng="position.lng" />
      </div>

      <p class="form-hint">Share how warm, cold, or windy it felt.</p>
      <fieldset class="choice-field">
        <legend>Thermal feeling</legend>
        <div class="choices">
          <button v-for="option in TEMPERATURES" :key="option.value" type="button" :data-feeling="option.value" :aria-pressed="fields.temperature === option.value" @click="fields.temperature = fields.temperature === option.value ? '' : option.value">
            {{ option.label }}
          </button>
        </div>
      </fieldset>

      <fieldset class="choice-field">
        <legend>Wind</legend>
        <div class="choices">
          <button v-for="option in WINDS" :key="option.value" type="button" :aria-pressed="fields.wind === option.value" @click="fields.wind = fields.wind === option.value ? '' : option.value">
            {{ option.label }}
          </button>
        </div>
      </fieldset>

      <fieldset class="time-field">
        <legend>When did you notice it?</legend>
        <fieldset class="choice-field">
          <legend>Month</legend>
          <div class="choices month-choices">
            <button v-for="month in MONTHS" :key="month.value" type="button" :aria-label="month.label" :aria-pressed="fields.observedMonth === month.value" @click="fields.observedMonth = month.value">
              {{ month.shortLabel }}
            </button>
          </div>
        </fieldset>
        <fieldset class="choice-field">
          <legend>Time of day</legend>
          <div class="choices period-choices">
            <button v-for="period in DAY_PERIODS" :key="period.value" type="button" :aria-pressed="fields.observedPeriod === period.value" @click="fields.observedPeriod = period.value">
              {{ period.label }}
            </button>
          </div>
        </fieldset>
        <details class="exact-time" :open="Boolean(observation?.observedAt)">
          <summary>Add exact date and time <span class="optional">Optional</span></summary>
          <label for="observed-at">Exact date and time <span class="optional">Philadelphia time</span></label>
          <input id="observed-at" v-model="fields.observedAt" type="datetime-local">
        </details>
      </fieldset>

      <label for="travel-mode">What were you doing?</label>
      <select id="travel-mode" v-model="fields.travelMode" required>
        <option value="" disabled>Choose an activity</option>
        <option v-for="option in TRAVEL_MODES" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>

      <label for="comment">Comments <span class="optional">Optional</span></label>
      <textarea id="comment" v-model="fields.comment" :maxlength="COMMENT_LIMIT" rows="2" placeholder="e.g. No shade near the bus stop"></textarea>
      <p v-if="error" class="feedback feedback-error" role="alert">{{ error }}</p>
      <p class="privacy-note">Your observation, location, and comments will be displayed on the map. Please leave out personal details.</p>
      <button type="submit" class="primary-button">{{ busy ? 'Saving…' : observation ? 'Save changes' : 'Submit observation' }}</button>
      <button v-if="observation" type="button" class="text-button" @click="emit('cancel')">Cancel editing</button>
    </fieldset>
  </form>
</template>
