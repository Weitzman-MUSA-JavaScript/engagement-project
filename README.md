# BEN'S HUNGRY - Find Free Food on Campus

**Ben's Hungry is an interactive map for sharing and finding free food around Penn.**

 It displays active, unexpired sightings as toast markers (a nod to Penn's tradition of throwing toast on the field during football games) and provides a current listings panel. Selecting a marker or listing opens details about the food, location, amount remaining, and availability time.

To submit a sighting, users choose **Submit a Sighting**, click the food's location on the map, and fill in the food or event name, location, food type, and estimated amount remaining.

By default, a sighting expires at 8:00 AM the next day. If a user chooses, they can select a custom expiration time within a seven day window. This is useful if people are posting about an event with free food with a certain ending time. They can always post another sighting if there are leftovers!

Sightings are stored in Firestore and update on the map and listings as they become available. Once a sighting expires, it getting automatically removed from the current view. 

## Engagement 

1. The **specific participants/community** I want to engage are members of the Penn community, specifically those who may be food insecure.  
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->

2. The **contributions/input I am inviting them to make** are adding events, locations, and places that are giving out free food. Many Penn students already share these findings in dedicated "Free Food Around Campus" group chats. However, if you're not in one of these message forums, it can be difficult to find instances of free food on campus unless you get lucky. An event may be wrapping up and you happen to walk by as they try and get rid of the remaining food. With this application, you'd be able to better see where there is leftover food or events with free food on campus. 
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->

3. The **participants will benefit from contributing their input by sharing where they found free food.** They will also be able to benefit by seeing others' free food reportings. This will specifically be helpful to students who are food-insecure or maybe just need a quick bite on campus. 
   <!-- Explain how the participants themselves benefit from taking part. -->

4. The **users that will use the collected data are Penn community members like students and staff.** In addition, I envision how clubs and other organizations around campus can use this application to incentivize participation. For instance, a club may want to attract new members. Adding a ping for free pizza if you come to the general body meeting may cause more people to show up. Another example would be the free fresh produce giveaway for grad students every Thursday. There are many recurring events that involve free food that can be advertised in a centralized location on this application. 
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->

5. **The collected data will benefit those users by allowing them to share instances of free food, see where they might be able to get free food, and view other resources in a centralized place.**
   <!-- (Optional, if the users of the data are different from the participants contributing the input) Explain how the data will help those users make decisions or take action. -->

## Data & Citations

### Map

* [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/guides/) - Custom basemap, centered on University of Pennsylvania.
* [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright)

* **Campus Boundary Map** [`432.geojson`](https://github.com/JSawyerMaslows/campus-boundaries/blob/1fff349de598276dd50e2628ce9426f254a60e6a/432.geojson) from [JSawyerMaslows/campus-boundaries](https://github.com/JSawyerMaslows/campus-boundaries). The repository states that the geometry is derived from OpenStreetMap, simplified, and licensed under the [ODbL](https://opendatacommons.org/licenses/odbl/); attribution is due to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
* **Participant Contributed Data:** Example listings based on events that occurred on campus throughou the semester. Firestore `sightings` documents store a title, description, food type, location name, latitude/longitude, report timestamp, availability end time, and active status.

### Icons and Images

* **Starting Page Image of Ben Franklin (`images/ben_eating.png`)**
  * Based on David Martin's 1767 portrait of Benjamin Franklin with food images overlaid using Canva. Images from [American Eats' Philadelphia water ice](https://american-eats.com/philadelphia/water-ice-philly/) and [The Daily Meal's Philadelphia cheesesteaks](https://www.thedailymeal.com/1258221/best-cheesesteaks-philadelphia/).
 
* **Icons via Flaticon**
    *  **Benjamin Franklin icon:** [Created by Vitaly Gorbachev]
    * **Bread icon:** [Created by Erifqi Zetiawan](https://www.flaticon.com/free-icons/bread) — Flaticon.
* **Font** 
  * [IM Fell English](https://fonts.google.com/specimen/IM+Fell+English), free via Google Fonts.


## Technical Details

* **Frontend:** HTML, CSS, and vanilla JS.
* **Development and build:** Vite. The map uses Mapbox GL JS 3.15, loaded from Mapbox's CDN, and draws the campus boundary from `432.geojson`.
* **Data:** Firebase. 
  * The Firebase JavaScript SDK connects to Cloud Firestore. The app listens for current documents in the `sightings` collection and displays them on the map and in the listings panel.
  * `firestore.rules` allows public reads and anonymous creation of sightings, but blocks updates and deletes. Reports use `serverTimestamp()` for `reportedAt` and must expire within seven days. 
* **Map access:** Vite reads the restricted public Mapbox token from `VITE_MAPBOX_ACCESS_TOKEN`. The Firebase web app is initialized in `js/firebase.js`.
* **Firestore access:** `firestore.rules` allows public reads and validated sighting creation.

### Wireframe
<details>
<summary>Mock-Up Design</summary>
![Penn Free Food Project mock-up](images/mockup.png)

</details>

##



