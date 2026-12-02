// Where residents' logs and store requests are saved.

// co-created alongside Claude Opus 5.5.

// Where residents' logs and store requests are saved: two collections in
// Cloud Firestore, "logs" and "requests".

import { addDoc, collection, doc, getDocs, query, updateDoc, where } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db } from './firebase.js';

// Residents only get input a planner hasn't hidden; signed in planners get all of it
async function load(name, includeHidden) {
  const ref = collection(db, name);
  const snapshot = await getDocs(includeHidden ? ref : query(ref, where('hidden', '==', false)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function loadLogs(includeHidden = false) {
  return load('logs', includeHidden);
}

async function loadRequests(includeHidden = false) {
  return load('requests', includeHidden);
}

// Firestore makes the id. It comes back with the saved item so a planner
// can hide it later.
async function add(name, item) {
  const saved = { ...item, hidden: false, createdAt: new Date().toISOString() };
  const ref = await addDoc(collection(db, name), saved);
  return { id: ref.id, ...saved };
}

async function addLog(log) {
  return add('logs', log);
}

async function addRequest(request) {
  return add('requests', request);
}

// Planners hide input that looks wrong, like a joke or a duplicate. Hidden
// input stays saved, so it can be shown again.
async function setHidden(kind, id, hidden) {
  await updateDoc(doc(db, kind === 'request' ? 'requests' : 'logs', id), { hidden });
}

// Sums up every log for one store: how many people logged it / what they
// said it has / how they get there.
function summarize(logs) {
  const count = (list, value) => list.filter((v) => v === value).length;
  const all = (field) => logs.flatMap((log) => log[field] || []);
  const one = (field) => logs.map((log) => log[field]);
  const fresh = count(one('fresh'), 'yes');
  const notFresh = count(one('fresh'), 'no');

  let status = 'unknown';
  if (fresh > notFresh) { status = 'fresh'; }
  if (notFresh > fresh) { status = 'none'; }

  return {
    total: logs.length,
    status,
    fresh,
    items: { meat: count(all('items'), 'meat'), milk: count(all('items'), 'milk'), eggs: count(all('items'), 'eggs') },
    takes: { snap: count(all('takes'), 'snap'), wic: count(all('takes'), 'wic') },
    modes: one('mode'),
    times: one('time'),
  };
}

export { loadLogs, loadRequests, addLog, addRequest, summarize, setHidden };
