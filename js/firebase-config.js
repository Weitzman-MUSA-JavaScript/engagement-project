export const firebaseConfig = {
  apiKey: 'AIzaSyCjvK520tWaWHRiPmHeCxOJ50YfKd53ptM',
  authDomain: 'mrtdowndetector.firebaseapp.com',
  projectId: 'mrtdowndetector',
  appId: '1:1073200560143:web:74e9a9f313c1b155474b7a',
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (value) => value && !value.startsWith('YOUR_'),
);
