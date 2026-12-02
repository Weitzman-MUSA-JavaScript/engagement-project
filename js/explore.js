// Explore tab: what is happening where, filtered by season and time of day.
// Anyone can join a class or leave a note about a spot on the site.

import { SEASONS, SLOTS } from './config.js';
import { ACTIVITIES } from './criteria.js';
import { pinIcon } from './mapview.js';
import { icon } from './icons.js';
import { countdown, me, startOf } from './me.js';
import {
  activityColor, activityLabel, activityTag, audienceLabel, chipGroup, esc, readRadio,
  relativeTime, whenText,
} from './ui.js';

export const NOTE_TAGS = [
  { id: 'windier', label: 'Windier' },
  { id: 'calmer', label: 'Calmer' },
  { id: 'shadier', label: 'Shadier' },
  { id: 'sunnier', label: 'Sunnier' },
  { id: 'wet', label: 'Wet after rain' },
  { id: 'gathering', label: 'Good to gather' },
  { id: 'hard-access', label: 'Hard to get to' },
];
const TAG_LABEL = Object.fromEntries(NOTE_TAGS.map((t) => [t.id, t.label]));

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

const ROLE_BADGE = { hosting: '<span class="role-badge hosting">★ Hosting</span>', joined: '<span class="role-badge joined">✓ Joined</span>' };

