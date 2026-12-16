# Assembly Connect

A community reporting tool that lets residents in Ghana put neighborhood problems on a map, contribute evidence, and follow what happens next.

I chose the **Accra Metropolitan Assembly** for this class prototype. Residents can report a blocked drain, uncollected waste or a damaged drain cover. The app does not send complaints to a government agency.

## Project Proposal

1. **The specific participants/community I want to engage are...**

   Residents, market traders, and small business owners in the Accra Metropolitan Assembly pilot area who encounter problems such as blocked drains, uncollected waste, and damaged drain covers in their neighborhoods. I want to start with one assembly so the reporting categories and review process fit a specific place.

2. **The contributions/input I am inviting them to make are...**

   Reports with a map location, description, optional photo, and details about what they observed and when. Participants can also add observations to an existing report, indicate “This affects me too,” and provide an update when an issue changes or appears to have been fixed.

3. **The participants will benefit from contributing their input by...**

   Having a shared record of an issue they want addressed, seeing whether someone has already reported it, and following its progress without starting a new complaint each time. They can add evidence and show that a problem affects others in the neighborhood. The aim is to make reporting and follow-up easier; submitting a report does not guarantee a repair or an assembly response.

4. **The users that will use the collected data are...**

   Residents checking problems in their area, and designated assembly staff reviewing reports and coordinating a response. For the class project, a demonstration reviewer role stands in for assembly staff. There is no confirmed assembly partnership yet.

5. **The collected data will benefit those users by...**

   Giving residents a view of reported problems and recorded updates. For assembly staff, the map, photos, and observations would help locate issues, identify repeated reports, assess their impact, assign the appropriate team, and keep a record of action taken.

## Overview

When I see a blocked drain on my way to the market, I want to know whether somebody has already reported it. I can search by landmark or check the map. If a report exists, I can add a photo or an observation, indicate that it affects me too and find it again under **Following**.

In the report form, I can search for an address or landmark. Picking a result fills in the coordinates. I can drag the pin to the exact spot, tap the map, enter coordinates or use my device location. Before I submit, the form shows open reports in the same category within 200 metres. I picked that distance for the demo. It lets me check the next street without automatically merging two different problems.

I kept three questions separate. What did someone see? How many people say it affects them? What priority did the reviewer assign, and why? The support count describes participation. It does not determine priority or estimate how many people in the city are affected.

A reviewer can assign a team and record an update. Residents can see the change from **Submitted** to **Acknowledged**, **In progress**, **Resolved** or **Referred** in the history. Following is an in-app list.

## Initial Wireframes

The wireframes cover desktop browsing, mobile reporting, submission and follow-up, and the assembly review workspace.

- [Open the wireframe gallery](docs/wireframes/index.html)
- [View the boards and interaction notes](docs/wireframes/README.md)

The gallery is a static preview. Its illustrated buttons and forms are not functioning app controls.

## Data & Citations

