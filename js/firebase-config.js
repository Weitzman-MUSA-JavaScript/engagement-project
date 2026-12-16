// Paste the config from Firebase console → Project settings → Your apps → Web app.
// These values are not secrets: Firestore security rules (firestore.rules) are
// what protect the data. Until apiKey is filled in, the app runs in demo mode
// and stores guesses only in the current browser's localStorage.
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};
