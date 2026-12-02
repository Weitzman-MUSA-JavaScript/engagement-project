// Connects the site to its Firebase project.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyD7olMS5TI3Fy_Q_nQ7ZM0A6Hvbot_fG1s',
  authDomain: 'ground-truth-groceries.firebaseapp.com',
  projectId: 'ground-truth-groceries',
  storageBucket: 'ground-truth-groceries.firebasestorage.app',
  messagingSenderId: '654479995247',
  appId: '1:654479995247:web:31f0e8b970f53e6f0ff89a',
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { app, db };
