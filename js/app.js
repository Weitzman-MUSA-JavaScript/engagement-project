import {
  startAnonymousSession,
  subscribeToIntersections,
  createIntersectionIdea,
  upvoteIntersection,
  getCurrentUserId,
} from './firebase.js';

const PHILADELPHIA_CENTER = [39.9526, -75.1636];
const STREET_NODES = 'https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Street_Nodes/FeatureServer/0/query';
const MAX_IDEAS_PER_BROWSER = 5;
const MAX_INTERVENTION_TYPES = 6;
const INTRO_SEEN_KEY = 'daylighting-intro-seen-v2';

function initializeIntroduction() {
  const overlay = document.querySelector('#intro-overlay');
  const slides = [...document.querySelectorAll('[data-intro-slide]')];
  const openButton = document.querySelector('#open-intro');
  const closeButton = document.querySelector('#intro-close');
  const dialog = overlay.querySelector('.intro-dialog');
  const pageContent = [...document.querySelectorAll('.skip-link, .site-header, main, .site-footer')];
  let activeSlide = 0;
  const finishButton = document.querySelector('[data-intro-finish]');
  let previousFocus = null;

  function showSlide(index, moveFocus = false) {
    activeSlide = Math.max(0, Math.min(index, slides.length - 1));
    slides.forEach((slide, slideIndex) => {
      slide.hidden = slideIndex !== activeSlide;
    });
    const heading = slides[activeSlide].querySelector('h2');
    overlay.setAttribute('aria-labelledby', heading.id);
    if (moveFocus) {
      dialog.scrollTop = 0;
      heading.focus({ preventScroll: true });
    }
  }

  function markIntroductionSeen() {
    try {
      localStorage.setItem(INTRO_SEEN_KEY, 'true');
    } catch (error) {
      console.warn('Could not save the introduction preference:', error);
    }
  }

  function closeIntroduction() {
    overlay.hidden = true;
    pageContent.forEach((element) => { element.inert = false; });
    document.body.classList.remove('intro-open');
    markIntroductionSeen();
    const target =
      previousFocus && previousFocus !== document.body
        ? previousFocus
        : openButton;
    if (target) target.focus();
  }

  function openIntroduction() {
    previousFocus = document.activeElement;
    overlay.hidden = false;
    pageContent.forEach((element) => { element.inert = true; });
    document.body.classList.add('intro-open');
    showSlide(0, true);
  }

  closeButton.addEventListener('click', closeIntroduction);
  overlay.querySelectorAll('[data-intro-next]').forEach((button) => {
    button.addEventListener('click', () => showSlide(activeSlide + 1, true));
  });
  overlay.querySelectorAll('[data-intro-previous]').forEach((button) => {
    button.addEventListener('click', () => showSlide(activeSlide - 1, true));
  });
  finishButton.addEventListener('click', closeIntroduction);
  openButton.addEventListener('click', openIntroduction);

  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeIntroduction();
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = [...overlay.querySelectorAll(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
    )].filter((element) => !element.closest('[hidden]'));

    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  let alreadySeen = false;
  try {
    alreadySeen = localStorage.getItem(INTRO_SEEN_KEY) === 'true';
  } catch (error) {
    console.warn('Could not read the introduction preference:', error);
  }

  if (!alreadySeen) openIntroduction();
}

initializeIntroduction();

const map = L.map('map', { scrollWheelZoom: false }).setView(PHILADELPHIA_CENTER, 13);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

const ideasLayer = L.layerGroup().addTo(map);
let selectedMarker = null;
let selectedCoordinates = null;
let autoLocationName = '';
let unsubscribeIdeas = null;

