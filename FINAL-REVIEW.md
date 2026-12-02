# Final project review and presentation

**Institutionalizing Tactical Urbanism**

[Live application](https://oamartin-upenn.github.io/engagement-project/) · [Course submission PR #40](https://github.com/Weitzman-MUSA-JavaScript/engagement-project/pull/40)

## Demonstration sequence

1. **The problem:** Parked vehicles near crossings can restrict visibility. Daylighting keeps the corner clear. Ask whether public participation could help Philadelphia identify priorities and coordinate tactical urbanism investments.
2. **The participants:** Residents and people traveling through neighborhoods identify problematic intersections. City planners and implementation partners could use those suggestions as a signal of demand.
3. **The introduction:** Open “What is this Project?” and show the explanation and intervention photographs.
4. **The contribution:** Type `Broad Wash`, select the result, choose an intervention and enter an optional clearly labeled test explanation. Submit without a real home address.
5. **Shared input:** Show the new idea in Community Ideas, highlight it on the map, and demonstrate support. Reload to show persistence. Use a separate browser profile if the regular profile has already voted.
6. **Technology:** Explain local Street Nodes autocomplete and snapping, City Limits validation and masking, Leaflet/Mapbox, Firebase anonymous authentication, and Firestore persistence.
7. **Next steps:** Explain that organization claims, planner access, verified residency, proximity analysis, moderation, and official City approvals remain future work. The tool is a class prototype, not a City service.

## Current interface wireframe

Retrospective schematic of the implemented interface, not a claim about the timing or content of the original Week 11 wireframes.

```text
+--------------------------------------------------------------+
| Project title                           What is this Project? |
+----------------------------------------+---------------------+
| Explore the Map         Reset Map View | Participation       |
|                                        | Suggest | Ideas     |
|                                        |---------------------|
|   Mapbox Light                         | Find an Intersection|
|   City Limits outline                  | [Street-name search]|
|   Shaded exterior                      | [Matching results]  |
|   Selected intersection                | Clear Selection     |
|   Community suggestions                | Intervention types  |
|                                        | Optional explanation|
|                                        | Optional address    |
|                                        | Consent             |
|                                        | Submit Suggestion   |
| Selected location / map legend         |                     |
+----------------------------------------+---------------------+
| Data sources and project disclaimer                          |
+--------------------------------------------------------------+
```

On narrow screens, the map and participation panel stack vertically. The first-visit introduction overlays the application and includes three pages with descriptive text, pictures, Back/Next and Skip controls.

## Completion roadmap (retrospective)

The implementation proceeded from proposal and interface foundation, through Firebase setup, deployment, privacy-aware submission, introduction, map-first layout, local search, map design and accessibility review. Final documentation is the last implementation stage. The remaining tasks before course submission are live regression tests, manual accessibility checks, confirmation of the final Pages deployment, and updating the existing upstream PR title and description. This is a retrospective summary; refer to the actual earlier milestone materials for their original dates and content.

## Verified source and CI results

The most recent main-branch deployment after the accessibility changes was successful:

- [JavaScript lint](https://github.com/oamartin-upenn/engagement-project/actions/runs/46812399050) — passed.
- [CSS lint](https://github.com/oamartin-upenn/engagement-project/actions/runs/46812398901) — passed.
- [Pages deployment](https://github.com/oamartin-upenn/engagement-project/actions/runs/46812398885) — passed.

Final source-level regression checks passed: JavaScript syntax, unique HTML IDs, valid static ARIA references, nine introductory image alt attributes, abbreviated and reversed street-name search at Broad and Washington, nearby-node snapping, and rejection of points in Camden and Upper Darby. The bundled data yields 22,585 autocomplete options and 23,709 eligible snap nodes after filtering. This cleanup preserves the runtime, datasets, Firestore rules, and deployment workflow byte for byte. These checks do not establish live browser or accessibility conformance.

## Final live acceptance checklist

Perform these on the deployed site after the final PR merges. Mark items complete only after observing the expected result.

- [ ] Mapbox Light loads; city exterior is shaded; zoom, reset and attribution work.
- [ ] The three introduction slides open, advance, go back, close and reopen.
- [ ] Search for Broad Wash, use the arrow keys and Enter, and verify the marker and name.
- [ ] Zoom to street level and click near a named intersection; click outside the city and confirm rejection.
- [ ] Try submitting without a location or intervention type; verify inline errors and focus movement.
- [ ] Submit a clearly labeled demo suggestion without a home address; reload and confirm it persists.
- [ ] Find the demo suggestion in Community Ideas, view it on the map and support it; verify that one anonymous identity cannot vote twice.
- [ ] If testing address consent, use fictitious information only. Check that the public document contains no address and the separate residentDetails document contains the test value.
- [ ] Test Tab/Shift+Tab, Escape, visible focus, small-screen layout and screen-reader announcements using [ACCESSIBILITY.md](ACCESSIBILITY.md).
- [ ] Confirm final main-branch lint and deployment workflows pass.

## Course submission checklist

Based on [INSTRUCTIONS.md](INSTRUCTIONS.md):

- [ ] Merge the final cleanup PR into the fork's main branch.
- [ ] Confirm the README includes the proposal, actual project overview, data citations and technical details.
- [ ] Confirm your original wireframes and completion plan are in the course PR description, or add them if missing.
- [ ] Verify JavaScript/CSS lint, accessibility checks and live GitHub Pages deployment.
- [ ] Update the existing [upstream PR #40](https://github.com/Weitzman-MUSA-JavaScript/engagement-project/pull/40). Its head is this fork's main branch, so merging the cleanup PR updates the submitted code automatically.
- [ ] Rename upstream PR #40 to include your full name as required by the course, and include the guiding statements from README, wireframes, completion plan, brief tool description and live site link in its description. Review before submission.

## Prototype boundaries

No organization application or planner dashboard is active. Browser-side bounds and suggestion limits are not security controls. Anonymous users are not verified individuals. Do not use real residential addresses for demonstrations; before public use, establish consent, retention, access, moderation and deletion procedures, verify photo reuse permissions, and complete live accessibility testing. The project targets WCAG 2.2 AA without claiming conformance.
