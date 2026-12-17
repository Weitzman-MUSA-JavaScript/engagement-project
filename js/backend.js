// From Week 11 bikesharestation and Week 9 global_vibe_atlas.
// This gets the Firebase tools I need to connect to the database and save rent records.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';

// Same setup as the Week 9 global_vibe_atlas example, but with my own project info.
// Basically this tells Firebase which project and app are mine, so it knows which database to use.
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

// From Week 11 bikesharestation and Week 9 global_vibe_atlas.
// This is where I keep the function that saves rent records.
const Backend = {
  events: null,

  // Same idea as saving a suggestion in Week 11 bikesharestation, but with rent records.
  async saveRent(rentData) {
    // Take what someone put in the form and add an ID, a status, and the time.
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

// This lets other files use Backend to save rent records.
export { Backend };