const form = document.querySelector('#suggestion-form');
const submitButton = document.querySelector('#submit-suggestion');
const clearButton = document.querySelector('#clear-location');
const selectionStatus = document.querySelector('#selection-status');
const formStatus = document.querySelector('#form-status');
const ideasList = document.querySelector('#ideas-list');
const ideaCount = document.querySelector('#idea-count');
const suggestPanel = document.querySelector('#suggest-panel');
const ideasPanel = document.querySelector('#ideas-panel');
const showSuggest = document.querySelector('#show-suggest');
const showIdeas = document.querySelector('#show-ideas');
const formSelection = document.querySelector('#form-selection');
const formClear = document.querySelector('#clear-form-location');
const voteStatus = document.querySelector('#vote-status');
const searchForm = document.querySelector('#intersection-search');
const searchInput = document.querySelector('#intersection-query');
const searchButton = document.querySelector('#search-intersection');
const searchStatus = document.querySelector('#search-status');
const searchResults = document.querySelector('#search-results');
let sessionReady = false;
let submitting = false;
const votedIdeas = new Set();
const pendingVotes = new Set();
const interventionOptions = document.querySelector('#intervention-options');
const interventionInputs = [...interventionOptions.querySelectorAll('input[name="intervention"]')];
const interventionCount = document.querySelector('#intervention-count');
const interventionLabels = new Map(interventionInputs.map((input) => [
  input.value,
  input.closest('label').textContent.trim(),
]));
// Preserve the category wording of older submissions without changing stored data.
interventionLabels.set('Planters or green stormwater infrastructure', 'Planters / Green Stormwater Infrastructure');

function setFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.style.color = isError ? '#a12626' : '#285b38';
}

function switchPanel(panel) {
  const showingIdeas = panel === 'ideas';
  suggestPanel.hidden = showingIdeas;
  ideasPanel.hidden = !showingIdeas;
  showSuggest.setAttribute('aria-pressed', String(!showingIdeas));
  showIdeas.setAttribute('aria-pressed', String(showingIdeas));
}

showSuggest.addEventListener('click', () => switchPanel('suggest'));
showIdeas.addEventListener('click', () => switchPanel('ideas'));

function updateSubmitButton() {
  submitButton.disabled = !sessionReady || !selectedCoordinates || submitting;
}

function validCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= 39.6 && latitude <= 40.2 &&
    longitude >= -75.4 && longitude <= -74.9;
}

function selectLocation(latitude, longitude, name = '') {
  if (!validCoordinates(latitude, longitude)) {
    setFormStatus('Choose a location within the Philadelphia area.', true);
    return false;
  }
  selectedCoordinates = { lat: latitude, lng: longitude };

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
  }

  selectedMarker = L.marker([latitude, longitude], {
    icon: L.divIcon({ className: 'selected-map-marker', iconSize: [20, 20] }),
    interactive: false,
    keyboard: false,
  }).addTo(map);

  const locationText = name || latitude.toFixed(5) + ', ' + longitude.toFixed(5);
  selectionStatus.textContent = 'Selected location: ' + locationText + '.';
  formSelection.textContent = selectionStatus.textContent;
  if (name) {
    autoLocationName = name.slice(0, 120);
    form.elements.title.value = autoLocationName;
  } else if (autoLocationName && form.elements.title.value === autoLocationName) {
    form.elements.title.value = '';
    autoLocationName = '';
  }
  updateSubmitButton();
  return true;
}

function clearSelectedLocation() {
  selectedCoordinates = null;
  if (autoLocationName && form.elements.title.value === autoLocationName) form.elements.title.value = '';
  autoLocationName = '';

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
    selectedMarker = null;
  }

  selectionStatus.textContent = 'No location selected yet.';
  formSelection.textContent = selectionStatus.textContent;
  updateSubmitButton();
}

map.on('click', (event) => {
  switchPanel('suggest');
  selectLocation(event.latlng.lat, event.latlng.lng);
});

clearButton.addEventListener('click', clearSelectedLocation);
formClear.addEventListener('click', clearSelectedLocation);

function selectFoundLocation(latitude, longitude, name = '') {
  if (selectLocation(latitude, longitude, name)) {
    map.setView([latitude, longitude], Math.max(map.getZoom(), 16), { animate: false });
    setFormStatus('');
    return true;
  }
  return false;
}

