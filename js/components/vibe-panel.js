import { BAR_CATEGORIES } from '../config.js';
import { UserStorage } from '../storage.js';
import { getMapCenter } from './globe-map.js';
import {
  hasPassedQuiz,
  showQuiz
} from './knowledge-quiz.js';

let panelElement = null;
let panelTitleElement = null;
let panelBodyElement = null;
let closeBtn = null;
let dropPinBtn = null;
let currentLocation = null;

/**
 * Initializes the sliding vibe panel and its interaction triggers.
 *
 * @param {EventTarget} events Application event bus
 * @param {HTMLElement} element The #content-panel DOM element
 */
export function initVibePanel(events, element) {
  panelElement = element;
  panelTitleElement = element.querySelector('#panel-title');
  panelBodyElement = element.querySelector('#panel-body');
  closeBtn = element.querySelector('#close-panel-btn');
  dropPinBtn = document.querySelector('#drop-pin-btn');

  // Close panel trigger
  closeBtn?.addEventListener('click', () => {
    hidePanel(events);
  });

  dropPinBtn?.addEventListener('click', () => {
    const targetLoc = currentLocation || {
      ...getMapCenter(),
      placeName: 'Selected Map Location',
    };
    showNewPinForm(events, targetLoc);
  });

  // Event bus listeners
  setupPanelEventListeners(events);
}

/**
 * Setup listeners on the shared event bus.
 */
function setupPanelEventListeners(events) {
  // When user selects a location via map click, search, or geolocation
  events.addEventListener('set-location', (e) => {
    currentLocation = e.detail;
    showNewPinForm(events, currentLocation);
  });

  // When user clicks an existing marker pin on the map
  events.addEventListener('pin-selected', (e) => {
    const pin = e.detail?.pin;
    if (pin) {
      showPinDetails(events, pin);
    }
  });

  // When a pin is successfully saved
  events.addEventListener('save-pin:success', (e) => {
    const savedPin = e.detail?.pin;
    showThankYouView(events, savedPin);
  });
}

/**
 * Opens the sliding panel.
 */
export function showPanel() {
  if (!panelElement) return;
  panelElement.classList.remove('hidden');
}

/**
 * Closes the sliding panel.
 */
export function hidePanel(events) {
  if (!panelElement) return;
  panelElement.classList.add('hidden');
  events.dispatchEvent(new CustomEvent('unset-location'));
}

/**
 * Displays details for an existing pin, including the live endorsement button.
 */
export function showPinDetails(events, pin) {
  const categoryInfo = BAR_CATEGORIES[pin.vibeCategory] || {
    icon: '📍',
    color: '#011f5b',
    label: 'Bar',
  };

  panelTitleElement.textContent = pin.placeName || 'Bar Details';

  const formattedDate = pin.submittedAt ? new Date(pin.submittedAt).toLocaleDateString() : 'Recent';

  panelBodyElement.innerHTML = `
    <div class="vibe-detail-card">
      <div class="vibe-badge" data-category="${pin.vibeCategory || 'other'}" >
        <span>${categoryInfo.icon}</span>
        <span>${categoryInfo.label}</span>
      </div>

      <div><strong>Rating:</strong> ${Number.isInteger(pin.rating) ? pin.rating + '/5' : 'Not rated'}</div>

      <blockquote class="sensory-note-quote">
        "${pin.sensoryNote || 'No review provided.'}"
      </blockquote>

      <div class="pin-meta">
        <p><strong>Contributed by:</strong> ${pin.author || 'Guest'}</p>
        <p><strong>Logged on:</strong> ${formattedDate}</p>
        <p><strong>Coordinates:</strong> [${pin.location?.geometry?.coordinates?.[0]?.toFixed(4)}, ${pin.location?.geometry?.coordinates?.[1]?.toFixed(4)}]</p>
      </div>

      <div class="card-actions" style="margin-top: 0.5rem;">
        <button id="endorse-pin-btn" class="btn btn-primary" style="width: 100%;">
          <span>I Recommend This</span>
          <span id="endorsement-counter">(+${pin.endorsements || 1})</span>
        </button>
      </div>
    </div>
  `;

  // Wire up endorsement (+1) button
  const endorseBtn = panelBodyElement.querySelector('#endorse-pin-btn');
  const counterSpan = panelBodyElement.querySelector('#endorsement-counter');

  endorseBtn?.addEventListener('click', () => {
    const newCount = (pin.endorsements || 1) + 1;
    pin.endorsements = newCount;
    counterSpan.textContent = `(+${newCount})`;
    endorseBtn.classList.add('pulse');

    events.dispatchEvent(new CustomEvent('endorse-pin', {
      detail: { pinId: pin.id, delta: 1 },
    }));
  });

  showPanel();
}

