import { firebaseConfig } from './firebase-config.js';
import { CATEGORY_IDS } from './categories.js';

const FIREBASE_VERSION = '10.12.2';
const COLLECTION = 'guesses';
const FISCAL_YEAR = 'FY2027';
const CATEGORIES_VERSION = 8;
const DEMO_KEY = 'philly-budget-demo-guesses-v8';
const MY_GUESS_KEY = 'philly-budget-my-guess-v8';

export const usingFirestore = Boolean(firebaseConfig.apiKey) && !firebaseConfig.apiKey.startsWith('YOUR_');

// Firebase is loaded from Google's CDN (no build step needed), only when used.
const FIREBASE_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

// One Firebase app, shared by Firestore and Analytics.
let appPromise;
function firebaseApp() {
  if (!appPromise) {
    appPromise = import(`${FIREBASE_BASE}/firebase-app.js`)
      .then(({ initializeApp }) => initializeApp(firebaseConfig));
  }
  return appPromise;
}

let firestorePromise;
function firestore() {
  if (!firestorePromise) {
    firestorePromise = (async () => {
      const app = await firebaseApp();
      const fs = await import(`${FIREBASE_BASE}/firebase-firestore.js`);
      return { db: fs.getFirestore(app), fs };
    })();
  }
  return firestorePromise;
}

// Google Analytics for Firebase (page views and visits), if the config has a
// measurementId. Never blocks the page: if it can't load (e.g. an ad
// blocker), the tool works the same without it.
export async function startAnalytics() {
  if (!usingFirestore || !firebaseConfig.measurementId) return;
  try {
    const app = await firebaseApp();
    const { getAnalytics, isSupported } = await import(`${FIREBASE_BASE}/firebase-analytics.js`);
    if (await isSupported()) getAnalytics(app);
  } catch (err) {
    console.warn('Analytics did not load:', err);
  }
}

function readDemo() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY)) || [];
  } catch {
    return [];
  }
}

// Save one participant's guess to the shared data set.
export async function saveGuess(percents) {
  const clean = Object.fromEntries(CATEGORY_IDS.map((id) => [id, Number(percents[id]) || 0]));
  if (usingFirestore) {
    const { db, fs } = await firestore();
    await fs.addDoc(fs.collection(db, COLLECTION), {
      fiscalYear: FISCAL_YEAR,
      categoriesVersion: CATEGORIES_VERSION,
      percents: clean,
      createdAt: fs.serverTimestamp(),
    });
  } else {
    const all = readDemo();
    all.push({ fiscalYear: FISCAL_YEAR, categoriesVersion: CATEGORIES_VERSION, percents: clean, createdAt: new Date().toISOString() });
    localStorage.setItem(DEMO_KEY, JSON.stringify(all));
  }
  localStorage.setItem(MY_GUESS_KEY, JSON.stringify(clean));
}

// Every guess submitted so far, as an array of { categoryId: percent } objects.
export async function loadGuesses() {
  if (!usingFirestore) {
    return readDemo().filter((d) => d.fiscalYear === FISCAL_YEAR).map((d) => d.percents);
  }
  const { db, fs } = await firestore();
  const snapshot = await fs.getDocs(fs.query(
    fs.collection(db, COLLECTION),
    fs.where('fiscalYear', '==', FISCAL_YEAR),
    fs.where('categoriesVersion', '==', CATEGORIES_VERSION),
  ));
  return snapshot.docs.map((doc) => doc.data().percents);
}

export function averageGuesses(guesses) {
  if (guesses.length === 0) return null;
  return Object.fromEntries(CATEGORY_IDS.map((id) => [
    id,
    guesses.reduce((sum, g) => sum + (Number(g[id]) || 0), 0) / guesses.length,
  ]));
}

// This browser's own most recent submission, so the results page survives a reload.
export function loadMyGuess() {
  try {
    return JSON.parse(localStorage.getItem(MY_GUESS_KEY));
  } catch {
    return null;
  }
}
