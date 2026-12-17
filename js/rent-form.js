// All code identification revision etc was done by self and initial compilation
// use of AI - claude specifically in correcting and debugging code, logical clarification, what needed to be done added etc
// AI use has been an iterative process and has been used as a guide in this process
// Import Turf to find which neighborhood a property is in (Week 11)
import * as turf from '@turf/turf';
import { Backend } from './backend.js';

// bedroom types unit types etc
// adapted from week 9 vibe_categories
const UNIT_TYPES = {
  studio: { id: 'studio', label: 'Studio' },
  one: { id: 'one', label: '1 bedroom' },
  two: { id: 'two', label: '2 bedroom' },
  three: { id: 'three', label: '3 bedroom' },
  four: { id: 'four', label: '4 bedroom' },
};

// Adapted from Week 9 global_vibe_atlas and the Week 11 bikeshare suggestion
// I tried it myself first, then used Claude and ChatGPT to understand and debug it

// Where the rent information goes
let panelBodyElement = null;
// Starts empty and fills with saved rents from Firestore
let savedRents = [];

// Find which neighborhood the point is in (Week 11 bikeshare)
function findNeighborhood(point, hoods) {
  for (const feature of hoods.features) {
    if (turf.booleanPointInPolygon(point, feature)) {
      return feature.properties['LISTNAME'];
    }
  }

  return null; // If the point is outside all neighborhoods
}

// Ask the user to click a housing dot
function showPrompt() {
  panelBodyElement.innerHTML = `
    <p>Click on an affordable housing dot on the map to add rental information for the project.</p>`;
}

// Shows a red error box at the top of the form
// from week 11 bike_share_station
function showError(form, text) {
  const errorDiv = document.createElement('div');
  errorDiv.className = 'message error';
  errorDiv.textContent = text;
  form.insertBefore(errorDiv, form.firstChild);
}

// Shows the thank-you message after a rent record is submitted
function showThankYou(rent) {
  // Week 11 content-panel.js lines
  panelBodyElement.innerHTML = `
    <div class="message success">
      <p>Rent record received for <strong>${rent.projectName}</strong>.</p>
    </div>
    <div class="info-section">
      <h3>What you entered</h3>
      ${rent.units.map((unit) => `
        <p><strong>${unit.bedrooms}, ${unit.bathrooms} bath:</strong>
          HUD $${unit.hudRent.toLocaleString()},
          market $${unit.marketRent.toLocaleString()}</p>
      `).join('')}
      <p><strong>Rent date:</strong> ${rent.rentDate}</p>
      <p><strong>Client:</strong> ${rent.client}</p>
    </div>
    <button class="btn btn-primary" id="close-thank-you">Close</button>
  `;

  // Week 11 content-panel.js Close goes back to the starting message
  const closeBtn = panelBodyElement.querySelector('#close-thank-you');
  closeBtn.addEventListener('click', () => {
    showPrompt();
  });
}

