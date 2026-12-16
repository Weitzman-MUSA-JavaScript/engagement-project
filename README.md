# Community safety mapping

[Open the site](https://frogzorz.github.io/engagement-project/)

Jamie Song, MPH · MUSA 6110 · Fall 2026 · Professor Mjumbe Poe

AI assistance was used to draft and edit portions of this README.

Community safety mapping is a participatory map for a facilitated neighborhood safety discussion in Philadelphia. Participants pin places on a map and describe a concern, a helpful community asset, or an idea for improvement. After they contribute on their own, they review and respond to other people's contributions, and a facilitator can lead a group review and export the results. It builds on the firearm violence story map (Project 1) and dashboard (Project 2), which show where burden has persisted, by inviting the people who live and work in those places to add what the data can't show.

## What participants can do

1. **Start or resume.** Each participant gets an anonymous identity with a return code, so they can come back later on the same or another device.
2. **Add a place.** Search for a Philadelphia address, intersection or landmark, click the map, enter coordinates, or describe a place in words without placing a pin. Choose whether it is a concern, an asset or an idea, add a topic and optional time context, and save. A confirmation receipt shows what was saved.
3. **See what others shared.** After contributing independently, participants open everyone's places on the map, colored by type over the persistently elevated tracts, filter them by topic, type, text or location, and answer structured questions about each one.
4. **Group review.** A facilitator can step through contributions one at a time on an aerial basemap and export contributions as CSV, JSON or GeoJSON for follow-up.

Contributions can be edited or withdrawn, and each saved version is kept. Counts describe the records that were submitted. They don't measure how common a problem is or establish neighborhood-wide agreement.

## Guiding statements

1. **The specific participants/community I want to engage are...** residents, workers and community organizers in Philadelphia neighborhoods, especially those where firearm injury rates stayed above the historical benchmark in both 2020–2022 and 2023–2025, along with the facilitators who lead neighborhood safety conversations, such as staff at community-based violence prevention programs, recreation centers and civic associations.
2. **The contributions/input I am inviting them to make are...** places that matter for safety in their neighborhood: concerns about specific locations, community assets that help people feel safe, and ideas for improvement. Each contribution can be pinned on the map or described in words, with optional notes on topic and time of day. Participants also respond to each other's contributions, saying whether they share an experience and adding their own perspective.
3. **The participants will benefit from contributing their input by...** seeing their local knowledge recorded alongside their neighbors' rather than lost after a meeting, learning how others experience the same places, and having a shared, concrete record to bring to conversations with community organizations and the city.
4. **The users that will use the collected data are...** the participants themselves, the facilitators who run the sessions, and the community organizations and city staff who plan outreach, programming and physical improvements in these neighborhoods, such as violence prevention outreach teams and neighborhood planners.
5. **The collected data will benefit those users by...** pointing them to specific places and ideas, in residents' own words, that tract-level injury rates can't show. It helps them decide where to focus outreach, which assets to protect or expand, and which improvement ideas to explore further with residents. The contributions describe lived experience and are not a count of incidents or a measure of agreement across the neighborhood.

## Data sources

- Basemap: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Aerial imagery for group review: [PEMA 2021–2023 imagery via PASDA](https://imagery.pasda.psu.edu/arcgis/rest/services/PEMAImagery2021_2023cache/MapServer)
- City boundary for display and point checks: [Philadelphia City Limits, OpenDataPhilly](https://opendataphilly.org/datasets/city-limits/)
- Address and intersection lookup: [City of Philadelphia geocoder](https://citygeo-geocoder-pub.databridge.phila.gov/arcgis/rest/services/Geocoders/Philly_Composite_Locator/GeocodeServer)
- Persistently elevated census tracts (map layer): tracts whose shooting-victim rate was above the fixed 2015–2019 upper-quartile benchmark in both 2020–2022 and 2023–2025, from the Project 1 analysis of [City of Philadelphia shooting victims (OpenDataPhilly)](https://opendataphilly.org/datasets/shooting-victims/) and 2020–2024 ACS population. Dissolved and simplified for display in `site/public/js/elevated-tracts.js`.
- Contributions and responses: submitted by participants through this site and stored in Cloud Firestore.

The map and footer credit these sources in the interface.

## Technical details

- **Front end:** plain HTML, CSS and JavaScript in `site/public/`, with no framework. The map is a lightweight custom SVG map with OpenStreetMap tiles, sharing one Web Mercator viewport so tiles and points line up.
- **Persistence:** the GitHub Pages build connects directly from the browser to Firebase Authentication and Cloud Firestore. `site/firestore.rules` enforces access, ownership and versioning. A Node/SQLite server is used for local development.
- **Exports:** contributions download as CSV, JSON and GeoJSON (WGS84, longitude and latitude order). Participant credentials and response comments are excluded.
- **Styling:** IBM Plex Sans and the shared color theme used in the story map and dashboard.
- **Accessibility:** labeled native form controls, visible focus, keyboard-reachable map placement and a text alternative to placing a pin, modal focus management, and layouts that reflow at narrow widths and with enlarged text.

The earlier low-fidelity [wireframe](wireframe/README.md) is preserved in `wireframe/`. Firebase setup is documented in [site/FIREBASE-SETUP.md](site/FIREBASE-SETUP.md).

### Run and check locally

With Node 24, from this folder:

```sh
npm ci --include=dev
npm run dev            # local server at http://127.0.0.1:8012/
npm run test:site
npm run test:wireframe
npm run js-lint
npm run css-lint
npm run build:pages    # GitHub Pages build in site/dist/pages/
```

`npm run test:firebase` runs the Firestore rules tests and needs the Firebase emulator.
