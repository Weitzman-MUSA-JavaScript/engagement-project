# How the starter is organized

- `index.html` — page structure and accessible form controls.
- `styles.css` — responsive layout and visual styling.
- `js/firebase.js` — Firebase initialization, anonymous sign-in, Firestore reads and writes.
- `js/app.js` — Leaflet map, form handling, rendering, and user interactions.
- `firestore.rules` — database permissions and basic input validation.
- `README-SETUP.md` — Firebase and GitHub Pages setup steps.

The interface and data layer are kept separate, following the separation-of-concerns pattern from the course's Week 12 Vue/Firestore example. This starter uses native JavaScript modules rather than Vue components, while retaining the same backend concepts.
