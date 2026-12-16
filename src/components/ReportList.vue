<script setup>
import { statusClass, displayDate } from '../config.js';
defineProps({ reports: Array, reviewer: Boolean });
defineEmits(['select']);
</script>

<template>
  <ul class="report-list">
    <li v-for="report in reports" :key="report.id">
      <button class="report-row" @click="$emit('select', report)">
        <span class="summary">
          <strong>{{ report.category }}</strong>
          <span v-if="report.sample" class="badge sample">Sample</span>
          <span class="place">{{ report.landmark }}</span>
          <span class="row-meta">
            <span class="badge" :class="statusClass(report.status)">{{ report.status }}</span>
            <span class="support">{{ report.support }} supporting</span>
          </span>
          <small v-if="reviewer">{{ report.team || 'Unassigned' }} · {{ report.priority || 'Awaiting assessment' }}</small>
        </span>
        <time class="row-end" :datetime="report.created">{{ displayDate(report.created).slice(0, 6) }}</time>
      </button>
    </li>
  </ul>
</template>
