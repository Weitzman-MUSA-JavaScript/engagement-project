import { formatSessionDate } from './session-date.js';
import { GroupReview } from './group-review.js';
import { containTabFocus, createConfirmationDialog } from './dialogs.js';
import { createDraftStore } from './draft-store.js';
import { KINDS, TOPICS, SESSIONS, responseQuestion, contributionPrompt, escapeText as esc } from './domain.js';
import { GeographicMap } from './map.js';
import { LatestRequest } from './requests.js';
import { filterContributions, describeContributionView, summarizeContributionView, initContributionFilters } from './contribution-view.js';
import { createAppDataService } from './app-data-service.js';
import { initPlaceSearch } from './place-search.js';
import { COORDINATE_CRS, PHILADELPHIA_BOUNDS, isPhiladelphiaPoint } from './geography.js';

const $ = (selector) => document.querySelector(selector);
const panel = $('#task-panel');
const usageGuide = $('#usage-guide');
const confirmAction = createConfirmationDialog($('#confirm-dialog'));
const pageTitle = document.title;
const loadedSessionDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date());
$('#join-session option[value="practice-current"]').textContent = `${SESSIONS[0].title} - ${loadedSessionDate}`;
$('#session-picker').hidden = $('#join-session').options.length < 2;
let token = '';
let activeSession = 'practice-current';
let state = { phase: 'contribute', contributions: [] };
let mode = 'list';
let draft = null;
let detail = null;
let busy = false;
let placeSearch = null;
let filter = {};
let listLayout = 'list';
let sideView = 'places';
const setExportAvailability = (disabled) => document.querySelectorAll('[data-export]').forEach((button) => { button.disabled = disabled; });
let activeMap = 'saved';
let savedMapSelection = null;
let draftMapId = null;
const responseDrafts = new Map();
const draftStore = createDraftStore(() => sessionStorage, () => draftStorageStatus(false));
const detailLoadingMessage = 'Loading this place. Your unsaved writing is kept.';
const detailReads = new LatestRequest((pending) => {
  if (pending) { panel.setAttribute('aria-busy', 'true'); $('#status').textContent = detailLoadingMessage; } else if (!busy) panel.removeAttribute('aria-busy');
  if (!pending && $('#status').textContent === detailLoadingMessage) $('#status').textContent = '';
});
const stateReads = new LatestRequest();
const sessionName = (id) => SESSIONS.find((s) => s.id === id)?.title || id;
const dateLabel = (value) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const options = (values, current, first) => `<option value="">${first}</option>${Object.entries(values).map(([key, label]) => `<option value="${key}" ${current === key ? 'selected' : ''}>${esc(label)}</option>`).join('')}`;
const visiblePins = () => filterContributions(state.contributions, filter);
let announceTimer;
const announce = (text) => {
  $('#status').textContent = text;
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { if ($('#status').textContent === text) $('#status').textContent = ''; }, 7000);
};
const focusPanel = () => $('#task-heading')?.focus();
const errorSlot = (id) => `<span id="${id}-error" class="field-error"></span>`;

const api = createAppDataService(() => ({ origin: location.origin, token, activeSession }));
function draftStorageStatus(available) {
  const message = available
    ? 'Unsaved writing is kept in this browser tab if you refresh. Choose Finish to clear it before sharing the device.'
    : 'This browser can’t keep a backup of unsaved writing. Keep this page open until you save.';
  if ($('#draft-storage-status').textContent !== message) $('#draft-storage-status').textContent = message;
}
function remember() {
  const saved = draftStore.save({ token, activeSession, draft, responseDrafts: [...responseDrafts], mode, detailId: detail?.contribution.id });
  draftStorageStatus(saved);
  return saved;
}
function keepDraft() { draft.dirty = true; remember(); }
function showError(error, fallbackField) {
  document.title = `Error: ${pageTitle}`;
  const target = $('#form-errors');
  if (!target) { $('#entry-error').textContent = `Error: ${error.message}`; return; }
  const errors = error.errors || { [fallbackField || 'task-heading']: error.message || 'Couldn’t connect. Your writing is kept. Please try again.' };
  target.innerHTML = `<div class="error-summary" tabindex="-1" role="group" aria-labelledby="error-heading"><h3 id="error-heading">Please check</h3><ul>${Object.entries(errors).map(([key, value]) => `<li><a href="#${esc(key)}" data-error-target="${esc(key)}">${esc(value)}</a></li>`).join('')}</ul></div>`;
  for (const [key, value] of Object.entries(errors)) {
    const input = document.getElementById(key);
    const output = document.getElementById(`${key}-error`);
    if (output) { output.textContent = `Error: ${value}`; const descriptions = new Set((input?.getAttribute('aria-describedby') || '').split(' ').filter(Boolean)); descriptions.add(`${key}-error`); input?.setAttribute('aria-describedby', [...descriptions].join(' ')); }
    input?.setAttribute('aria-invalid', 'true');
  }
  target.querySelector('.error-summary').focus();
  if ((error.status === 409 || error.status === 404) && draft?.expectedVersion && mode === 'form') {
    const recover = document.createElement('button'); recover.type = 'button'; recover.textContent = 'Compare with the latest saved version';
    recover.addEventListener('click', () => recoverEdit(recover)); target.append(recover);
  } else if (error.status === 409 && detail && mode === 'detail') {
    const reload = document.createElement('button'); reload.type = 'button'; reload.textContent = 'Show the latest version';
    reload.addEventListener('click', () => openDetail(detail.contribution.id)); target.append(reload);
  }
}
function clearErrors() {
  document.title = pageTitle;
  $('#entry-error').textContent = '';
  if ($('#form-errors')) $('#form-errors').innerHTML = '';
  panel.querySelectorAll('.field-error').forEach((e) => { e.textContent = ''; });
  panel.querySelectorAll('[aria-invalid]').forEach((e) => {
    e.removeAttribute('aria-invalid');
    const remaining = (e.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && !id.endsWith('-error'));
    if (remaining.length) e.setAttribute('aria-describedby', remaining.join(' ')); else e.removeAttribute('aria-describedby');
  });
}
async function perform(button, action, onError = showError) {
  if (busy) return;
  clearErrors();
  detailReads.cancel();
  stateReads.cancel();
  placeSearch?.cancel();
  busy = true;
  const text = button?.textContent;
  // Lock the complete task snapshot, including filters, Discard, and map controls.
  const controls = [...document.querySelectorAll(':is(#session-bar, #main, #entry, footer) :is(button, input, select, textarea)')]
    .map((element) => [element, element.disabled]);
  for (const [element] of controls) element.disabled = true;
  panel.setAttribute('aria-busy', 'true');
  if (button) button.textContent = 'Please wait…';
  try { await action(); } catch (error) { onError(error); } finally {
    busy = false;
    panel.removeAttribute('aria-busy');
    for (const [element, disabled] of controls) if (element.isConnected) element.disabled = disabled;
    // Context may have changed while rendering the successful result.
    setExportAvailability(!token || state.phase !== 'review');
    if (button?.isConnected) button.textContent = text;
    // Disabling a focused button can send keyboard focus to the page body.
    // Keep any deliberate result/error focus; otherwise return to the action.
    if (document.activeElement === document.body && button?.isConnected && !button.disabled && button.getClientRects().length) button.focus();
    if (token && !$('#main').hidden) remember();
  }
}

