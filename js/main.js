// Bring in the functions the other files share
import { loadReferenceData } from './data.js';
import { initMap } from './map.js';

// Load the data files (wait until they are all downloaded)
const data = await loadReferenceData();

// Create the map and draw the layers
const mapEl = document.querySelector('#map');
const map = initMap(mapEl, data);

// Make these reachable from the browser console, for checking
Object.assign(window, { map, data });