export function init(app, root) {
  const { site, store, mapView } = app;
  const f = { range: 'month', season: 'all', slot: 'all', activity: 'all', kids: false, mine: false, notes: true };
  let active = false;
  let noteMode = false;
  let noteSpot = null;
  const markerById = new Map();

  const seasonOpts = [{ id: 'all', label: 'All seasons' }, ...SEASONS];
  const slotOpts = [{ id: 'all', label: 'All day' }, ...SLOTS];
  const RANGES = [
    { id: 'week', label: 'This week', days: 7 },
    { id: 'month', label: 'This month', days: 31 },
    { id: 'all', label: 'All upcoming', days: Infinity },
  ];

  root.innerHTML = `
    <h2>Join a class</h2>
    <form class="filters" id="x-filters">
      ${chipGroup('x-range', RANGES, f.range, 'When')}
      <details class="more-filters" id="x-more">
        <summary class="more-summary">More filters</summary>
      ${chipGroup('x-season', seasonOpts, f.season, 'Season')}
      ${chipGroup('x-slot', slotOpts, f.slot, 'Time')}
      <div class="row">
        <label class="field small"><span class="sr-only">Activity</span>
          <select name="x-activity">
            <option value="all">All activities</option>
            ${ACTIVITIES.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('')}
          </select>
        </label>
        <label class="check"><input type="checkbox" name="x-kids"> For kids</label>
        <label class="check"><input type="checkbox" name="x-mine"> Only mine</label>
      </div>
      </details>
    </form>
    <p class="live-count" id="x-count" aria-live="polite"></p>
    <ul class="card-list" id="x-list"></ul>

    <section class="note-box" aria-labelledby="x-note-h">
      <h3 id="x-note-h">Know this place?</h3>
      <p class="hint">Notes tell the design team what a spot is really like.</p>
      <label class="check"><input type="checkbox" id="x-show-notes" checked> Show notes on the map</label>
      <button type="button" class="btn btn-small" id="x-note-btn" aria-pressed="false">Add a note on the map</button>
      <form id="x-note-form" hidden>
        <p id="x-note-where" class="muted"></p>
        <fieldset class="chip-group"><legend>What's it like?</legend>
          <div class="chips">${NOTE_TAGS.map((t) => `<label class="chip"><input class="chip-input" type="checkbox" name="x-tag" value="${t.id}"><span class="chip-label">${esc(t.label)}</span></label>`).join('')}</div>
        </fieldset>
        <label class="field">Note <span class="muted">(optional)</span>
          <textarea name="x-text" rows="2" maxlength="240"></textarea>
        </label>
        <p class="field-error" id="x-note-err"></p>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save note</button>
          <button type="button" class="btn btn-ghost" id="x-note-cancel">Cancel</button>
        </div>
      </form>
    </section>`;

  const filters = root.querySelector('#x-filters');
  const list = root.querySelector('#x-list');
  const noteBtn = root.querySelector('#x-note-btn');
  const noteForm = root.querySelector('#x-note-form');

  // Upcoming classes only, soonest first.
  function visibleClasses() {
    const now = Date.now() - 3 * 3600e3;
    const until = Date.now() + RANGES.find((r) => r.id === f.range).days * 86400e3;
    return store.state.classes
      .filter((c) => (!startOf(c) || (startOf(c) >= now && startOf(c) <= until)) &&
        (f.season === 'all' || c.season === f.season) &&
        (f.slot === 'all' || c.slot === f.slot) &&
        (f.activity === 'all' || c.activity === f.activity) &&
        (!f.kids || c.audience !== 'adults') &&
        (!f.mine || me.role(c)))
      .sort((a, b) => (startOf(a) || 0) - (startOf(b) || 0));
  }

  function joinButton(c, label) {
    const role = me.role(c);
    if (role) {
      return ROLE_BADGE[role];
    }
    return `<button type="button" class="btn btn-small" data-join="${c.id}">${label}</button>`;
  }

  function classPopup(c) {
    const start = startOf(c);
    return `<div class="popup">
      ${activityTag(c.activity)}
      <h4>${esc(c.title)}</h4>
      <p>${esc(whenText(c))}${start ? ` · <strong>${countdown(start)}</strong>` : ''}</p>
      <p class="muted">${esc(audienceLabel(c.audience))} · up to ${c.groupSize}</p>
      ${c.host ? `<p>Host: ${esc(c.host)}</p>` : ''}
      ${c.description ? `<p>${esc(c.description)}</p>` : ''}
      <p class="muted">${c.joined || 0} joined${c.demo ? ' · sample data' : ''}</p>
      ${joinButton(c, 'Join this class')}
    </div>`;
  }

  function render() {
    const classes = visibleClasses();
    const more = [f.season !== 'all', f.slot !== 'all', f.activity !== 'all', f.kids, f.mine].filter(Boolean).length;
    root.querySelector('#x-more summary').textContent = more ? `More filters (${more})` : 'More filters';
    root.querySelector('#x-count').textContent = `${classes.length} class${classes.length === 1 ? '' : 'es'}`;
    list.innerHTML = classes.length
      ? classes.map((c) => `
      <li class="class-card ${me.role(c) ? 'is-mine' : ''}" style="--act:${activityColor(c.activity)}">
        <div class="class-head">${activityTag(c.activity)}<span class="muted">${esc(whenText(c))}</span></div>
        <h3>${esc(c.title)}</h3>
        <p class="muted">${c.host ? `${esc(c.host)} · ` : ''}${esc(audienceLabel(c.audience))} · ${c.joined || 0} joined${c.demo ? ' · <span class="sample">sample</span>' : ''}</p>
        <div class="row">
          <button type="button" class="btn btn-small btn-ghost" data-show="${c.id}">Show on map</button>
          ${joinButton(c, 'Join')}
        </div>
      </li>`).join('')
      : `<li class="empty">No classes match.${f.range !== 'all' ? ' Try “All upcoming”.' : ''}</li>`;

    if (!active) {
      return;
    }
    const colors = new Map();
    markerById.clear();
    const markers = classes.map((c) => {
      const rgba = hexToRgba(activityColor(c.activity), 0.85);
      (c.spot.cells || []).forEach((i) => colors.set(i, rgba));
      const m = L.marker(mapView.toLatLng(c.spot.x, c.spot.y), {
        icon: pinIcon(activityColor(c.activity), icon(c.activity), `act-pin ${me.role(c) ? `mine ${me.role(c)}` : ''}`),
        zIndexOffset: me.role(c) ? 1000 : 0,
        title: `${c.title}, ${whenText(c)}`,
        alt: c.title,
        keyboard: true,
      }).bindPopup(() => classPopup(c), { maxWidth: 280 });
      markerById.set(c.id, m);
      return m;
    });
    mapView.showCellColors(colors);
    mapView.setMarkers('classes', markers);
    drawNotes();
  }

  function focusClass(id) {
    const m = markerById.get(id);
    if (m) {
      mapView.map.setView(m.getLatLng(), Math.max(mapView.map.getZoom(), mapView.map.getMinZoom() + 3), { animate: false });
      m.openPopup();
    }
  }

  function drawNotes() {
    const notes = (f.notes || noteMode ? store.state.notes : []).map((n) => L.marker(mapView.toLatLng(n.x, n.y), {
      icon: pinIcon('#3d3a35', icon('note'), 'note-pin act-pin'),
      title: `Note: ${(n.tags || []).map((t) => TAG_LABEL[t] || t).join(', ')}`,
      alt: 'Site note',
      keyboard: true,
    }).bindPopup(`<div class="popup"><h4>Site note</h4><p>${(n.tags || []).map((t) => `<span class="tag">${esc(TAG_LABEL[t] || t)}</span>`).join(' ')}</p>
      ${n.text ? `<p>${esc(n.text)}</p>` : ''}<p class="muted">${relativeTime(n.createdAt)}${n.demo ? ' · sample data' : ''}</p></div>`));
    if (noteSpot) {
      notes.push(L.marker(mapView.toLatLng(noteSpot.x, noteSpot.y), { icon: pinIcon('#111', icon('pin'), 'note-pin act-pin'), keyboard: false }));
    }
    mapView.setMarkers('notes', notes);
  }

  async function join(id) {
    const c = store.state.classes.find((x) => x.id === id);
    if (!c) {
      return;
    }
    try {
      if (await app.joinClass(c)) {
        mapView.map.closePopup();
        app.toast('Joined. See "My classes" at the top.');
        render();
      }
    } catch (err) {
      console.error(err);
      app.toast('Could not join right now. Please try again.', 'warn');
    }
  }

  function setNoteMode(on) {
    noteMode = on;
    noteBtn.setAttribute('aria-pressed', String(on));
    noteBtn.textContent = on ? 'Tap the map…' : 'Add a note on the map';
    mapView.map.getContainer().classList.toggle('picking', on);
    if (!on) {
      noteSpot = null;
      noteForm.hidden = true;
      noteForm.reset();
      drawNotes();
    }
  }

  filters.addEventListener('change', () => {
    f.range = readRadio(filters, 'x-range');
    f.season = readRadio(filters, 'x-season');
    f.slot = readRadio(filters, 'x-slot');
    f.activity = filters.elements['x-activity'].value;
    f.kids = filters.elements['x-kids'].checked;
    f.mine = filters.elements['x-mine'].checked;
    if (f.slot !== 'all') {
      app.setAnalysisSlot(f.slot);
    }
    render();
  });

  root.addEventListener('click', (e) => {
    const joinBtn = e.target.closest('[data-join]');
    if (joinBtn) {
      join(joinBtn.dataset.join);
      return;
    }
    const showBtn = e.target.closest('[data-show]');
    if (showBtn) {
      const m = markerById.get(showBtn.dataset.show);
      if (m) {
        mapView.map.setView(m.getLatLng(), Math.max(mapView.map.getZoom(), -0.5));
        m.openPopup();
      }
    }
  });
  mapView.map.getContainer().addEventListener('click', (e) => {
    const joinBtn = e.target.closest('[data-join]');
    if (joinBtn && active) {
      join(joinBtn.dataset.join);
    }
  }, true); // capture: Leaflet stops clicks from bubbling out of popups

  root.querySelector('#x-show-notes').addEventListener('change', (e) => {
    f.notes = e.target.checked;
    drawNotes();
  });
  noteBtn.addEventListener('click', () => setNoteMode(!noteMode));
  root.querySelector('#x-note-cancel').addEventListener('click', () => setNoteMode(false));
  noteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tags = [...noteForm.querySelectorAll('input[name="x-tag"]:checked')].map((el) => el.value);
    const text = noteForm.elements['x-text'].value.trim().slice(0, 240);
    const err = root.querySelector('#x-note-err');
    if (!noteSpot) {
      err.textContent = 'Click a spot on the map first.';
      return;
    }
    if (!tags.length && !text) {
      err.textContent = 'Pick at least one thing you noticed, or write a few words.';
      noteForm.querySelector('input[name="x-tag"]').focus();
      return;
    }
    err.textContent = '';
    const user = await app.requireAuth('Sign in to add a note.');
    if (!user) {
      return;
    }
    try {
      await store.add('notes', { ...noteSpot, tags, text, userId: user.uid });
      app.toast('Thanks! Your note is on the map.');
      setNoteMode(false);
    } catch (error) {
      console.error(error);
      app.toast('Could not save the note. Please try again.', 'warn');
    }
  });

  store.subscribe(() => render());

  return {
    activate(options = {}) {
      active = true;
      if (options.season) {
        f.range = 'all';
        filters.querySelector('input[name="x-range"][value="all"]').checked = true;
        root.querySelector('#x-more').open = true;
        f.season = options.season;
        f.slot = options.slot || 'all';
        filters.querySelector(`input[name="x-season"][value="${f.season}"]`).checked = true;
        filters.querySelector(`input[name="x-slot"][value="${f.slot}"]`).checked = true;
      }
      if (options.mine) {
        Object.assign(f, { range: 'all', season: 'all', slot: 'all', activity: 'all', kids: false, mine: true });
        filters.reset();
        filters.querySelector('input[name="x-range"][value="all"]').checked = true;
        filters.elements['x-mine'].checked = true;
        root.querySelector('#x-more').open = true;
      }
      if (options.focus) {
        // Show one class (e.g. from "My classes"): clear filters so it is listed.
        Object.assign(f, { range: 'all', season: 'all', slot: 'all', activity: 'all', kids: false, mine: false });
        filters.reset();
        filters.querySelector('input[name="x-range"][value="all"]').checked = true;
      }
      app.extraLegend = `<div class="legend-block"><strong>On the map</strong><ul class="pin-legend">
        <li><span class="key-pin">${icon('pottery')}</span>A class (colour = activity)</li>
        <li><span class="key-pin mine-key">★</span>You're hosting</li>
        <li><span class="key-pin mine-key">✓</span>You joined</li>
        <li><span class="key-pin note-key">${icon('note')}</span>Site note</li></ul></div>`;
      app.refreshLegend();
      render();
      if (options.focus) {
        focusClass(options.focus);
      }
    },
    deactivate() {
      active = false;
      setNoteMode(false);
    },
    onMapClick(cell) {
      if (!noteMode || cell < 0) {
        return;
      }
      const [x, y] = site.center(cell);
      noteSpot = { cell, x, y };
      noteForm.hidden = false;
      root.querySelector('#x-note-where').textContent = 'Spot set. Tap again to move it.';
      noteBtn.textContent = 'Tap to move…';
      drawNotes();
      noteForm.querySelector('input[name="x-tag"]').focus({ preventScroll: true });
      noteForm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
  };
}
