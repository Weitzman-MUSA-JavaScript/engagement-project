// Import Turf to find which neighborhood a property is in (Week 11)
import * as turf from '@turf/turf';

//bedroom types unit types etc
//adapted from week 9 vibe_categories
const UNIT_TYPES = {
    studio: {id:'studio', label:'Studio'},
    one:{id:'one', label: '1 bedroom'},
    two:{id:'two', label: '2 bedroom'},
    three:{id:'three', label: '3 bedroom'},
    four:{id:'four', label: '4 bedroom'},
};


// Adapted from Week 9 global_vibe_atlas and the Week 11 bikeshare suggestion
// I tried it myself first, then used Claude and ChatGPT to understand and debug it

// Where the rent information goes
let panelBodyElement = null;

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

//this will be the rental form
//adapted from week 9 global_vibe_atlas
//this will show rental form for the housing unit that is selected
function showRentForm(events, project, hoods) {
    //for affordable housing
    const p = project.properties;
    //project name or if in case it has no name
    const projectName = p.project_name || 'Unnamed Project';
    //finding project neighborhood (w3eek 11 example)
    const neighborhood = findNeighborhood(project,hoods);

    //making the form now, one row for each bedroom type
    //adapting from week 9 vibe-panel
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

 //adapted from week 9vibe-panel
 //here we switch the diplayed message with the form
 panelBodyElement.innerHTML = `
    <form id="rent-form" class="rent-form">
    <!-- adapted from week 11 bikehare suggestion -->
    <!--shwoing th eproject the rent is for-->
    <div class="info-section">
        <h3>${projectName}</h3>
        <p><strong>Address:</strong> ${p.address || 'Not Listed'}</p>
        <p><strong>Neighborhood:</strong> ${neighborhood|| 'Not Listed'}</p>
        <p><strong>Project ID: </strong> ${p.objectid}</p>
    </div>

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
}


export { initRentForm };
