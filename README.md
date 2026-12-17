# Project Name

Philadelphia Affordable Housing Record

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:

1. **The specific participants/community I want to engage are...**
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->
I'm taking a different approach to this assignment. I want to create an internal tool for a specific firm that appraises affordable housing in Philadelphia. The tool would allow appraisers to enter rental data and dates for affordable housing projects, alongside neighborhood information such as crime rates and census data shown on the map. The firm could then analyze those data to estimate rents and inform property valuations. Since the resulting studies are submitted to the U.S. Department of Housing and Urban Development (HUD), the project also has a public policy connection.

2. **The contributions/input I am inviting them to make are...**
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->
I would ask users to pick an affordable housing project on the map and enter its rents by bedroom count: the number of bathrooms, the rent under the HUD contract, and the market rent from the market study. They would also enter the date of the rent data and the name of the client for whom the rent comparability study was conducted. Neighborhood indicators such as median household income, poverty rate, and crime rate are already shown on the map from public data, so users do not have to enter them. Together, these inputs would help build a market profile for the area surrounding the affordable housing property.

3. **The participants will benefit from contributing their input by...**
   <!-- Explain how the participants themselves benefit from taking part. -->
The tool would be used by staff within the appraisal firm. It would make it easier for them to track rental data, maintain records, and identify market trends over time. This would help the firm arrive at fair, well-supported appraisal estimates.

4. **The users that will use the collected data are...**
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->
 The tool would serve as a firm-wide recordkeeping system used by the firm’s principal, staff, and interns. The data collected through the tool would inform rent comparability studies and property valuations submitted to HUD. HUD’s decisions based on these analyses could ultimately affect property owners and tenants in affordable housing.


## Overview

<!-- Provide a high-level overview of the application, how it works, and how users interact with the map and interface. -->
I'm proposing an internal application for an appraisal firm that evaluates affordable housing in Philadelphia. The firm's principal, staff, and interns would use it to enter and track property information, including HUD contract rents and market rents by bedroom count, the dates of those rents, and the client associated with each study.

An interactive map shows the affordable housing projects, with layers for census tracts and neighborhood boundaries. Users can color the tracts by median household income or by crime rate, turn each layer on or off, and search for a project by name. Clicking a project shows its details and opens a form to add rents by bedroom count, the rent date, and the client. The project's saved rent records are shown in the form and update live as people add them. These records and neighborhood indicators would help the firm prepare rent comparability studies for submission to HUD and inform property valuations.

## Data & Citations

<!-- List all data sources used by your application and include citations. -->
* **Reference Data:**
  * **Basemap:** Esri, *World Gray Canvas* basemap. Sources: Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community. Powered by [Esri](https://www.esri.com/).
  * **Census tract boundaries:** U.S. Census Bureau, *2010 TIGER/Line Shapefiles: Census Tracts, Pennsylvania*. [census.gov/geo/maps-data/data/tiger-line.html](https://www.census.gov/geo/maps-data/data/tiger-line.html). Accessed November 2026. Clipped to Philadelphia County, simplified for web use, and joined with ACS income and poverty data and crime incident counts.
  * **Neighborhood boundaries:** OpenDataPhilly (originally created by Azavea), *Philadelphia Neighborhoods*. [opendataphilly.org/datasets/philadelphia-neighborhoods](https://opendataphilly.org/datasets/philadelphia-neighborhoods). Accessed November 2026.
  * **Median household income and poverty rate:** U.S. Census Bureau, *American Community Survey 2020–2024 5-Year Estimates*, Table B19013 (Median Household Income in the Past 12 Months) and Table S1701 (Poverty Status in the Past 12 Months), Philadelphia County census tracts. [data.census.gov](https://data.census.gov). Accessed November 2026.
  * **Crime incidents:** Philadelphia Police Department, *Crime Incidents*, via OpenDataPhilly. [opendataphilly.org/datasets/crime-incidents](https://opendataphilly.org/datasets/crime-incidents). Incidents from January 1 to November 26, 2026. Accessed November 2026. The source rounds incident locations to the hundred block.
  * **Affordable housing projects:** City of Philadelphia, *Affordable Housing Production*, via OpenDataPhilly. [opendataphilly.org/datasets/affordable-housing-production](https://opendataphilly.org/datasets/affordable-housing-production/). Accessed November 2026.

* **Participant Contributed Data:** <!-- Describe the schema/structure of the data that participants generate or contribute. -->
*Rent records contributed by appraisal firm staff through this application, stored in Cloud Firestore. All records in this demo are fictional sample data.*


## Technical Details

<!-- Document key technical choices (e.g. Vanilla JS or Vue + Vite, Firebase/Firestore configuration, mapping libraries, external APIs, and instructions for running or deploying the project). -->

* **How I built it**

I used plain JavaScript and split the code into ES modules. There’s no build step.

I load Leaflet 1.9.4, Turf 7.2.0, and D3 v7 from CDNs. Leaflet draws the map, Turf finds which neighborhood each housing project is in, and D3 colors the census tracts. I used Esri World Gray Canvas for the basemap.

* **How rents are saved**

I used Cloud Firestore through Firebase 12.5.0. When someone submits the form, `addDoc` saves their rent record in the `rent_records` collection in my `philly-rental-map` project. `onSnapshot` keeps the list of saved rents up to date. Anyone can view or add records. The Firestore rules block edits and deletes.

* **How I split up the code**

- `js/main.js` starts the app.
- `js/data.js` loads the data files.
- `js/map.js` draws the map layers.
- `js/panel.js` handles the layer controls.
- `js/housing-search.js` handles the project search.
- `js/rent-form.js` shows the form and saved rents.
- `js/backend.js` saves and loads records from Firestore.

I used custom events so one file can tell the others when something happens, like when a rent record is saved.

* **Checking the code**

I ran `npm run js-lint` to check the JavaScript with ESLint and `npm run css-lint` to check the CSS with Stylelint.

* **Running it locally**

I used the VS Code Live Preview extension. The app needs a local server because it uses `fetch` to load the data files. Double-clicking `index.html` won’t load the data.

* **Publishing it**

When I push to `main`, the `static.yml` GitHub Actions workflow publishes the site to GitHub Pages.