const savedMap = new GeographicMap($('#saved-map-container'), async (id) => {
  if (busy) return;
  if (mode !== 'form') { await openDetail(id); return; }
  savedMapSelection = id;
  drawMap();
  $('#saved-map-preview h3')?.focus();
  announce('Showing a place already shared. Your draft is unchanged.');
}, () => {}, { label: 'Map of shared places', flexible: true });
const draftMap = new GeographicMap($('#draft-map-container'), () => {}, (coordinates) => {
  if (mode !== 'form' || busy) return;
  if (!isPhiladelphiaPoint(coordinates)) { showError(new Error('That spot is outside Philadelphia. Drop the pin inside the city line, or describe the place without a pin.'), 'location'); return; }
  const firstPoint = !draft.geometry;
  captureDraft(); draft.geometry = { type: 'Point', coordinates }; draft.locationSource = 'map'; draft.precision = 'point'; keepDraft();
  $('#approximate').checked = false;
  updateLocation(); focusDraftPoint({ neighborhood: firstPoint }); if (firstPoint) $('#placeLabel').focus({ preventScroll: matchMedia('(width <= 58rem)').matches }); announce(firstPoint ? 'Pin dropped. Now name or describe the place.' : 'Pin moved.');
}, { label: 'Map for placing your pin', pointControls: true, flexible: true });
void savedMap.init();
void draftMap.init();
function drawMap() {
  const pins = visiblePins(), editing = mode === 'form';
  if (!editing) activeMap = 'saved';
  $('#map-view-switch').hidden = !editing;
  $('#saved-map-view').hidden = activeMap !== 'saved';
  $('#draft-map-view').hidden = activeMap !== 'draft';
  document.querySelectorAll('[data-map-view-choice]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mapViewChoice === activeMap)));
  $('#map-heading').textContent = activeMap === 'saved' ? (state.phase === 'review' ? 'Places people shared' : 'Your places') : draft?.geometry ? 'Your pin' : 'Drop your pin';
  $('#saved-map-help').textContent = state.phase === 'review' ? 'Select a marker or a place in the list to read it.' : 'Only your own places show for now. Choose See what others shared when you’re ready.';
  $('#draft-map-help').textContent = draft?.geometry ? 'Check that your pin is in the right spot. Tap somewhere else to move it.' : 'Zoom in and tap the spot you have in mind. A pin helps others find the place, but describing it in words works too.';
  $('#return-draft-point').hidden = !editing || !draft?.geometry;
  savedMapSelection = editing && pins.some((p) => p.id === savedMapSelection) ? savedMapSelection : null;
  savedMap.set({ pins, draft: null, selected: editing ? savedMapSelection : detail?.contribution.id || null, placing: false });
  draftMap.set({ pins: [], draft: editing ? draft?.geometry : null, selected: null, placing: editing });
  const preview = $('#saved-map-preview'), selected = pins.find((p) => p.id === savedMapSelection);
  preview.hidden = !editing || !selected;
  preview.innerHTML = editing && selected ? `<h3 tabindex="-1">${esc(selected.placeLabel)}</h3><p>${esc(KINDS[selected.kind])} - ${esc(TOPICS[selected.topic])}</p><p>${esc(selected.description)}</p>${selected.context ? `<p class="note">When: ${esc(selected.context)}</p>` : ''}` : '';
  $('#filters').hidden = editing;
  $('#view-summary').hidden = editing;
  $('#view-summary').textContent = describeContributionView(pins, state.contributions.length);
  const overview = $('#session-overview'), reviewing = !editing && state.phase === 'review';
  $('#side-view-switch').hidden = !reviewing;
  for (const button of document.querySelectorAll('[data-side-view]')) button.setAttribute('aria-pressed', String(button.dataset.sideView === sideView));
  panel.hidden = reviewing && sideView === 'results';
  overview.hidden = !reviewing || sideView !== 'results';
  if (overview.hidden) {
    $('#overview-content').replaceChildren();
  } else renderOverview(pins);
}
function showSideView(next) {
  if (sideView === next) return;
  sideView = next;
  for (const button of document.querySelectorAll('[data-side-view]')) button.setAttribute('aria-pressed', String(button.dataset.sideView === sideView));
  if (state.phase === 'review') { $('#side-view-switch').hidden = false; panel.hidden = sideView === 'results'; $('#session-overview').hidden = sideView !== 'results'; if (sideView === 'results') renderOverview(visiblePins()); }
}
$('#side-view-switch').addEventListener('click', (event) => {
  const button = event.target.closest('[data-side-view]');
  if (button && !busy) showSideView(button.dataset.sideView);
});
function renderOverview(pins) {
  const summary = summarizeContributionView(pins);
  const bars = (values, labels, kinds) => {
    const max = Math.max(1, ...Object.values(values));
    return Object.entries(values).map(([key, count]) => `<div class="summary-row"><dt>${esc(labels[key])}</dt><dd><span class="result-bar${kinds ? ` kind-${key}` : ''}" style="--share:${(count / max).toFixed(3)}" aria-hidden="true"></span><span class="result-count">${count}</span></dd></div>`).join('');
  };
  $('#overview-content').innerHTML = `
    <h2>Results so far</h2>
    <p><strong>${summary.total}</strong> ${summary.total === 1 ? 'place matches' : 'places match'} the current filters. ${summary.mapped} have a pin and ${summary.described} are described in words.</p>
    <h3>By type</h3><dl class="result-bars">${bars(summary.kinds, KINDS, true)}</dl>
    <h3>By topic</h3><dl class="result-bars">${bars(summary.topics, TOPICS, false)}</dl>
    <p class="note">These count places people chose to share, not people, safety ratings or neighborhood-wide agreement. ${summary.withContext} of ${summary.total} include a note on when it matters.</p>`;
}
function focusDraftPoint({ neighborhood = true } = {}) {
  activeMap = 'draft';
  drawMap();
  if (draft?.geometry) draftMap.focusPoint(draft.geometry.coordinates, { neighborhood });
}
$('#map-view-switch').addEventListener('click', (event) => {
  const button = event.target.closest('[data-map-view-choice]');
  if (button && !busy && mode === 'form') { activeMap = button.dataset.mapViewChoice; drawMap(); }
});
$('#return-draft-point').addEventListener('click', () => { if (!busy && draft?.geometry) focusDraftPoint(); });

async function loadState() {
  return stateReads.run((signal) => api('state', { signal }), (next) => {
    state = next;
    $('#active-session').innerHTML = `${esc(sessionName(activeSession))} - <span class="session-date">${loadedSessionDate}</span>`;
    $('#phase-label').textContent = state.phase === 'review' ? 'Step 2 of 2: See and respond to what others shared' : 'Step 1 of 2: Add your places';
    $('#review-phase').hidden = state.phase === 'review';
    setExportAvailability(state.phase !== 'review');
    $('#return-code').textContent = token;
    drawMap();
  }, (error) => { throw error; });
}
async function enterSession({ fresh = false } = {}) {
  if (!await loadState()) return;
  const recovery = fresh ? null : draftStore.recover(token, activeSession);
  draft = recovery?.draft || null;
  responseDrafts.clear();
  for (const [key, value] of recovery?.responseDrafts || []) responseDrafts.set(key, value);
  $('#entry').hidden = true; $('#session-bar').hidden = false; $('#main').hidden = false; $('#entry-error').textContent = '';
  usageGuide.open = false;
  $('#session-help').prepend(usageGuide);
  if (fresh || draft) openForm(); else renderList();
  focusPanel();
  if (!draft && recovery?.mode === 'detail' && recovery.detailId && [...responseDrafts.keys()].some((key) => key.startsWith(`${recovery.detailId}:`))) await openDetail(recovery.detailId);
  remember();
  announce(draft?.dirty || responseDrafts.size ? 'Your unsaved writing was brought back. Check it before saving. Nothing was sent automatically.' : fresh ? 'You’re in. Add a place from your own experience.' : 'Welcome back. Your places are restored.');
  if (draft?.expectedVersion) {
    const current = state.contributions.find((pin) => pin.id === draft.id && pin.mine);
    if (!current || current.version !== draft.expectedVersion) {
      const error = new Error('This place was changed or removed since your draft. Your writing is kept. Compare with the latest version before saving.');
      error.status = 409; showError(error);
    }
  }
}
function renderList() {
  clearErrors();
  detailReads.cancel();
  placeSearch?.destroy(); placeSearch = null;
  mode = 'list'; detail = null;
  const pins = visiblePins();
  const review = state.phase === 'review';
  panel.innerHTML = `<div class="heading-row"><h2 id="task-heading" tabindex="-1">${review ? 'Shared places' : 'Your places'} (${pins.length})</h2><button id="add-place" type="button" class="primary">Add a place</button></div><div id="form-errors"></div>
    ${review ? '<p class="note">Open a place to read it and say whether your experience is similar or different. Every view is welcome.</p>' : '<p class="note">Add as many places as you like. You’ll see what others shared once you choose <strong>See what others shared</strong>.</p>'}
    ${review ? `<div class="list-toolbar"><label for="list-layout">Show as <select id="list-layout"><option value="list" ${listLayout === 'list' ? 'selected' : ''}>List</option><option value="table" ${listLayout === 'table' ? 'selected' : ''}>Table</option></select></label><button type="button" data-export="contributions">Download CSV</button></div>` : ''}
    ${draft?.dirty ? '<div class="notice"><p>You have an unsaved place in this tab.</p><button id="resume-draft" type="button">Continue writing</button></div>' : ''}
    ${renderResponseRecovery()}
    ${pins.length ? renderContributions(pins) : review ? '<p>No places match these filters. Try clearing them.</p>' : '<p class="empty-state">You haven’t added a place yet. Choose <strong>Add a place</strong> to start.</p>'}`;
  $('#list-layout')?.addEventListener('change', (event) => { listLayout = event.target.value; renderList(); $('#list-layout').focus(); });
  $('#add-place').addEventListener('click', () => { if (!busy) { openForm(); focusPanel(); } });
  $('#resume-draft')?.addEventListener('click', () => { if (!busy) { openForm(); focusPanel(); } });
  drawMap();
  remember();
}
function renderResponseRecovery() {
  if (!responseDrafts.size) return '';
  return `<details><summary>Unsaved response drafts (${responseDrafts.size})</summary>${[...responseDrafts].map(([key, value]) => {
    const id = key.slice(0, key.lastIndexOf(':'));
    const pin = state.contributions.find((p) => p.id === id);
    return `<article><h3>${esc(pin?.placeLabel || 'Unavailable place')}</h3>${unsavedAnswer(value)}${pin ? `<button type="button" data-open="${esc(id)}">Open this place</button>` : '<p class="note">This place was removed. You can copy your unsaved writing before discarding it.</p>'}<button type="button" data-discard-response="${esc(key)}">Discard this unsaved response</button></article>`;
  }).join('')}</details>`;
}
function renderContributions(pins) {
  const placeButton = (p) => `<button class="place-link" type="button" data-open="${esc(p.id)}">${esc(p.placeLabel)}</button>`;
  const source = (p) => `${dateLabel(p.createdAt)}${p.mine ? ' - Yours' : ''}${!p.geometry ? ' - No pin' : ''}`;
  const badge = (p) => `<span class="kind-badge kind-${esc(p.kind)}"><span class="legend-symbol kind-${esc(p.kind)}" aria-hidden="true"></span>${esc(KINDS[p.kind])}</span>`;
  if (listLayout === 'table' && state.phase === 'review') return `<div class="table-scroll" role="region" aria-label="Contribution table" tabindex="0"><table><caption>Places matching the current filters</caption><thead><tr><th scope="col">Place</th><th scope="col">Type / topic</th><th scope="col">Added</th></tr></thead><tbody>${pins.map((p) => `<tr data-pin="${esc(p.id)}"><th scope="row">${placeButton(p)}</th><td>${badge(p)}<br><span class="note">${esc(TOPICS[p.topic])}</span></td><td>${esc(source(p))}</td></tr>`).join('')}</tbody></table></div>`;
  return pins.map((p) => `<article class="contribution-card" data-pin="${esc(p.id)}"><h3>${placeButton(p)}</h3><p class="card-meta">${badge(p)}<span class="note">${esc(TOPICS[p.topic])} - ${esc(source(p))}</span></p><p class="compact-description">${esc(p.description.slice(0, 110))}${p.description.length > 110 ? '…' : ''}</p></article>`).join('');
}
function freshDraft() { return { id: crypto.randomUUID(), kind: '', topic: '', placeLabel: '', description: '', context: '', geometry: null, locationSource: 'description', precision: 'approximate', dirty: false }; }
function openForm(pin) {
  clearErrors();
  detailReads.cancel();
  placeSearch?.destroy(); placeSearch = null;
  mode = 'form'; detail = null;
  draft = pin ? { ...pin, expectedVersion: pin.version, dirty: false } : draft || freshDraft();
  activeMap = 'draft'; savedMapSelection = null;
  if (draftMapId !== draft.id) { draftMapId = draft.id; draftMap.move('city'); }
  panel.innerHTML = `<h2 id="task-heading" tabindex="-1">${draft.expectedVersion ? 'Edit your place' : 'Add a place'}</h2>${draft.expectedVersion ? '<p class="notice">Saving replaces your earlier wording. Answers to the old wording are set aside.</p>' : ''}<div id="form-errors"></div><div id="edit-recovery"></div>
    <div id="place-editor">
    <section class="form-step" aria-labelledby="step-where">
      <h3 id="step-where" class="step-title"><span class="step-number" aria-hidden="true">1</span>Where is it?</h3>
      <p class="note step-hint">Tap the map to drop a pin, or search for an address, intersection or landmark.</p>
      <form id="search-form" role="search" aria-label="Find a place"><label for="place-search">Search <span class="note">(optional)</span></label><div class="search-row"><input id="place-search" type="search" maxlength="160" autocomplete="off" placeholder="e.g. Clark Park" aria-describedby="search-help search-status"><button type="submit">Search</button><button type="button" id="clear-search">Clear</button></div><p id="search-help" class="visually-hidden">Philadelphia only. Only your search words are sent to the City’s address finder.</p><p id="search-status" role="status" aria-atomic="true"></p><ul id="search-results" class="search-results" aria-label="Matching places"></ul></form>
      <fieldset id="location" tabindex="-1" class="pin-state"><legend class="visually-hidden">Your pin</legend><div id="location-state" class="location-state"></div>${errorSlot('location')}
        <div class="pin-actions"><button type="button" id="choose-on-map">Show the map</button><button type="button" id="describe-location">Don’t use a pin</button></div>
        <details><summary>Enter coordinates instead</summary><label for="latitude">Latitude</label><input id="latitude" type="number" step="any" min="${PHILADELPHIA_BOUNDS[1]}" max="${PHILADELPHIA_BOUNDS[3]}"><label for="longitude">Longitude</label><input id="longitude" type="number" step="any" min="${PHILADELPHIA_BOUNDS[0]}" max="${PHILADELPHIA_BOUNDS[2]}"><button type="button" id="use-coordinates">Use these coordinates</button></details></fieldset>
      <label for="placeLabel">Name or describe the place (required)</label><input id="placeLabel" type="text" maxlength="140" required value="${esc(draft.placeLabel)}" aria-describedby="place-help"><p id="place-help" class="note">For example, “48th &amp; Spruce” or “the bus stop outside the rec center.”</p>${errorSlot('placeLabel')}
    </section>
    <form id="contribution-form" novalidate>
      <section class="form-step" aria-labelledby="step-what">
        <h3 id="step-what" class="step-title"><span class="step-number" aria-hidden="true">2</span>What do you want to share?</h3>
        <label for="kind">Type (required)</label><select id="kind" required>${options(KINDS, draft.kind, 'Choose one')}</select>${errorSlot('kind')}
        <label for="description" id="description-label">Describe one experience or idea (required)</label><p class="note" id="description-prompt"></p><textarea id="description" maxlength="800" required aria-describedby="description-prompt description-help description-count">${esc(draft.description)}</textarea><p class="note" id="description-help">Please leave out names, home addresses and other details that could identify someone. <span id="description-count"></span></p>${errorSlot('description')}
      </section>
      <section class="form-step optional" aria-labelledby="step-details">
        <h3 id="step-details" class="step-title"><span class="step-number" aria-hidden="true">3</span>A few details <span class="note">(optional)</span></h3>
        <label for="topic">Topic</label><select id="topic">${options(TOPICS, draft.topic, 'Choose one (optional)')}</select>${errorSlot('topic')}
        <label for="context">When does this matter?</label><input id="context" type="text" maxlength="120" value="${esc(draft.context)}" placeholder="e.g. after dark, on the way to school">${errorSlot('context')}
        <label class="choice" id="approximate-field"><input id="approximate" type="checkbox" ${draft.precision === 'approximate' ? 'checked' : ''}><span>My pin is approximate, not an exact spot</span></label>
      </section>
      <p class="note share-line">Others using this map will be able to read what you save.</p><div class="actions"><button type="submit" id="save-place" class="primary">${draft.expectedVersion ? 'Save changes' : 'Save this place'}</button><button type="button" id="cancel-draft">${draft.expectedVersion ? 'Cancel' : 'Discard'}</button></div>
    </form>
    </div>`;
  updateLocation(); updateFormFeedback(); drawMap();
  if (draft.geometry) focusDraftPoint();
  const fromEditor = (event) => !event.target.closest('#search-form');
  $('#place-editor').addEventListener('input', (event) => { if (fromEditor(event)) { captureDraft(); keepDraft(); updateFormFeedback(); } });
  $('#place-editor').addEventListener('change', (event) => { if (!fromEditor(event)) return; captureDraft(); keepDraft(); updateFormFeedback(); if (event.target.id === 'approximate') updateLocation(); });
  $('#choose-on-map').addEventListener('click', () => {
    activeMap = 'draft';
    drawMap();
    $('#draft-map-container .map-stage').focus();
  });
  $('#describe-location').addEventListener('click', () => { captureDraft(); draft.geometry = null; draft.locationSource = 'description'; keepDraft(); activeMap = 'draft'; updateLocation(); drawMap(); $('#placeLabel').focus(); announce('No pin. Your place will be saved with its description only.'); });
  $('#use-coordinates').addEventListener('click', () => {
    const lat = Number($('#latitude').value), lon = Number($('#longitude').value);
    if (!$('#latitude').value || !$('#longitude').value || !isPhiladelphiaPoint([lon, lat])) { showError(new Error('Those coordinates are outside Philadelphia. Your pin hasn’t moved.'), 'location'); return; }
    captureDraft(); draft.geometry = { type: 'Point', coordinates: [lon, lat] }; draft.locationSource = 'coordinates'; keepDraft(); updateLocation(); focusDraftPoint(); announce('Pin placed at those coordinates.');
  });
  $('#cancel-draft').addEventListener('click', async () => {
    if (busy) return;
    detailReads.cancel(); stateReads.cancel(); placeSearch?.cancel();
    const current = draft;
    if (draft.dirty && !await confirmAction({
      title: 'Discard what you’ve written?',
      description: 'Your unsaved changes will be lost. Anything you saved earlier stays as it is.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
    })) return;
    if (busy || draft !== current || mode !== 'form') return;
    draft = null; renderList(); focusPanel();
  });
  placeSearch = initPlaceSearch($('#search-form'), {
    lookup: (query, signal) => api('locations/search', { method: 'POST', body: { query }, signal, readOnly: true }),
    canSelect: () => !busy && mode === 'form',
    onSelect: (result) => {
      if (!isPhiladelphiaPoint(result.coordinates) || result.crs !== COORDINATE_CRS) { announce('That result isn’t inside Philadelphia. Your pin hasn’t moved.'); return; }
      captureDraft(); draft.geometry = { type: 'Point', coordinates: result.coordinates }; draft.placeLabel = result.label;
      draft.locationSource = result.locationSource; draft.precision = 'approximate'; keepDraft();
      $('#placeLabel').value = draft.placeLabel; $('#approximate').checked = true;
      updateLocation(); focusDraftPoint(); $('#placeLabel').focus();
      announce('Pin dropped at the search result. Check that it’s in the right spot.');
    },
  });
  $('#contribution-form').addEventListener('submit', (event) => {
    event.preventDefault(); captureDraft();
    const request = { ...draft };
    perform($('#save-place'), async () => {
      const pin = await api(request.expectedVersion ? `contributions/${request.id}` : 'contributions', { method: request.expectedVersion ? 'PATCH' : 'POST', body: request });
      // The write returns the validated, display-ready account. Do not make a
      // confirmed save depend on another network request that could fail.
      const exists = state.contributions.some((value) => value.id === pin.id);
      state.contributions = exists ? state.contributions.map((value) => value.id === pin.id ? pin : value) : [...state.contributions, pin];
      draft = null; resetFilters();
      selectDetail({ contribution: pin, response: null, question: responseQuestion(pin.kind), canRespond: false });
      showSaveReceipt(pin);
      announce('Saved. Your place is on the map.');
    });
  });
  remember();
}
function showSaveReceipt(pin) {
  const receipt = document.createElement('section');
  receipt.className = 'notice save-receipt';
  receipt.setAttribute('aria-labelledby', 'receipt-heading');
  receipt.innerHTML = `<h3 id="receipt-heading" tabindex="-1">Thanks, your place is saved</h3>
    <p>${pin.version > 1 ? 'Your changes are saved.' : 'Others using this map can now read it.'} To edit or remove it later from another device, copy <strong>Your return code</strong> above.</p>
    <div class="actions"><button id="receipt-add-place" type="button">Add another place</button>${state.phase !== 'review' ? '<button id="receipt-review" type="button" class="primary">See what others shared</button>' : ''}</div>`;
  panel.querySelector('.heading-row').after(receipt);
  $('#receipt-add-place').addEventListener('click', () => { if (!busy) { openForm(); focusPanel(); } });
  $('#receipt-review')?.addEventListener('click', () => { if (!busy) $('#review-phase').click(); });
  $('#receipt-heading').focus();
}
function captureDraft() {
  if (mode !== 'form' || !draft || !$('#contribution-form')) return;
  for (const id of ['kind', 'topic', 'placeLabel', 'description', 'context']) draft[id] = document.getElementById(id).value;
  draft.precision = $('#approximate').checked ? 'approximate' : 'point';
}
function updateFormFeedback() {
  const prompt = contributionPrompt(draft.kind);
  $('#description-label').textContent = prompt.label;
  $('#description-prompt').textContent = prompt.help;
  $('#description-count').textContent = `${draft.description.length} of 800 characters.`;
}
function updateLocation() {
  if (!$('#location-state')) return;
  $('#location-state').innerHTML = draft.geometry ? `<span class="pin-status placed"><span aria-hidden="true">●</span> Pin dropped${draft.precision === 'approximate' ? ' (approximate)' : ''}</span>` : draft.locationSource === 'description' && draft.dirty ? '<span class="pin-status">No pin. The place will be described in words.</span>' : '<span class="pin-status">No pin yet.</span>';
  $('#describe-location').hidden = !draft.geometry;
  $('#approximate-field').hidden = !draft.geometry;
  $('#describe-location').textContent = 'Remove pin';
}
function resetFilters() { filter = filterControls.reset(); }

function locationSummary(p) {
  return p.geometry ? `<p class="note">${p.precision === 'approximate' ? 'Approximate pin on the map' : 'Pinned on the map'}.</p>` : '<p class="note">Described in words, without a pin.</p>';
}
function phaseText(p) {
  return p.createdPhase === 'contribute' ? ', before seeing others’ places' : p.createdPhase === 'review' ? ', after seeing others’ places' : '';
}
function unsavedAnswer(value) { return `<p>${esc(value.question || 'Earlier unsaved response')}</p><p>Your unsaved choice: ${esc(value.choiceLabel || value.answer || 'None chosen')}</p><label>Unsaved comment (to copy)<textarea readonly>${esc(value.note || '')}</textarea></label>`; }
function earlierResponseDraft(id, version) { return [...responseDrafts].find(([key]) => key.startsWith(`${id}:`) && key !== `${id}:${version}`) || []; }

async function recoverEdit(button) {
  captureDraft();
  await perform(button, async () => {
    const recovery = $('#edit-recovery');
    let latest;
    try { latest = (await api(`contributions/${draft.id}`)).contribution; } catch (error) {
      if (error.status !== 404) throw error;
      recovery.innerHTML = '<div class="notice"><h3 tabindex="-1">This place was removed</h3><p>Your unsaved text is still in the form. You can discard it or keep it as a new place. Nothing is saved automatically.</p><button type="button" id="keep-as-new">Keep my text as a new place</button></div>';
      $('#keep-as-new').addEventListener('click', () => { captureDraft(); draft.id = crypto.randomUUID(); delete draft.expectedVersion; keepDraft(); openForm(); focusPanel(); announce('Your text is kept as a new, unsaved place.'); });
      recovery.querySelector('h3').focus();
      return;
    }
    recovery.innerHTML = `<div class="notice"><h3 tabindex="-1">The latest saved version</h3><p>${esc(latest.placeLabel)} - ${KINDS[latest.kind]}</p><p>${esc(latest.description)}</p><p>When: ${esc(latest.context || 'Not specified')}</p>${locationSummary(latest)}<p>Your unsaved changes are still below. Compare the two before saving.</p><button id="use-latest-baseline" type="button">Keep my changes and save over this version</button></div>`;
    $('#use-latest-baseline').addEventListener('click', () => {
      captureDraft(); draft.expectedVersion = latest.version; keepDraft(); clearErrors();
      recovery.textContent = `Your draft is kept. The next save will be checked against version ${latest.version}; no changes have been saved yet.`;
      $('#description').focus();
    });
    recovery.querySelector('h3').focus();
  });
}

async function openDetail(id, { focus = true } = {}) {
  showSideView('places');
  return detailReads.run((signal) => api(`contributions/${id}`, { signal }), (result) => selectDetail(result, { focus }), (error) => {
    if (error.status === 404) { renderList(); announce('This place was removed. Choose Refresh to update the list.'); }
    showError(error);
  });
}
function selectDetail(result, { focus = true } = {}) {
  const previous = detail?.contribution, pin = result.contribution;
  const [olderKey, olderDraft] = earlierResponseDraft(pin.id, pin.version);
  placeSearch?.destroy(); placeSearch = null;
  mode = 'detail'; detail = { ...result, olderDraft, olderKey };
  if (pin.geometry) savedMap.focusPoint(pin.geometry.coordinates);
  renderDetail(); drawMap();
  announce(previous?.id === pin.id && previous.version !== pin.version ? 'This place was edited. Read the new wording. Your earlier unsaved answer wasn’t applied to it.' : `Showing ${pin.placeLabel}.`);
  if (focus) focusPanel(); else $('#save-response')?.focus();
}
function renderDetail() {
  clearErrors();
  const p = detail.contribution;
  const key = `${p.id}:${p.version}`;
  const response = responseDrafts.get(key) || detail.response || {};
  const q = detail.question;
  panel.innerHTML = `<div class="heading-row"><h2 id="task-heading" tabindex="-1">${esc(p.placeLabel)}</h2><button type="button" id="back-list">Back to list</button></div><p class="card-meta"><span class="kind-badge kind-${esc(p.kind)}"><span class="legend-symbol kind-${esc(p.kind)}" aria-hidden="true"></span>${KINDS[p.kind]}</span><span class="note">${TOPICS[p.topic]}</span></p><p class="account-text">${esc(p.description)}</p>${p.context ? `<p><strong>When:</strong> ${esc(p.context)}</p>` : ''}<p class="note detail-meta">${p.mine ? 'You shared this' : 'Shared'} ${dateLabel(p.createdAt)}${p.version > 1 ? ' (edited)' : ''}${phaseText(p)} - ${p.geometry ? `${p.precision === 'approximate' ? 'approximate pin' : 'pinned'}` : 'no pin, described in words'}</p><div id="form-errors"></div>${detail.olderDraft ? `<div class="notice"><p>This place was edited. Your earlier unsaved answer wasn’t applied to the new wording. Copy anything useful before discarding it.</p>${unsavedAnswer(detail.olderDraft)}<button type="button" id="discard-earlier-answer">Discard earlier unsaved answer</button></div>` : ''}
    ${p.mine ? '<div class="actions"><button id="edit-place" type="button">Edit</button><button id="withdraw-place" type="button" class="danger">Remove</button></div><p class="note">This is your place. You can respond to other people’s places.</p>' : `<form id="response-form" novalidate><fieldset id="answer" aria-describedby="answer-help"><legend>${esc(q.text)}</legend><p class="note" id="answer-help">Optional. A different experience is just as useful as a similar one.</p>${Object.entries(q.options).map(([value, label]) => `<label class="choice"><input type="radio" name="answer" value="${value}" required ${response.answer === value ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}${errorSlot('answer')}</fieldset><label for="note">Add a comment (optional)</label><textarea id="note" maxlength="400" aria-describedby="note-help">${esc(response.note || '')}</textarea><p class="note" id="note-help">Others can read your comment. Please leave out names and personal details.</p>${errorSlot('note')}<div class="actions"><button type="submit" id="save-response" class="primary">${detail.response ? 'Update' : 'Save'} my response</button>${detail.response ? '<button type="button" id="remove-response">Remove my response</button>' : ''}</div></form>`}
    <div class="actions"><button type="button" id="show-summary">See how others responded</button></div><div id="summary"></div>`;
  $('#discard-earlier-answer')?.addEventListener('click', () => { responseDrafts.delete(detail.olderKey); [detail.olderKey, detail.olderDraft] = earlierResponseDraft(p.id, p.version); renderDetail(); focusPanel(); });
  $('#remove-response')?.addEventListener('click', async () => {
    if (busy) return;
    detailReads.cancel(); stateReads.cancel();
    if (!await confirmAction({
      title: 'Remove your response?',
      description: 'Your answer and comment for this place will be removed.',
      confirmLabel: 'Remove response',
      cancelLabel: 'Keep response',
    })) return;
    if (busy || detail?.contribution !== p) return;
    perform($('#remove-response'), async () => {
      await api(`contributions/${p.id}/response`, { method: 'DELETE', body: { version: p.version } });
      responseDrafts.delete(key); detail.response = null; renderDetail(); focusPanel(); announce('Your response was removed.');
    });
  });
  $('#back-list').addEventListener('click', () => { if (!busy) { renderList(); focusPanel(); } });
  $('#edit-place')?.addEventListener('click', () => { if (!busy) { openForm(p); focusPanel(); } });
  $('#withdraw-place')?.addEventListener('click', async () => {
    if (busy) return;
    detailReads.cancel(); stateReads.cancel();
    if (!await confirmAction({
      title: 'Remove this place?',
      description: 'Your description and everyone’s responses to it will be removed from the map.',
      confirmLabel: 'Remove place',
      cancelLabel: 'Keep it',
    })) return;
    if (busy || detail?.contribution !== p) return;
    perform($('#withdraw-place'), async () => { await api(`contributions/${p.id}`, { method: 'DELETE' }); await loadState(); renderList(); focusPanel(); announce('Your place was removed.'); });
  });
  $('#show-summary').addEventListener('click', () => perform($('#show-summary'), showSummary));
  $('#response-form')?.addEventListener('input', () => { const answer = new FormData($('#response-form')).get('answer'); responseDrafts.set(key, { answer, note: $('#note').value, question: q.text, choiceLabel: q.options[answer] }); remember(); });
  $('#response-form')?.addEventListener('submit', (event) => {
    event.preventDefault(); const answer = new FormData(event.currentTarget).get('answer'); const note = $('#note').value;
    responseDrafts.set(key, { answer, note, question: q.text, choiceLabel: q.options[answer] }); remember();
    perform($('#save-response'), async () => {
      await api(`contributions/${p.id}/response`, { method: 'PUT', body: { version: p.version, answer, note } });
      responseDrafts.delete(key); detail.response = { answer, note }; renderDetail(); $('#save-response').focus(); announce('Response saved. You can change it any time.');
    });
  });
  remember();
}
async function showSummary() {
  const result = await api(`contributions/${detail.contribution.id}/summary`, { method: 'POST', body: { version: detail.contribution.version } });
  $('#summary').innerHTML = `<h3 tabindex="-1">How others responded</h3><p class="note">${esc(result.question.text)}</p><dl>${Object.entries(result.question.options).map(([key, label]) => `<div class="summary-row"><dt>${esc(label)}</dt><dd><strong>${result.counts[key]}</strong></dd></div>`).join('')}</dl><p><strong>${result.total}</strong> ${result.total === 1 ? 'response' : 'responses'} so far.</p><p class="note">These count responses, not people, and don’t rank places.${result.earlierVersionAnswers ? ` ${result.earlierVersionAnswers} ${result.earlierVersionAnswers === 1 ? 'response was' : 'responses were'} to earlier wording and ${result.earlierVersionAnswers === 1 ? 'isn’t' : 'aren’t'} counted.` : ''}</p>${result.comments?.length ? `<h3>Comments</h3>${result.comments.map((c) => `<article class="comment"><p><strong>${esc(result.question.options[c.answer])}</strong></p><p>${esc(c.note)}</p></article>`).join('')}` : ''}`;
  $('#summary h3').focus();
  announce(`${result.total} ${result.total === 1 ? 'response' : 'responses'} shown.`);
}

$('#join-form').addEventListener('submit', (event) => {
  event.preventDefault(); activeSession = $('#join-session').value;
  perform(event.currentTarget.querySelector('button'), async () => { const result = await api('participants', { method: 'POST', body: { sessionId: activeSession } }); token = result.token; await enterSession({ fresh: true }); });
});
$('#resume-form').addEventListener('submit', (event) => {
  event.preventDefault(); token = $('#resume-code').value.trim(); activeSession = $('#join-session').value;
  perform(event.currentTarget.querySelector('button'), async () => { await enterSession(); $('#resume-code').value = ''; });
});
const groupReview = new GroupReview($('#group-review'), async () => { await loadState(); return visiblePins(); });
$('#start-group-review').addEventListener('click', async () => {
  if (busy) return;
  captureDraft();
  let ready = false;
  await perform($('#start-group-review'), async () => {
    if (state.phase !== 'review') {
      await api('phase', { method: 'POST', body: { phase: 'review' } });
      await loadState();
      if (mode === 'list') renderList();
    }
    ready = true;
  });
  if (ready) groupReview.open(visiblePins(), detail?.contribution.id, $('#start-group-review'));
});
$('#review-phase').addEventListener('click', () => {
  if (draft?.dirty) { announce('Save or discard the place you’re writing first.'); return; }
  perform($('#review-phase'), async () => { await api('phase', { method: 'POST', body: { phase: 'review' } }); draft = null; resetFilters(); await loadState(); renderList(); focusPanel(); announce('Here’s what others shared. Open a place to respond.'); });
});
$('#refresh-records').addEventListener('click', () => perform($('#refresh-records'), async () => {
  const selected = detail?.contribution;
  await loadState();
  if (mode === 'detail' && selected) {
    if (state.contributions.some((p) => p.id === selected.id)) {
      await openDetail(selected.id); announce('Refreshed. Check the wording before answering.');
    } else {
      const key = `${selected.id}:${selected.version}`, unsaved = responseDrafts.get(key);
      renderList(); focusPanel();
      if (unsaved) {
        const recovery = document.createElement('div'); recovery.className = 'notice';
        recovery.innerHTML = `<p>This place was removed, so your unsaved answer wasn’t sent. Copy anything useful before discarding it.</p>${unsavedAnswer(unsaved)}<button type="button">Discard this unsaved answer</button>`;
        recovery.querySelector('button').addEventListener('click', () => { responseDrafts.delete(key); recovery.remove(); remember(); focusPanel(); }); panel.append(recovery);
      }
      announce('That place was removed.');
    }
  } else if (mode === 'form') {
    const current = state.contributions.find((p) => p.id === draft.id);
    if (draft.expectedVersion && (!current || current.version !== draft.expectedVersion)) {
      const error = new Error('This place was changed or removed. Your writing is kept. Compare with the latest version before saving.'); error.status = 409; showError(error);
    } else announce('Refreshed. Your unsaved writing is unchanged.');
  } else { renderList(); announce('Refreshed.'); }
}));
$('#finish-participant').addEventListener('click', () => {
  if (busy) return;
  detailReads.cancel();
  $('#finish-drafts').textContent = draft?.dirty || responseDrafts.size ? 'You have unsaved writing. Finishing will discard it.' : '';
  $('#finish-code').textContent = token; $('#finish-copy-status').textContent = '';
  $('#finish-dialog').showModal();
});
$('#finish-cancel').addEventListener('click', () => $('#finish-dialog').close());
containTabFocus($('#finish-dialog'));
$('#finish-dialog').addEventListener('close', () => { $('#finish-code').textContent = ''; $('#finish-dialog details').open = false; });
$('#finish-confirm').addEventListener('click', async () => {
  if (busy) return;
  busy = true; $('#finish-confirm').disabled = true;
  try {
    await api.finish();
    if (!$('#finish-dialog').open) return;
    if (!draftStore.save({ token: '' })) {
      $('#finish-copy-status').textContent = 'This browser could not clear its recovery copy. Keep this tab private and close it before sharing the device.';
      return;
    }
    detailReads.cancel(); stateReads.cancel(); placeSearch?.destroy(); placeSearch = null;
    $('#finish-dialog').close();
    token = ''; draft = null; detail = null; mode = 'list'; responseDrafts.clear(); listLayout = 'list'; state = { phase: 'contribute', contributions: [] }; remember(); resetFilters();
    $('#return-code-help').open = false;
    $('#entry-help').prepend(usageGuide);
    usageGuide.open = true;
    $('#return-code').textContent = ''; $('#resume-code').value = ''; $('#session-bar').hidden = true; $('#main').hidden = true; $('#entry').hidden = false; $('#entry-error').textContent = ''; setExportAvailability(true); panel.innerHTML = ''; activeMap = 'saved'; savedMapSelection = null; draftMapId = null;
    for (const map of [savedMap, draftMap]) { map.set({ pins: [], draft: null, selected: null, placing: false }); map.move('city'); } $('#join-form button').focus(); announce('Finished. This tab no longer holds your code. The next person can choose Start.');
  } catch {
    $('#finish-copy-status').textContent = 'Could not finish signing out. Keep this tab private and try again.';
  } finally { busy = false; $('#finish-confirm').disabled = false; }
});
async function copyCode() {
  let message;
  try { await navigator.clipboard.writeText(token); message = 'Return code copied. Keep it private.'; } catch { message = 'Copying didn’t work. Show the code and copy it by hand.'; }
  if ($('#finish-dialog').open) $('#finish-copy-status').textContent = message;
  else announce(message);
}
$('#copy-code').addEventListener('click', copyCode);
$('#finish-copy').addEventListener('click', copyCode);
$('#use-map-center').addEventListener('click', () => { if (mode === 'form') draftMap.onPlace(draftMap.center()); });
const filterControls = initContributionFilters($('#filters'), (event) => {
  if (busy) return;
  detailReads.cancel();
  filter = event.detail;
  if (mode === 'detail' && !visiblePins().some((p) => p.id === detail.contribution.id)) { renderList(); announce('That place doesn’t match these filters, so the list is shown.'); } else if (mode === 'list') renderList();
  drawMap();
});
$('#view-topic').insertAdjacentHTML('beforeend', Object.entries(TOPICS).map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join(''));
$('#view-kind').insertAdjacentHTML('beforeend', Object.entries(KINDS).map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join(''));
panel.addEventListener('click', (event) => {
  const discard = event.target.closest('[data-discard-response]');
  if (discard && !busy) {
    responseDrafts.delete(discard.dataset.discardResponse);
    renderList(); focusPanel();
    return;
  }
  const target = event.target.closest('[data-error-target]');
  if (target) { event.preventDefault(); const input = document.getElementById(target.dataset.errorTarget); (input?.querySelector('button, input') || input)?.focus(); return; }
  const open = event.target.closest('[data-open]'); if (open && !busy) openDetail(open.dataset.open);
});
const highlight = (event) => {
  const card = event.target.closest?.('[data-pin]');
  const id = event.type.endsWith('out') ? null : card?.dataset.pin || null;
  if (savedMap.highlighted !== id) savedMap.set({ highlighted: id });
};
for (const type of ['mouseover', 'mouseout', 'focusin', 'focusout']) panel.addEventListener(type, highlight);
for (const selector of ['.skip', '#skip-map']) $(selector).addEventListener('click', (event) => { event.preventDefault(); if (selector === '.skip' && $('#main').hidden) $('#entry-title').focus(); else focusPanel(); });
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-export]');
  if (!button || button.disabled) return;
  perform(button, async () => {
    const dataset = button.dataset.export, isGeoJSON = dataset === 'geojson', isJson = dataset === 'json' || isGeoJSON;
    const output = await api(isGeoJSON ? 'export?format=geojson' : isJson ? 'export' : `export?format=csv&dataset=${dataset}`, { responseType: isJson ? 'json' : 'text' });
    const blob = new Blob([isJson ? JSON.stringify(output, null, 2) : (output.startsWith('\uFEFF') ? output : '\uFEFF' + output)], { type: isGeoJSON ? 'application/geo+json' : isJson ? 'application/json' : 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = isGeoJSON ? 'community-safety-contributions.geojson' : isJson ? 'community-safety-data.json' : `community-safety-${dataset}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('Download started. It includes every session, regardless of filters.');
  });
});
window.addEventListener('beforeunload', (event) => {
  if (token && !$('#main').hidden) { captureDraft(); remember(); }
  if (draft?.dirty || responseDrafts.size) { event.preventDefault(); event.returnValue = ''; }
});
const savedParticipant = draftStore.read();
if (savedParticipant?.token) {
  token = savedParticipant.token; activeSession = savedParticipant.activeSession || 'practice-current';
  await perform(null, () => enterSession(), () => {
    $('#resume-code').value = token; token = '';
    document.title = `Error: ${pageTitle}`;
    $('#entry-error').textContent = 'Error: We couldn’t restore your last visit. Your code is kept in this tab, so choose Resume when you’re back online, or choose Start to begin again.';
  });
}
