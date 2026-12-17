// import { Backend } from '../backend.js';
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
    const locationHandler = (e) => {
      events.removeEventListener('set-location', locationHandler);
      events.removeEventListener('close-panel', closeHandler);
      initAlertForm(events, container, e.detail?.location || null, options);
    };
    const closeHandler = () => {
      events.removeEventListener('set-location', locationHandler);
      events.removeEventListener('close-panel', closeHandler);
    };
    events.addEventListener('set-location', locationHandler);
    events.addEventListener('close-panel', closeHandler);

    return;
  }

  try {
    renderAlertForm(events, container, location);
  } catch (error) {
    console.error('Error preparing suggestion form:', error);
    container.innerHTML = `
      <div class="message error">
        Error preparing the form. Please try again.
      </div>
    `;
  }
}

function renderAlertForm(events, container, location) {
  const initialPlaceName =
    location?.properties?.name ||
    location?.placeName ||
    'Selected Location';
  const propertyTypeOptions = propertyTypes
    .map((type) => `<option value="${type}">${type}</option>`)
    .join('');

  const html = `
    <div class="suggestion-form">
      <div class="panel-title-row">
        <h2 class="panel-title" id="new-property-panel-title"></h2>
        <button type="button" class="panel-close-btn" id="cancel-btn" aria-label="Close panel">&times;</button>
      </div>

      <form class="info-section" id="suggestion-form">
        <div class="form-group">
          <label for="building-category">Building Category</label>
          <select id="building-category" name="buildingCategory" required>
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
          <button type="submit" class="btn btn-primary" id="submit-btn">Submit</button>
        </div>
      </form>
    </div>
  `;

  container.innerHTML = html;

  const panelTitleElement = container.querySelector('#new-property-panel-title');
  if (panelTitleElement) {
    panelTitleElement.textContent = initialPlaceName;
  }

  // Add event listeners
  const form = container.querySelector('#alert-form');
  const cancelBtn = container.querySelector('#cancel-btn');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const category = container.querySelector('#building-category')?.value || '';
    const name = container.querySelector('#name')?.value.trim() || '';
    const comments = container.querySelector('#comments')?.value.trim() || '';
    events?.dispatchEvent(new CustomEvent('submit-new-property', {
      detail: { location, category, name, comments },
    }));
  });

  cancelBtn?.addEventListener('click', () => {
    form?.reset();
    events?.dispatchEvent(new CustomEvent('cancel-alert', {
      detail: { location },
    }));
  });
}

// /**
//  * Handle form submission, validate data, and save suggestion to backend
//  * @param {EventTarget} events - Event bus for dispatching save events
//  * @param {HTMLFormElement} form - The suggestion form element
//  * @param {Object} location - GeoJSON Point feature for the suggestion location
//  * @param {Object} context - Location context information
//  */
// async function handleFormSubmit(events, form, location, context) {
//   const submitBtn = form.querySelector('button[type="submit"]');
//   const originalText = submitBtn.textContent;

//   // Show loading state
//   submitBtn.textContent = 'Submitting...';
//   submitBtn.disabled = true;

//   // Dispatch submission start event
//   events.dispatchEvent(new CustomEvent('save-suggestion:submit'));

//   try {
//     // Collect form data
//     const formData = new FormData(form);
//     const suggestionData = {
//       location: location,
//       city: context.cityName,
//       inServiceArea: context.isInServiceArea,
//       reasonNearExisting: formData.get('reasonNearExisting') || null,
//       reasonNew: formData.get('reasonNew') || null,
//       comments: formData.get('comments') || null,
//       timestamp: new Date().toISOString(),
//     };

//     // Save the suggestion
//     const result = await Backend.saveSuggestion(suggestionData);

//     // Dispatch success event
//     events.dispatchEvent(new CustomEvent('save-suggestion:success', {
//       detail: { suggestion: result },
//     }));

//     events.dispatchEvent(new CustomEvent('save-suggestion:complete', {
//       detail: { success: true, suggestion: result },
//     }));
//   } catch (error) {
//     console.error('Error submitting suggestion:', error);

//     // Show error message
//     const errorDiv = document.createElement('div');
//     errorDiv.className = 'message error';
//     errorDiv.textContent = 'Error submitting suggestion. Please try again.';
//     form.insertBefore(errorDiv, form.firstChild);

//     // Reset button
//     submitBtn.textContent = originalText;
//     submitBtn.disabled = false;

//     // Dispatch error event
//     events.dispatchEvent(new CustomEvent('save-suggestion:error', {
//       detail: { error },
//     }));

//     events.dispatchEvent(new CustomEvent('save-suggestion:complete', {
//       detail: { success: false, error },
//     }));
//   }
// }

export { initAlertForm };
