# Philadelphia Daylighting Ideas — app setup

The website files are located in the repository root directory.

## What this app does

- Displays a Leaflet map using Mapbox Light, with scroll-wheel zoom, citywide reset, a City Limits outline, a shaded exterior, and highlighted community suggestions.
- Shows a three-page introduction on first visit, with a daylighting diagram and eight intervention photographs.
- Uses a map-first desktop layout and stacked mobile layout, with separate Suggest an Intersection and Community Ideas views.
- Lets visitors click the map or use a local intersection autocomplete backed by Philadelphia's [Street Nodes dataset](https://opendataphilly.org/datasets/street-nodes/). Search terms stay in the browser; there is no external geocoding request.
- Saves public intersection suggestions to Cloud Firestore.
- Shows suggestions submitted by other visitors in real time.
- Lets each anonymous Firebase user upvote an idea once.
- Lets submitters optionally share a home address, with explicit consent, in a separate private Firestore subcollection.

The organization claim/application workflow and planner dashboard remain later phases. A suggestion is not permission to alter the public right-of-way.

## 1. Firebase setup

1. Go to <https://console.firebase.google.com/> and open the project.
2. In **Build → Authentication → Sign-in method**, enable **Anonymous**.
3. In **Build → Firestore Database**, open the existing database.
4. Open the Firestore **Rules** tab.
5. Paste the current contents of `firestore.rules` from this folder and click **Publish**.

Do not use permissive test rules such as `allow read, write: if true`.

**Important:** If configuring a new Firebase project or changing the rules, publish the current `firestore.rules` before testing. Existing deployments that already use these rules do not require republishing. Use fictitious addresses only for class-project testing.

## 2. Firebase web configuration

The `js/firebase.js` file contains this project's Firebase web configuration. The Firebase web API key identifies the project; it is not a server-side secret. Never put service-account JSON, Admin SDK credentials, or other privileged secrets in browser JavaScript.

Firestore Security Rules protect access to records. The private `residentDetails` subcollection is not covered by the public read permission on the parent intersection document.

## 3. Run locally

Because this project uses JavaScript modules, serve it over HTTP rather than double-clicking `index.html`.

From this folder, run:

```bash
npx serve .
```

Open the local URL printed in the terminal. Alternatively, use the Visual Studio Code Live Server extension.

## 4. Customize the introduction

Open `index.html` and find the section marked `INTRODUCTION`.

- Edit the headings and paragraphs inside `intro-slide-1`, `intro-slide-2`, and `intro-slide-3`.
- The nine images in `images/intro/` are referenced directly by their `src` attributes in `index.html`. If you replace a photo with a different filename or extension, update its `src` to match exactly.
- Update each figure's caption, alternative text, and photo credit when changing an image. Preserve any required attribution and verify permission to publish each image; credit alone is not permission.
- The gallery uses two columns on larger screens and one on small screens.

The introduction appears once per browser, using local storage. Visitors can reopen it with **What is this Project?** in the page header. To make the introduction appear again during testing, clear the site's local storage entry named `daylighting-intro-seen-v2` in the browser's Developer Tools → Application → Local Storage, or use a fresh browser profile.

## 5. Resident proximity and address privacy

The home-address field is optional:

- **Home address:** optional. A visitor must check the consent box before submitting an address. If no address is provided, no private resident-details record is created.

Public suggestion data stays in `intersections/{intersectionId}`. Address and proximity data are stored separately at:

```
intersections/{intersectionId}/residentDetails/{firebaseUserId}
```

The address is not copied into the public intersection document, public idea card, or map marker. Firestore rules allow the submitter to read, update, or delete their own residency record. The Firestore rules include a future-ready check for the trusted custom claim `planner: true`, but no planner accounts are currently configured and no planner interface is available. Do not describe planner access as active.

Planner access is **not currently enabled**. The rules are prepared to recognize a future `planner: true` custom claim, but this class-project version does not create planner accounts, assign claims, or provide a planner dashboard. If planner access is added in a future phase, a trusted project administrator must assign the claim through the Firebase Admin SDK in a secure server-side environment. Never add a client-side button or form that assigns the planner claim. Do not distribute service-account credentials to the browser.

Firebase project administrators with database access can also access Firestore data. The form's consent explanation says this. Before opening the site to the public, define who the planners are, how planner accounts are authenticated, how long addresses are retained, how deletion requests will be handled, and what analysis will be performed.

**Prototype limitation:** The current anonymous Firebase identity is a browser-level identity, not a verified real-world person. The submitter can access their own private record while using the same anonymous Firebase identity. A different browser or cleared authentication state may create a new anonymous identity. This is suitable for a prototype, not a verified resident enrollment system.

## 6. GitHub Pages deployment

The GitHub Pages workflow publishes the repository root directory, where `index.html` is located. In Settings → Pages → Build and deployment, set Source to **GitHub Actions**, not Deploy from a branch. The branch-based Jekyll build does not generate the Mapbox configuration. Commit changes to the main branch and confirm the **Deploy static content to Pages** workflow succeeds. If the token changes, run that workflow manually against `main`.

### Mapbox basemap setup

In the GitHub repository, open Settings → Secrets and variables → Actions → New repository secret. Name it `MAPBOX_PUBLIC_TOKEN` and paste a public Mapbox token (starts with `pk.`). The Pages deployment workflow creates `data/mapbox-config.json` from that setting before uploading the site. Do not commit a token or use an `sk.` secret token. The deployed public token is visible to browsers by design; restrict it to the Pages URL and approved local development URLs in Mapbox, and monitor usage and charges. If no token is configured, the app displays OpenStreetMap with a status message.

