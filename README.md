# Penn Free Food Project

1. The **specific participants/community** I want to engage are members of the Penn community, specifically those who may be food insecure.  
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->

2. The **contributions/input I am inviting them to make** are adding events, locations, and places that are giving out free food. Many Penn students already share these findings in dedicated "Free Food Around Campus" group chats. However, if you're not in one of these message forums, it can be difficult to find instances of free food on campus unless you get lucky. An event may be wrapping up and you happen to walk by as they try and get rid of the remaining food. With this application, you'd be able to better see where there is leftover food or events with free food on campus. 
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->

3. The **participants will benefit from contributing their input by sharing where they found free food.** They will also be able to benefit by seeing others' free food reportings. This will specifically be helpful to students who are food-insecure or maybe just need a quick bite on campus. 
   <!-- Explain how the participants themselves benefit from taking part. -->

4. The **users that will use the collected data are Penn community members like students and staff.** In addition, I envision how clubs and other organizations around campus can use this application to incentivize participation. For instance, a club may want to attract new members. Adding a ping for free pizza if you come to the general body meeting may cause more people to show up. Another example would be the free fresh produce giveaway for grad students every Thursday. There are many recurring events that involve free food that can be advertised in a centralized location on this application. 
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->

5. **The collected data will benefit those users by allowing them to share instances of free food, see where they might be able to get free food, and view other resources in a centralized place. **
   <!-- (Optional, if the users of the data are different from the participants contributing the input) Explain how the data will help those users make decisions or take action. -->

## Overview

<!-- Provide a high-level overview of the application, how it works, and how users interact with the map and interface. -->


## Data & Citations

<!-- List all data sources used by your application and include citations. -->

* **Reference Data:** <!-- Describe any reference layers (e.g. basemaps, boundaries, transit lines) and cite their sources. -->
* **Participant Contributed Data:** Firestore `sightings` documents store a title, description, food type, location name, latitude/longitude, report timestamp, availability end time, and active status.
<summary>Image Credits</summary>

## Technical Details

### Wireframe
<details>
<summary>Mock-Up Design</summary>
<!-- Document key technical choices (e.g. Vanilla JS or Vue + Vite, Firebase/Firestore configuration, mapping libraries, external APIs, and instructions for running or deploying the project). -->

![Penn Free Food Project mock-up](images/mockup.png)

</details>

### Firestore Rules

`firestore.rules` allows public reads and anonymous creation of validated sightings, but blocks updates and deletes. Reports use `serverTimestamp()` for `reportedAt` and must expire within seven days. 

### GitHub Pages deployment

The Pages workflow builds the Vite app and deploys `dist/`. Add a restricted Mapbox public token as the GitHub Actions repository secret `VITE_MAPBOX_ACCESS_TOKEN`. For local development, copy `.env.example` to `.env.local` and add your token there. Do not commit access tokens; rotate any token GitHub has flagged.

### Map

* [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/)
* [OpenFreeMap](https://openfreemap.org/)
* [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright)

