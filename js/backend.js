// From Week 11 bikesharestation and Week 9 global_vibe_atlas.
// This gets the Firebase tools I need to save rent records and see changes live.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';

// Same setup as the Week 9 global_vibe_atlas example, with my own project info.
// This tells Firebase which project and app are mine, so it knows which database to use.
const firebaseConfig = {
  apiKey: 'AIzaSyAoUXWiWu5eHCl6-Dwyr1EwALdRZH-xFn0',
  authDomain: 'philly-rental-map.firebaseapp.com',
  projectId: 'philly-rental-map',
  storageBucket: 'philly-rental-map.firebasestorage.app',
  messagingSenderId: '762191648445',
  appId: '1:762191648445:web:34cb20508244a6a24789d4',
};

// This gets Firebase going using my project info from above.
const app = initializeApp(firebaseConfig);

// This connects to the database. I set these rules in the Firebase console
// to say what people can do with the rent records.
//
//   rules_version = '2';
//
//   service cloud.firestore {
//     match /databases/{database}/documents {
//
//       match /rent_records/{document=**} {
//         // Anyone can see the rent records people have added.
//         allow read: if true;
//
//         // Anyone can add a rent record without signing in.
//         allow create: if true;
//
//         // These rules block people from changing or deleting a saved record.
//         allow update: if false;
//         allow delete: if false;
//       }
//
//     }
//   }
const db = getFirestore(app);

// This is where the rent records go.
const COLLECTION_NAME = 'rent_records';

// This is where I keep the functions that load and save rent records.
const Backend = {
  events: null,

  init(events) {
    Backend.events = events;

    // Start real-time onSnapshot listener
    Backend.subscribeToRents();
  },

  // From Week 9 global_vibe_atlas. This loads the saved rents
  // and updates the list whenever they change
  subscribeToRents() {
    console.log(`[backend-final] Subscribing to Firestore collection '${COLLECTION_NAME}'`);

    const collRef = collection(db, COLLECTION_NAME);

    onSnapshot(
      collRef,
      (querySnapshot) => {
        // Take the rent records from Firebase and put them into a list
        const rents = [];
        querySnapshot.forEach((docSnap) => {
          rents.push({
            id: docSnap.id,
            ...docSnap.data(),
          });
        });

        // Put the most recently added rents at the top
        rents.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));

        console.log(`[backend-final] onSnapshot pushed ${rents.length} rent records from Firestore.`);

        // Send the updated list to the rest of the app if events is set up
        Backend.events?.dispatchEvent(new CustomEvent('rents-updated', {
          detail: { rents },
        }));
      },
      (error) => {
        // If something goes wrong loading the rents, show the error in the console.
        console.error('[backend-final] Firestore onSnapshot subscription error:', error);
      },
    );
  },

  // Same idea as saving a suggestion in Week 11 bikesharestation, but with rent records
  async saveRent(rentData) {
    // Take what someone put in the form and add an ID, a status, and the time
    const rent = {
      id: `rent_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      ...rentData,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    };

    try {
      // Save the rent record and get its Firestore ID.
      const coll = collection(db, COLLECTION_NAME);
      const docRef = await addDoc(coll, rent);
      console.log('Document written with ID: ', docRef.id);
    } catch (e) {
      // If it doesn't save, tell the form so it can show the red message.
      console.error('Error adding document: ', e);
      throw new Error('Could not save the rent record. Please try again.', { cause: e });
    }

    // If it saved, send the rent record back to the form.
    console.log('Rent record saved:', rent);
    return rent;
  },
};

// This lets main.js use Backend, like in Week 11 bikesharestation.
export { Backend };
