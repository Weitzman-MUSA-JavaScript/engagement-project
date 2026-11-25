# Philadelphia Daylighting Ideas — starter app

This is a first working scaffold for the `oamartin-upenn/engagement-project` repository.

## What it does

- Displays a Leaflet map centered on Philadelphia.
- Lets a visitor click the map to select a location.
- Saves an intersection suggestion to Cloud Firestore.
- Shows suggestions submitted by other visitors in real time.
- Lets each anonymous Firebase user upvote an idea once.
- Enforces a five-suggestion limit in the browser interface.

The organization claim/application workflow is intentionally a later phase. This starter does **not** give organizations permission to claim locations or authorize right-of-way changes.

## 1. Create a Firebase project

1. Go to <https://console.firebase.google.com/> and create a project.
2. Add a Web App to the project.
3. Copy the Firebase web app configuration.
4. In **Build → Authentication → Sign-in method**, enable **Anonymous**.
5. In **Build → Firestore Database**, create a database.
6. Open the Firestore **Rules** tab and paste the contents of `firestore.rules`, then publish the rules.

Do not use permissive test rules such as `allow read, write: if true` for a deployed app.

## 2. Add your Firebase web configuration

Open `js/firebase.js` and replace the placeholder values in `firebaseConfig` with the configuration for your Firebase Web App.

The Firebase web API key is a project identifier, not a server-side secret. Do not put service-account JSON, Admin SDK credentials, or other privileged secrets in browser JavaScript. Firestore Security Rules are what protect the database.

## 3. Run the site locally

Because this project uses JavaScript modules, open it through a local web server rather than double-clicking `index.html`.

If you have Node.js installed, from the project folder run:

```bash
npx serve .
```

Then open the local URL printed in the terminal.

Alternatively, use the Live Server extension in Visual Studio Code.

## 4. Publish with GitHub Pages

The existing repository has a GitHub Pages workflow that publishes the repository root. This starter keeps that simple structure: `index.html`, `styles.css`, and `js/` are all at the root.

Commit and push the files to `main`. Once GitHub Pages is enabled for the repository, the workflow should publish the site.

## 5. Test the basic flow

1. Open the site and wait for the Firebase connection.
2. Click a location on the map.
3. Choose at least one intervention type.
4. Submit the suggestion.
5. Open the deployed site in another browser or private window and confirm that the suggestion appears.
6. Upvote it once. Try voting again from the same browser; Firestore rules should reject a second vote from the same anonymous UID.

## Data model

Each document in the `intersections` collection contains:

- `lat`, `lng`: selected point coordinates
- `title`: optional intersection name
- `description`: optional explanation
- `interventionTypes`: selected intervention categories
- `createdBy`: Firebase anonymous user ID
- `status`: initially `suggested`
- `upvotes`: integer count
- `createdAt`: Firestore server timestamp

Each vote is stored at:

`intersections/{intersectionId}/votes/{firebaseUserId}`

The vote document and increment to `upvotes` are committed together in one batch. Firestore rules check that the vote document is newly created before allowing the count to increase.

## Important limitations to address before a public launch

- The five-suggestion limit is currently a browser-side convenience, not a secure global limit. A visitor could bypass it by clearing browser storage or using another browser. Enforce it with a trusted backend or Cloud Function before relying on it.
- Anonymous authentication identifies a browser session, not a verified person. It is suitable for a low-friction prototype, not for proving that someone represents an organization.
- The app currently uses map clicks as approximate locations. It does not yet snap clicks to street intersections or validate that a point is actually an intersection.
- It does not yet load official street centerlines, traffic-control devices, or other reference datasets. Add those layers after confirming their source, format, license, and attribution.
- Organization claims, administrator moderation, abuse reporting, and application review are not implemented.
- Add Firebase App Check, rate limiting/abuse monitoring, and a tested production security ruleset before promoting the app widely.
- Review accessibility, keyboard interaction, mobile layouts, and content moderation before launch.

## Suggested next development steps

1. Add Philadelphia street centerlines and intersection snapping.
2. Add a detail view showing nearby ideas and their support.
3. Add organization accounts and a reviewed claim/application process.
4. Add a moderator interface with role-based permissions.
5. Add data export for planners and participating organizations.
