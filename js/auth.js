// Planner sign-in. Accounts are made in the Firebase console for this MVP.
// Sign-up / account deletion is turned off.
//
// This MVP also has a shared demo account, shown on the sign-in screen, so
// anyone looking at the project can see the planner side. 
// In an actual setting it'd be removed and only use accounts the city sets up.

import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { app } from './firebase.js';

const auth = getAuth(app);

const DEMO = { email: 'houstonplanner@example.com', password: 'supersecretpassword' };

const signInEl = document.getElementById('sign-in');
const appEl = document.getElementById('app');
const signOutEl = document.getElementById('sign-out');
const form = document.getElementById('sign-in-form');
const errorEl = document.getElementById('sign-in-error');

async function signIn(email, password, button) {
  errorEl.textContent = '';
  button.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch {
    errorEl.textContent = "Couldn't sign in. Check the email and password and try again.";
    button.disabled = false;
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  signIn(form.email.value.trim(), form.password.value, form.querySelector('button[type="submit"]'));
});

const demoButton = document.getElementById('demo-sign-in');
demoButton.addEventListener('click', () => signIn(DEMO.email, DEMO.password, demoButton));

// Signing out reloads the page, which starts over at the sign-in form.
signOutEl.addEventListener('click', async () => {
  await signOut(auth);
  window.location.reload();
});

function requireSignIn() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, (user) => {
      signInEl.hidden = Boolean(user);
      appEl.hidden = !user;
      signOutEl.hidden = !user;
      if (user) {
        resolve(user);
      } else {
        form.email.focus();
      }
    });
  });
}

export { requireSignIn };
