// Bring in the functions the other files share
import { loadReferenceData } from './data.js';
import { initPanel } from './panel.js';
import { initMap } from './map.js';
import { initRentForm } from './rent-form.js';
import { initHousingSearch } from './housing-search.js';
import { Backend } from './backend.js';

// message shown
const events = new EventTarget();

// Load the data files (wait until they are all downloaded)
const data = await loadReferenceData();

// sidebar controls
const panelEl = document.querySelector('#layer-controls');
initPanel(panelEl, events);

// rent form
const rentPanelEl = document.querySelector('#rent-panel');
initRentForm(rentPanelEl, data.hoods, events);

// Create the map and draw the layers
const mapEl = document.querySelector('#map');
const map = initMap(mapEl, data, events);

// Make these reachable from the browser console, for checking
Object.assign(window, { map, data, events });

// Set up the housing search
const searchEl = document.querySelector('#housing-search');
initHousingSearch(searchEl, data.housing, events);

Backend.init(events);
