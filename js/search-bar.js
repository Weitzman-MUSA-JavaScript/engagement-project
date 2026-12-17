/**
 * Debounced Global Place Search & Geolocation Component
 *
 * Implements the Week 7/8 pattern:
 * <input> + <ul class="suggestions"> + _.debounce
 *
 */

import _ from 'https://cdn.jsdelivr.net/npm/lodash@4.17.21/+esm';
import { UserStorage } from '../storage.js';

/**
 * Initializes place search autocomplete and geolocation.
 *
 * @param {EventTarget} events Application event bus
 * @param {Object} instanceSettings Student instance configuration
 */
export function initSearchBar(events, instanceSettings) {
  const searchInput = document.querySelector('#place-search-input');
  const suggestionsList = document.querySelector('#place-suggestions');

  if (!searchInput || !suggestionsList) {
    console.error('[search-bar] Search elements not found in DOM.');
    return;
  }

  // Input change handler with debounce (400ms)
  const inputHandler = async () => {
    const query = searchInput.value.trim();
    if (query.length < 2) {
      suggestionsList.innerHTML = '';
      suggestionsList.classList.add('hidden');
      return;
    }

    const token = UserStorage.getMapboxToken(instanceSettings.mapboxToken);

    try {
      let results = [];
      if (token && token.startsWith('pk.')) {
        results = await searchMapboxGeocoding(query, token);
      } else {
        results = await searchNominatim(query);
      }

      displaySuggestions(events, results, searchInput, suggestionsList);
    } catch (err) {
      console.warn('[search-bar] Place search error:', err);
    }
  };

  const debouncedInputHandler = _.debounce(inputHandler, 400);
  searchInput.addEventListener('input', debouncedInputHandler);

  // Close suggestions on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#search-container')) {
      suggestionsList.classList.add('hidden');
    }
  });

  // Re-open suggestions if input focused and has items
  searchInput.addEventListener('focus', () => {
    if (suggestionsList.children.length > 0) {
      suggestionsList.classList.remove('hidden');
    }
  });
}
