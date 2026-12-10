# Common Ground

Residents say what they'd welcome. Developers find sites that fit.

## Project Proposal

1. **The specific participants/community I want to engage are Philadelphia residents who care about a vacant lot, empty building, or underused site on their block, especially those who don't usually attend community meetings or zoning hearings.**
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->

2. **The contributions/input I am inviting them to make are pins on sites they care about, the types of development they'd welcome there (e.g. missing-middle housing, grocery, childcare, green space), an optional reason, and +1s on neighbors' pins.**
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->

3. **The participants will benefit from contributing their input by learning what a site is zoned for in plain language, seeing what neighbors want, and getting their voice in front of developers before projects are designed.**
   <!-- Explain how the participants themselves benefit from taking part. -->

4. **The users that will use the collected data are developers and planners, who can also pin their own sites and planned uses.**
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->

5. **The collected data will benefit those users by showing where community demand is and which development types neighbors support, so they can choose sites and plans with less risk and less conflict.**
   <!-- (Optional, if the users of the data are different from the participants contributing the input) Explain how the data will help those users make decisions or take action. -->

## Overview
**A shared map of Philadelphia with two views. Residents search an address or click the map, see the zoning in plain language, and pin what they'd welcome. Developers filter by development type, see matching sites and neighbor wishes, and pin their own sites and plans. Both sides pick from the same list of development types, so their input lines up. A green dashed line marks the Philadelphia city limit, so users can see which sites fall outside the city. On their first visit, a short tutorial asks whether they're a resident or a developer and walks them through adding a pin or site in three steps. They can reopen it any time from "How it works."**
<!-- Provide a high-level overview of the application, how it works, and how users interact with the map and interface. -->

## Data & Citations

<!-- List all data sources used by your application and include citations. -->

* **Reference Data:**
  * Basemap: [CARTO Basemaps](https://carto.com/basemaps), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
  * Zoning: [Zoning Base Districts](https://opendataphilly.org/datasets/zoning-base-districts/), City of Philadelphia (via OpenDataPhilly)
  * City limits: [City Limits](https://opendataphilly.org/datasets/city-limits/), City of Philadelphia (via OpenDataPhilly)
  * Geocoding: [Esri ArcGIS World Geocoding Service](https://developers.arcgis.com/rest/geocode/)
  * Sample sites (`sites.js`): Intro to Property Development class zoning research, 101 sites with zoning, overlay, height, FAR, parking and housing notes (student emails removed)
* **Participant Contributed Data:**
  * Neighbor wish: `{ id, ll: [lon, lat], address, wants: [types], note, votes, zoning }`
  * Developer site: `{ id, ll: [lon, lat], a: name/address, plans: [types], note, z: zoning }`

## Technical Details

<!-- Document key technical choices (e.g. Vanilla JS or Vue + Vite, Firebase/Firestore configuration, mapping libraries, external APIs, and instructions for running or deploying the project). -->

* **Stack:** Vanilla JS, [d3.js](https://d3js.org) v7 + [d3-tile](https://github.com/d3/d3-tile), no build step
* **Files:** `index.html` (page, styles, script) and `sites.js` (sample sites)
* **APIs:** CARTO raster tiles (needs a free [basemap key](https://carto.com/basemaps/apikey) in `CARTO_KEY`), Philadelphia zoning and city limits FeatureServers, Esri geocoder
* **Persistence:** browser `localStorage` (`cg.wishes`, `cg.sites`, `cg.voted`, plus `cg.tutorial` to remember that the tutorial was seen), so pins aren't shared between users yet. A shared database (e.g. Firebase) is the next step.
* **Run locally:** open `index.html`, or run `python3 -m http.server` and go to `localhost:8000`
* **Deploy:** GitHub Pages with Source set to GitHub Actions (static workflow in `.github/workflows/pages.yml`)
* **Fonts:** [Gruppo](https://fonts.google.com/specimen/Gruppo) (headers and tutorial) and [Montserrat](https://fonts.google.com/specimen/Montserrat) (body)