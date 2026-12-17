/**
 * New Abandoned/Vacant Property Panel Component
 *
 * Prompts the user to select a map location if none is chosen yet, renders the
 * new-property submission form, and persists new property reports to Firestore.
 */

import { Backend } from '../backend.js';
import { propertyTypes } from '../config.js';

/**
 * Initialize the suggestion form with context-aware questions
 * @param {EventTarget} events - Event bus for component communication
 * @param {HTMLElement} container - DOM container for the form content
 * @param {Object|null} location - GeoJSON Point feature for the suggestion location
 * @param {Object} options - Additional options like nearby stations
 */
async function initAlertForm(events, container, location = null, options = {}) {
  if (!location) {
    // Show location selection prompt
    container.innerHTML = `
      <div class="info-section">
        <button type="button" class="panel-close-btn" id="cancel-suggestion" aria-label="Close panel">&times;</button>
        <h3>Select a Location</h3>
        <p>To suggest a new abandoned/vacant property, please tap on the map or search for an address to select a location first.</p>
      </div>
    `;

    const cancelBtn = container.querySelector('#cancel-suggestion');
    cancelBtn.addEventListener('click', () => {
      events.dispatchEvent(new CustomEvent('close-panel'));
    });

    // Listen for location selection
    const cleanup = () => {
      events.removeEventListener('new-property', locationHandler);
      events.removeEventListener('new-idea', cleanup);
      events.removeEventListener('close-panel', cleanup);
    };
    const locationHandler = (e) => {
      cleanup();
      initAlertForm(events, container, e.detail?.location || null, options);
    };
    events.addEventListener('new-property', locationHandler);
    events.addEventListener('new-idea', cleanup);
    events.addEventListener('close-panel', cleanup);

    return;
  }

  try {
    renderAlertForm(events, container, location);
  } catch (error) {
    console.error('Error preparing new property form:', error);
    container.innerHTML = `
      <div class="message error">
        Error preparing the form. Please try again.
      </div>
    `;
  }
}

function renderAlertForm(events, container, location) {
  const initialPlaceName = location?.properties?.name || location?.placeName || 'Selected Location';
  const propertyTypeOptions = propertyTypes
    .map((type) => `<option value="${type}">${type}</option>`)
    .join('');

  const html = `
    <form class="new-property-form" id="new-property-form">
      <div class="panel-title-row">
        <h2 class="panel-title" id="new-property-panel-title"></h2>
        <button type="button" class="panel-close-btn" id="cancel-form" aria-label="Close panel">&times;</button>
      </div>
    </div>

    <div class="info-section">
      <div class="form-group">
        <label for="property-category">Property Category</label>
        <select id="property-category" name="propertyCategory" required>
          <option value="">Select a category...</option>
          ${propertyTypeOptions}
        </select>
      </div>

      <div class="form-group">
        <label class="form-label" for="name">Property Name (optional)</label>
        <textarea class="form-textarea" id="name" name="name" rows="1"
          placeholder="Name..."></textarea>
      </div>

      <div class="form-group">
        <label class="form-label" for="comments">Additional comments (optional)</label>
        <textarea class="form-textarea" id="comments" name="comments" rows="5"
          placeholder="Any additional details about this location..."></textarea>
      </div>

      <div class="form-actions">
        <button type="submit" class="btn btn-primary">Submit</button>
      </div>
    </div>

  `;

  container.innerHTML = html;

  const panelTitleElement = container.querySelector('#new-property-panel-title');
  if (panelTitleElement) {
    panelTitleElement.textContent = initialPlaceName;
  }

  // Add event listeners
  const form = container.querySelector('#new-property-form');
  const cancelBtn = container.querySelector('#cancel-form');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleNewPropSubmit(events, form, location);
  });

  cancelBtn.addEventListener('click', () => {
    form.reset();
    events.dispatchEvent(new CustomEvent('cancel-alert', {
      detail: { location },
    }));
  });
}

/* For submission output */
// {
//   category: 'Commercial', // string --> one of types from propertyTypes @ config.js
//   name: 'Wendy', // string --> optional place name
//   comments: 'This place has been vacant for 5 years' // string --> optional extra description
//   geom: [-122.7002323, 45.5243037] // [lat, lng] coordinates
// }

/**
 * Handle form submission, validate data, and save new property to backend
 * @param {EventTarget} events - Event bus for dispatching save events
 * @param {HTMLFormElement} form - The new property form element
 * @param {Object} location - GeoJSON Point feature for the property location
 */
async function handleNewPropSubmit(events, form, location) {
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalText = submitBtn ? submitBtn.textContent : 'Submit';

  if (submitBtn) {
    submitBtn.textContent = 'Submitting...';
    submitBtn.disabled = true;
  }

  events.dispatchEvent(new CustomEvent('save-property:submit'));

  try {
    const formData = new FormData(form);
    const propertyData = {
      location,
      category: formData.get('propertyCategory') || '',
      name: String(formData.get('name') || '').trim(),
      comments: String(formData.get('comments') || '').trim(),
      timestamp: new Date().toISOString(),
    };

    const result = await Backend.saveNewProperty(propertyData, events);

    events.dispatchEvent(new CustomEvent('submit-new-property', {
      detail: propertyData,
    }));

    events.dispatchEvent(new CustomEvent('save-property:success', {
      detail: { suggestion: result },
    }));

    events.dispatchEvent(new CustomEvent('save-property:complete', {
      detail: { success: true, suggestion: result },
    }));
  } catch (error) {
    console.error('Error submitting new property:', error);

    const errorDiv = document.createElement('div');
    errorDiv.className = 'message error';
    errorDiv.textContent = 'Error submitting property. Please try again.';
    form.insertBefore(errorDiv, form.firstChild);

    if (submitBtn) {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    }

    events.dispatchEvent(new CustomEvent('save-property:error', {
      detail: { error },
    }));

    events.dispatchEvent(new CustomEvent('save-property:complete', {
      detail: { success: false, error },
    }));
  }
}

export { initAlertForm };
