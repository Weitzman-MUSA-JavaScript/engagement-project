# Ground Truth Data Gathering for the Houston Grocery Gap Tool

Residents of Houston's food deserts map where they actually shop, which stores sell fresh food, and where they would like to see a new store. Then, planners and other admin users see all this data inside the grocery recruitment tool (see https://github.com/gbd2/dashboard-project/tree/main).


## Project Proposal

1. **The specific participants/community I want to engage are...** Residents of Harris County's 175 low income, low access tracts, especially the households without a car who shop at whatever is within walking distance or a bus ride. A second group is the people who work in those neighborhoods on food inequity: Houston Food Bank outreach staff, community health workers and church pantry volunteers, who might visit or hear from residents about corner stores and markets and know which ones stock fresh food.

2. **The contributions/input I am inviting them to make are...** Three kinds of input:
   - **Store checks:** Pick a store on the map and answer a short checklist: does it sell fresh produce, fresh meat or dairy, how prices compare to a supermarket, and whether it takes SNAP or WIC. Flag stores that have closed, and add food sources the federal data misses, such as pantries, farmers markets and church distributions.
   - **Where I shop:** Choose your neighborhood, the store you use most for groceries, how you get there, and how often you go.
   - **Where I'd want a store:** Drop a pin where a new store would help you and choose what kind (a supermarket, a small grocer or a farmers market).

3. **The participants will benefit from contributing their input by...** Getting a map of where fresh food can actually be found near them, which no official source has, since federal data counts any store that takes SNAP. Every store check makes that map better for their neighbors. Their requests will also be visible to the decisionmaker on where new stores will be put, and the public map shows how many neighbors have asked for a store in each area.

4. **The users that will use the collected data are...** users looking for fresh food and information about their local food environment. Further, from the planning perspective, the City of Houston and Harris County economic development staff, the council and commissioners court offices they report to, and food access partners such as the Houston Food Bank (same planners who use the Houston Grocery Gap decision support tool). They sign in to a planner view of that tool, where residents' input is layered over the existing maps.

5. **The collected data will benefit those users by...** Reducing uncertainty by using what residents report. Store checks give planners a third definition of food access, based on which stores actually sell fresh food, in place of the choice between USDA's "any SNAP store" (8 food desert tracts) and "grocery stores only" (175). Wanted-store pins add a resident demand factor to the site ranking. "Where I shop" shows how far people travel today and which stores they already use, which tests the plan step's assumption that a new store's sales mostly come from existing stores. Store checks also point to corner stores that already sell some fresh food and could join a healthy corner store program, a far cheaper option than a multimillion dollar supermarket incentive.

### Personas

- **Denise, 58, Sunnyside:** Doesn't drive. Takes two buses to a supermarket twice a month and fills in at the corner store and the dollar store. She knows which corner store keeps bananas and which never does, and she'd like that written down somewhere her neighbors can find it.
- **Marcus, 31, Houston Food Bank outreach coordinator:** Visits 15 to 20 corner stores and pantries a month across the east side. He fills out store checks on his phone between visits, and his reports carry the most store detail.
- **Priya, 25, City of Houston economic development analyst:** Uses the grocery gap tool to shortlist sites for recruitment incentives. She signs in to see where residents asked for stores, which corner stores already sell produce, and how far people in her shortlisted tracts travel to shop today.

### Build order

1. Store checks, readable and writable by anyone, saved in Cloud Firestore
2. Wanted-store pins
3. Where I shop
4. Planner sign-in and the overlays in the decision support tool
5. Moderation (planners can hide bad reports) and polish

For the demo, the planner view will be populated with contributions clearly labeled as samples.

## Overview

Ground Truth Groceries has two sides: a public page for residents and a planner view behind a sign-in. Both share one map of every store that takes SNAP in and near Harris County.

### Resident page (`index.html`)

Stores are colored by what residents have reported: green sells fresh food, yellow is unknown, and gray has no fresh food. Residents can do three things:

- **Check a store:** search for a store or click one on the map to see what neighbors reported: whether it sells fresh food, which items (meat, milk, eggs), whether it takes SNAP or WIC, and how people get there.
- **Log where you shop:** pick the store you use, say whether it sells fresh food and what it has, and how you get there and how long it takes.
- **Request a store:** drop a pin where a new store would help. Before submitting, the page shows how many SNAP stores are within a mile of the pin, how many of those sell fresh food, and how many neighbors already asked for a store nearby. Requests have to be inside Harris County.

Searching a neighborhood, or zooming in, shows how many of its stores have been logged, how many sell fresh food, and how many neighbors asked for a new store there.

