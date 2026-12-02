// Persistence for the app.
// Public collections (anyone can read): classes, requests, notes.
// Personal collections (only the people involved can read): joins (who
// signed up for which class, with contact details) and messages (inbox).
// Uses Cloud Firestore when js/config.js has a Firebase config, and the
// browser's local storage otherwise, so the app also works offline.

import { firebaseConfig, FIREBASE_VERSION } from './config.js';

const PUBLIC = ['classes', 'requests', 'notes'];
const LOCAL_KEY = 'library-of-people-v5';

function millis(value) {
  if (!value) {
    return Date.now();
  }
  if (typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return typeof value === 'number' ? value : Date.parse(value);
}

export async function initStore() {
  const listeners = new Set();
  const state = { classes: [], requests: [], notes: [], joins: [], hostJoins: [], messages: [] };
  const emit = () => listeners.forEach((cb) => cb(state));

  const store = {
    mode: 'local',
    state,
    subscribe(cb) {
      listeners.add(cb);
      cb(state);
      return () => listeners.delete(cb);
    },
  };

  if (firebaseConfig) {
    try {
      await connectFirestore(store, state, emit);
      return store;
    } catch (err) {
      console.warn('Firestore unavailable, using local storage instead.', err);
      store.warning = 'Could not reach the shared database, so contributions are saved in this browser only.';
    }
  }
  connectLocal(store, state, emit);
  return store;
}

async function connectFirestore(store, state, emit) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const fs = await import(`${base}/firebase-firestore.js`);
  const app = initializeApp(firebaseConfig);
  const db = fs.getFirestore(app);
  const docs = (snap) => snap.docs.map((d) => {
    const data = d.data({ serverTimestamps: 'estimate' });
    return { ...data, id: d.id, createdAt: millis(data.createdAt) };
  });

  await Promise.all(PUBLIC.map((name) => new Promise((resolve, reject) => {
    fs.onSnapshot(fs.collection(db, name), (snap) => {
      state[name] = docs(snap);
      emit();
      resolve();
    }, reject);
  })));

  let personal = [];
  store.mode = 'firebase';
  store.firebase = { app, base };
  store.add = async (name, doc) => {
    const ref = await fs.addDoc(fs.collection(db, name), { ...doc, createdAt: fs.serverTimestamp() });
    return ref.id;
  };
  store.join = (id) => fs.updateDoc(fs.doc(db, 'classes', id), { joined: fs.increment(1) });
  store.markRead = (ids) => Promise.all(ids.map((id) => fs.updateDoc(fs.doc(db, 'messages', id), { read: true })));
  store.getProfile = async (uid) => {
    const snap = await fs.getDoc(fs.doc(db, 'users', uid));
    return snap.exists() ? snap.data() : null;
  };
  store.saveProfile = (uid, profile) => fs.setDoc(fs.doc(db, 'users', uid), profile, { merge: true });
  // Personal data is only fetched for the signed-in person.
  store.setUser = (uid) => {
    personal.forEach((stop) => stop());
    personal = [];
    state.joins = [];
    state.hostJoins = [];
    state.messages = [];
    emit();
    if (!uid) {
      return;
    }
    const watch = (key, q) => personal.push(fs.onSnapshot(q, (snap) => {
      state[key] = docs(snap);
      emit();
    }, (err) => console.warn(`Could not read ${key}`, err)));
    watch('joins', fs.query(fs.collection(db, 'joins'), fs.where('userId', '==', uid)));
    watch('hostJoins', fs.query(fs.collection(db, 'joins'), fs.where('hostId', '==', uid)));
    watch('messages', fs.query(fs.collection(db, 'messages'), fs.where('to', '==', uid)));
  };
  store.seed = async (docs) => {
    const existing = await fs.getDocs(fs.collection(db, 'classes'));
    if (!existing.empty) {
      return;
    }
    await Promise.all(PUBLIC.flatMap((name) => (docs[name] || []).map((doc) => {
      const { id, ...rest } = doc;
      return fs.setDoc(fs.doc(db, name, id), rest);
    })));
  };
}

function connectLocal(store, state, emit) {
  // Local mode keeps every collection in one browser store; personal views
  // are filtered for the signed-in person.
  const all = { classes: [], requests: [], notes: [], joins: [], messages: [] };
  let uid = null;
  const save = () => {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    } catch {
      // Storage can be unavailable (private mode); keep data in memory.
    }
  };
  const refresh = () => {
    PUBLIC.forEach((name) => {
      state[name] = all[name];
    });
    state.joins = uid ? all.joins.filter((j) => j.userId === uid) : [];
    state.hostJoins = uid ? all.joins.filter((j) => j.hostId === uid) : [];
    state.messages = uid ? all.messages.filter((m) => m.to === uid) : [];
    emit();
  };
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (saved) {
      Object.keys(all).forEach((name) => {
        all[name] = saved[name] || [];
      });
    }
  } catch {
    // Ignore unreadable saved data and start fresh.
  }

  store.mode = 'local';
  store.add = async (name, doc) => {
    const id = `${name}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    all[name] = [...all[name], { ...doc, id, createdAt: Date.now() }];
    save();
    refresh();
    return id;
  };
  store.join = async (id) => {
    all.classes = all.classes.map((c) => (c.id === id ? { ...c, joined: (c.joined || 0) + 1 } : c));
    save();
    refresh();
  };
  store.markRead = async (ids) => {
    all.messages = all.messages.map((m) => (ids.includes(m.id) ? { ...m, read: true } : m));
    save();
    refresh();
  };
  store.setUser = (id) => {
    uid = id;
    refresh();
  };
  store.seed = async (docs) => {
    if (all.classes.length) {
      return;
    }
    Object.keys(all).forEach((name) => {
      all[name] = (docs[name] || []).map((d) => ({ ...d }));
    });
    save();
    refresh();
  };
  refresh();
}