export function showNewPinForm(events, location) {
  if (!hasPassedQuiz()) {
    showQuiz(panelTitleElement, panelBodyElement, () => {
      showNewPinForm(events, location);
    });

    showPanel();
    return;
  }
  panelTitleElement.textContent = 'Recommend a Bar';

  const defaultAuthor = UserStorage.getAuthor('Guest');
  const initialPlaceName = location.placeName || 'Selected Location';
  const coords = [location.lng || 0, location.lat || 0];

  const categoryOptions = Object.values(BAR_CATEGORIES).map(cat => `
    <option value="${cat.id}">
      ${cat.icon} ${cat.label}
    </option>
  `).join('');

  panelBodyElement.innerHTML = `
    <form id="new-vibe-form" class="vibe-form">
      <div class="form-group">
        <label for="form-place-name">Bar Name:</label>
        <input type="text" id="form-place-name" placeholder="Enter the bar's name" value="${initialPlaceName}" required>
      </div>

      <div class="form-group">
        <label for="form-vibe-category">Bar Type</label>
        <select id="form-vibe-category" required>
          ${categoryOptions}
        </select>
      </div>

      <div class="form-group">
        <label>Overall Rating</label>

        <div class="star-rating" role="group" aria-label="Overall rating">
          <button type="button" data-rating="1" aria-label="1 star">★</button>
          <button type="button" data-rating="2" aria-label="2 stars">★</button>
          <button type="button" data-rating="3" aria-label="3 stars">★</button>
          <button type="button" data-rating="4" aria-label="4 stars">★</button>
          <button type="button" data-rating="5" aria-label="5 stars">★</button>
        </div>

        <input type="hidden" id="form-rating" value="0">
        <small id="rating-description">Select your rating</small>
      </div>

      <div class="form-group">
        <label>Price Range</label>

        <div class="price-options">
          <label>
            <input type="radio" name="price" value="1" required>
            <span>$ <$10</span>
          </label>

          <label>
            <input type="radio" name="price" value="2">
            <span>$$ $10-$20</span>
          </label>

          <label>
            <input type="radio" name="price" value="3">
            <span>$$$ $20-$50</span>
          </label>

          <label>
            <input type="radio" name="price" value="4">
            <span>$$$$ $50+</span>
          </label>
        </div>
      </div>

      <div class="form-group">
        <label for="form-signature-drink">
          Signature Drink
        </label>

        <input
          type="text"
          id="form-signature-drink"
          placeholder="e.g. Espresso Martini"
          maxlength="80">
      </div>

      <div class="form-group">
        <label for="form-sensory-note">Your Review</label>

        <textarea
          id="form-sensory-note"
          rows="4"
          placeholder="How were the drinks and service?"
          required></textarea>

        <small class="form-help">
          What makes this bar worth visiting?
        </small>
      </div>

      <div class="form-group">
        <label for="form-author-name">Contributor Name:</label>
        <input type="text" id="form-author-name" value="${defaultAuthor}" required>
      </div>

      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="submit-pin-btn" style="flex: 1;">
          <span>Publish Review</span>
        </button>
        <button type="button" class="btn btn-secondary" id="cancel-form-btn">
          Cancel
        </button>
      </div>
    </form>
  `;

  const stars = panelBodyElement.querySelectorAll(
    '.star-rating button'
  );

  const ratingInput = panelBodyElement.querySelector('#form-rating');

  const ratingDescription = panelBodyElement.querySelector(
    '#rating-description'
  );

  const ratingLabels = [
    'Select your rating',
    'Poor',
    'Fair',
    'Good',
    'Excellent',
    'Outstanding'
  ];

  function updateStars(rating) {
    stars.forEach((star) => {
      const value = Number(star.dataset.rating);

      star.classList.toggle('active', value <= rating);
      star.setAttribute('aria-pressed', String(value === rating));
    });

    ratingDescription.textContent = ratingLabels[rating];
  }

  stars.forEach((star) => {
    star.addEventListener('click', () => {
      const rating = Number(star.dataset.rating);

      ratingInput.value = rating;
      updateStars(rating);
    });
  });


  
  // Cancel button
  panelBodyElement.querySelector('#cancel-form-btn')?.addEventListener('click', () => {
    hidePanel(events);
  });

  // Form submit handler
  const form = panelBodyElement.querySelector('#new-vibe-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();

    const placeName = panelBodyElement.querySelector('#form-place-name').value.trim();
    const vibeCategory = panelBodyElement.querySelector('#form-vibe-category').value;
    const sensoryNote = panelBodyElement.querySelector('#form-sensory-note').value.trim();
    const author = panelBodyElement.querySelector('#form-author-name').value.trim() || 'Guest';
    const rating = Number(ratingInput.value);

    const priceRange = Number(
      panelBodyElement.querySelector(
        'input[name="price"]:checked'
      )?.value
    );

    const signatureDrink = panelBodyElement.querySelector(
      '#form-signature-drink'
    ).value.trim();

    if (!rating) {
      ratingDescription.textContent = 'Please select a rating.';
      stars[0].focus();
      return;
    }
    UserStorage.setAuthor(author);
    document.querySelector('#current-user-handle').textContent = author;

    const pinData = {
      placeName,
      vibeCategory,
      rating,
      priceRange,
      signatureDrink,
      sensoryNote,
      author,
      location: {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: coords,
        },
      },
      endorsements: 1,
      submittedAt: new Date().toISOString(),
    };

    const submitBtn = panelBodyElement.querySelector('#submit-pin-btn');
    const originalLabel = submitBtn.textContent.trim();
    const controller = new AbortController();
    events.addEventListener('save-pin:success', () => controller.abort(), {
      signal: controller.signal,
    });
    events.addEventListener('save-pin:error', ({ detail }) => {
      if (detail.pinData !== pinData) return;
      controller.abort();
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
      alert('Could not publish your review (' + (detail.code || 'unknown error') + '). Please try again.');
    }, { signal: controller.signal });
    submitBtn.disabled = true;
    submitBtn.textContent = 'Publishing review...';

    events.dispatchEvent(new CustomEvent('save-pin:submit', {
      detail: { pinData },
    }));
  });

  showPanel();
}

/**
 * Displays thank you confirmation after saving.
 */
function showThankYouView(events, pin) {
  panelTitleElement.textContent = 'Review Published';

  panelBodyElement.innerHTML = `
    <div class="thank-you-view" style="text-align: center; padding: 1rem 0;">
      <h3 style="color: var(--color-primary); margin-bottom: 0.5rem;">Added to the map!</h3>
      <p style="font-size: 0.9rem; color: var(--color-text); margin-bottom: 1rem;">
        Your review for <strong>${pin?.placeName || 'this location'}</strong> is now visible to everyone exploring the map.
      </p>
      <button id="close-thank-you-btn" class="btn btn-primary" style="margin: auto;">
        Explore the Globe
      </button>
    </div>
  `;

  panelBodyElement.querySelector('#close-thank-you-btn')?.addEventListener('click', () => {
    hidePanel(events);
  });
}
