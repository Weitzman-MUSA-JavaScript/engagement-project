# Project Name

Institutionalizing Tactical Urbanism

Can Philadelphia daylight more intersections if it democratizes the work?

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:

1. **The specific participants/community I want to engage are...**
   City agencies and non-profits with the ability to implement some form of daylighting infrastructure. For example: 
   -Streets Department (Flexposts, Curb Extensions, Planters)
   -IndeGo (Bikeshare stations)
   -PWD (Green Stormwater Infrastructure)
   -Dept Public Health/PHS (Tree trenches)
   -BIDs (Streeteries, bike parking)
   -SEPTA (Bus bulbs)
   -Artists/Schools/Art Non-Profits (Paint)

   The general public would be able to "suggest" an intersection for daylighting, but organizations would have to demonstrate capacity and submit a detailed plan to Streets Department before receiving permission to alter the right-of-way. 

2. **The contributions/input I am inviting them to make are...**

General Public: Suggest an intersection for daylighting or "upvote" a previous suggestion.

Organizations: "Claim" a suggested intersection and apply to implement a daylighting intervention.

3. **The participants will benefit from contributing their input by...**

The general public gets to suggest intersections in their community for daylighting. Transportation decision-makers don't have data for which intersections frequently get blocked by cars, so public input could help guide investment. The general public can also see where else interventions would be popular in their community and use that information to organize for city action or form an organization to take independent action.

Organizations can glean popular support indications for daylighting and guide investments where they can have a dual benefit. For example, a BID looking to add bike parking can choose to implement bike parking within the street right-of-way rather than on the sidewalk, leaving more space for pedestrians in high foot traffic areas and daylighting an intersection. 

4. **The users that will use the collected data are...**

Streets Department can use the collected data to prioritize flexpost interventions. They can do so during routine resurfacing operations where resurfacing overlaps with a high-priority intersection.

Organizations can use the collected data to see if highly desired daylighting is in geographic proximity to their area of service.

City Planners can see where daylighting is desired and work with various partners to align interventions with comprehensive plans. For example, a popular intersection with no proposals could be at a well-used bus stop, making a bus bulb the best option. Or perhaps the intersection is on a commercial corridor where bike parking is a need, or in a Combined Sewage System (CSS) area where GSI is a high priority. 

5. **The collected data will benefit those users by...**

Allowing for strategic investment into intersections with popular support. 

## Overview — implemented class-project prototype

**[Open the live participation tool](https://oamartin-upenn.github.io/engagement-project/)**

Visitors first encounter a three-page introduction explaining the project, daylighting, and example tactical urbanism interventions. The interactive Philadelphia map then allows visitors to select a named intersection by clicking near it or typing street names into an autocomplete field. They can choose one to six intervention types, optionally explain the need, and submit up to five suggestions from a browser. Other visitors can see those suggestions and support them with an upvote.

The intended participants are people who live, walk, cycle, ride transit, work, or travel through Philadelphia neighborhoods and can identify intersections where visibility is a concern. The intended downstream users are city planners, the Streets Department, and organizations with capacity to implement improvements.

The public can optionally provide a home address with explicit consent. The address is stored separately from the public suggestion and is not displayed on the map or idea cards. This is a prototype: planner accounts, automated proximity analysis, organization claims, and applications for approval are **future work**, not implemented features. Suggestions do not authorize changes to the public right-of-way.

## Data & citations

- **Street Nodes:** City of Philadelphia, [OpenDataPhilly Street Nodes](https://opendataphilly.org/datasets/street-nodes/). The bundled `data/intersections.json` retains 24,961 named source nodes after initial filtering, including node IDs and WGS84 coordinates. Browser-side filtering excludes dead-end labels and nodes outside the bundled City Limits polygon; nearby same-name nodes are grouped for autocomplete.
- **City Limits:** City of Philadelphia, [official metadata record](https://metadata.phila.gov/#home/datasetdetails/5543868820583086178c4f89/). The local `data/city-limits.geojson` preserves geometry from the [Penn Digital Scholarship archived copy](https://github.com/upenndigitalscholarship/petrodelphia/blob/1607fb17c07f59fdb5de19bae51072a4a5a8f6b0/assets/js/city_limits.geojson); a fresh City download was not verified. It is used for the outline, exterior mask, and browser-side selection restrictions.
- **Basemap:** Mapbox Light, with Mapbox and OpenStreetMap attribution on the map. OpenStreetMap is the fallback if Mapbox is not configured.
- **Introduction images:** Seattle Department of Transportation, Google Earth, OTIS, and Davis Cuffe/Billy Penn, credited in the introduction. Check reuse permissions before wider public distribution.
- **Participant-contributed data:** public point suggestions (coordinates, intersection name, intervention types, optional explanation, timestamps, vote count), per-user votes, and separate optional private residency records in Cloud Firestore. Public suggestions reflect community input, not verified safety assessments or official City approvals.

## Technical details

- **Front end:** Vanilla JavaScript ES modules, HTML, and responsive CSS, without a production build step.
- **Mapping:** Leaflet 1.9.4, Mapbox Light raster tiles, local intersection data, and a local City Limits polygon. Map selection snaps to the nearest eligible named node within 40 meters at zoom level 16 or higher. Street-name autocomplete runs in the browser without an external geocoder.
- **Persistence:** Firebase 12.5.0 anonymous authentication and Cloud Firestore real-time subscriptions. Atomic batch writes store a suggestion and optional private address separately. Vote documents and Firestore rules enforce one vote per anonymous Firebase identity per idea. The five-suggestion limit and polygon check are browser-side prototype safeguards, not server-enforced constraints.
- **Deployment:** GitHub Pages using the repository's custom GitHub Actions workflow. The workflow generates the public Mapbox configuration from the `MAPBOX_PUBLIC_TOKEN` repository Actions secret. Pages Source must be set to GitHub Actions.
- **Code quality:** ESLint and Stylelint checks run in GitHub Actions. Accessibility is designed toward WCAG 2.2 AA, but full conformance requires manual browser and assistive-technology testing.

### Run locally

From the repository root, install development dependencies and start a static server:

```sh
npm ci
npx serve .
```

To use Mapbox locally, follow the token setup in [README-SETUP.md](README-SETUP.md); without local configuration, OpenStreetMap is used. Run `npm run js-lint` and `npm run css-lint` to check code style.

### Documentation

- [README-SETUP.md](README-SETUP.md) — setup, data model, deployment, and prototype limitations.
- [CODE-STRUCTURE.md](CODE-STRUCTURE.md) — repository file guide.
- [ACCESSIBILITY.md](ACCESSIBILITY.md) — source review and manual accessibility checks.
- [FINAL-REVIEW.md](FINAL-REVIEW.md) — demonstration plan, final acceptance tests, and course submission checklist.
- [INSTRUCTIONS.md](INSTRUCTIONS.md) — original course requirements.