// Normalize familiar street-name abbreviations to match the City's Street Nodes data.
function normalizeStreet(value) {
  return value.toUpperCase().replace(/[.'’]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^NORTH /, 'N ').replace(/^SOUTH /, 'S ')
    .replace(/^EAST /, 'E ').replace(/^WEST /, 'W ')
    .replace(/ STREET$/, ' ST').replace(/ AVENUE$/, ' AVE')
    .replace(/ BOULEVARD$/, ' BLVD').replace(/ ROAD$/, ' RD')
    .replace(/ DRIVE$/, ' DR').replace(/ PLACE$/, ' PL')
    .replace(/ LANE$/, ' LN').replace(/ COURT$/, ' CT')
    .replace(/ TERRACE$/, ' TER').replace(/ PARKWAY$/, ' PKWY');
}

function streetMatches(street, requested) {
  const actual = normalizeStreet(street);
  if (actual === requested) return true;
  const withoutDirection = actual.replace(/^[NSEW] /, '');
  if (withoutDirection === requested) return true;
  const withoutSuffix = withoutDirection.replace(/ (ST|AVE|BLVD|RD|DR|PL|LN|CT|TER|PKWY|WAY)$/, '');
  return withoutSuffix === requested || actual.replace(/ (ST|AVE|BLVD|RD|DR|PL|LN|CT|TER|PKWY|WAY)$/, '') === requested;
}

searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = searchInput.value.trim();
  if (!query || searchButton.disabled) return;
  searchResults.replaceChildren();
  searchResults.hidden = true;

  const streets = query.split(/\s*(?:&|@)\s*|\s+and\s+/i).map(normalizeStreet);
  if (streets.length !== 2 || streets.some((street) => !/^[A-Z0-9 -]+$/.test(street))) {
    searchStatus.textContent = 'Enter two street names separated by & or and.';
    return;
  }

  searchButton.disabled = true;
  searchStatus.textContent = 'Searching for intersections…';
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  try {
    // Input is limited to letters, numbers, spaces and hyphens above.
    const where = streets.map((street) => "intersecti LIKE '%" + street + "%'").join(' AND ');
    const params = new URLSearchParams({
      where,
      outFields: 'intersecti',
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '100',
      f: 'json',
    });
    const response = await fetch(STREET_NODES + '?' + params, { signal: controller.signal });
    if (!response.ok) throw new Error('Street Nodes request failed.');
    const data = await response.json();
    if (data.error || !Array.isArray(data.features)) throw new Error('Street Nodes returned an error.');
    const candidates = data.features.filter((feature) => {
      if (!validCoordinates(feature.geometry?.y, feature.geometry?.x)) return false;
      const names = String(feature.attributes?.intersecti || '').split(/\s*&\s*/);
      return names.length === 2 && (
        (streetMatches(names[0], streets[0]) && streetMatches(names[1], streets[1])) ||
        (streetMatches(names[1], streets[0]) && streetMatches(names[0], streets[1]))
      );
    }).slice(0, 10);
    if (candidates.length === 0) {
      searchStatus.textContent = 'No matching intersections found. Try different street names or select a location on the map.';
      return;
    }

    candidates.forEach((candidate) => {
      const name = candidate.attributes.intersecti.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'button button-secondary';
      button.type = 'button';
      button.textContent = name;
      button.addEventListener('click', () => {
        if (selectFoundLocation(candidate.geometry.y, candidate.geometry.x, name)) {
          searchStatus.textContent = 'Selected ' + name + '.';
          form.elements.title.focus();
        }
      });
      item.append(button);
      searchResults.append(item);
    });
    searchResults.hidden = false;
    searchStatus.textContent = candidates.length + ' matching location(s). Choose a result to select it.';
  } catch (error) {
    console.warn('Intersection search failed:', error);
    searchStatus.textContent = 'Intersection search is unavailable. Please try again or select a location on the map.';
  } finally {
    window.clearTimeout(timeout);
    searchButton.disabled = false;
  }
});

function getLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return 0;

  const key = 'daylighting-submission-count-' + uid;
  return Number.parseInt(localStorage.getItem(key) || '0', 10);
}

function incrementLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return;

  const key = 'daylighting-submission-count-' + uid;
  localStorage.setItem(key, String(getLocalSubmissionCount() + 1));
}

function selectedInterventionTypes() {
  return interventionInputs.filter((input) => input.checked)
    .map((input) => input.value);
}

function updateInterventionLimit() {
  const count = selectedInterventionTypes().length;
  const limitReached = count >= MAX_INTERVENTION_TYPES;

  interventionInputs.forEach((input) => {
    input.disabled = limitReached && !input.checked;
  });

  const message = `${count} of ${MAX_INTERVENTION_TYPES} selected.` +
    (limitReached ? ' Deselect an option to choose another.' : '');
  if (interventionCount.textContent !== message) {
    interventionCount.textContent = message;
  }
}

