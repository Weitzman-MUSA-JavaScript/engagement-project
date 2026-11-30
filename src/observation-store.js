const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const forceDemo = import.meta.env.MODE === 'demo';
export const isDemo = forceDemo || Object.values(config).every((value) => !value);
const localKey = 'philly-microclimate-observations-v1';

function editConflict() {
  return Object.assign(new Error('The observation changed after editing began.'), { code: 'observation-changed' });
}

export async function createObservationStore() {
  if (isDemo) return createLocalStore();
  if (!Object.values(config).every(Boolean)) {
    throw new Error('Firebase configuration is incomplete. Check the project’s .env.local file.');
  }

  // Keep the local demo independent of Firebase initialization.
  const [{ initializeApp }, { getAuth, onAuthStateChanged, signInAnonymously }, firestore] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = firestore.getFirestore(app);
  const observations = firestore.collection(db, 'observations');
  const owners = firestore.collection(db, 'observationOwners');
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
    subscribeToOwnership(onOwnedIds) {
      let stopOwnership;
      const stopAuth = onAuthStateChanged(auth, (user) => {
        stopOwnership?.();
        onOwnedIds(new Set());
        if (!user) return;

        const owned = firestore.query(owners, firestore.where('uid', '==', user.uid));
        stopOwnership = firestore.onSnapshot(owned, (snapshot) => {
          onOwnedIds(new Set(snapshot.docs.map((doc) => doc.id)));
        }, () => onOwnedIds(new Set()));
      });
      return () => {
        stopAuth();
        stopOwnership?.();
      };
    },
    async add(fields) {
      await auth.authStateReady();
      const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
      const observation = firestore.doc(observations);
      const batch = firestore.writeBatch(db);
      batch.set(observation, { ...fields, createdAt: firestore.serverTimestamp() });
      batch.set(firestore.doc(owners, observation.id), { uid: user.uid });
      await batch.commit();
      return observation.id;
    },
    async update(record, fields) {
      const observation = firestore.doc(observations, record.id);
      await firestore.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(observation);
        const savedVersion = snapshot.data()?.updatedAt;
        const matches = savedVersion ? record.updatedAt && savedVersion.isEqual(record.updatedAt) : !record.updatedAt;
        if (!snapshot.exists() || !matches) throw editConflict();
        transaction.update(observation, { ...fields, updatedAt: firestore.serverTimestamp() });
      });
    },
    async remove(id) {
      const batch = firestore.writeBatch(db);
      batch.delete(firestore.doc(observations, id));
      batch.delete(firestore.doc(owners, id));
      await batch.commit();
    },
  };
}

function createLocalStore() {
  let notify = () => {};
  const read = () => JSON.parse(localStorage.getItem(localKey) || '[]');
  const mutate = (change) => {
    const write = () => {
      localStorage.setItem(localKey, JSON.stringify(change(read())));
      notify();
    };
    return navigator.locks ? navigator.locks.request(localKey, write) : write();
  };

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
      await mutate((records) => [record, ...records].slice(0, 250));
      return record.id;
    },
    async update(record, fields) {
      await mutate((records) => {
        const current = records.find(({ id }) => id === record.id);
        if (!current || current.updatedAt !== record.updatedAt) throw editConflict();
        const updatedAt = Math.max(Date.now(), (current.updatedAt ?? 0) + 1);
        return records.map((item) => item.id === record.id ? { ...item, ...fields, updatedAt } : item);
      });
    },
    async remove(id) {
      await mutate((records) => records.filter((record) => record.id !== id));
    },
  };
}
