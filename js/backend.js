// from week 11 bikesharestation and week 9 global_vibe_atlas
// This gets the stuff from Firebase so we can save data and see changes live
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';

// Same setup as the Week 9 example, but with my own Firebase project info
// Basically this tells Firebase which project and app are mine, so it knows which database to put my stuff in
const firebaseConfig = {
  apiKey: 'AIzaSyAoUXWiWu5eHCl6-Dwyr1EwALdRZH-xFn0',
  authDomain: 'philly-rental-map.firebaseapp.com',
  projectId: 'philly-rental-map',
  storageBucket: 'philly-rental-map.firebasestorage.app',
  messagingSenderId: '762191648445',
  appId: '1:762191648445:web:34cb20508244a6a24789d4',
};

// This gets Firebase going and opens the database. These rules say who can see or add stuff
//
//   rules_version = '2';
//
//   service cloud.firestore {
//     match /databases/{database}/documents {
//
//       match /rent_records/{document=**} {
//         // Anyone using the app can read the rent records.
//         allow read: if true;
//
//         // Anyone using the app can add a rent record.
//         allow create: if true;
//
//         // Saved rent records can't be changed or deleted from the app.
//         allow update: if false;
//         allow delete: if false;
//       }
//
//     }
//   }
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
// This is where the rent records go
const COLLECTION_NAME = 'rent_records';