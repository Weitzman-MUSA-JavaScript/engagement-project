# Project Name

Guess the budget! Estimate how Philadelphia General Fund money is distributed amongst each city department. 

## Project Proposal

Complete the following guiding statements to define the purpose and audience for your participation tool:

1. **The specific participants/community I want to engage are Philadelphia voters**

2. **I am inviting them to contribute their estimate of how they think the Philadelphia general fund budget is divided**

3. **The participants will benefit from contributing their input by seeing where their estimates were accurate and inaccurate and they will see the aggregated estimates from other Philadelphia voters and how their estimate compares to others.** 

4. **The users that will use the collected data are both Philadelphia voters and elected Philadelphia decision makers.** 

5. **For voters, it can visualize how the budget is allocated. For decision makers, it can inform them on how well they are doing at clearly communicating the budget process to their constituency**


## Overview

The interface will allow the user to input what percent of the general fund budget they think the City spends on each department. It will have a corresponding pie chart that changes each time they input a percentage into the boxes associated with each department. It will calculate the total amount of money in dollars depending on the percent they input. 

They will submit their guess and the next page will tell them how correct they were. It will show the actual numbers in three different visuals: a pie chart, a steam graph, and a bar chart. They can toggle between each visualization. In addition to their estimate and the actual budget distribution, it will have category for what the average Philadelphia voter thinks. This will be the data collection element of the assignment. The tool will store all of the data that each voter submits and average it into one data set. It will be displayed next to "your guess" and "actual distribution" as "average Philadelphia voter's guess."

I will qualify this last statement by sharing where the aggregate data comes from. 

## Data & Citations

I am planning to use these sources: 

*City of Philadelphia, FY2027 Proposed Operating Budget. Data compiled by Aaron Couch, phila-budget-site (acouch, GitHub). https://github.com/acouch/phila-budget-site
*Budget data from OpenDataPhilly http://opendataphilly.org/

## Technical Details

I plan to just use Vanilla JS, but want to explore Vite. I will not be using mapping libraries because I am not going to map any data as it is irrelevant to the goal of the tool. I will, instead, be using D3 to visualize and compare the various data sets. I'll be pulling data from OpenDataPhilly with an API. 


### How it's built

Plain HTML, CSS and JavaScript modules with no build step, so it runs as-is on GitHub Pages. [D3 v7](https://d3js.org/) is loaded from a CDN, and Firebase is loaded only once it's configured.

| File | What it does |
|---|---|
| `index.html` | Both pages: the guess form and the results view (switched with `#guess` / `#results` in the URL) |
| `main.js` | App state, the input form, submitting, and the results page |
| `js/categories.js` | The 19 budget categories (shown under 5 group headings on the form), plus the scale-to-100% helpers |
| `js/charts.js` | The D3 pie chart |
| `js/budget.js` | Loads `data/budget-fy2027.json` and totals the line items by category |
| `js/store.js` | Saves guesses to Firestore and averages them (falls back to `localStorage` in demo mode) |
| `data/budget-fy2027.json` | All 73 FY2027 proposed General Fund line items ($6,967,811,000 total), each tagged with its category |
| `firestore.rules` | Security rules: anyone may read guesses or add a valid one; nobody may edit or delete them |


### Setting up Firebase (to collect everyone's guesses)

Until this is done, the site runs in demo mode and saves guesses only in the visitor's own browser.

1. Create a project at <https://console.firebase.google.com>, add a **Web app**, and create a **Firestore Database**.
2. Copy the web app's config object into `js/firebase-config.js`.
3. In Firestore → Rules, paste in the contents of `firestore.rules` and publish.

### Running locally

The site fetches a JSON file, so open it through a local server rather than as a file, for example with the VS Code Live Server extension.
