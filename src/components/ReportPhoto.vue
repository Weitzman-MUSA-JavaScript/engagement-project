<script setup>
import { ref, onMounted } from 'vue';
import { loadPhoto } from '../reports.js';

const props = defineProps({ path: String, record: Object, alt: String });
const emit = defineEmits(['loaded']);
// Browser-only reports and older Firestore records already include the JPEG.
const image = ref(props.record.photo);
const failed = ref(false);

async function showPhoto() {
  failed.value = false;
  try {
    image.value = await loadPhoto(props.path, props.record.id);
    emit('loaded', image.value);
  } catch {
    failed.value = true;
  }
}

onMounted(() => {
  if (!image.value) showPhoto();
});
</script>

<template>
  <img v-if="image" :src="image" :alt="alt">
  <button v-else-if="failed" class="outline" @click="showPhoto">Retry loading photo</button>
  <small v-else role="status">Loading photo…</small>
</template>
