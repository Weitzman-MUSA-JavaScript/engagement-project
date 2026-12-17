/**
 * Main Application Entry Point
 * - Backend Service (localStorage in starter / Firestore in final)
 */
import { instanceSettings, propertyTypes } from './config.js';
import { initMap } from './map.js';
import { initContentPanel } from './components/content-panel.js';
import { neighborhoodSelect } from './components/neighborhoods.js';
import { propertySelect } from './components/properties.js';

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

  const propertyTypeSelect = document.querySelector('#property-type');
  if (propertyTypeSelect) {
    if (propertyTypeSelect.options.length <= 1 && propertyTypes.length > 0) {
      for (const type of propertyTypes) {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        propertyTypeSelect.appendChild(option);
      }
    }
    propertyTypeSelect.value = instanceSettings.defaultPropertyType;
  }
}

const events = new EventTarget();

document.addEventListener('DOMContentLoaded', () => {
  applyInstanceSettings();
  const mapEl = document.querySelector('#map');
  const map = initMap(mapEl, events);

  neighborhoodSelect(map);
  propertySelect(map, events);

  const contentPanelElement = document.querySelector('#content-panel');
  initContentPanel(events, contentPanelElement);

  const alertPropertyBtn = document.querySelector('#alert-property');
  alertPropertyBtn?.addEventListener('click', (evt) => {
    evt.preventDefault();
    events.dispatchEvent(new CustomEvent('show-suggestion-form'));
  });
});
