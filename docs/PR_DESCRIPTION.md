<!--
PR title: <Your Name> – Library of People: Outdoor Classroom Map
Paste everything below into the pull request description. Drag docs/wireframes.png
into the description box where marked so GitHub uploads the image.
-->

## Library of People: An Outdoor Classroom Map

A participatory map where community members host and request outdoor classes at the old Polacca Day School. A host describes a class in everyday words (activity, time, and needs like "flat ground", "shade", "out of the wind"), and the map filters the site, live, to the places that fit. Each need maps to one layer of my studio site analysis (slope, sun, wind, runoff, aspect). Requests that no place can meet are reported to the design team as gaps to design for.

**Live site:** https://<your-username>.github.io/<repo-name>/

### Guiding statements

1. **The specific participants/community I want to engage are...** members of the Polacca and First Mesa community who would teach or learn at the future outdoor learning site: knowledge holders (potters, weavers, corn growers, cooks, dancers), learners of all ages with their teachers, and school staff.
2. **The contributions/input I am inviting them to make are...** outdoor classes (activity, season and time, group size, needs, chosen place), learning requests, and notes about specific spots on the site.
3. **The participants will benefit from contributing their input by...** finding places that suit their activity at the right time without reading the GIS analysis, and connecting hosts with learners through a request board.
4. **The users that will use the collected data are...** the design team for the site and the community and school stakeholders who will decide how it is built, phased and programmed.
5. **The collected data will benefit those users by...** showing what the site can't host yet and which needs block it (for example shade or wind shelter, which become design moves), when and where the site is busy, and where people's experience disagrees with the analysis.

### Wireframes

<!-- Drag docs/wireframes.png here -->

1. **Teach** (a five-step wizard): activity → date and time → needs (one row per analysis layer, each with a Required switch) → the five best places, with room for how many people → post. The map recolours live at every step.
2. **Learn → Join a class:** classes this week / this month / all upcoming; join; leave a note on a spot.
3. **Learn → Ask for a class:** requests are checked against the site and grouped on a board; hosts can pick one up ("I'll teach it").
4. **Insights** (for the design team): gaps the site can't host yet as design moves, busy times, demand by activity, notes that disagree with the analysis, data download.

### Plan for completion

Done
- [x] Proposal and guiding statements in the README
- [x] Wireframes (`docs/wireframes.png`)
- [x] Map of the site with analysis layers, legend, north arrow and scale
- [x] Teach flow with live filtering, candidate areas, booking conflicts and explanations for spots that don't fit
- [x] Learn requests with automatic matching and a request board
- [x] Insights: unmet needs and their blockers, season × time table, demand by activity, disagreeing notes, data export
- [x] Persistence: Cloud Firestore with live updates (`onSnapshot`), local-storage fallback, security rules
- [x] ESLint and Stylelint pass; axe-core shows no violations at desktop and phone sizes

- [x] Accounts (local demo), My classes with countdowns, messages, calendar reminders, contacting joiners
- [x] Review round with simulated UI/UX, product and community reviewers; changes: Teach wizard, top-five places in people, plain-language terms, Map settings button, per-tab keys, simpler Join filters, map kept in view on phones
- [x] Real studio data: terrain mesh, direct sun hours and wind exported from the Rhino scripts; slope, aspect and runoff derived from the terrain (`scripts/prepare_grid.py`)

Remaining (before presentations)
- [ ] Connect the Firebase project and publish the security rules
- [ ] Test with classmates and fix issues they find
- [ ] Turn on GitHub Pages and check the deployed site

Stretch goals
- [ ] Drag an activity icon onto the map to choose a place
- [ ] Separate morning and afternoon sun layers and more dates, so the season and time of day change the sun and shade results
- [ ] Limit classes to a drawn boundary of the school grounds (`--boundary`)
- [ ] Add the studio site plan as a basemap image
- [ ] Outline the studio's designed spaces (workshop terraces, market, plots) so classes can be booked by space

### Notes

- Sample classes, requests and notes are simulated and labelled "sample" in the app; they are not real community input.
- Following the CARE Principles for Indigenous Data Governance, the tool only collects information about the school grounds and asks for no home locations; contact details are shown only to the host of a class you join.
