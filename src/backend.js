import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, connectAuthEmulator } from 'firebase/auth';

const emulator = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
export const local = !projectId && !emulator;
export const storageLabel = local ? 'Browser only' : emulator ? 'Local emulator' : 'Cloud Firestore';
export let db;
export let auth;

if (!local) {
  const app = initializeApp({
    projectId: emulator ? 'demo-assembly-connect' : projectId,
    apiKey: emulator ? 'demo-key' : import.meta.env.VITE_FIREBASE_API_KEY,
    appId: emulator ? 'demo-app' : import.meta.env.VITE_FIREBASE_APP_ID,
  });
  db = getFirestore(app);
  auth = getAuth(app);
  if (emulator) {
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
}
