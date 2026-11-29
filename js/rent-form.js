// importing turf which helps us learn which neighborhood a property is in (week 11)
import * as turf from '@turf/turf';

//code adapted from week 9 global_vibe _atlas and week 11 bikeshare suggestion
//initially attempted by self, and then assisted by claude and chat for explanation, debugging etc

//where the rent information will go
let panelBodyElement = null;

//week 11 bikeshare 
function findNeighborhood(point, hoods){
    //check each neighborhood and return the one the point is in
    for (const feature of hoods.features) {
        if (turf.booleanPointInPolygon(point, feature)) {
            return feature.properties['LISTNAME'];
        }
    }

    return null // ifnot in any neighborhood
}

//informing user to click on housing dot
function showPrompt () {
    panelBodyElement.innerHTML = `
    <p>Click on an affordable housing dot on the map to add rental information for the project.</p>`;
}

//now setting up the rental panel
function initRentForm(el, hoods, events) {
    //getting box where we want to show stuff
    panelBodyElement = el.querySelector('#rent-panel-body');

    //displaying message from above
    showPrompt();

}

export {initRentForm};