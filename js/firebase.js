// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: 'AIzaSyAqbrlPSQlIn8l-igJSVn7tbIJi0eqC1uU',
  authDomain: 'engagement-proj.firebaseapp.com',
  projectId: 'engagement-proj',
  storageBucket: 'engagement-proj.firebasestorage.app',
  messagingSenderId: '684164140753',
  appId: '1:684164140753:web:260275f8f1bc30a9e5fff0',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
