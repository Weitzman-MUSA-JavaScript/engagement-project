// Firebase client setup.
// The Firebase web config identifies your project; it is not a server secret.
// Access to data is controlled by Firebase Authentication and Firestore Rules.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import {
  getAuth,
  signInAnonymously,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  doc,
  writeBatch,
  increment,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyB7WNu_GcGBYCHyU5lUux2Tv0xchGHTv98',
  authDomain: 'tactical-urbanism-philadelphia.firebaseapp.com',
  projectId: 'tactical-urbanism-philadelphia',
  storageBucket: 'tactical-urbanism-philadelphia.firebasestorage.app',
  messagingSenderId: '435913082058',
  appId: '1:435913082058:web:f180572ef0148bd09ae033',
  measurementId: 'G-2JG8PWT7Q6',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const INTERSECTIONS_COLLECTION = 'intersections';

export async function startAnonymousSession() {
  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
  return auth.currentUser;
}

export function subscribeToIntersections(onIdeas, onError) {
  const ideasQuery = query(
    collection(db, INTERSECTIONS_COLLECTION),
    orderBy('createdAt', 'desc'),
  );

  return onSnapshot(
    ideasQuery,
    (snapshot) => {
      const ideas = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));
      onIdeas(ideas);
    },
    onError,
  );
}

export async function createIntersectionIdea(idea, residencyDetails = null) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('The anonymous session is not ready. Please try again.');
  }

  const suggestionRef = doc(collection(db, INTERSECTIONS_COLLECTION));
  const batch = writeBatch(db);

  batch.set(suggestionRef, {
    ...idea,
    createdBy: user.uid,
    status: 'suggested',
    upvotes: 0,
    createdAt: serverTimestamp(),
  });

  // Keep address and proximity information out of the public suggestion.
  // Both documents are committed atomically in the same batch.
  if (residencyDetails) {
    const residencyRef = doc(
      db,
      INTERSECTIONS_COLLECTION,
      suggestionRef.id,
      'residentDetails',
      user.uid,
    );

    batch.set(residencyRef, {
      userId: user.uid,
      homeAddress: residencyDetails.homeAddress,
      livesNearby: residencyDetails.livesNearby,
      addressConsent: residencyDetails.addressConsent,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return suggestionRef.id;
}

// A user may vote once per idea. The vote document and increment are committed
// together so the Firestore rules can verify that the voter created the vote.
export async function upvoteIntersection(ideaId) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('The anonymous session is not ready. Please try again.');
  }

  const ideaRef = doc(db, INTERSECTIONS_COLLECTION, ideaId);
  const voteRef = doc(db, INTERSECTIONS_COLLECTION, ideaId, 'votes', user.uid);
  const batch = writeBatch(db);

  batch.set(voteRef, {
    uid: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(ideaRef, {
    upvotes: increment(1),
  });

  await batch.commit();
  return true;
}

export function getCurrentUserId() {
  return auth.currentUser?.uid ?? null;
}
