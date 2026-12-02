# MRT Down or Not?

This project engages the community by allowing transit users on the Singapore MRT & LRT system to report possible disruptions to other users.

## Project Proposal

1. **The specific participants/community I want to engage are...** MRT and LRT riders who want timely, station-level information while commuting
2. **The contributions/input I am inviting them to make are...** Anonymous station searches and reports when they experience a delay on the system
3. **The participants will benefit from contributing their input by...** Seeing whether other riders are reporting a similar issue before an official service update is available. This allows them to make informed decisions about their commute
4. **The users that will use the collected data are...** Riders checking a station or rail line before or during a trip 
5. **The collected data will benefit those users by...** allowing them to make informed decisions prior to or during a drip. This also provides users with added datapoints for users to prove that they were stuck in a disruption

## Overview

On the home page map, users are able to search for the station that they are interested in. Similar to webpage downdetectors, these searches are logged and displayed as a preliminary data source for station interest. If users are aware that others around them also deem the delay as crossing the threshold of acceptability, they would likely be more inclined to report this as a disruption on the web app as well.

Within the station panel, a chart displays both the search and report data from the past 6 hours. It also includes a banner to indicate if the station is running normally, experiencing a 'search surge', or has been reported as disrupted by more than 3 users.

## Data & Citations

* **Rail reference data:** Singapore rail stations, entrances, and line geometries from [cheeaun/sgraildata](https://github.com/cheeaun/sgraildata). Data: © [LTA](https://www.lta.gov.sg/content/ltagov/en/terms-of-use.html) © [Data.gov.sg](https://data.gov.sg/privacy-and-website-terms#site-terms) © [SMRT](https://www.smrt.com.sg/Terms-of-Use) © [SBS](https://www.sbstransit.com.sg/conditions-for-use)
* **Station-code sprite:** `data/stations.json` and `data/stations.png`, based on assets from [cheeaun/railrouter-sg](https://github.com/cheeaun/railrouter-sg)
* **Basemap:** Mapbox style and Mapbox GL JS


## Technical Details

The interface uses HTML, CSS, vanilla JavaScript modules, and Mapbox GL JS. Firebase's modular Web SDK is loaded from the official CDN. Anonymous Firebase Authentication identifies a browser without requesting a name or email. A callable Cloud Function stores and aggregates search/report events in Cloud Firestore; Firestore rules deny client access to raw events