interventionOptions.addEventListener('change', updateInterventionLimit);
window.addEventListener('pageshow', updateInterventionLimit);
updateInterventionLimit();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  setFormStatus('');

  if (!selectedCoordinates) {
    setFormStatus('Please select an intersection using the map or street search first.', true);
    return;
  }

  if (getLocalSubmissionCount() >= MAX_IDEAS_PER_BROWSER) {
    setFormStatus('This browser has reached the five-suggestion limit.', true);
    return;
  }

  const title = form.elements.title.value.trim();
  const description = form.elements.description.value.trim();
  const interventionTypes = selectedInterventionTypes();
  const homeAddress = form.elements.homeAddress.value.trim();
  const addressConsent = form.elements.addressConsent.checked;

  if (interventionTypes.length === 0) {
    setFormStatus('Please select at least one intervention type.', true);
    return;
  }

  if (interventionTypes.length > MAX_INTERVENTION_TYPES) {
    setFormStatus('Please select no more than six intervention types.', true);
    return;
  }

  if (homeAddress && !addressConsent) {
    setFormStatus(
      'Please check the address-sharing consent box, or remove the home address.',
      true,
    );
    return;
  }

  if (!homeAddress && addressConsent) {
    setFormStatus(
      'Please enter a home address or uncheck the address-sharing consent box.',
      true,
    );
    return;
  }

  if (submitting || !sessionReady) return;
  submitting = true;
  updateSubmitButton();
  submitButton.textContent = 'Submitting…';

  try {
    const privateResidencyDetails = homeAddress
      ? { homeAddress, addressConsent }
      : null;

    // The public suggestion and any private resident details are written in
    // one Firestore batch, so a failed private write cannot leave a partial
    // public submission behind.
    await createIntersectionIdea(
      {
        lat: selectedCoordinates.lat,
        lng: selectedCoordinates.lng,
        title,
        description,
        interventionTypes,
      },
      privateResidencyDetails,
    );

    incrementLocalSubmissionCount();
    form.reset();
    searchForm.reset();
    searchResults.replaceChildren();
    searchResults.hidden = true;
    searchStatus.textContent = '';
    updateInterventionLimit();
    clearSelectedLocation();
    setFormStatus('Thank you. Your suggestion has been added to the map.');
  } catch (error) {
    console.error('Could not complete suggestion submission:', error);
    setFormStatus(
      'We could not complete every part of your submission. Check your connection and Firebase rules. If this happened after saving the public suggestion, check the database before submitting again.',
      true,
    );
  } finally {
    submitButton.textContent = 'Submit Suggestion';
    submitting = false;
    updateSubmitButton();
  }
});

function makeIdeaCard(idea) {
  const card = document.createElement('article');
  card.className = 'idea-card';
  card.tabIndex = -1;
  card.dataset.ideaId = idea.id;

  const title = document.createElement('h3');
  title.textContent = idea.title || 'Unnamed Intersection';
  card.append(title);

  const types = document.createElement('p');
  types.textContent = Array.isArray(idea.interventionTypes)
    ? idea.interventionTypes.map((type) => interventionLabels.get(type) ?? type).join(', ')
    : 'Intervention Not Specified';
  card.append(types);

  if (idea.description) {
    const description = document.createElement('p');
    description.textContent = idea.description;
    card.append(description);
  }

  const coordinates = document.createElement('p');
  coordinates.className = 'idea-meta';
  coordinates.textContent =
    Number(idea.lat).toFixed(4) + ', ' + Number(idea.lng).toFixed(4);
  card.append(coordinates);

  const actions = document.createElement('div');
  actions.className = 'idea-actions';

  const count = document.createElement('span');
  count.className = 'idea-meta';
  count.textContent = (Number(idea.upvotes) || 0) + ' upvotes';
  actions.append(count);

  if (validCoordinates(idea.lat, idea.lng)) {
    const viewButton = document.createElement('button');
    viewButton.className = 'vote-button';
    viewButton.type = 'button';
    viewButton.dataset.action = 'view';
    viewButton.textContent = 'View on Map';
    viewButton.setAttribute('aria-label', 'View on Map: ' + title.textContent);
    viewButton.addEventListener('click', () => {
      map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16), { animate: false });
      voteStatus.textContent = 'Map centered on ' + title.textContent + '.';
      document.querySelector('#map').scrollIntoView({ block: 'nearest' });
      document.querySelector('#map').focus({ preventScroll: true });
    });
    actions.append(viewButton);
  }

  const voteButton = document.createElement('button');
  voteButton.className = 'vote-button';
  voteButton.type = 'button';
  voteButton.dataset.action = 'vote';
  voteButton.disabled = votedIdeas.has(idea.id) || pendingVotes.has(idea.id);
  voteButton.textContent = votedIdeas.has(idea.id) ? 'Supported' : pendingVotes.has(idea.id) ? 'Saving…' : 'Support this Idea';
  voteButton.setAttribute('aria-label', voteButton.textContent + ': ' + title.textContent);
  voteButton.addEventListener('click', async () => {
    if (pendingVotes.has(idea.id) || votedIdeas.has(idea.id)) return;
    pendingVotes.add(idea.id);
    voteButton.disabled = true;
    voteButton.textContent = 'Saving…';

    try {
      await upvoteIntersection(idea.id);
      votedIdeas.add(idea.id);
      voteStatus.textContent = 'Thank you for supporting ' + title.textContent + '.';
    } catch (error) {
      console.error('Could not record vote:', error);
      voteButton.disabled = false;
      voteButton.textContent = 'Try Again';
      voteStatus.textContent = error.code === 'permission-denied'
        ? 'You may already have supported this idea.'
        : 'Could not record your support. Please try again.';
    } finally {
      pendingVotes.delete(idea.id);
      const currentCard = [...ideasList.children].find((element) => element.dataset.ideaId === idea.id);
      const currentButton = currentCard?.querySelector('[data-action="vote"]');
      if (currentButton) {
        currentButton.disabled = votedIdeas.has(idea.id);
        currentButton.textContent = votedIdeas.has(idea.id) ? 'Supported' : 'Try Again';
        currentButton.setAttribute('aria-label', currentButton.textContent + ': ' + title.textContent);
      }
    }
  });
  actions.append(voteButton);
  card.append(actions);

  return card;
}

