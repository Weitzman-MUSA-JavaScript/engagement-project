/**
 * Main Application Entry Point
 *
 * Bootstraps the application on DOMContentLoaded: applies instance settings,
 * initializes the map, search selectors, content panel, sidebar ideas list,
 * Firestore backend, and the floating new-property button.
 */

import { instanceSettings, reuseTypes } from './config.js';
import { Backend } from './backend.js';
import { initMap } from './map.js';
import { initContentPanel } from './components/content-panel.js';
import { neighborhoodSelect } from './components/neighborhoods.js';
import { buildingSelect } from './components/vacant-buildings.js';
import { initIdeasSidebar } from './side-bar.js';

function applyInstanceSettings() {
  if (instanceSettings.instanceTitle) {
    document.title = instanceSettings.instanceTitle;
    const titleEl = document.querySelector('.app-title');
    if (titleEl) titleEl.textContent = instanceSettings.instanceTitle;
  }

  if (instanceSettings.instanceTagline) {
    const taglineEl = document.querySelector('.app-tagline');
    if (taglineEl) taglineEl.textContent = instanceSettings.instanceTagline;
  }

  const reuseTypeselect = document.querySelector('#property-type');
  if (reuseTypeselect) {
    if (reuseTypeselect.options.length <= 1 && reuseTypes.length > 0) {
      for (const type of reuseTypes) {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        reuseTypeselect.appendChild(option);
      }
    }
    reuseTypeselect.value = instanceSettings.defaultPropertyType;
  }
}

const events = new EventTarget();

document.addEventListener('DOMContentLoaded', () => {
  applyInstanceSettings();
  const mapEl = document.querySelector('#map');
  const map = initMap(mapEl, events);

  neighborhoodSelect(map);
  buildingSelect(map, events);

  const contentPanelElement = document.querySelector('#content-panel');
  initContentPanel(events, contentPanelElement);

  initIdeasSidebar(events, map);

  Backend.init(events);

  const alertPropertyBtn = document.querySelector('#alert-property');
  alertPropertyBtn?.addEventListener('click', (evt) => {
    evt.preventDefault();
    events.dispatchEvent(new CustomEvent('new-property'));
  });
});