- **Pilot area.** I used the “Accra Metro” layer in the [Accra Metropolitan Assembly drainage map](https://ama.gov.gh/documents/Drainage_Map_AMA0.pdf) dated 27 February 2023. The app uses this approximate 23.4 km² outline for the pilot. Current service limits may differ.
- **Basemap.** [OpenFreeMap Positron](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- **Address search.** After I type at least three characters and pause for 400 milliseconds, the app sends my search text to [Photon](https://github.com/komoot/photon). I can also press Search or Enter right away. The app shows up to five OpenStreetMap matches inside the pilot boundary.
- **Reports.** The eight sample locations, descriptions, dates, support counts and reviewer actions in src/config.js are fictional. Participants supply additional reports, photos, observations and support. The history identifies reviewer actions as demonstrations. Any examples shown in the wireframes are also fictional.

The [wireframe notes](docs/wireframes/README.md#design-references) include the design references used to shape the reporting and review process. These are design references, not sources of report data.

### How I prepared the pilot boundary

I joined the dashes in the PDF’s Accra Metro layer and used the four georeferenced corners to convert the outline into UTM zone 30N. The two parts meet at one point, so I kept both in one MultiPolygon. I simplified the outline with a 1.5 metre tolerance and converted it to longitude and latitude in [src/accra.json](src/accra.json). The gaps between dashes make the boundary approximate. The map and the report form use the same file.

## Technical Details

I used the Week 11 earthquake map for the shared filters and the Week 12 Global Street Vibe Atlas for the Vue components, MapLibre markers and Firestore listeners. Week 8 covers browser storage, which powers the standalone demo. Turf checks the pilot boundary and nearby reports.

I keep the selected report, filters, draft location and session in `App.vue`. For example, when I pick a report from the list, the same selection opens the details panel and zooms the map. On a phone the list opens first. The browser downloads MapLibre when I first open the map, a report or the form.

### Vue components and data flow

```mermaid
flowchart TD
    App["App.vue"]
    Browse["ReportFilters, ReportList and ReportMap"]
    Form["ReportForm"]
    Details["ReportDetails"]
    Auth["AuthPanel"]
    Accounts["auth.js"]
    Identity["Firebase Authentication"]
    Reports["reports.js"]
    DB[("Cloud Firestore")]

    App <-->|"Filters, reports and selection"| Browse
    AddressSearch -->|"Landmark and location"| Form
    PhotoInput <-->|"Resize to JPEG"| Photos["photos.js"]
    PhotoInput -->|"Preview and attach"| Form & Details
    Form -->|"Submit report"| App
    App -->|"Selected report"| Details
    ReviewerPanel -->|"Team, priority and status"| Details
    Details -->|"Support, follow, observe or publish"| App

    App -->|"Open sign-in dialog"| Auth
    Auth -->|"Register or sign in"| Accounts
    App -->|"Sign out"| Accounts
    Accounts <-->|"Session"| Identity
    Accounts -->|"Check reviewer access"| DB
    Accounts -->|"User and reviewer role"| App

    App <-->|"Save contributions and listen for updates"| Reports
    Details <-->|"Selected report's observations"| Reports
    Details --> ReportPhoto
    ReportPhoto <-->|"Fetch attached JPEG"| Reports
    Reports <-->|"Records and photo documents"| DB
```

**Signing in.** `AuthPanel.vue` handles registration and sign-in. The sign-out button lives in `App.vue`. Both use `auth.js`, which listens for session changes and checks for a `reviewers/{uid}` document. Firestore rules enforce who can publish reviewer updates.

**Opening a report.** The list and map share the report data. When I open a report, `ReportDetails.vue` listens for observations on that report only. `ReportPhoto.vue` loads any attached photos. Closing the details panel stops the observation listener.

### Report submission flow

```mermaid
flowchart TD
    Start["Resident selects a location and completes ReportForm"]
    Validate{"Are required fields valid?"}
    Correct["Show field errors and keep entered details"]
    Save["Save the report and optional photo together"]
    Result{"Did saving succeed?"}
    Retry["Keep the draft, explain the error and offer Retry"]
    Update["Add the saved report and its ID to shared state"]
    Display["Refresh the filtered list and map markers"]
    Confirm["Show confirmation and open report details"]

    Start --> Validate
    Validate -->|"No"| Correct
    Correct --> Start
    Validate -->|"Yes"| Save
    Save --> Result
    Result -->|"No"| Retry
    Retry --> Save
    Result -->|"Yes"| Update
    Update --> Display
    Display --> Confirm
```


### Preview the wireframes

Open `docs/wireframes/index.html` in a browser, or right-click that file in VS Code and choose **Open with Live Server**. SVG and PNG versions of each board are in the same directory.

## Run the app

From the project directory with mise installed, run

```sh
mise install
mise exec -- npm ci
mise exec -- npm run dev
```

Open the Local URL printed by Vite. The report confirmation shows where submissions go. **Browser only** stores changes in this browser, **Local emulator** uses the Firebase emulator, and **Cloud Firestore** uses the configured Firebase project. Only the last option writes to the Firebase console.

With no Firebase settings, choose **Sign in** to try either simulated role in the browser. Browser storage is limited, especially with photos. Use fictional data.

## Try shared reports locally

Use Firebase CLI and a Java runtime supported by the emulator. In one terminal run

```sh
mise exec -- npx firebase-tools emulators:start --only auth,firestore --project demo-assembly-connect
```

In a second terminal run

```sh
VITE_USE_EMULATORS=true mise exec -- npm run dev
```

Use the same URL in two separate browser profiles. Register two test accounts. In the [Emulator UI](http://127.0.0.1:4000), copy the second account's UID from Authentication. Create a document in the reviewers collection with that exact UID as its ID and a role field set to reviewer. Sign in again or reload the second browser. **Review queue** appears. Emulator data lasts for the session unless you export it.

## Shared Firebase setup

1. Create a dedicated Firebase web app and enable Email/Password sign-in and Firestore. Add localhost and freddie999.github.io to the authorized domains. Restrict the web key to the app's origins and required Firebase APIs.
2. Copy .env.example to .env.local. Fill in the three VITE_FIREBASE values from the web app settings and restart Vite. Vite embeds these values in the frontend. Keep private keys and service account credentials out of the app.
3. Publish [firestore.rules](firestore.rules) to the dedicated project before collecting test submissions. With an authorized Firebase CLI session, use the following command, replacing YOUR_PROJECT_ID with that project's ID.

```sh
mise exec -- npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
```

4. Register a reviewer and create the reviewers document in the Firebase console just as in the emulator. Only an administrator should create these documents. The rules check document existence. Remove the document to revoke permission.

### What gets stored

- Reports have a random AMA reference, category, coordinates, landmark, description, observation date, impact, a `hasPhoto` flag, author UID and server timestamp. The form checks the polygon. Firestore checks the enclosing rectangle and field constraints. The server does not independently verify the reported location or observed date.
- Reports and observations are public. Email and password stay in Authentication. Public records use account UIDs. Support uses one document per account and report, which its owner can remove. Following records are private to the account.
- Reviews are separate, create-only records with previous and new status, team, priority, reason, public update, author and time. The newest review supplies the current status. Residents cannot change reports, create review records or grant themselves access.
- On a phone, I can tap **Take photo** to request the rear camera or **Choose photo** to attach an existing image to a report or observation. I can preview, replace or remove it before posting. The browser accepts JPEG, WebP and PNG files up to 15 MB, plus HEIC and HEIF on browsers that can open them.
- The app redraws the photo as a JPEG up to 800 pixels on the long side to remove embedded metadata. Firestore stores this copy in `reports/{id}/photos/main` or `observations/{id}/photos/main`. A batch saves both documents together so a failed upload leaves no partial submission. The rules check the JPEG data URL and limit it to 600,000 characters.
- Older records and browser-only reports still display their inline photos. Older Firestore reports still include those bytes when the list loads. The eight fictional reports carry a **Sample** label on cards, nearby suggestions and map marker descriptions.

## Checks and deployment

```sh
mise exec -- npm run js-lint
mise exec -- npm run css-lint
mise exec -- npm run build
mise exec -- npm run preview
```

1. Publish [firestore.rules](firestore.rules) in the [Firebase console](https://console.firebase.google.com/project/assembly-connect-208c0/firestore/rules) before using the new photo format. The Pages workflow only deploys the website. Refresh any open app tabs after updating the rules and site.
2. Under [Actions variables](https://github.com/Freddie999/engagement-project/settings/variables/actions), add three repository variables. Copy `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_APP_ID` from your working `.env.local`. Leave that file out of Git. Without the project ID the app runs in browser-only mode.
3. In [Pages settings](https://github.com/Freddie999/engagement-project/settings/pages), choose **GitHub Actions** as the source. Push the app and workflow to `main`. Check [Actions](https://github.com/Freddie999/engagement-project/actions) for a successful build and deployment.
4. Open [Assembly Connect](https://freddie999.github.io/engagement-project/) on a phone. Submit a fictional report with a photo and check that the confirmation says **Cloud Firestore**. Open the report in a second browser and verify that the photo and reviewer updates appear.

Local checks covered Chrome at widths from 320 to 1360 pixels, keyboard navigation, axe scans, denied geolocation, invalid and optional photos, a failed save and retry, and reload persistence. Two emulator sessions exercised support, following, observations and reviewer updates. Direct resident writes to reviewer roles, status and reviews were denied.

## Short demonstration

1. Start at Makola Market. Filter for blocked drains and find the same issue on the map and in the list.
2. Enter 5.5481, -0.2071 in a new blocked drain report. Open the nearby suggestion, add an observation and follow it. Reload to show the saved record.
3. Demonstrate a separate report at 5.5350, -0.2420. Review the impact and location before saving. Show the reference and the demo notice.
4. In the reviewer session, find the reference, assign a team, explain the priority and acknowledge the report. Return to the resident's browser to see the update. Explain why a support count alone cannot measure urgency.

[Class pull request](https://github.com/Weitzman-MUSA-JavaScript/engagement-project/pull/46) · [Project issues](https://github.com/Freddie999/engagement-project/issues)
