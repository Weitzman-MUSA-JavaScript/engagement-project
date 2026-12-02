# Library of People: An Outdoor Classroom Map

A participatory map where community members host and request outdoor classes at the old Polacca Day School. Each class is matched to a place on the site using the studio's analysis of slope, sun, wind, runoff and facing.

> **Prototype notice:** This tool was built alongside a landscape design studio project. It is designed for future use with the community, but the sample classes, requests and notes in the demo are simulated, not real community input.

## Project Proposal

### Context

My studio project reimagines the old Polacca Day School, at the foot of First Mesa, as a **"Library of People"**: a place where knowledge is shared through making, growing and working together outdoors. Pottery, weaving, corn planting, food preparation, dance and play each need different conditions. Some need shade and shelter from wind, some need full sun, and planting needs ground that receives runoff.

In studio I overlaid five analysis layers (**slope, aspect, sunlight, wind and hydrology**) to find planting and gathering zones. This tool turns that analysis into something the community can use directly: people describe a class in everyday words, and the map finds the places that can support it.

### Guiding Statements

1. **The specific participants/community I want to engage are...**
   Members of the Polacca and First Mesa community who would teach or learn at the future outdoor learning site:
   * **Knowledge holders** (potters, weavers, corn growers, cooks, dancers) who could host a class.
   * **Learners** of all ages: children and their teachers, youth and adults.
   * **School staff** planning outdoor lessons.

2. **The contributions/input I am inviting them to make are...**
   * **Classes:** what they will teach, when (season and time of day), how many people, what the activity needs, and the place on the site they choose.
   * **Learning requests:** what they would like to learn and when they are free.
   * **Site notes:** observations about specific spots, such as *windier than the map shows* or *water pools here after rain*.

3. **The participants will benefit from contributing their input by...**
   * Finding places on the site that suit their activity at the right time, without needing to read the GIS analysis.
   * Connecting hosts and learners: requests show hosts what people want to learn, and hosts can turn a request into a class with one click.
   * Seeing their knowledge, both of craft and of the land, recorded as part of the site.

4. **The users that will use the collected data are...**
   The **design team** for the Polacca Day School site, and the **community and school stakeholders** who will decide how the site is built, phased and programmed.

5. **The collected data will benefit those users by...**
   * Showing **what the site can't host yet**: requests that no place can meet, and which needs block them. For example, if a summer market can't find shade and shelter, that points to building a ramada and windbreak.
   * Showing **when and where the site is busy**, by season, time of day and spot.
   * Flagging **where people's experience disagrees with the analysis**, which marks the places to verify on the ground.

## Overview

The interface is a map of the site with a side panel of three tabs. It opens on Teach. On phones, the map sits above the panel.

| Tab | Who it's for | What it does |
| --- | --- | --- |
| **Teach** | Hosts | Describe a class in five steps (what, date and time, needs, place, post). The map filters the site live to the candidate areas that fit. |
| **Learn** | Learners | *Join a class:* browse classes by season, time of day and activity, join one, or leave a note about a spot. *Ask for a class:* the request is checked against the site and added to a request board that hosts can pick up. |
| **Insights** | Design team | Gaps the site can't host yet, busy times and spots, notes that disagree with the analysis, and a data download. |

### How a host finds a place (Teach)

Teach is a five-step wizard, one step at a time, with Back/Next and a live result line ("5 good places for 10 people") fixed at the bottom of the panel. The map recolours with every change, at every step.

