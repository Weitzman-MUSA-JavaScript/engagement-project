/**
 * Reuse Idea Content Panel Component (Bottom Sheet on Mobile, Side Panel on Desktop)
 *
 * Displays:
 * 1. Selected Reuse Idea Details & "Support This Idea (+1)" Endorsement Button
 * 2. New Reuse Idea Submission Form
 */

import { reuseCategories } from '../config.js';
import { PropertyAnalysis } from './properties.js';

/**
 * Tasks
 * 1. Load in zoning, scoring, parks, and opportunity zone layers
 * 2. Calculate distance to nearest park
 * 3. Figure out if the location is in an opportunity zone, type of zoning, and score
 * 4. Display the results in the panel --> update panel
 */

/**
 * Initialize and display location information for the selected point
 * @param {EventTarget} events - Event bus for component communication
 * @param {HTMLElement} container - DOM container for the location info content
 * @param {Object} property - GeoJSON Point feature for the selected property
 */
async function initPropertyInfo(events, container, property) {
  container.innerHTML = `
    <div class="loading">
      Loading Property information...
    </div>
  `;

  try {
    // Get nearby stations and other info
    const [status, neighborhood, zoning, nearestPark, OZ, score, SIA] = await Promise.all([
      PropertyAnalysis.getStatus(property),
      PropertyAnalysis.getNeighborhoodForProperty(property),
      PropertyAnalysis.zoningForProperty(property),
      PropertyAnalysis.parkDistance(property),
      PropertyAnalysis.getOpportunityZoneStatus(property),
      PropertyAnalysis.getNeighborhoodScore(property),
      PropertyAnalysis.getStoreImproveAreaPercent(property),
    ]);

    renderPropertyInfo(events, container, property, {
      status,
      neighborhood,
      zoning,
      nearestPark,
      OZ,
      score,
      SIA,
    });
  } catch (error) {
    console.error('Error loading property info:', error);
    container.innerHTML = `
      <div class="message error">
        Error loading property information. Please try again.
      </div>
    `;
  }
}

/**
 * Render the location information UI with nearby stations and suggestion options
 * @param {EventTarget} events - Event bus for dispatching suggestion form events
 * @param {HTMLElement} container - DOM container for the content
 * @param {Object} location - GeoJSON Point feature for the selected location
 * @param {Object} info - Location context info (stations, service area status, city name)
 */
function renderPropertyInfo(events, container, location, info) {
  const { status, neighborhood, zoning, nearestPark, OZ, score, SIA } = info;
  const props = location?.properties || {};
  const propertyName =
    props['abandoned:name'] ||
    props.name ||
    props.old_name ||
    props['disused:name'] ||
    props.address ||
    'Selected Property';

  const neighborhoodLabel = neighborhood?.label || neighborhood?.name || 'Unknown';
  const zoningLabel = zoning
    ? [zoning.Description, zoning.Corridor].filter(Boolean).join(' — ') || 'Unknown'
    : 'Unknown';
  const parkLabel =
    typeof nearestPark === 'number' && Number.isFinite(nearestPark)
      ? `${nearestPark.toFixed(2)} mi`
      : 'Unknown';
  const ozLabel = OZ ? 'Yes' : 'No';
  const scoreLabel = score ?? 'N/A';
  const siaLabel = SIA != null ? `${SIA}%` : 'N/A';

  const categoryOptions = Object.values(reuseCategories)
    .map((cat) => `<option value="${cat.id}">${cat.icon} ${cat.label}</option>`)
    .join('');

  const html = `
    <div class="location-info">
      <div class="panel-title-row">
        <h2 class="panel-title" id="property-panel-title"></h2>
        <button type="button" class="panel-close-btn" id="cancel-btn" aria-label="Close panel">&times;</button>
      </div>

      <div class="info-section">
        <h3>Property Details</h3>
        <dl class="meta-list">
          <div class="meta-row"><dt class="meta-label">Status:</dt><dd class="meta-value">${status || 'Unknown'}</dd></div>
          <div class="meta-row"><dt class="meta-label">Neighborhood:</dt><dd class="meta-value">${neighborhoodLabel}</dd></div>
          <div class="meta-row"><dt class="meta-label">Zoning:</dt><dd class="meta-value">${zoningLabel}</dd></div>
          <div class="meta-row"><dt class="meta-label">Nearest Park:</dt><dd class="meta-value">${parkLabel}</dd></div>
          <div class="meta-row"><dt class="meta-label">Opportunity Zone:</dt><dd class="meta-value">${ozLabel}</dd></div>
          <div class="meta-row"><dt class="meta-label">Neighborhood Completeness Score:</dt><dd class="meta-value">${scoreLabel}</dd></div>
          <div class="meta-row"><dt class="meta-label">Storefront Improvement Area:</dt><dd class="meta-value">${siaLabel}</dd></div>
        </dl>
      </div>

      <form class="info-section" id="reuse-suggestion-form">
        <h3>Adaptive Reuse Idea</h3>
        <div class="form-group">
          <label for="reuse-category">Reuse Category</label>
          <select id="reuse-category" name="reuseCategory" required>
            <option value="">Select a category...</option>
            ${categoryOptions}
          </select>
        </div>

        <div class="form-group">
          <label for="reuse-comment">Suggestion</label>
          <textarea id="reuse-comment" name="comment" rows="3" placeholder="Share your idea for this property..."></textarea>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary" id="submit-btn">Submit</button>
        </div>
      </form>
    </div>
  `;

  container.innerHTML = html;

  const panelTitleElement = container.querySelector('#property-panel-title');
  if (panelTitleElement) {
    panelTitleElement.textContent = propertyName;
  }

  const form = container.querySelector('#reuse-form');
  const cancelBtn = container.querySelector('#cancel-btn');

  form?.addEventListener('submit', (evt) => {
    evt.preventDefault();
    const category = container.querySelector('#reuse-category')?.value || '';
    const comment = container.querySelector('#reuse-comment')?.value.trim() || '';
    events?.dispatchEvent(new CustomEvent('submit-reuse', {
      detail: { location, category, comment },
    }));
  });

  cancelBtn?.addEventListener('click', () => {
    form?.reset();
    events?.dispatchEvent(new CustomEvent('cancel-reuse', {
      detail: { location },
    }));
  });
}

export { initPropertyInfo };
