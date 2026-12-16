import { collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { db, local } from './backend.js';

// The preview uses the same collections in browser storage.
function readLocal(path) {
  return JSON.parse(localStorage.getItem('assembly-' + path) || '[]');
}

export function watchRecords(path, onChange, onError, reportId) {
  if (local) {
    function refresh() {
      const rows = readLocal(path);
      onChange(reportId ? rows.filter((row) => row.report === reportId) : rows);
    }
    refresh();
    window.addEventListener('records-change', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('records-change', refresh);
      window.removeEventListener('storage', refresh);
    };
  }

  let records = collection(db, path);
  if (reportId) records = query(records, where('report', '==', reportId));
  return onSnapshot(records, { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.metadata.hasPendingWrites) return;
    const rows = [];
    snapshot.forEach((record) => {
      const data = record.data();
      rows.push({ ...data, id: record.id, created: data.created.toDate().toISOString() });
    });
    onChange(rows);
  }, onError);
}

export async function loadPhoto(path, id) {
  const snapshot = await getDoc(doc(db, path, id, 'photos', 'main'));
  return snapshot.data().jpeg;
}

export async function saveRecord(path, id, data) {
  if (local) {
    const rows = readLocal(path).filter((row) => row.id !== id);
    if (data) rows.push({ ...data, id, created: new Date().toISOString() });
    localStorage.setItem('assembly-' + path, JSON.stringify(rows));
    window.dispatchEvent(new Event('records-change'));
    return;
  }

  const ref = doc(db, path, id);
  if (path === 'reports' || path === 'observations') {
    // Save both documents together. Only the text goes to list subscribers.
    const { photo, ...fields } = data;
    const batch = writeBatch(db);
    batch.set(ref, { ...fields, hasPhoto: Boolean(photo), created: serverTimestamp() });
    if (photo) batch.set(doc(ref, 'photos', 'main'), { jpeg: photo });
    await batch.commit();
  } else if (data) {
    await setDoc(ref, { ...data, created: serverTimestamp() });
  } else {
    await deleteDoc(ref);
  }
}
