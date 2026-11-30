<script setup>
import { computed, useId } from 'vue';

const props = defineProps({
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
});

const noteId = useId();
const streetViewUrl = computed(() => {
  const url = new URL('https://www.google.com/maps/@');
  url.search = new URLSearchParams({
    api: '1',
    map_action: 'pano',
    viewpoint: `${props.lat},${props.lng}`,
  });
  return url.href;
});
</script>

<template>
  <div class="street-view">
    <a class="street-view-link" :href="streetViewUrl" :aria-describedby="noteId" target="_blank" rel="noopener noreferrer">
      Open Google Street View<span class="sr-only"> (opens in a new tab)</span>
    </a>
    <p :id="noteId" class="street-view-note">Shows nearby imagery, which may have been taken on a different date.</p>
  </div>
</template>
