const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const forceDemo = import.meta.env.MODE === 'demo';
export const isDemo = forceDemo || Object.values(config).every((value) => !value);
const localKey = 'philly-microclimate-observations-v1';

export async function createObservationStore() {
  if (isDemo) return createLocalStore();
  if (!Object.values(config).every(Boolean)) {
    throw new Error('Firebase configuration is incomplete. Check the project’s .env.local file.');
  }

  // Keep the local demo independent of Firebase initialization.
  const [{ initializeApp }, { getAuth, signInAnonymously }, firestore] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = initializeApp(config);
  const auth = getAuth(app);
  const observations = firestore.collection(firestore.getFirestore(app), 'observations');
  const recent = firestore.query(observations, firestore.orderBy('createdAt', 'desc'), firestore.limit(250));

  return {
    subscribe(onRecords, onError) {
      return firestore.onSnapshot(recent, { includeMetadataChanges: true }, (snapshot) => {
        onRecords(snapshot.docs.filter((doc) => !doc.metadata.hasPendingWrites).map((doc) => ({
          ...doc.data(),
          id: doc.id,
        })));
      }, onError);
    },
    async add(fields) {
      await auth.authStateReady();
      if (!auth.currentUser) await signInAnonymously(auth);
      await firestore.addDoc(observations, { ...fields, createdAt: firestore.serverTimestamp() });
    },
  };
}

function createLocalStore() {
  let notify = () => {};
  const read = () => JSON.parse(localStorage.getItem(localKey) || '[]');

  return {
    subscribe(onRecords, onError) {
      notify = () => {
        try {
          onRecords(read());
        } catch (error) {
          onError(error);
        }
      };
      const onStorage = (event) => {
        if (event.key === localKey) notify();
      };
      window.addEventListener('storage', onStorage);
      notify();
      return () => window.removeEventListener('storage', onStorage);
    },
    async add(fields) {
      const record = { ...fields, id: crypto.randomUUID(), createdAt: Date.now() };
      localStorage.setItem(localKey, JSON.stringify([record, ...read()].slice(0, 250)));
      notify();
    },
  };
}
