# How the app is organized

- `index.html` — page structure, editable three-page introduction, map, and contribution form.
- `styles.css` — responsive layout, introduction overlay, photo gallery, and form styling.
- `js/firebase.js` — Firebase initialization, anonymous sign-in, public suggestion and vote operations, and private residency writes.
- `js/app.js` — Leaflet map, first-visit introduction behavior, participation panel, local Street Nodes autocomplete and nearest-node map snapping, local municipal-boundary validation, map reset and idea highlighting, form handling, safe rendering, and user interactions.
- `firestore.rules` — public suggestion permissions, one-vote rules, and private residency access controls.
- `images/intro/` — the daylighting diagram and eight intervention photographs referenced directly in `index.html`. Photo maintenance and accessibility guidance is in `README-SETUP.md`.
- `README-SETUP.md` — Firebase setup, local testing, privacy model, and deployment notes.

The public intersection document is kept separate from private resident details. Address data is written to a subcollection with Firestore rules that allow access by the submitting user and accounts carrying a trusted `planner: true` custom claim.
- `data/intersections.json` — compact local Street Nodes data; the browser searches the intersection names and uses their stored coordinates without an external geocoding service.

- `data/city-limits.geojson` — archived City of Philadelphia boundary polygon, used for the map outline and browser-side location validation.

- `data/mapbox-config.json` — generated during Pages deployment from the `MAPBOX_PUBLIC_TOKEN` Actions secret; never committed. The public browser token is visible in the deployed site.
- `images/mapbox-logo.svg` — official Mapbox logo for map attribution.
