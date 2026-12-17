# Portland, OR Community Ideas for Infill Development

Access the site at here: [Portland, OR Adaptive Reuse Community Engagement Project](https://canura8818.github.io/engagement-project/)

Because Portland's mandatory urban growth boundaries (UGB) limit suburban sprawl, high demand and constrained land supply make infill development and adaptive reuse essential. This interactive web map gathers community input on how to redevelop abandoned and vacant properties across the city.

## Purpose & Audience
* **Target Participants:** Younger adults in Portland (ages 18–36) who are most directly affected by long-term housing, transit, and neighborhood changes.
* **Community Input:** Residents explore vacant buildings and parcels—layered with current land use and zoning data—to submit reuse ideas, comment on proposals, and upvote projects they support (e.g., affordable housing, parks, mixed-use, small businesses, adaptive reuse).
* **End Users:** Planners, developers, community organizations, and local decision-makers can use these preference signals to align zoning decisions and investments with neighborhood priorities.

## Features
* **Search & Filtering:** Search by address, building, or neighborhood, paired with a sidebar displaying summary statistics, charts, filters, and trending sites.
* **Area View:** Neighborhood-level overview of vacant properties, surrounding land use, zoning context, and basic statistics.
* **Building View:** Site-specific details including building area, nearby parks, parking, and services, plus community comments and upvotes.
* **Export Tools:** Review and share collected feedback and site summaries.

## Data & Tech Stack
* **Reference Data:** Abandoned/vacant buildings from [Overpass Turbo / OpenStreetMap](https://overpass-turbo.eu/); zoning, land use, boundaries, transit, and parks from the [Portland OpenData Portal](https://gis-pdx.opendata.arcgis.com/).
* **Contributed Data:** Stored as GeoJSON features containing submitted ideas, tags, comments, upvote counts, and top-ranked responses.
* **Stack:** MapLibre GL JS, Vanilla JS, Cloud Firestore.
* **AI:** This project was done with the assistance of Google Antigravity

## Future Work
* Link reuse idea popups directly to corresponding zones on [Portland's Zoning Map](https://www.portlandmaps.com/bps/zoning/#/map/).
* Add code workflow document to explain how everything works
