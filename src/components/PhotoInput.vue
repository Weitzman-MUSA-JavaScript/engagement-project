<script setup>
import { ref } from 'vue';
import { preparePhoto } from '../photos.js';
const emit = defineEmits(['photo', 'busy']);
const camera = ref(null);
const library = ref(null);
const error = ref('');
const image = ref('');
const loading = ref(false);

async function choose(event) {
  const file = event.target.files[0];
  if (!file) return;
  loading.value = true;
  emit('busy', true);
  error.value = '';
  try {
    image.value = await preparePhoto(file);
    emit('photo', image.value);
  } catch (err) {
    error.value = err.message + (image.value ? ' Your previous photo is still attached.' : '');
  } finally {
    event.target.value = '';
    loading.value = false;
    emit('busy', false);
  }
}

function removePhoto() {
  image.value = '';
  error.value = '';
  emit('photo', '');
}
</script>

<template>
  <fieldset class="photo" :disabled="loading">
    <legend>Photo (optional)</legend>
    <input ref="camera" hidden type="file" accept="image/*" capture="environment" @change="choose">
    <input ref="library" hidden type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" @change="choose">
    <div class="photo-actions">
      <button type="button" class="outline camera" @click="camera.click()">Take photo</button>
      <button type="button" class="outline" @click="library.click()">Choose photo</button>
    </div>
    <small>Up to 15 MB. Photos are public. Avoid faces and private details. GPS tags are removed.</small>
    <p v-if="loading" role="status">Preparing photo…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="image">
      <img :src="image" alt="Selected photo preview">
      <button type="button" @click="removePhoto">Remove photo</button>
    </template>
  </fieldset>
</template>
