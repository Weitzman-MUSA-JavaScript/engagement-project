# Philadelphia Microclimate Experience Map

A participatory map for sharing how heat, cold, and wind feel in different places around Philadelphia.

## Project Proposal

1. **The specific participants/community I want to engage are...**

   People who walk, bike, or wait for public transportation in Philadelphia and experience outdoor conditions as part of their daily outdoor trips. 

2. **The contributions/input I am inviting them to make are...**

   Participants can select a location on a map and share how warm or cold and/or how windy it felt (categories like warm, cold, hot, etc.), when they experienced it (time, month, season ), how they were traveling (walk, bike, stand), and any optional addtional comments about the place.

3. **The participants will benefit from contributing their input by...**

   Sharing local experiences and seeing observations from other people. These observations can help participants become aware of places where people have experienced heat, cold, or wind during particular times and seasons. Also, these perception data can be used to validate the micro-climate model's result like UTCI map.

4. **The users that will use the collected data are...**

   Philadelphia walkers, cyclists, and transit riders exploring others' experiences, as well as community organizations or planners interested in understanding where people report uncomfortable outdoor conditions. Also for micro-climate researchers to validate their models.

5. **The collected data will benefit those users by...**

   Providing place-based observations that can help people explore patterns and identify locations for further investigation. Help researcher to improve their models.

## Overview

The proposed application will display participant observations on a map centered on Philadelphia. A participant can choose a location, fill in an observation form, and submit a report. After submission, the application will confirm the result and make saved observations available for others to explore. Selecting an observation will show its details, including when it was experienced.

Participants can click the map or use its center to choose a location, submit an observation, view details, and filter observations by thermal feeling and wind. The map supports scroll zoom and a choice of street or satellite imagery. A dashed line shows Philadelphia's city limits. The study area is a bounding box around Philadelphia. The recent observations list provides a way to browse records without clicking markers.

## Data & Citations

### Reference data

- **Street basemap** uses [OpenStreetMap](https://www.openstreetmap.org/copyright).
- **Satellite basemap** uses [Sentinel-2 cloudless 2016](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/), containing modified Copernicus Sentinel data from 2016 and 2017, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Imagery is displayed at its native detail through zoom 14 and enlarged at closer zooms.
- **Philadelphia city limits** come from the project-provided `philly_boundary.shp` in [`data/source/`](data/source/). The web map displays a [GeoJSON conversion](src/data/philly-boundary.geojson) reprojected from NAD83 Pennsylvania South State Plane to WGS 84.

Observation points are reports contributed by participants. They represent personal experiences at a given time and place. Comparing them with a model such as UTCI would require matching conditions and times and accounting for how the reports were collected.

### Participant-contributed data

Each observation is planned to contain:

| Field | Description |
| --- | --- |
| Location | Map-selected coordinates in the Philadelphia area. |
| Thermal feeling | Hot, comfortable, or cold, if reported. |
| Wind feeling | Low, moderate, or strong, if reported. |
| Observation month and time of day | Pick a month and Morning, Midday, Afternoon, or Night. |
| Exact observation date and time | Optional, in Philadelphia local time. |
| Travel mode | For example, walking, biking, waiting for transit, or other. |
| Comments | Optional context, such as a lack of shade or wind between buildings. |

Participants can report thermal feeling, wind, or both. An exact time fills in the month and period automatically. Morning starts at 5 a.m., midday at 11 a.m., afternoon at 2 p.m., and night at 6 p.m. Firestore assigns a separate timestamp when a submission is saved. Shared records include the selected coordinates and optional public comments.

## Technical Details

Vue manages the form and filters, Leaflet renders the map, and Vite runs and builds the web app. With Firebase configured, the app listens to the 250 newest records in Firestore and signs users in anonymously when they submit an observation.

### Run locally

Use Node.js 24 and run these commands from the project directory:

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite. To try the same interface with observations saved only in your own browser, run `npm run dev -- --mode demo`. Without Firebase configuration, the app also opens in local demo mode.

### Connect Firestore

1. Copy `.env.example` to `.env.local` and fill in the Firebase Web app configuration. Restart Vite after you edit this file.
2. Enable Anonymous sign-in and create the default Firestore database in the same Firebase project.
3. In Firebase Console, open **Firestore → Rules**, paste the contents of [`firestore.rules`](firestore.rules), and publish them. The rules allow public reads of observations and validated anonymous submissions. To check sharing, submit a clearly labeled test observation and open the site in another browser session. Test observations can be removed from the Firebase Console.

If you published the original rules, publish the updated rules to accept the month and time-of-day fields. Existing observations with only an exact timestamp are still readable.

### Build and check

Run `npm run build`, `npm run js-lint`, and `npm run css-lint`. Vite builds the site into `dist/`.

### Deploy on GitHub Pages

1. In the GitHub repository, open **Settings → Pages** and select **GitHub Actions** as the publishing source. Enable workflows from the **Actions** tab if they are disabled on your fork.
2. Under **Settings → Secrets and variables → Actions → Variables**, add the four `VITE_FIREBASE_*` names from [`.env.example`](.env.example) as repository variables. Use their values from your local `.env.local`.
3. Push the project to `main`. The **Deploy static content to Pages** workflow builds the app and publishes `dist/`. The deployment URL appears under **Settings → Pages** when the workflow succeeds.
