import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  increment,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';
import _ from 'https://cdn.jsdelivr.net/npm/lodash@4.17.21/+esm';
import { firebaseConfig } from './config.js';

// Initialize Firebase App & Cloud Firestore
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const COLLECTION_NAME = 'vibe_pins';

export const Backend = {
  events: null,
  pendingDeltas: {}, // Accumulated endorsements per pin before flushing

  init(events) {
    Backend.events = events;

    // Listen for pin submissions from vibe-panel.js
    events.addEventListener('save-pin:submit', async (e) => {
      const pinData = e.detail?.pinData;
      if (pinData) {
        await Backend.savePin(pinData);
      }
    });

    events.addEventListener('endorse-pin', (e) => {
      const { pinId, delta } = e.detail;
      Backend.endorsePin(pinId, delta);
    });

    Backend.subscribeToPins();
  },

  /**
   * Writes a new pin to Cloud Firestore using addDoc().
   *
   * @param {Object} pinData Pin properties
   */
  async savePin(pinData) {

    try {
      await auth.authStateReady();
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const collRef = collection(db, COLLECTION_NAME);
      const docPayload = {
        ...pinData,
        submittedAt: pinData.submittedAt || serverTimestamp(),
      };

      const docRef = await addDoc(collRef, docPayload);

      const savedPin = { id: docRef.id, ...docPayload };

      // Notify UI of success
      Backend.events.dispatchEvent(new CustomEvent('save-pin:success', {
        detail: { pin: savedPin },
      }));

      return savedPin;
    } catch (err) {
      console.error('[backend-final] Error adding document to Firestore:', err);
      Backend.events.dispatchEvent(new CustomEvent('save-pin:error', {
        detail: { pinData, code: err.code },
      }));
    }
  },

  subscribeToPins() {
    onSnapshot(
      collection(db, COLLECTION_NAME),
      (querySnapshot) => {
        const pins = [];
        querySnapshot.forEach((docSnap) => {
          pins.push({
            id: docSnap.id,
            ...docSnap.data(),
          });
        });

        // Sort in client memory by submittedAt descending (newest first)
        pins.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));

        Backend.events?.dispatchEvent(new CustomEvent('pins-updated', {
          detail: { pins },
        }));
      },
      (error) => {
        console.error('[backend-final] Firestore onSnapshot subscription error:', error);
      }
    );
  },

  /**
   * Endorses a pin using Firestore updateDoc() + increment() with debouncing.
   *
   * @param {string} pinId Document ID
   * @param {number} delta Incremental endorsement count
   */
  endorsePin(pinId, delta = 1) {
    if (!pinId) return;

    // Accumulate deltas
    Backend.pendingDeltas[pinId] = (Backend.pendingDeltas[pinId] || 0) + delta;

    // Flush debounced
    Backend._debouncedFlushEndorsement(pinId);
  },

  /**
   * Debounced worker that sends the accumulated endorsement delta to Firestore.
   */
  _debouncedFlushEndorsement: _.debounce(async (pinId) => {
    const delta = Backend.pendingDeltas[pinId];
    if (!delta) return;

    delete Backend.pendingDeltas[pinId];

    try {
      const pinRef = doc(db, COLLECTION_NAME, pinId);
      await updateDoc(pinRef, {
        endorsements: increment(delta),
      });
    } catch (err) {
      console.warn(`[backend-final] Could not update endorsement in Firestore for doc ${pinId}:`, err);
    }
  }, 1000),
};

