# How the app is organized

- `index.html` — page structure, editable two-slide introduction, map, and contribution form.
- `styles.css` — responsive layout, introduction overlay, photo placeholders, and form styling.
- `js/firebase.js` — Firebase initialization, anonymous sign-in, public suggestion and vote operations, and private residency writes.
- `js/app.js` — Leaflet map, first-visit introduction behavior, form handling, safe rendering, and user interactions.
- `firestore.rules` — public suggestion permissions, one-vote rules, and private residency access controls.
- `images/intro/README.md` — how to add and credit introduction photos.
- `README-SETUP.md` — Firebase setup, local testing, privacy model, and deployment notes.

The public intersection document is kept separate from private resident details. Address data is written to a subcollection with Firestore rules that allow access by the submitting user and accounts carrying a trusted `planner: true` custom claim.