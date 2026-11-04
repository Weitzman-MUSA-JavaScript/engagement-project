# Ground Truth Together

A participatory site-suitability lab that invites the Polacca community to test, adjust, and add to a GIS analysis of the old Polacca Day School grounds, so that local knowledge shapes where planting, making, and gathering happen.

> **Prototype notice:** This is a course prototype built alongside a design studio project. It is designed for future use with the community, but the contributions shown in the demo are simulated (seed) data, not real community input.

## Project Proposal

### Context

This tool extends a design studio project that reimagines the old Polacca Day School as a **"Library of People."** The idea is that knowledge lives in people and in doing things together: pottery, weaving, corn planting, and food preparation. The studio design connects planting, harvesting, material processing, making, drying, and exchange across the site through an outdoor loop path, an open terraced workshop, and a market and gathering area.

To decide where these activities should go, the studio overlaid five analysis layers (**slope, aspect, sunlight, wind, and hydrology**) and identified two kinds of preliminary potential zones:

* **Planting and agricultural restoration zones:** gentle north-facing slopes (< 5%) with morning sun, afternoon shade, and the ability to receive runoff.
* **Activity and gathering zones:** gentle slopes of any aspect with good sun during activity hours, relative shelter from wind, and no major runoff channels.

These zones are only a starting point. A GIS model cannot see soil quality, where water pools after a storm, where wind carries dust, or where corn was grown a generation ago. The people who live with this land know these things. This project makes the analysis **open and adjustable**, so that community knowledge becomes part of the model rather than a comment on it.

### Guiding Statements

1. **The specific participants/community I want to engage are...**
   Residents of Polacca and the surrounding First Mesa community who know the old Day School grounds firsthand, especially:
   * **Growers** with dry-farming and corn-planting experience, who can judge soil, water, and planting conditions.
   * **Makers** (potters, weavers, and food preparers) who know what their work needs from a space, such as sun for drying, shelter from wind, and distance from smoke.
   * **Elders and former students or staff of the Day School**, who remember how the site was used and how it has changed.
   * **Youth and teachers**, who are expected to be among the main users of the future learning site.

2. **The contributions/input I am inviting them to make are...**
   * **Weighting the criteria:** adjusting how much slope, aspect, sunlight, wind shelter, and runoff should matter, and seeing the suitability map recalculate in real time.
   * **Adding local knowledge:** placing tagged observations on the map (e.g., *water pools here*, *windy corner*, *good soil*, *corn was grown here*, *people pass through here*). Each observation adjusts the suitability of nearby cells.
   * **Placing activities (stretch goal):** dragging activities such as a firing area, drying racks, clay workbenches, market stalls, and planting plots onto the site, with real-time feedback based on design rules (e.g., the firing area must be downwind of the main workshop; nothing should block major runoff channels).
   * Optional information about their relationship to the site (grower, maker, nearby resident, school-related, other), and a choice of whether each contribution is **public** or **visible only to the design team**.

3. **The participants will benefit from contributing their input by...**
   * Directly shaping which plots are restored first and where the workshop and market are placed, rather than reacting to a finished plan.
   * Seeing how their own priorities change the map, and how they compare with other community members' views.
   * Having their knowledge recorded and credited as part of the site's foundation, in line with the "Library of People" idea that everyone can be a teacher.

4. **The users that will use the collected data are...**
   * The **design team** developing the site plan and phased implementation.
   * **Community and school stakeholders** responsible for deciding how the site is restored, managed, and programmed over time.

5. **The collected data will benefit those users by...**
   * Producing a **community-weighted suitability map** that reflects local priorities alongside the technical analysis.
   * Showing a **difference map** between the GIS-only model and the community-informed model, which highlights where on-site verification (e.g., soil testing) is most needed before planting.
   * Revealing where people **agree and disagree**, so that contested areas can be discussed in person rather than decided by default.
   * Informing the **three-phase implementation** by identifying which planting plots and activity areas have the strongest combined support.

## Overview

The application has four connected parts:

1. **Explore:** A map of the old Day School grounds showing the two preliminary potential-zone layers on aerial imagery, with the five analysis layers available as reference overlays. Selecting a grid cell or zone shows the values behind its score.
2. **Tune:** Sliders for the weight (and key thresholds) of each criterion. Suitability is recalculated in the browser on a site-wide grid (roughly 10–20 m cells), and participants can submit their weighting.
3. **Add Knowledge:** Participants place tagged observation points, which snap to the grid and raise or lower suitability within a set radius.
4. **Results:** Aggregated views for downstream users: the community-weighted suitability map, the difference from the GIS-only model, the level of disagreement, and how weightings are distributed.

**Activity placement** (drag-and-drop with rule checking) is planned as a stretch goal.

Interaction is designed to work on both desktop and mobile. Contributions snap to grid cells or predefined zones instead of requiring precise clicks or drawn polygons, and every map interaction has a keyboard- and list-accessible alternative.

## Data Ethics & Sovereignty

Knowledge about land, planting, and craft in Hopi communities may be culturally sensitive, and decisions about how it is collected and shared belong to the community. This prototype follows the [CARE Principles for Indigenous Data Governance](https://www.gida-global.org/care) (Collective benefit, Authority to control, Responsibility, Ethics):

* Contributions are limited to the **old Day School grounds**. The tool does not collect home locations or locations of harvesting or gathering sites off the site.
* Each contributor chooses whether their input is **public** or **design-team only**.
* No names or personal contact information are required.
* Any real deployment would require consent and review by the appropriate community and tribal authorities. Until then, the demo uses simulated data only.

## Data & Citations

* **Reference Data:**
  * Studio site analysis (slope, aspect, sunlight, wind, hydrology) and derived potential zones. Author's own analysis. *TODO: cite the source DEM and its resolution, plus the wind/climate data source.*
  * Studio design layers (loop path, open workshop, market and gathering area). Author's own work, georeferenced for this tool.
  * Aerial basemap. *TODO: cite the imagery provider (e.g., Esri World Imagery).*
* **Participant Contributed Data:** Stored in Cloud Firestore. Planned collections:
  * `weightings`: `{ weights: { slope, aspect, sun, wind, runoff }, thresholds: {...}, role, visibility, createdAt }`
  * `observations`: `{ cellId, lat, lng, tag, note, role, visibility, createdAt }`
  * `placements` (stretch goal): `{ activityType, cellId, ruleCheck, role, visibility, createdAt }`

## Technical Details

* **Front end:** Vue 3 + Vite (planned), Leaflet for mapping, Turf.js for spatial operations (buffers, distance, and direction checks).
* **Data preparation:** Python (rasterio/geopandas) to resample the five analysis rasters onto a shared grid and export a compact JSON file; QGIS and mapshaper to vectorize, simplify, and label zones.
* **Persistence:** Cloud Firestore (`addDoc` to submit, `onSnapshot` to subscribe to new contributions).
* **Deployment:** GitHub Pages.
* *More details on running and deploying the project will be added as development proceeds.*
