# Affordable Lunches in University City

This project serves as an editable collection of affordable places (usually $7-11 per meal) to get lunch in Philadelphia. Feel free to add your favorite spots!

Here's the link to the deployed version of my site: https://nathanleroy.github.io/philly-food-map/

And here's a link to the standalone repo: https://github.com/NathanLeroy/philly-food-map/tree/main

To use this locally, download the repo:
```
git clone https://github.com/NathanLeroy/philly-food-map.git
cd philly-food-map
npm install
```
Start the frontend:
```
npm run dev
```
Then start the database and backend:

```
npx wrangler d1 execute DB --local --file=./schema.sql
npx wrangler dev
```

## Project Proposal

1. **The specific participants/community I want to engage are...**
College students generally have big appetites and small budgets, and this website is a great way to identify places that will strike a good compromise between the two. Some of the food trucks and carts included in this website are not found on sites like Yelp or Google Maps, and can only be found by walking around. Additionally, some of them are not in the places they are listed as being in online. 

3. **The contributions/input I am inviting them to make are...**
Adding locations of affordable restaurants, food trucks, food carts, cafes, delis, and grocery stores. Basically, anything where you can get a bite to eat at a good cost. 

4. **The participants will benefit from contributing their input by...**
It's fun to share your favorite spots and drive business to places you think really deserve it. You can write how much you love a place or hate a place, and

6. **The users that will use the collected data are...**
Same as the contributors: anyone looking for a good lunch on a budget in University City. You could be a student, healthcare worker, professor, or cheap billionaire. Everyone can benefit from a resource like this.

8. **The collected data will benefit those users by...**
It takes some wading through the sea of options to find a good place to eat, and many times prices and menus aren't up to date. This website narrows down the options based on a given (and up-to-date) price point, and makes it easy to sort by dietary restrictions. Additionally, this helps drive traffic to businesses that may not get a lot of hype or marketing, particularly those run by first-generation immigrants.

## Overview
Users can pan and zoom into the map, sort by halal/vegetarian/vegan dietary restrictions, sort by maximum/minimum pricing, and add new food places with associated information. Location data (lat/long coordinates), a title, and the prices are required fields. Other optional information includes dietary restrictions and user comments. The initial deployment of this website has 13 locations based on my personal favorite places, but users are free to continue to expand this resource. 

## Data & Citations
Apart from a shapefile of Philadelphia (publicly accessed through OpenDataPhilly), and a publicly-available basemap (OpenStreetMap), all data is user-generated and contributed. 

## Technical Details
The frontend of this website was built in React.js. It connects to a backend database hosted on Cloudflare to store the point location and attribute data. Vite was used as the deployment web server, and the final website was hosted on GitHub Pages. The points were displayed with Leaflet with a basic OpenStreetMap basemap. 

Coordinates were stored as lat/long pairs in standard WGS1984 projection (EPSG:4326). Each observation was assigned a timestamp and a unique ID. Dietary attributes were stored as booleans, and price as an integer. 

## AI Policy

AI was used primarily to explain and write code for the Cloudflare database hookup. Other uses were to debug errors in the Pages deployment, write the deployment .yml file, and to explain and write some of the React frontend. 
