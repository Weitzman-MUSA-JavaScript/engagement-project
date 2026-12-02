# Accessibility review — class-project prototype

Target: WCAG 2.2 Level AA. This is a source-code review, not a certification or completed assistive-technology audit.

References: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [The A11Y Project checklist](https://www.a11yproject.com/checklist/).

## Review and changes

| Area | Source-code findings and changes | Relevant WCAG criteria |
|---|---|---|
| Navigation | Skip link, labeled regions, native buttons and visible focus styles. Introduction uses a modal with background inertness, Escape, and focus restoration. | 2.1.1, 2.1.2, 2.4.1, 2.4.3, 2.4.7, 2.4.11 |
| Map | Named intersection autocomplete and Community Ideas provide nonvisual ways to submit and vote. Map zoom/reset and keyboard navigation are retained. Larger suggestion markers improve pointer targets. | 1.1.1, 2.1.1, 2.5.7, 2.5.8 |
| Search | Labeled combobox, listbox, active descendant, arrow navigation, Enter and Escape. | 2.1.1, 4.1.2 |
| Forms | Required selection errors now appear adjacent to the appropriate control; focus moves to the control and the error is associated with it. The submit button allows validation when the session is ready. | 3.3.1, 3.3.2, 3.3.3, 4.1.2 |
| Status | Dedicated status messages remain; empty basemap/boundary live regions are visually hidden rather than removed. The suggestion count has its own status; the entire changing idea list is no longer a live region. Vote buttons preserve focus with guarded aria-disabled states. | 2.4.3, 4.1.3 |
| Visual layout | Checkbox targets enlarged to 24 CSS px, darkened button borders and slide kicker, narrow-screen panel controls stack, fieldset can shrink. Intro images already have descriptive alt text. | 1.1.1, 1.4.3, 1.4.10, 1.4.11, 2.5.8 |

## Manual checks before submission

- Open the deployed site in a fresh browser. Tab and Shift+Tab through the introduction, use Escape, reopen it, and confirm focus remains visible and returns to the opener.
- Tab to Skip to Participation Panel. Type Broad Wash, choose a suggestion with arrow keys and Enter, then Tab through the form. Confirm that Escape dismisses the list and that there is no keyboard trap.
- Attempt to submit without a location or interventions. Verify visible inline errors, focus movement and corrections. Test address consent using fictitious data only.
- Submit a test suggestion, visit Community Ideas, and support it with the keyboard. Check status messages and retained focus.
- At 200% zoom and at a 320 CSS px viewport, check the introduction, form, map controls and footer for lost content, overlap and horizontal page scrolling. Check text spacing and focus visibility.
- Use NVDA or Narrator to test the full submission and voting flow, the combobox, dialog and error messages. Use browser accessibility inspection or axe/Lighthouse to check contrast, names and landmarks, then manually inspect any flagged elements.
- Confirm scroll-wheel zoom, reset, boundary mask, tile attribution and map interactions are unchanged.

## Limitations

Automated source checks cannot demonstrate WCAG conformance. Rendered contrast (including basemap labels and marker visibility), mobile reflow, assistive-technology behavior, Leaflet controls and tooltip behavior require live testing. Map imagery, third-party tile rendering and Firestore services are dependencies. No claim of full WCAG 2.2 AA compliance is made.
