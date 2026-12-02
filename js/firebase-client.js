import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, getFirestore, onSnapshot } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js';
import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const functions = app ? getFunctions(app, 'asia-southeast1') : null;

export async function connectFirebase() {
  if (!auth) {
    return false;
  }

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }

  return true;
}

export function listenToStationSignals(onChange, onError) {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  return onSnapshot(
    collection(db, 'stationSignals'),
    (snapshot) => onChange(snapshot.docs.map((signal) => signal.data())),
    onError,
  );
}

export async function submitStationSignal(stationCode, kind) {
  if (!functions) {
    throw new Error('Firebase is not configured.');
  }

  const submitSignal = httpsCallable(functions, 'submitStationSignal');
  const result = await submitSignal({ stationCode, kind });
  return result.data;
}