1. **What:** pick the activity from cards, set the group size and who it's for.
2. **When:** pick the date and time of day. Places other classes have booked then show as *Taken*.
3. **Needs:** five rows are pre-filled for the activity, and each one maps to one analysis layer. Each row has a **Required** switch:

   | Need | Options | Analysis layer and rule |
   | --- | --- | --- |
   | Ground | Flat / Gentle slope OK / Any | Slope: flat ≤ 5% (the studio's planting threshold), gentle ≤ 10% |
   | Sun | Sunny / Shady / Any | Direct sun hours: sunniest or shadiest quarter of the site |
   | Wind | Sheltered / Any | Wind speed: calmest quarter of the site |
   | Rainwater | Stays dry / Gets rainwater / Any | Flow accumulation: outside the top 10% of flow; or above-median flow but outside the main paths |
   | Facing | Faces north / Faces south / Any | Aspect within 45°; nearly level ground counts as either |

   The map key reads **Great** (meets every need), **OK** (meets the Required ones), **Taken** (booked at that time) and **No** (misses a Required need).
4. **Where:** connected cells that fit are grouped into places. The wizard lists and pins only the **best five**, leaving out fragments (smaller than twice the group's footprint) and places right next to one already listed. Each place shows how many people it has room for and where it is ("north-east part of the site", or "near …" a landmark). The host picks one or taps any coloured spot on the map; tapping a dimmed spot explains which need it misses, with the values behind it.
5. **Post:** give it a title and post. The class appears under Learn → Join a class.

If no place fits, the host can record the need for the design team, where it appears in Insights.

### Other parts of the interface

* **My classes** is one line under the tabs ("Next: … in 2 d 11 h"); it opens to the full list with map, calendar and contact buttons.
* **Map settings** (the *Map* button on the map) holds the basemap and the analysis layer; the **Key** in the corner changes with the tab and folds away on phones.
* **Join a class** opens on classes this month, with quick *This week / This month / All upcoming* chips; season, time, activity, kids and "only mine" sit under *More filters*. Site notes can be hidden.
* On phones the map stays at the top of the screen while the panel scrolls underneath.

### Landmarks (optional)

`data/landmarks.json` is a list of named places in model coordinates, used to describe candidate places as "near …" (within about 400 ft):

```json
[{ "name": "the old school building", "x": 1180, "y": 1210 }]
```

It ships empty; until landmarks are added, places are described by which part of the site they are in.

## Accounts, reminders and contact

* **Accounts:** people sign up with a name, email and password (phone optional) before they post a class, join one, send a request or add a note. With a Firebase config this uses Firebase Authentication (email and password) and a `users/{uid}` profile; without one, demo accounts are kept in the browser (passwords stored as SHA-256 hashes).
* **Demo account:** without a Firebase config, the site opens signed in as a demo account (Ivy, `ivy@demo.polacca`, password `demo1234`) that hosts one sample class with three fictional joiners, has joined two classes, and has a few messages. Sign out to try creating your own account.
* **My classes:** below the tabs, the signed-in person sees their next class with a live countdown; it opens to all their upcoming classes, hosted (★) or joined (✓). Their classes are ringed in green on the map.
* **Messages:** an inbox (bell icon) gets a message when a class is posted, when you join one, and, for hosts, when someone joins theirs.
* **Contact:** hosts see who joined, with the email and phone each person chose to share, and can email everyone (`mailto:` with BCC) or text everyone (`sms:`) from their own apps.
* **Reminders:** every class can be added to a calendar (`.ics` file) with alerts one day and one hour before, so phones remind people without a server.
* **Not included:** automatic emails or texts sent by the site itself would need a server (for example Cloud Functions with an email or SMS service).

## Data & Citations

* **Reference Data** (all from the author's studio work on the old Polacca Day School site, in Rhino model coordinates, feet):
  * **Terrain:** the studio terrain mesh of the Polacca Wash area (`mesh.3dm`, layer 地形, 1,000,000 faces), gridded at 25 ft. Slope and aspect are derived from it; **runoff** is D8 flow accumulation on the depression-filled terrain, computed over the whole mesh so upstream areas count.
  * **Sun:** hours of direct sun on **1 December 2026**, whole day, 5-minute steps, sampled 0.5 m above ground, with shading by terrain and buildings in the mesh (`scripts/rhino/polacca_daily_sun_exposure.py`, 11.35 m grid). Because it is a single winter day, the prototype uses it for every season and time of day.
  * **Wind:** wind speed on a windy day from the prevailing south-west (225°, 10 m/s reference at 10 m), from a diagnostic mass-consistent wind model with a Winstral shelter index (`scripts/rhino/polacca_wind_site.py`, scenario A, 35 ft grid). It shows spatial patterns, not measured speeds; daytime and night-time scenarios are exported too (`wind_day`, `wind_night`).
  * **Georeference:** two points in the model (layer `geo_ref`) matched to their latitude/longitude in Google Maps satellite view; the model keeps its own scale (feet) and is anchored at the midpoint of the two points (about 7 m of residual error at each point).
  * **Basemaps:** [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) (Esri, Maxar, Earthstar Geographics); [OpenStreetMap](https://www.openstreetmap.org/copyright) standard tiles, shown in grey, for roads and buildings; and a shaded relief with contours generated from the terrain (`data/terrain.png`).
  * **Map library:** [Leaflet](https://leafletjs.com) 1.9.4.
* **Participant Contributed Data** (Cloud Firestore, three collections):
  * `classes`: `activity, title, host, description, groupSize, audience, date, season, slot, needs{ground, sun, wind, water, facing: {value, must}}, spot{cell, cells[], x, y, area}, joined, ownerId, createdAt`
  * `requests`: `source ("learner" | "host"), activity, season, slot, audience, groupSize, needs, note, userId, createdAt`
  * `notes`: `cell, x, y, tags[], text, userId, createdAt`
  * `joins` (private to the person and the host): `classId, hostId, userId, name, email, phone, createdAt`
  * `messages` (private to the recipient): `to, kind, classId, text, read, createdAt`
  * `users` (private): `name, email, phone, notifyEmail, notifySms`
  * Entries with `demo: true` are simulated sample data and are labelled "sample" in the interface.

Sources are also cited in the app, under **About & data** and in the panel footer.

## Data Ethics & Sovereignty

Knowledge about land, planting and craft in Hopi communities may be culturally sensitive, and how it is shared is for the community to decide. Following the [CARE Principles for Indigenous Data Governance](https://www.gida-global.org/care):

* Contributions are limited to places within the mapped site. The tool asks for no home locations or locations of gathering sites off the site.
* Accounts ask only for a name and email (phone optional). Contact details are shown only to the host of a class you join, and you choose whether to share your email and phone.
* Hosts can describe themselves by role ("community potter") instead of by name.
* Any real deployment would need consent and review by the appropriate community and tribal authorities. Until then, the demo uses simulated data.

## Technical Details

* **Front end:** plain HTML, CSS and JavaScript modules, with no build step, so the repository deploys to GitHub Pages as is. Leaflet's script loads from unpkg with subresource integrity; its stylesheet is bundled in `vendor/leaflet/` (BSD-2-Clause licence).
* **Matching logic** (`js/criteria.js`): every grid cell is tested against each need, cells are grouped into connected candidate areas, each area's best spot is the cell deepest inside it, and a class's footprint is the fitting cells nearest that spot. A request that no area can host is checked need by need to find which Required need blocks it, and Insights turns that into a design move ("Wind — add windbreaks, would open 2.8 acres").
* **Persistence** (`js/store.js`): Cloud Firestore through the Firebase JS SDK (v13.4.0, loaded as ES modules from the Firebase CDN), using `onSnapshot` to keep every tab live. If no Firebase config is set, contributions are kept in the browser's local storage so the app still works.
* **Security rules:** `firestore.rules` allows anyone to read and add contributions, but not to delete them; the only allowed edit is adding one to a class's join count.
* **Accessibility:** tabs with arrow-key support, labelled form controls, visible focus, text alternatives to everything on the map (candidate area list, class cards, request board), and checked with axe-core at desktop and phone sizes.

### Running locally

```bash
npm install                     # linters only
python3 -m http.server 8000     # then open http://localhost:8000
npm run js-lint && npm run css-lint
```

### Connecting Firestore

1. In the [Firebase console](https://console.firebase.google.com), create a project, add a **Web app** and create a **Firestore database**.
2. Paste the web-app config object into `firebaseConfig` in `js/config.js`.
3. Paste `firestore.rules` into the database's **Rules** tab and publish.

On first load, the app seeds the empty database with the sample data.

### Updating the site analysis

The studio analyses run in Rhino (`scripts/rhino/`). Both scripts write CSVs next to the `.3dm` file with columns `x, y, z, <layer>`:

* `polacca_wind_site.py` → `wind.csv` (scenario A), `wind_day.csv`, `wind_night.csv` and `elevation.csv`
* `polacca_daily_sun_exposure.py` → `sun.csv` (or `sun_morning.csv` / `sun_afternoon.csv`); its per-cell results are also stored in the model and can be pulled out with `scripts/extract_3dm.py`

Then build the map data:

```bash
pip install numpy scipy pillow scikit-image rhino3dm
python3 scripts/extract_3dm.py mesh.3dm --out analysis_exports --terrain-layer 地形
python3 scripts/prepare_grid.py --csv-dir analysis_exports --cell 25 --units ft
```

Options: `--boundary boundary.csv` or `--site-rect X0 Y0 X1 Y1` limits where classes can be placed while the basemap still shows the whole terrain; `--plan` / `--plan-bounds` adds a site plan image; `--ref X,Y,LAT,LON` georeferences the model for a satellite basemap. The `.3dm` model is not committed (GitHub blocks files over 100 MB).