For local testing, create an untracked `data/mapbox-config.json` containing a JSON object with a `publicToken` property set to your public token. Never commit that file. The Mapbox logo is from [Mapbox GL JS](https://github.com/mapbox/mapbox-gl-js/blob/main/src/css/svg/mapboxgl-ctrl-logo.svg); the map includes the required logo and linked text attribution. The mask uses the same local City Limits geometry as validation.

## 7. Current data model

Each public `intersections` document contains:

- `lat`, `lng`: selected point coordinates
- `title`: optional intersection name
- `description`: optional explanation
- `interventionTypes`: selected intervention categories
- `createdBy`: Firebase anonymous user ID
- `status`: initially `suggested`
- `upvotes`: integer count
- `createdAt`: Firestore server timestamp

A vote is stored at:

```
intersections/{intersectionId}/votes/{firebaseUserId}
```

Private residency details, when submitted, are stored at:

```
intersections/{intersectionId}/residentDetails/{firebaseUserId}
```

## 8. Important limitations before public launch

- The five-suggestion limit is a browser-side convenience, not a secure global limit.
- Anonymous authentication identifies a browser account, not a verified person or organization.
- Map clicks at zoom level 16 or higher snap to the nearest named Street Nodes point within 40 meters. Clicks farther away or at lower zoom levels retain any previous selection and display guidance. Snapping uses all eligible named nodes, before autocomplete duplicate grouping; the selected coordinates are real source nodes. The browser checks the click, named node, autocomplete results, and final submission against the local City Limits polygon. The polygon is an archived City of Philadelphia dataset, not a live legal survey. Firestore rules retain their existing rectangular bounds: direct database writes can bypass the browser's polygon check. Existing suggestions are preserved.
- The local `data/intersections.json` file contains columns `node_id`, `name`, `lat`, and `lng`, with 24,961 source nodes. The browser loads it once on the first street-name search or eligible map click. Update this file when the underlying Street Nodes dataset is refreshed. Dead-end labels are excluded from autocomplete, but remain in the source file. Same-name nodes within approximately 60 meters are represented by one real node; farther-apart same-name locations are listed separately from north to south. The current database schema remains unchanged. Some complex intersections and street aliases may not match recorded names.
- Address geocoding and automatic proximity calculation are not implemented.
- Planner roles require secure custom-claim provisioning; a planner dashboard is not implemented.
- Add Firebase App Check, rate limiting/abuse monitoring, moderation, a data-retention policy, and a tested production ruleset before broad public use.
- Test rules using the Firebase Emulator Suite or a dedicated test project before accepting real personal addresses.
- Target [WCAG 2.2 Level AA](https://www.w3.org/WAI/standards-guidelines/wcag/) and use [The A11Y Project checklist](https://www.a11yproject.com/checklist/). Test keyboard navigation (Tab, Shift+Tab, Enter, Escape), dialog focus and focus restoration, screen-reader announcements, informative image alternatives, contrast, text zoom and reflow, and equivalent nonvisual map participation. Use automated and manual tests; conformance has not been established.
- Review content moderation before launch.

- `data/city-limits.geojson` is a local copy of the City of Philadelphia City Limits geometry, obtained from the Penn Digital Scholarship [archived file](https://github.com/upenndigitalscholarship/petrodelphia/blob/1607fb17c07f59fdb5de19bae51072a4a5a8f6b0/assets/js/city_limits.geojson). Official metadata: [City of Philadelphia City Limits](https://metadata.phila.gov/#home/datasetdetails/5543868820583086178c4f89/). The City's [official ArcGIS layer](https://services.arcgis.com/fLeGjb7u4uXqeF9q/ArcGIS/rest/services/City_Limits/FeatureServer/0) identifies this exact metadata record. A fresh download could not be verified during development; the archived geometry is bundled instead. Geometry coordinates are preserved; source attributes were removed and attribution added. Update the local file when the source changes. The boundary loads before new location selection; a load failure blocks new selections until retry succeeds.

See [ACCESSIBILITY.md](ACCESSIBILITY.md) for the source-code review and manual acceptance checklist. WCAG 2.2 AA conformance has not been established. See [FINAL-REVIEW.md](FINAL-REVIEW.md) for class presentation and final acceptance tests.

## 9. Test the updated flow

1. Confirm Firebase anonymous authentication and published rules are configured; do not replace working rules unnecessarily.
2. Run the app locally or open the live GitHub Pages site. Confirm the Mapbox basemap, city mask and attribution.
3. Follow the acceptance checks in [FINAL-REVIEW.md](FINAL-REVIEW.md), including the introduction, map selection, keyboard autocomplete, submission, persistence, voting, and address consent. Use fictitious addresses only and identify demo records as tests.
4. Check the public Firestore document contains no address. If a fictitious address was supplied with consent, verify the separate private `residentDetails` document.
5. Before wider launch, use the Firebase Emulator Suite to verify authorized own-record reads, denial of unrelated-user reads, one-vote behavior, and future planner claims; planner provisioning is not implemented.
6. Run `npm ci`, `npm run js-lint` and `npm run css-lint`, or confirm the equivalent GitHub Actions checks pass. Perform the remaining keyboard, screen-reader, contrast and mobile tests in [ACCESSIBILITY.md](ACCESSIBILITY.md).