// this will be the rental form
// adapted from week 9 global_vibe_atlas
// this will show rental form for the housing unit that is selected
function showRentForm(events, project, hoods) {
  // for affordable housing
  const p = project.properties;
  // project name or if in case it has no name
  const projectName = p.project_name || 'Unnamed Project';
  // finding project neighborhood (w3eek 11 example)
  const neighborhood = findNeighborhood(project, hoods);

  // From Week 11 bikeshare. Get the saved rents for the project I clicked.
  const projectRents = savedRents.filter((rent) => {
    return rent.projectId === p.objectid;
  });

  // Like the Nearby Stations box in Week 11. Show the saved rents or say there aren't any yet.
  let savedRentsHtml = '';
  if (projectRents.length > 0) {
    savedRentsHtml += `
      <div class="info-section">
        <h3>Saved Rents</h3>
    `;

    projectRents.forEach((rent) => {
      savedRentsHtml += `
        <div class="rent-item">
          <span class="rent-client">${rent.client}</span>
          <span class="rent-date">${rent.rentDate}</span>
        </div>
        ${rent.units.map((unit) => `
          <p>${unit.bedrooms}, ${unit.bathrooms} bath:
            HUD $${unit.hudRent.toLocaleString()},
            market $${unit.marketRent.toLocaleString()}</p>
        `).join('')}
      `;
    });

    savedRentsHtml += `</div>`;
  } else {
    savedRentsHtml += `
      <div class="info-section">
        <h3>Saved Rents</h3>
        <p>No rents saved for this project yet.</p>
      </div>
    `;
  }

  // making the form now, one row for each bedroom type
  // adapting from week 9 vibe-panel
  const unitRows = Object.values(UNIT_TYPES).map((unit) => `
    <li>
    <!--from week 6 om_manipulation  ticking box per unit type here-->
    <label>
        <input name="unit" type="checkbox" value="${unit.id}">
        ${unit.label}
        </label>
    <!--from week 9 vibe-panel-->
    <div class = "form-group">
        <label for="baths-${unit.id}">Bathrooms:</label>
        <select id ="baths-${unit.id}">
            <option value ="">Select bathroom...</option>
            <option value ="1">1</option>
            <option value ="1.5">1.5</option>
            <option value ="2">2</option>
            <option value ="2.5">2.5</option>
            <option value ="3">3</option>
            <option value ="3+">3 and more</option>
        </select>
    </div>

    <!--from week 10 reactive_simple_vanilla and week 11 usgs_earthquake_vanilla-->
    <div class="form-group">
        <label for="hud-${unit.id}">HUD contract rent (dollars per month):</label>
        <input type="number" id="hud-${unit.id}" min="0">
    </div>
    <div class="form-group">
        <label for="market-${unit.id}">Market rent (dollrs per month):</label>
        <input type="number" id="market-${unit.id}" min="0">
    </div>
    </li>
 `).join('');

  // adapted from week 9vibe-panel
  // here we switch the diplayed message with the form
  panelBodyElement.innerHTML = `
    <form id="rent-form" class="rent-form">
    <!-- adapted from week 11 bikehare suggestion -->
    <!--shwoing th eproject the rent is for-->
    <div class="info-section">
        <h3>${projectName}</h3>
        <p><strong>Address:</strong> ${p.address || 'Not Listed'}</p>
        <p><strong>Neighborhood:</strong> ${neighborhood || 'Not Listed'}</p>
        <p><strong>Project ID: </strong> ${p.objectid}</p>
    </div>

    <!-- Show this project's saved rents here -->
    ${savedRentsHtml}

    <!--from week 6 dom_manipulation.. Draws a border around the bedroom rows with the title "Unit types"-->
    <fieldset>
        <legend>Unit types (tick each the project has)</legend>
        <ul class="unit-list">
            ${unitRows}
        </ul>
    </fieldset>

    <!--this one is all claude I wanted to add date-->
    <div class="form-group">
        <label for="form-rent-date">Date of Rent:</label>
        <input type="date" id="form-rent-date" required>
    </div>

    <!--from week 9 vibe-panel...client name no empty submission-->
    <div class="form-group">
        <label for="form-client">Client:</label>
        <input type="text" id="form-client" required>
    </div>

    <!--week 9 again, submit sends form cancel closes it-->
    <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="submit-rent-btn">
        Submit rent
        </button>
        <button type="button" class="btn btn-secondary" id="cancel-form-btn">
        Cancel
        </button>
    </div>
    </form>
 `;
  panelBodyElement.querySelector('#cancel-form-btn').addEventListener('click', () => {
    showPrompt();
  });
  // From Week 9 vibe-panel.js. Stop the page from reloading when you submit the form.
  const form = panelBodyElement.querySelector('#rent-form');
  // async lets use await
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Get the rent date and client name. Remove extra spaces around the name.
    const rentDate = panelBodyElement.querySelector('#form-rent-date').value;
    const client = panelBodyElement.querySelector('#form-client').value.trim();

    // Week 6 hoods_select.js, lines to Check which boxes are ticked.
    // Week 4 scrollytelly index.js, to Use the ID to find the right fields.
    // Get the bathrooms and rents for each unit type that is ticked.
    const units = [];
    for (const checkbox of panelBodyElement.querySelectorAll('input[name="unit"]')) {
      if (checkbox.checked) {
        const id = checkbox.value;
        const bathrooms = panelBodyElement.querySelector(`#baths-${id}`).value;
        const hudRent = panelBodyElement.querySelector(`#hud-${id}`).value;
        const marketRent = panelBodyElement.querySelector(`#market-${id}`).value;

        // Week 11 bikeshare map.js, Stop if a field is blank.
        // For each unit type ticked, fill in the bathrooms and both rents.
        if (!bathrooms || !hudRent || !marketRent) {
          showError(form, `Fill in bathrooms and both rents for ${UNIT_TYPES[id].label}.`);
          return;
        }

        // Add this unit to the list (push from Week 11 bikeshare backend.js).
        units.push({
          bedrooms: UNIT_TYPES[id].label,
          bathrooms,
          hudRent: Number(hudRent),
          marketRent: Number(marketRent),
        });
      }
    }

    if (units.length === 0) {
      showError(form, 'Tick at least one unit type.');
      return;
    }

    // Put the rent info, project location, and time submitted together.
    // Adapted from Week 9 vibe-panel.js
    const rentData = {
      projectId: p.objectid,
      projectName,
      address: p.address,
      neighborhood,
      location: {
        type: 'Feature',
        geometry: project.geometry,
      },
      units,
      rentDate,
      client,
      submittedAt: new Date().toISOString(),
    };

    // Send the rent info with the save-rent:submit
    // From week 11 handleformsubmit
    // Find the submit button and save what it says
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.textContent;

    // show the loading
    submitBtn.textContent = 'Submitting...';
    submitBtn.disabled = true;

    // Let the app know we're saving
    events.dispatchEvent(new CustomEvent('save-rent:submit'));

    try {
      // save the rent record
      const result = await Backend.saveRent(rentData);

      // tell the app it saved
      events.dispatchEvent(new CustomEvent('save-rent:success', {
        detail: { rent: result },
      }));
    } catch (error) {
      console.error('Error submitting rent:', error);

      // error message
      const errorDiv = document.createElement('div');
      errorDiv.className = 'message error';
      errorDiv.textContent = 'Error submitting rent record. Please try again.';
      form.insertBefore(errorDiv, form.firstChild);

      // Reset button
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;

      // Tell the app the save failed and pass along the error
      events.dispatchEvent(new CustomEvent('save-rent:error', {
        detail: { error },
      }));
    }
  });
}

// Set up the rent panel
function initRentForm(el, hoods, events) {
  // Get the box where the form goes
  panelBodyElement = el.querySelector('#rent-panel-body');

  // Show the first message
  showPrompt();

  // Show the form when a housing dot is clicked
  events.addEventListener('project-selected', (e) => {
    showRentForm(events, e.detail.project, hoods);
  });

  // Put the new rents here leave it empty if nothing comes in
  events.addEventListener('rents-updated', (e) => {
    savedRents = e.detail?.rents || [];
  });

  // Show the thank-you when the save succeeds
  events.addEventListener('save-rent:success', (e) => {
    showThankYou(e.detail?.rent);
  });
}

export { initRentForm };
