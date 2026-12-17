import { initPropertyInfo } from './reuse-property-panel.js';
import { initAlertForm } from './new-property-panel.js';

let currentView = null;
let contentPanelElement;

/**
 * Initialize the sliding content panel component
 * @param {EventTarget} events - Event bus for component communication
 * @param {HTMLElement} element - DOM element for the content panel
 */
function initContentPanel(events, element) {
  contentPanelElement = element;
  // Set initial state
  element.classList.add('hidden');
  // Set up event listeners
  setupEventListeners(events);
}

/**
 * Set up event listeners for panel show/hide and user interactions
 * @param {EventTarget} events - Event bus for listening to application events
 */
function setupEventListeners(events) {
  // Listen for property selection (reuse-property-panel)
  events.addEventListener('set-location', (e) => {
    const detail = e.detail || {};
    const location = detail.location || (
      typeof detail.lng === 'number' && typeof detail.lat === 'number'
        ? {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [detail.lng, detail.lat] },
            properties: { name: detail.placeName || null },
          }
        : null
    );
    if (!location) return;

    if (detail.source === 'map-click') {
      showAlertForm(events, location);
    } else {
      showPropertyInfo(events, location);
    }
  });

  // Listen for new property form request (new-property-panel)
  events.addEventListener('show-suggestion-form', (e) => {
    const detail = e.detail || {};
    const location = detail.location || (
      typeof detail.lng === 'number' && typeof detail.lat === 'number'
        ? {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [detail.lng, detail.lat] },
            properties: { name: detail.placeName || null },
          }
        : null
    );
    showAlertForm(events, location, detail);
  });

  // Listen for panel close / cancel / submit requests
  events.addEventListener('close-panel', () => {
    hidePanel(events);
  });
  events.addEventListener('cancel-alert', () => {
    hidePanel(events);
  });
  events.addEventListener('cancel-reuse', () => {
    hidePanel(events);
  });
  events.addEventListener('submit-reuse-suggestion', () => {
    hidePanel(events);
  });
  events.addEventListener('submit-new-property', () => {
    hidePanel(events);
  });

  // // Listen for suggestion save completion
  // events.addEventListener('save-suggestion:complete', (e) => {
  //   if (e.detail.success) {
  //     showThankYouMessage(events, e.detail.suggestion);
  //   }
  // });

  // Add escape key to close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentView) {
      hidePanel(events);
    }
  });
}

/**
 * Show the content panel with slide-in animation
 */
function showPanel() {
  contentPanelElement.classList.remove('hidden');
  contentPanelElement.classList.add('open');
}

/**
 * Hide the content panel with slide-out animation and clear selected location
 * @param {EventTarget} events - Event bus for dispatching unset-location event
 */
function hidePanel(events) {
  contentPanelElement.classList.remove('open');
  contentPanelElement.classList.add('hidden');
  currentView = null;

  // Clear selected location when closing panel
  events.dispatchEvent(new CustomEvent('unset-location'));
}

/**
 * Show location information panel for the selected location
 * @param {EventTarget} events - Event bus for component communication
 * @param {Object} location - GeoJSON Point feature for the selected location
 */
function showPropertyInfo(events, location) {
  currentView = 'location-info';

  contentPanelElement.innerHTML = `
    <div class="panel-header">
      <div class="panel-handle"></div>
      <h2 class="panel-title">Suggest Property Reuse</h2>
    </div>
    <div class="panel-content">
      <div id="property-info-container"></div>
    </div>
  `;

  const propertyInfoContainer = contentPanelElement.querySelector('#property-info-container');
  initPropertyInfo(events, propertyInfoContainer, location);

  showPanel();
}

/**
 * Show the suggestion form panel
 * @param {EventTarget} events - Event bus for component communication
 * @param {Object|null} location - GeoJSON Point feature for the suggestion location
 */
function showAlertForm(events, location) {
  currentView = 'suggestion-form';

  contentPanelElement.innerHTML = `
    <div class="panel-header">
      <div class="panel-handle"></div>
      <h2 class="panel-title">Alert Abandoned/Vacant Property</h2>
    </div>
    <div class="panel-content">
      <div id="alert-form-container"></div>
    </div>
  `;

  const alertFormContainer = contentPanelElement.querySelector('#alert-form-container');
  initAlertForm(events, alertFormContainer, location);

  showPanel();
}

// /**
//  * Show thank you message after successful suggestion submission
//  * @param {EventTarget} events - Event bus for component communication
//  * @param {Object} suggestion - The submitted suggestion object
//  */
// function showThankYouMessage(events, suggestion) {
//   currentView = null;

//   contentPanelElement.innerHTML = `
//     <div class="panel-header">
//       <div class="panel-handle"></div>
//       <h2 class="panel-title">Thank You!</h2>
//     </div>
//     <div class="panel-content">
//       <div class="message success">
//         <p>Your suggestion has been submitted successfully!</p>
//       </div>
//       <div class="info-section">
//         <h3>What happens next?</h3>
//         <p>Your suggestion will be considered along with others in the area. The city reviews suggestions regularly and uses them to help plan future bikeshare expansion.</p>
//         <p>For direct feedback on bikeshare planning, contact your city's transportation department.</p>
//       </div>
//       <button class="btn btn-primary" id="close-thank-you">Close</button>
//     </div>
//   `;

//   const closeBtn = contentPanelElement.querySelector('#close-thank-you');
//   closeBtn.addEventListener('click', () => {
//     hidePanel(events);
//   });

//   showPanel();

//   // Auto-close after 5 seconds
//   setTimeout(() => {
//     if (currentView === null) {
//       hidePanel(events);
//     }
//   }, 5000);
// }

export { initContentPanel };
