<script setup>
import { ref, onMounted } from 'vue';
import { local } from '../backend.js';
import { signIn } from '../auth.js';

const emit = defineEmits(['close']);
const dialog = ref(null);
const email = ref('');
const password = ref('');
const register = ref(false);
const busy = ref(false);
const error = ref('');

onMounted(() => dialog.value.showModal());

async function login(profile) {
  busy.value = true;
  try {
    await signIn(profile || email.value.trim(), password.value, register.value);
    dialog.value.close();
  } catch (err) {
    error.value = 'Unable to sign in. Check your email, password and connection.';
    if (register.value) error.value = 'Unable to register. Try a stronger password or sign in with an existing account.';
    if (err.code === 'auth/too-many-requests') error.value = 'Too many attempts. Please try again later.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <dialog ref="dialog" aria-labelledby="auth-title" @close="emit('close')">
    <div class="spread">
      <h2 id="auth-title">{{ register ? 'Create account' : 'Sign in' }}</h2>
      <button aria-label="Close sign in" @click="dialog.close()">Close</button>
    </div>
    <div v-if="local" class="stack">
      <p>Try a role in this browser. Demo changes stay on this device.</p>
      <button class="primary" @click="login('resident')">Continue as resident</button>
      <button class="outline" @click="login('reviewer')">Try demo reviewer</button>
    </div>
    <form v-else class="stack" @submit.prevent="login()">
      <p>Your email stays private. Reports and observations are public.</p>
      <label>Email<input v-model="email" type="email" autocomplete="email" required></label>
      <label>Password<input v-model="password" type="password" :autocomplete="register ? 'new-password' : 'current-password'" required minlength="6"></label>
      <button class="primary" :disabled="busy">{{ register ? 'Create resident account' : 'Sign in' }}</button>
      <button type="button" @click="register = !register; error = ''">{{ register ? 'Already registered? Sign in' : 'Create an account' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </dialog>
</template>
