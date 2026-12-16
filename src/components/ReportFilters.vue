<script setup>
import { categories, statuses } from '../config.js';
defineProps({ filters: Object });
defineEmits(['change']);
</script>

<template>
  <div class="filters">
    <label class="search">
      <input type="search" placeholder="Search by location or report ID" aria-label="Search by location or report ID"
        :value="filters.search" @input="$emit('change', { ...filters, search: $event.target.value })">
    </label>
    <select aria-label="Category" :value="filters.category" @change="$emit('change', { ...filters, category: $event.target.value })">
      <option value="">All categories</option>
      <option v-for="name in Object.keys(categories)" :key="name">{{ name }}</option>
    </select>
    <select aria-label="Status" :value="filters.status" @change="$emit('change', { ...filters, status: $event.target.value })">
      <option value="">All statuses</option>
      <option v-for="status in statuses" :key="status">{{ status }}</option>
    </select>
  </div>
</template>
