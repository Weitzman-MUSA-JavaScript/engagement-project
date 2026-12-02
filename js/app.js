import {
  startAnonymousSession,
  subscribeToIntersections,
  createIntersectionIdea,
  upvoteIntersection,
  getCurrentUserId,
} from './firebase.js';

const PHILADELPHIA_CENTER = [39.9526, -75.1636];
const MAX_IDEAS_PER_BROWSER = 5;
const MAX_INTERVENTION_TYPES = 6;
const INTRO_SEEN_KEY = 'daylighting-intro-seen-v2';

function initializeIntroduction() {
  const overlay = document.querySelector('#intro-overlay');
  const slides = [...document.querySelectorAll('[data-intro-slide]')];
  const openButton = document.querySelector('#open-intro');
  const closeButton = document.querySelector('#intro-close');
  const dialog = overlay.querySelector('.intro-dialog');
  const pageContent = [...document.querySelectorAll('.site-header, main, .site-footer')];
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

  // Add a photo by setting data-image-src in index.html to a file under images/intro/.
  document.querySelectorAll('[data-image-src]').forEach((image) => {
    const imagePath = image.dataset.imageSrc.trim();
    if (!imagePath) return;

    image.addEventListener('load', () => {
      image.hidden = false;
      image.closest('.intro-photo').querySelector('[data-photo-placeholder]').hidden = true;
    });
    image.addEventListener('error', () => {
      image.hidden = true;
      image.closest('.intro-photo').querySelector('[data-photo-placeholder]').hidden = false;
    });
    image.src = imagePath;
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

const map = L.map('map').setView(PHILADELPHIA_CENTER, 13);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

const ideasLayer = L.layerGroup().addTo(map);
let selectedMarker = null;
let selectedCoordinates = null;
let unsubscribeIdeas = null;

const form = document.querySelector('#suggestion-form');
const submitButton = document.querySelector('#submit-suggestion');
const clearButton = document.querySelector('#clear-location');
const selectionStatus = document.querySelector('#selection-status');
const formStatus = document.querySelector('#form-status');
const ideasList = document.querySelector('#ideas-list');
const ideaCount = document.querySelector('#idea-count');
const interventionOptions = document.querySelector('#intervention-options');
const interventionInputs = [...interventionOptions.querySelectorAll('input[name="intervention"]')];
const interventionCount = document.querySelector('#intervention-count');

function setFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.style.color = isError ? '#a12626' : '#285b38';
}

function selectLocation(latitude, longitude) {
  selectedCoordinates = { lat: latitude, lng: longitude };

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
  }

  selectedMarker = L.circleMarker([latitude, longitude], {
    radius: 10,
    color: '#a33b20',
    weight: 3,
    fillColor: '#f2a27d',
    fillOpacity: 0.7,
  }).addTo(map);

  selectionStatus.textContent =
    'Selected location: ' + latitude.toFixed(5) + ', ' + longitude.toFixed(5) + '.';
  submitButton.disabled = false;
}

function clearSelectedLocation() {
  selectedCoordinates = null;

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
    selectedMarker = null;
  }

  selectionStatus.textContent = 'No location selected yet.';
  submitButton.disabled = true;
}

map.on('click', (event) => {
  selectLocation(event.latlng.lat, event.latlng.lng);
});

clearButton.addEventListener('click', clearSelectedLocation);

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
    setFormStatus('Please click the map to select an intersection first.', true);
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

  submitButton.disabled = true;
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
    submitButton.textContent = 'Submit suggestion';
    submitButton.disabled = !selectedCoordinates;
  }
});

function makeIdeaCard(idea) {
  const card = document.createElement('article');
  card.className = 'idea-card';

  const title = document.createElement('h3');
  title.textContent = idea.title || 'Unnamed intersection';
  card.append(title);

  const types = document.createElement('p');
  types.textContent = Array.isArray(idea.interventionTypes)
    ? idea.interventionTypes.join(', ')
    : 'Intervention not specified';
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

  const voteButton = document.createElement('button');
  voteButton.className = 'vote-button';
  voteButton.type = 'button';
  voteButton.textContent = 'Support this idea';
  voteButton.addEventListener('click', async () => {
    voteButton.disabled = true;
    voteButton.textContent = 'Saving…';

    try {
      await upvoteIntersection(idea.id);
      voteButton.textContent = 'Supported';
    } catch (error) {
      console.error('Could not record vote:', error);
      voteButton.disabled = false;
      voteButton.textContent = 'Try again';
      if (error.code === 'permission-denied') {
        setFormStatus('You may already have supported this idea.', true);
      }
    }
  });
  actions.append(voteButton);
  card.append(actions);

  return card;
}

function renderIdeas(ideas) {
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
        color: '#14566a',
        weight: 2,
        fillColor: '#56a7b7',
        fillOpacity: 0.75,
      }).addTo(ideasLayer);

      marker.bindTooltip(idea.title || 'Community suggestion');
      marker.on('click', () => {
        map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16));
      });
    }

    ideasList.append(makeIdeaCard(idea));
  });
}

async function initializeApp() {
  try {
    await startAnonymousSession();
    submitButton.disabled = !selectedCoordinates;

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
