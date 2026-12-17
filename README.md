
# Meet in the Middle — NYC

**Acharee Sirisan**  
University of Pennsylvania | Weitzman School of Design  
MUSA JavaScript — Engagement Project

## Project Description

Meet in the Middle is an interactive web mapping application that helps people find accessible dining destinations and public gathering spaces across New York City's five boroughs.

The idea comes from the difficulty of finding a convenient meeting location when people are traveling from different parts of the city. Rather than selecting a destination based solely on its geographic midpoint, the application considers each person's starting location, transportation mode, and preferred travel time.

The application supports both individual and collaborative use. Individual users can explore nearby restaurants, parks, plazas, and public benches, while two participants can identify an overlapping travel area and find destinations that accommodate both people's preferences.

By combining restaurant inspection records with public open-space and seating data, the project expands the idea of meeting beyond commercial dining spaces to include public spaces where people can gather without necessarily spending money.

## Guiding Statements

### 1. Participants and Community

The participants I want to engage are students, friends, coworkers, residents, and visitors who travel from different locations within New York City and want to find convenient places to meet.

### 2. Participant Contributions

Participants contribute their starting locations, preferred transportation modes, maximum travel times, and dining preferences. Starting locations can be selected directly on the map, entered through an address search, or obtained from their current device location with permission.

### 3. Benefits to Participants

Participants benefit by discovering destinations that fall within their estimated travel areas. In collaborative mode, the tool helps both participants identify a common meeting area and make a more informed decision together.

### 4. Users of the Collected Data

The primary users are the individuals and meeting partners contributing their locations and preferences to the application.

### 5. Benefits of the Collected Data

The contributed information allows users to compare their accessibility areas, identify overlapping opportunities, and coordinate meeting locations based on their individual travel constraints.

## Main Features

- Individual mode for one participant
- Collaborative mode for two participants
- Interactive map-based location selection
- Current location detection
- NYC address search
- Walking, cycling, and driving estimates
- Travel time selection of 15, 30, or 60 minutes
- Overlapping travel area calculation
- Restaurant and café discovery
- Cuisine and recorded inspection grade filters
- Parks and public plaza locations
- Recorded public bench locations
- Shareable session links
- CSV fallback for restaurant data

## How the Application Works

### Step 1: Select Number of Participants

Users choose between individual mode and two-person meeting mode.

### Step 2: Enter Starting Locations

Users can select a starting location directly on the map, use their device's current location, or search for an address in New York City.

### Step 3: Select Travel Preferences

Each participant selects a transportation mode and maximum travel time.

### Step 4: Calculate Accessible Areas

The application generates approximate travel areas based on the selected transportation mode and time limit.

For individual mode, the user's travel area is used to identify nearby destinations.

For two-person mode, the application calculates the intersection of both participants' travel areas to identify a common meeting area.

### Step 5: Explore Destinations

Restaurants, parks, plazas, and recorded public benches are displayed within or intersecting the calculated area. Users can interact with map markers, explore destination information, and filter restaurant results.

### Step 6: Share the Session

Users can copy a session link containing their selected locations and travel preferences and share it with another participant.

## Data Sources

### NYC Restaurant Inspection Results

Source: New York City Department of Health and Mental Hygiene

[NYC Restaurant Inspection Results](https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j/about_data)

This dataset provides restaurant names, addresses, geographic coordinates, cuisine descriptions, and recorded inspection grades.

### NYC Parks Properties

Source: New York City Department of Parks and Recreation

[NYC Parks Properties](https://data.cityofnewyork.us/d/enfh-gkve)

This dataset provides geographic boundaries and information about parks, gardens, plazas, and other public open spaces.

### NYC DOT Seating Locations

Source: New York City Department of Transportation

[NYC DOT Seating Locations](https://data.cityofnewyork.us/d/esmy-s8q5)

This dataset provides recorded public bench locations, allowing users to identify potential outdoor seating opportunities.

### Address Search

[NYC Planning GeoSearch](https://geosearch.planninglabs.nyc/)

Used to convert entered NYC addresses into geographic coordinates.

### Basemap

[OpenStreetMap](https://www.openstreetmap.org/copyright)

Provides the geographic context for the interactive map.

## Technical Implementation

The application is developed using HTML, CSS, and vanilla JavaScript.

- Leaflet.js is used to display the interactive map, markers, and spatial layers.
- Turf.js is used to generate travel area polygons, calculate polygon intersections, and perform spatial filtering.
- NYC Open Data APIs provide restaurant, park, and public seating information.
- NYC Planning GeoSearch supports address geocoding.
- The browser Geolocation API supports current location detection.
- JavaScript event listeners manage user interactions and update the map.

The approximate travel distance is calculated using:

Distance (km) = Speed (km/h) × Travel Time (minutes) / 60

The application uses assumed average speeds for walking, cycling, and driving. Restaurants and bench locations are spatially filtered using point-in-polygon analysis, while park boundaries are compared with the calculated travel area.

## Data Persistence and Collaboration

The application stores session information in a shareable URL fragment, including participant locations, transportation modes, travel times, the number of participants, and restaurant filter preferences.

This approach allows users to exchange and restore meeting preferences without creating an account or requiring a centralized database. Sharing is based on session snapshots rather than real-time synchronization.

Users should avoid sharing private or sensitive starting locations with unintended recipients.

## Limitations

- Travel areas are approximate distance-based circles rather than actual street-network travel-time polygons.
- Rivers, physical barriers, traffic, and public transportation schedules are not considered in the current travel calculations.
- Restaurant inspection grades are historical records and do not guarantee current restaurant conditions or opening hours.
- Park seating and public bench availability are not guaranteed.
- Address searches may return multiple matches, requiring users to select the correct address.
- The application depends on internet connectivity and the availability of external data services.
- Session sharing does not provide simultaneous real-time collaboration.

## Future Development

Future improvements could include network-based travel-time analysis, public transportation accessibility, real-time collaboration, wheelchair-accessible routes, restaurant opening hours, and additional information about public-space amenities.

## Project Goal

The goal of Meet in the Middle is to explore how spatial analysis and participatory mapping can support everyday social interactions. By connecting individual accessibility preferences with dining destinations and public gathering spaces, the application encourages more convenient, inclusive, and collaborative decision-making about where people meet.

## Development Acknowledgment

ChatGPT was used to assist with JavaScript development, interface design, debugging, and documentation. The project concept, feature selection, iterative modifications, and browser testing were guided by the project's author.
