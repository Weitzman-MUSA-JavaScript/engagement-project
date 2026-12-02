# MRT Pulse

A community-powered early signal for possible delays on Singapore's MRT and LRT.

## Project Proposal

1. **The specific participants/community I want to engage are...** MRT and LRT riders who want timely, station-level information while commuting.
2. **The contributions/input I am inviting them to make are...** Anonymous station searches and explicit reports when they experience a delay.
3. **The participants will benefit from contributing their input by...** Seeing whether other riders are reporting a similar issue before an official service update is available.
4. **The users that will use the collected data are...** Riders checking a station or rail line before or during a trip.
5. **The collected data will benefit those users by...** Showing recent search activity separately from reported delays, without presenting community reports as official announcements.

## Overview

Search for or select an MRT/LRT station on the map. Selecting a station tilts the map into perspective; the back button returns to the default map view. The station detail panel shows a six-hour activity chart in 15-minute intervals.

Searches contribute to a separate activity signal and never count as delay reports. A possible-disruption warning appears when at least three distinct anonymous Firebase users search for the same station within a rolling 15-minute window. A disruption signal appears when at least three distinct anonymous Firebase users report a delay at that station in the same window. These signals expire as activity ages out and are not official service announcements. The chart contains aggregate activity collected from deployment onward; it does not expose raw participant records.

The home screen lists active disruption signals separately from search surges, ordered by recent report count. Selecting a listed station opens its detail view, and active disruptions pulse on the map.

Until Firebase is configured, the page runs in preview mode. Preview reports stay in the current browser tab and are not shared.

## Data & Citations

* **Rail reference data:** Singapore rail stations, entrances, and line geometries from [cheeaun/sgraildata](https://github.com/cheeaun/sgraildata).
* **Station-code sprite:** `data/stations.json` and `data/stations.png`, based on assets from [cheeaun/railrouter-sg](https://github.com/cheeaun/railrouter-sg). Review the source repository's license and attribution requirements.
* **Basemap:** Mapbox style and Mapbox GL JS.
* **Participant data:** Station search signals and explicit delay reports. Raw records are private to the server function; authenticated clients can read only aggregate station summaries.

## Technical Details

The interface uses HTML, CSS, vanilla JavaScript modules, and Mapbox GL JS. Firebase's modular Web SDK is loaded from the official CDN. Anonymous Firebase Authentication identifies a browser without requesting a name or email. A callable Cloud Function stores and aggregates search/report events in Cloud Firestore; Firestore rules deny client access to raw events.

### Firebase setup

1. Create a Firebase project and register a web app.
2. Enable **Anonymous** sign-in in Firebase Authentication and create a Cloud Firestore database in `asia-southeast1`.
3. Copy the web app configuration into `js/firebase-config.js`.
4. Install the Firebase CLI, sign in, and select your project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use --add
   ```

5. Install the function dependencies and deploy the rules, indexes, and callable:

   ```sh
   npm --prefix functions install
   firebase deploy --only firestore:rules,firestore:indexes,functions
   ```

Cloud Functions deployment requires the Firebase project's Blaze plan, which may incur charges. Set a budget alert before enabling billing. Do not put service-account credentials in the browser or repository; the web app configuration is public and Firestore security rules protect the data.

To serve the static app locally, run `python -m http.server 8000` from the repository root and open `http://localhost:8000`.
