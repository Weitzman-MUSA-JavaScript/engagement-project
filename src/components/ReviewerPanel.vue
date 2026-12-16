<script setup>
import { ref } from 'vue';
import { statuses, teams } from '../config.js';
const props = defineProps({ report: Object, busy: Boolean });
defineEmits(['publish']);
const status = ref(props.report.status);
const team = ref(props.report.team || '');
const priority = ref(props.report.priority || '');
const reason = ref('');
const message = ref('');
const previous = props.report.status;
const revision = props.report.reviews.length;
</script>

<template>
  <form class="stack review" @submit.prevent="$emit('publish', { team, status, previous, priority, reason, message })">
    <h3>Demo reviewer update</h3>
    <label>Assigned team
      <select v-model="team" required>
        <option value="" disabled>Select team</option>
        <option v-for="name in teams" :key="name">{{ name }}</option>
      </select>
    </label>
    <div class="pair">
      <label>Priority
        <select v-model="priority" required>
          <option value="" disabled>Assess</option>
          <option>High</option><option>Normal</option><option>Low</option>
        </select>
      </label>
      <label>Status
        <select v-model="status">
          <option v-for="name in statuses" :key="name">{{ name }}</option>
        </select>
      </label>
    </div>
    <label>Priority reason<input v-model.trim="reason" maxlength="300" required></label>
    <label>Public update<textarea v-model.trim="message" maxlength="600" required></textarea></label>
    <p v-if="revision !== report.reviews.length" role="alert">Another reviewer updated this report. Reopen it to review the changes.</p>
    <button class="primary" :disabled="busy || revision !== report.reviews.length || !reason || !message">Publish demo update</button>
  </form>
</template>
