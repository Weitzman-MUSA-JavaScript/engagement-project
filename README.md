# Project Name

A brief title and one-line description of your project.

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:

1. **The specific participants/community I want to engage are...**
   <!-- Describe the specific participants or community members you want to invite to participate. Be more specific than "the general public". -->
I’m taking a different approach to this assignment. I want to create an internal tool for a specific firm that appraises affordable housing in Philadelphia. The tool would allow appraisers to enter rental data, dates, crime rates, census data, and other relevant information. The firm could then analyze those data to estimate rents and inform property valuations. Since the resulting studies are submitted to the U.S. Department of Housing and Urban Development (HUD), the project also has a public policy connection.

2. **The contributions/input I am inviting them to make are...**
   <!-- Describe what data, annotations, suggestions, or reports participants will contribute. -->
I would ask users to enter the number of bedrooms, rents by bedroom count under the HUD contract, market rents by bedroom count from the market study, the dates of the rent data, and the name of the client for whom the rent comparability study was conducted. Users would also enter neighborhood data, such as the crime rate, median household income, and poverty rate. Together, these inputs would help build a market profile for the area surrounding the affordable housing property.

3. **The participants will benefit from contributing their input by...**
   <!-- Explain how the participants themselves benefit from taking part. -->
The tool would be used by staff within the appraisal firm. It would make it easier for them to track rental data, maintain records, and identify market trends over time. This would help the firm arrive at fair, well-supported appraisal estimates.

4. **The users that will use the collected data are...**
   <!-- Identify who will use the resulting data (these could be the same as the contributors, or a different group such as planners, organizers, or dispatchers). -->
 The tool would serve as a firm-wide recordkeeping system used by the firm’s principal, staff, and interns. The data collected through the tool would inform rent comparability studies and property valuations submitted to HUD. HUD’s decisions based on these analyses could ultimately affect property owners and tenants in affordable housing.

5. **The collected data will benefit those users by...**
   <!-- (Optional, if the users of the data are different from the participants contributing the input) Explain how the data will help those users make decisions or take action. -->

The tool would serve as a firm-wide recordkeeping system used by the firm’s principal, staff, and interns. The data collected through the tool would inform rent comparability studies and property valuations submitted to HUD. HUD’s decisions based on these analyses could ultimately affect property owners and tenants in affordable housing.

## Overview

<!-- Provide a high-level overview of the application, how it works, and how users interact with the map and interface. -->
I’m proposing an internal application for an appraisal firm that evaluates affordable housing in Philadelphia. The firm’s principal, staff, and interns would use it to enter and track property information, including HUD contract rents and market rents by bedroom count, the dates of those rents, and the client associated with each study.

An interactive map would show where the properties are located. Users could click a property to view its rent history and neighborhood indicators, such as median household income, poverty rates, and crime rates. They could also filter records by neighborhood, bedroom count, or date to compare rents across properties and track how they change over time. These comparisons would help the firm prepare rent comparability studies for submission to HUD and inform property valuations.

## Data & Citations

<!-- List all data sources used by your application and include citations. -->
* **Reference Data:**
  * **Basemap:** Esri, *World Gray Canvas* basemap. Sources: Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community. Powered by [Esri](https://www.esri.com/).
  * **Census tract boundaries:** U.S. Census Bureau, *2024 TIGER/Line Shapefiles: Census Tracts, Pennsylvania*. [census.gov/geo/maps-data/data/tiger-line.html](https://www.census.gov/geo/maps-data/data/tiger-line.html). Accessed November 2026. Clipped to Philadelphia County and simplified for web use.
  * **Neighborhood boundaries:** OpenDataPhilly (originally created by Azavea), *Philadelphia Neighborhoods*. [opendataphilly.org/datasets/philadelphia-neighborhoods](https://opendataphilly.org/datasets/philadelphia-neighborhoods). Accessed November 2026.
  * **Median household income and poverty rate:** U.S. Census Bureau, *American Community Survey 2020–2024 5-Year Estimates*, Table B19013 (Median Household Income in the Past 12 Months) and Table S1701 (Poverty Status in the Past 12 Months), Philadelphia County census tracts. [data.census.gov](https://data.census.gov). Accessed November 2026.
  * **Crime incidents:** Philadelphia Police Department, *Crime Incidents*, via OpenDataPhilly. [opendataphilly.org/datasets/crime-incidents](https://opendataphilly.org/datasets/crime-incidents). Incidents from January 1 to December 31, 2025. Accessed November 2026. The source rounds incident locations to the hundred block.

* **Participant Contributed Data:** <!-- Describe the schema/structure of the data that participants generate or contribute. -->
*Rent records contributed by appraisal firm staff through this application, stored in Cloud Firestore. All records in this demo are fictional sample data.*


## Technical Details

<!-- Document key technical choices (e.g. Vanilla JS or Vue + Vite, Firebase/Firestore configuration, mapping libraries, external APIs, and instructions for running or deploying the project). -->
