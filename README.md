# Portland, OR Community Ideas for Infill Development

Access the site at this [link](https://canura8818.github.io/engagement-project/)

Portland, OR is one of the more unique cities in the planning perspective. Through regional planning, the regional government that oversees the metropolitan area designated mandatory urban growth boundaries (UBG) for every community, which limit suburban sprawl. Initially, the boundaries were established, leaving adequate land for future growth in mind, but the metropolitan area has outgrown those projections, resulting in higher development costs due to high demand and low supply. Therefore, infill development and adaptive reuse will be key for the city and its surrounding area's future.

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:

1. **The specific participants/community I want to engage are...**
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->
   I am interested in engaging younger adults in Portland, especially those between the ages of 18 and 36. This group will experience the long-term impacts of today’s planning and development decisions most directly, especially in relation to housing affordability, transportation access, public space, and neighborhood change.
   
   Their participation can help planners and developers better understand what kinds of infill development are desirable, where those preferences are concentrated, and how strongly people support different redevelopment ideas.

2. **The contributions/input I am inviting them to make are...**
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->
   Participants are invited to interact with a map of **abandoned or vacant buildings and parcels in Portland**. Using the map interface, they can:

   - view redevelopment opportunity sites
   - annotate locations with ideas for future use
   - comment on proposals from other users
   - upvote ideas they support
   - provide feedback on what kinds of development they would like to see in different neighborhoods

   The basemap and reference layers will include **abandoned buildings data, current land use, and zoning information** so participants can better understand the planning context of each site.

3. **The participants will benefit from contributing their input by...**
   <!-- Explain how the participants themselves benefit from taking part. -->
   Participants benefit by having a direct voice in shaping how underused land and buildings in Portland could be redeveloped. Their input can help influence projects toward uses that better reflect community priorities, such as:

   - affordable housing
   - open space and parks
   - recreation areas
   - neighborhood services
   - markets and small business space
   - mixed-use development
   - adaptive reuse of existing buildings

   By expressing both preferences and support levels, residents can help create a clearer signal to planners and developers about what kinds of projects are most wanted and most likely to succeed.

4. **The users that will use the collected data are...**
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->
   The primary users of the collected data are:

   - **planners**
   - **developers**
   - **community organizations**
   - **local decision-makers**

   These groups can use the data to better understand neighborhood priorities, identify patterns in redevelopment preferences, and support more responsive planning and investment decisions.

5. **The collected data will benefit those users by...**
   <!-- (Optional, if the users of the data are different from the participants contributing the input) Explain how the data will help those users make decisions or take action. -->
   The collected data will help these users pursue projects that are more aligned with community needs and therefore more likely to be socially beneficial, economically viable, and publicly supported.

   For planners, the data can support stronger community engagement and better-informed land use or zoning decisions. For developers, it can provide insight into local demand, preferred amenities, and redevelopment concepts that may attract long-term community support.

## Overview

<!-- Provide a high-level overview of the application, how it works, and how users interact with the map and interface. -->

The application is designed as a **map-based dashboard** with an interactive interface for exploring redevelopment opportunities across Portland.

### Core interface elements
- **Top search bar** for addresses, buildings, and areas
- **Main map view** displaying abandoned or vacant buildings and parcels
- **Left-side panel** with summary statistics, charts, filters, and trending properties
- **Building detail view** showing site-specific information when a user clicks on a property
- **Commenting and voting tools** for collecting community ideas and feedback
- **Export/report tools** for reviewing and sharing results

### How it works
Users can search for a specific address, building, or neighborhood and then explore available redevelopment sites. The tool supports two main ways of viewing information:

#### Area view
The area view gives users a neighborhood- or district-level overview, including:
- abandoned or vacant buildings
- surrounding land use patterns
- zoning context
- development opportunities
- basic neighborhood statistics

#### Building view
The building view allows users to click on individual sites and see more detailed information, such as:
- building area
- nearby parks
- nearby parking
- surrounding services
- comments and ideas submitted by other users
- support levels through upvotes or reactions

This structure allows users to move between broad neighborhood patterns and site-specific redevelopment ideas.

## Data & Citations

<!-- List all data sources used by your application and include citations. -->

* **Reference Data:** <!-- Describe any reference layers (e.g. basemaps, boundaries, transit lines) and cite their sources. -->
- **Abandoned/Vacant Buildings:** [Overpass Turbo / OpenStreetMap](https://overpass-turbo.eu/)
- **City of Portland Open Data:** [Portland OpenData Portal](https://gis-pdx.opendata.arcgis.com/)

Additional reference layers may include:
- zoning
- land use
- administrative boundaries
- transportation infrastructure
- parks and public facilities

* **Participant Contributed Data:** 
<!-- Describe the schema/structure of the data that participants generate or contribute. -->
Participants generate data through map interactions and feedback submissions.

Proposed output structure:
- **GeoJSON features** for each abandoned building or redevelopment site
- attributes containing:
  - submitted ideas
  - number of upvotes
  - comments
  - top-ranked responses
  - possible tags for preferred land use or redevelopment type

## Technical Details
<!-- Document key technical choices (e.g. Vanilla JS or Vue + Vite, Firebase/Firestore configuration, mapping libraries, external APIs, and instructions for running or deploying the project). -->
- MapLibre
- Vanilla JS
- Firestore
