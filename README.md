# Find a good Bar

Link to the page: https://wenshaoting6-ui.github.io/engagement-project/

Platform to find the best bar in cities
This platform is designed for people who are picky in drinks to find a high-quality bar. 

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:
Goo
1. **The specific participants/community I want to engage are...**
   The specific participants I want to engage are cocktail or wine enthusiasts.

2. **The contributions/input I am inviting them to make are...**
   For cocktail or wine enthusiasts, it is always hard to find a "good" bar when they first travel to a new city. This platform gives them a opportunity to share with their best bar in different cities for reference. 

3. **The participants will benefit from contributing their input by...**
   The participants will benefit from each other's input. The participant will have a reference to find a good bar when he/she travels to an unfamiler city, contributed by another participant who knows this city well.  

4. **The users that will use the collected data are...**
   The users that will use the collected data are the same as the contributers.

## Overview
For cocktail or wine enthusiasts, it is always hard to find a "good" bar when they first travel to a new city. This platform gives them a opportunity to share with their best bar in different cities for reference. 

As a result, the aim of this project is to design a web for people to find a good bar within a city. People could engage through add a location of their recommaned bar, with details such as price range, overall rating, type of bar, signature drink, etc.

The web is open to everyone, while the participants are limited to people with certain wine/cocktail/spirit knowledge. To achieve, I design a small quiz, partocopants have to pass the quiz in order to actually make contributions to the map. 

I also load the top 50 bars in the world, rated by the50.com, for a general recommendation on my side to everyone. My goal is to make sure cocktail enthusiasts are engaged in the web, and everyone is also included when they want to seek info about bar. 

## Data & Citations

<!-- List all data sources used by your application and include citations. -->

* **Reference Data:** 
The top 50 bars are downloaded from the50.com. The data is manually paired with addresses and geocoded into geojson file. 

Citation: The 50. (2026). The best bars, stories and guides. The 50. https://www.the50.com/bars/

* **Participant Contributed Data:** <
The data was point data with attribute such as bar name, price range, bar type, rating, signature drink, etc. Everyone has the access to check the contributed data, while people have to finish a small easy quiz in order to upload the data. 

## Technical Details
This project was developed using HTML, CSS, and Vanilla JavaScript. JavaScript ES modules were used to separate different functionalities, including map visualization, location search, user contributions, the knowledge quiz, and database communication.

The application was adapted from the MUSA 6110 example project and further developed to support bar discovery and community recommendations.

Firebase Cloud Firestore was used to store user-generated bar
recommendations. Firebase Anonymous Authentication allows users
to submit recommendations without creating a personal account.

Each submission is stored as a document in the `vibe_pins`
collection, containing geographic coordinates and descriptive
attributes such as bar name, category, rating, price range,
signature drink, and review.

Firestore's onSnapshot() function enables real-time synchronization, allowing newly submitted recommendations to appear on other users' maps without requiring a manual refresh.

## Limitations
The web should be designed for all kinds of sprirts/beer/wine/cocktail lovers to engage. However, so far the quiz part is mixed up with all kinds of questions. A wine lover may not know cocktail that well and did not pass through the test. If I have more time I may prepare more questions with a section for different enthusiasts to select. 
