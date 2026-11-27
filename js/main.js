// Bring in initMap from map.js
import { initMap } from './map.js';

// Find the map's <div> and create the map in it
const mapEl = document.querySelector('#map');
const map = initMap(mapEl);

// Make the map reachable from the browser console, for checking
Object.assign(window, { map });