### Planner view (`planner.html`)

Planners sign in to the Houston Grocery Gap decision support tool, now with resident input added:

- **Find gaps** and **Test plans** work as they did in the [dashboard project](https://github.com/gbd2/dashboard-project).
- **Rank locations** adds a fourth factor, **Resident demand**: the number of store requests within a mile of each tract, scaled so the most requested tract in the county gets 100.
- **Resident input** lists every log and request, newest first. Clicking a neighborhood moves the map there. Planners can hide input that looks wrong, like a joke or a duplicate. Hidden input stays saved, so it can be shown again, but it comes off the public map and out of the counts and the ranking. Below the table, store requests are grouped by neighborhood, and the map shows stores colored by residents' reports with purple dots for requests.

### Sample data

Everything in the app right now (14 store logs and 11 store requests) is sample input I entered on December 1, 2026 for the demo, not input from real residents. A note at the bottom of the resident page's left panel says so.

## Data & Citations

* **Reference Data:** carried over from the Houston Grocery Gap tool. Full notes on each are in that project's [data sources](https://github.com/gbd2/dashboard-project#data-sources).
  * **Store locations:** USDA Food and Nutrition Service, Historical SNAP Retailer Locator Data, stores authorized as of December 31, 2025, in and within 10 miles of Harris County.
  * **Grocery access:** USDA Economic Research Service, Food Access Research Atlas: SNAP-authorized Retailer Access Map, 2025 (released July 2026), on 2020 census tracts.
  * **Population, income, poverty and vehicles:** U.S. Census Bureau, 2020 Census block populations, and American Community Survey 2020 to 2024 5-year estimates.
  * **Grocery spending:** U.S. Bureau of Labor Statistics, Consumer Expenditure Survey 2024.
  * **Opportunity Zones:** Office of the Texas Governor, Economic Development and Tourism, Opportunity Zone 2.0 nominated and eligible tracts, September 2026.
  * **Neighborhoods:** City of Houston Planning and Development, Super Neighborhoods. Outside the city, U.S. Census Bureau 2020 incorporated and census-designated places.
  * **Census tracts and county boundary:** U.S. Census Bureau, 2020 TIGER/Line.
  * **Transit:** Metropolitan Transit Authority of Harris County, GTFS schedule data, August 30, 2026 service change.
  * **Basemaps:** CARTO Positron and Esri World Light Gray Canvas, with map data from OpenStreetMap contributors.
* **Participant Contributed Data:** saved in Cloud Firestore.
  * **Store logs:** the store, whether it sells fresh food, which of meat, milk and eggs it has, whether it takes SNAP or WIC, how the resident gets there and how long it takes, and when it was saved.
  * **Store requests:** the pin's location, its neighborhood, and when it was saved.
  * No names, emails or addresses are collected. Logs and requests that aren't hidden are public, including travel mode and time, since the resident page uses them. Only signed-in planners can see hidden input.

## Technical Details

Plain JavaScript and Leaflet 1.9.4, with the Firebase JavaScript SDK (Cloud Firestore and Firebase Authentication) loaded from its CDN, so there is no build step.

* **Firestore rules** (`firestore.rules`, published in the Firebase console): anyone can add a log or a request, but only in the exact shape the site sends, and requests have to fall inside Harris County. Anyone can read input that isn't hidden. Only a signed-in planner can read hidden input or change the hidden flag, and nothing can be deleted.
* **Planner sign-in:** email and password through Firebase Authentication. Sign-up is turned off, so only accounts made in the Firebase console can sign in. So anyone looking at this project can see the planner side, the sign-in page offers a shared demo account (`houstonplanner@example.com`, password `supersecretpassword`), and that account can't be deleted. A real launch would remove the demo account and only use accounts the city sets up.
* **Firebase config:** the API key in `js/firebase.js` is meant to be public. It only says which Firebase project to talk to; the rules decide what anyone can read or write.

### Files

* `index.html`, `js/resident.js`, `css/resident.css`: the resident page
* `planner.html`, `js/main.js`, `css/index.css`: the planner view
* `js/reports.js`: saving and loading logs and requests in Firestore
* `js/input.js`: the planner's Resident input step
* `js/auth.js`, `js/firebase.js`: sign-in and the Firebase connection
* `js/scores.js`, `js/rank.js`: site scores, including resident demand, and the shortlist
* `data/`: reference data built by `scripts/build_data.py`

### Running it locally

Serve the repository root with any static server:

```bash
npx http-server . -p 8080
```

Then open http://localhost:8080. Lint with `npm run js-lint` and `npm run css-lint`.