function renderIdeas(ideas) {
  const focused = document.activeElement;
  const focusedId = focused?.closest('.idea-card')?.dataset.ideaId;
  const focusedAction = focused?.dataset.action;
  ideasLayer.clearLayers();
  ideasList.replaceChildren();
  ideaCount.textContent = String(ideas.length);

  if (ideas.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'muted';
    emptyMessage.textContent = 'No suggestions yet. Be the first to add one!';
    ideasList.append(emptyMessage);
    return;
  }

  ideas.forEach((idea) => {
    if (typeof idea.lat === 'number' && typeof idea.lng === 'number') {
      const marker = L.circleMarker([idea.lat, idea.lng], {
        radius: Math.min(8 + Math.sqrt(idea.upvotes || 0), 16),
        bubblingMouseEvents: false,
        color: '#14566a',
        weight: 2,
        fillColor: '#56a7b7',
        fillOpacity: 0.75,
      }).addTo(ideasLayer);

      const tooltip = document.createElement('span');
      tooltip.textContent = idea.title || 'Community Suggestion';
      marker.bindTooltip(tooltip);
      marker.on('click', () => {
        switchPanel('ideas');
        map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16), { animate: false });
        const card = [...ideasList.children].find((element) => element.dataset.ideaId === idea.id);
        card?.focus();
      });
    }

    ideasList.append(makeIdeaCard(idea));
  });
  if (focusedId && !ideasPanel.hidden) {
    const card = [...ideasList.children].find((element) => element.dataset.ideaId === focusedId);
    const button = focusedAction && card?.querySelector('[data-action="' + focusedAction + '"]');
    if (button && !button.disabled) button.focus({ preventScroll: true });
    else card?.focus({ preventScroll: true });
  }
}

async function initializeApp() {
  try {
    await startAnonymousSession();
    sessionReady = true;
    updateSubmitButton();

    unsubscribeIdeas = subscribeToIntersections(
      renderIdeas,
      (error) => {
        console.error('Firestore subscription failed:', error);
        ideasList.textContent =
          'Could not load suggestions. Check the Firebase configuration and Firestore rules.';
      },
    );
  } catch (error) {
    console.error('Firebase initialization failed:', error);
    ideasList.textContent =
      'The app could not connect to Firebase. Follow the setup instructions in README-SETUP.md.';
    setFormStatus('Firebase is not configured yet.', true);
  }
}

window.addEventListener('beforeunload', () => {
  if (typeof unsubscribeIdeas === 'function') {
    unsubscribeIdeas();
  }
});

initializeApp();
