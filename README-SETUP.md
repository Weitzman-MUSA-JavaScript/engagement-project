# Philadelphia Daylighting Ideas — app setup

The working website is in this folder (`Engagement Project/` in the repository).

## What this app does

- Displays a Leaflet map centered on Philadelphia.
- Shows a two-slide introduction on first visit, with editable text and photo placeholders.
- Lets visitors click the map to select a proposed location.
- Saves public intersection suggestions to Cloud Firestore.
- Shows suggestions submitted by other visitors in real time.
- Lets each anonymous Firebase user upvote an idea once.
- Lets submitters optionally report whether they live within 1/4 mile of the proposed intersection.
- Lets submitters optionally share a home address, with explicit consent, in a separate private Firestore subcollection.

The organization claim/application workflow and planner dashboard remain later phases. A suggestion is not permission to alter the public right-of-way.

## 1. Firebase setup

1. Go to <https://console.firebase.google.com/> and open the project.
2. In **Build → Authentication → Sign-in method**, enable **Anonymous**.
3. In **Build → Firestore Database**, open the existing database.
4. Open the Firestore **Rules** tab.
5. Paste the current contents of `firestore.rules` from this folder and click **Publish**.

Do not use permissive test rules such as `allow read, write: if true`.

**Important:** Publish the updated rules before testing submissions with residency information. The current deployed rules do not include the new private subcollection permissions until you publish this file.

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

- Edit the headings and paragraphs inside `intro-slide-1` and `intro-slide-2`.
- Add your images to `images/intro/` using the suggested filenames in that folder's README.
- The image slots already point to those filenames. When a matching image exists, it replaces the placeholder automatically.
- Update each figure's caption, alt text, and photo-credit text.
- If you want to use a different filename, change the matching image's `data-image-src` value.

See `images/intro/README.md` for suggested filenames and photo guidance. Use images you have permission to publish and include attribution.

The introduction appears once per browser, using local storage. Visitors can reopen it with **What is this project?** in the page header. To make the introduction appear again during testing, clear the site's local storage entry named `daylighting-intro-seen-v1` in the browser's Developer Tools → Application → Local Storage, or use a fresh browser profile.

## 5. Resident proximity and address privacy

Both residence fields are optional:

- **Lives within 1/4 mile:** a self-reported response (`yes`, `no`, or `unsure`). The app does not independently calculate or verify this distance.
- **Home address:** optional. A visitor must check the consent box before submitting an address.

Public suggestion data stays in `intersections/{intersectionId}`. Address and proximity data are stored separately at:

```
intersections/{intersectionId}/residentDetails/{firebaseUserId}
```

The address is not copied into the public intersection document, public idea card, or map marker. Firestore rules allow the submitter to read, update, or delete their own residency record. Accounts carrying the trusted custom claim `planner: true` can read resident records for planning purposes.

Planner access is **not enabled for any account by this code alone**. A trusted project administrator must assign the custom claim through the Firebase Admin SDK in a secure server-side environment. Never add a client-side button or form that assigns the planner claim. Do not distribute service-account credentials to the browser.

Firebase project administrators with database access can also access Firestore data. The form's consent explanation says this. Before opening the site to the public, define who the planners are, how planner accounts are authenticated, how long addresses are retained, how deletion requests will be handled, and what analysis will be performed.

The 1/4-mile response is self-reported. The app does not currently geocode addresses or automatically calculate the distance from a home to an intersection. Do not describe the response as verified proximity.

**Prototype limitation:** The current anonymous Firebase identity is a browser-level identity, not a verified real-world person. The submitter can access their own private record while using the same anonymous Firebase identity. A different browser or cleared authentication state may create a new anonymous identity. This is suitable for a prototype, not a verified resident enrollment system.

## 6. GitHub Pages deployment

The repository's Pages workflow is configured to publish this `Engagement Project/` folder. Commit changes to the repository's `main` branch and confirm the deployment in the GitHub Actions tab.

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
- Map clicks are approximate. The app does not snap clicks to official street intersections.
- Address geocoding and automatic proximity calculation are not implemented.
- Planner roles require secure custom-claim provisioning; a planner dashboard is not implemented.
- Add Firebase App Check, rate limiting/abuse monitoring, moderation, a data-retention policy, and a tested production ruleset before broad public use.
- Test rules using the Firebase Emulator Suite or a dedicated test project before accepting real personal addresses.
- Review accessibility, keyboard interaction, mobile layouts, and content moderation before launch.

## 9. Test the updated flow

1. Publish the updated `firestore.rules` in Firebase Console.
2. Run the app locally.
3. Confirm the introduction appears; use Next, Back, Skip, and Explore the map. Close it and test reopening it from the header.
4. Submit a test suggestion with no address and no proximity response.
5. Submit another test suggestion with **Yes** for living within 1/4 mile, but no address.
6. Submit a test suggestion with a test address and the consent box checked.
7. In Firestore, verify the public intersection document contains no address. Verify the separate `residentDetails` document exists.
8. While signed in as the submitting anonymous user, verify the own-record read works through the Firebase Emulator or an authorized test query.
9. Verify an unrelated anonymous account cannot read the private resident record.
10. Verify an account with a trusted `planner: true` custom claim can read the private record, once planner provisioning is configured.
11. Confirm a normal website visitor can still see the suggestion and upvote it without seeing any address.