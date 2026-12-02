// Learn tab: ask for a class. Each request is checked against the site,
// shown on a request board, and can be picked up by a host in one click.

import { AUDIENCES, SEASONS, SLOTS } from './config.js';
import { ACTIVITIES, defaultNeeds } from './criteria.js';
import {
  activityColor, activityLabel, activityTag, chipGroup, esc, matchRequest, needLabel,
  readRadio, whenText,
} from './ui.js';

export function init(app, root) {
  const { site, store, mapView } = app;
  let active = false;

  root.innerHTML = `
    <h2>Ask for a class</h2>
    <form id="l-form" class="step" novalidate>
      <label class="field">Activity
        <select name="l-activity" required aria-describedby="l-activity-err">
          <option value="">Choose an activity</option>
          ${ACTIVITIES.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('')}
        </select>
      </label>
      <p class="field-error" id="l-activity-err"></p>
      ${chipGroup('l-season', SEASONS, 'spring', 'Season')}
      ${chipGroup('l-slot', SLOTS, 'afternoon', 'Time')}
      ${chipGroup('l-audience', AUDIENCES, 'everyone', 'For')}
      <label class="field">Note <span class="muted">(optional)</span>
        <input type="text" name="l-note" maxlength="160" autocomplete="off">
      </label>
      <button type="submit" class="btn btn-primary">Send request</button>
      <div id="l-result" aria-live="polite"></div>
    </form>
    <h3>Requests</h3>
    <ul class="card-list" id="l-board"></ul>`;

  const form = root.querySelector('#l-form');

  function groups() {
    const map = new Map();
    store.state.requests.filter((r) => r.source !== 'host').forEach((r) => {
      const key = `${r.activity}|${r.season}|${r.slot}`;
      if (!map.has(key)) {
        map.set(key, { key, activity: r.activity, season: r.season, slot: r.slot, items: [] });
      }
      map.get(key).items.push(r);
    });
    return [...map.values()].map((g) => {
      const audience = g.items.some((r) => r.audience === 'kids') ? 'kids' : (g.items.at(-1).audience || 'everyone');
      const req = { activity: g.activity, season: g.season, slot: g.slot, audience, groupSize: Math.max(8, g.items.length * 4), needs: defaultNeeds(g.activity) };
      return { ...g, req, match: matchRequest(site, store.state.classes, req) };
    }).sort((a, b) => b.items.length - a.items.length);
  }

  function render() {
    const gs = groups();
    root.querySelector('#l-board').innerHTML = gs.length
      ? gs.map((g) => {
          let status;
          if (g.match.served) {
            status = '<span class="status ok">Planned</span>';
          } else if (g.match.unmet) {
            status = '<span class="status warn">No place yet</span>';
          } else {
            status = `<span class="status open">${g.match.areas.length} places fit</span>`;
          }
          const notes = g.items.filter((r) => r.note).slice(0, 2).map((r) => `<li>“${esc(r.note)}”</li>`).join('');
          return `<li class="class-card" style="--act:${activityColor(g.activity)}">
        <div class="class-head">${activityTag(g.activity)}<span class="muted">${esc(whenText(g))}</span></div>
        <p><strong>${g.items.length} want${g.items.length === 1 ? 's' : ''} this</strong></p>
        ${notes ? `<ul class="quotes">${notes}</ul>` : ''}
        <p>${status}</p>
        ${!g.match.served && !g.match.unmet ? `<button type="button" class="btn btn-small" data-teach="${esc(g.key)}">I'll teach it</button>` : ''}
      </li>`;
        }).join('')
      : '<li class="empty">No requests yet. Be the first!</li>';

    if (!active) {
      return;
    }
    const markers = gs.filter((g) => g.match.best !== null && !g.match.served).map((g) => {
      const size = Math.min(54, 26 + g.items.length * 6);
      return L.marker(mapView.cellLatLng(g.match.best), {
        icon: L.divIcon({
          className: 'pin-icon',
          html: `<span class="bubble" style="--pin:${activityColor(g.activity)};width:${size}px;height:${size}px">${g.items.length}</span>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
        title: `${g.items.length} request(s): ${activityLabel(g.activity)}, ${whenText(g)}`,
        alt: `${activityLabel(g.activity)} requests`,
        keyboard: true,
      }).bindPopup(`<div class="popup">${activityTag(g.activity)}<p><strong>${g.items.length} request${g.items.length === 1 ? '' : 's'}</strong> · ${esc(whenText(g))}</p><p class="muted">Best available spot for this activity at that time.</p></div>`);
    });
    mapView.setMarkers('requests', markers);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const activity = form.elements['l-activity'].value;
    const err = root.querySelector('#l-activity-err');
    if (!activity) {
      err.textContent = 'Choose what you would like to learn.';
      form.elements['l-activity'].setAttribute('aria-invalid', 'true');
      form.elements['l-activity'].focus();
      return;
    }
    err.textContent = '';
    form.elements['l-activity'].removeAttribute('aria-invalid');
    const req = {
      source: 'learner',
      activity,
      season: readRadio(form, 'l-season'),
      slot: readRadio(form, 'l-slot'),
      audience: readRadio(form, 'l-audience'),
      groupSize: 8,
      needs: defaultNeeds(activity),
      note: form.elements['l-note'].value.trim().slice(0, 160),
    };
    const user = await app.requireAuth('Sign in to send a request.');
    if (!user) {
      return;
    }
    req.userId = user.uid;
    const match = matchRequest(site, store.state.classes, req);
    try {
      await store.add('requests', req);
    } catch (error) {
      console.error(error);
      app.toast('Could not send the request. Please try again.', 'warn');
      return;
    }
    let msg;
    if (match.served) {
      msg = 'Already planned. See Join a class.';
    } else if (match.unmet) {
      msg = 'Sent. No place fits yet, so the design team will see it.';
    } else {
      msg = `Sent. ${match.areas.length} place${match.areas.length === 1 ? '' : 's'} could host it.`;
    }
    root.querySelector('#l-result').innerHTML = `<p class="notice">${esc(msg)}</p>`;
    app.toast('Request sent.');
    form.elements['l-note'].value = '';
  });

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-teach]');
    if (!btn) {
      return;
    }
    const g = groups().find((x) => x.key === btn.dataset.teach);
    if (g) {
      app.showTab('teach', { prefill: { ...g.req, groupSize: Math.max(8, g.items.length * 3) } });
    }
  });

  store.subscribe(() => render());

  return {
    activate() {
      active = true;
      app.extraLegend = `<div class="legend-block"><strong>Requests</strong>
        <p class="legend-note"><span class="bubble key-bubble">3</span> how many people asked for an activity, placed at the best free spot for it</p></div>`;
      app.refreshLegend();
      render();
    },
    deactivate() {
      active = false;
    },
  };
}
