// Insights tab, for the design team: what the site cannot host yet, when it
// is busy, which spots are used most, and where notes disagree with the model.

import { SEASONS, SLOTS } from './config.js';
import { ACTIVITIES, NEEDS, sunLayer } from './criteria.js';
import { NOTE_TAGS } from './explore.js';
import { pinIcon } from './mapview.js';
import { activityTag, esc, matchRequest, needsSummary, whenText } from './ui.js';

const TAG_LABEL = Object.fromEntries(NOTE_TAGS.map((t) => [t.id, t.label]));

// A note disagrees with the analysis when it reports the opposite of what
// the layer says at that cell.
function disagreement(site, note) {
  const i = note.cell;
  const st = site.stats;
  const L_ = site.layers;
  const sun = sunLayer(site, 'midday');
  const checks = {
    windier: () => L_.wind[i] <= st.wind.p25 && 'the analysis rates it among the calmest spots',
    calmer: () => L_.wind[i] >= st.wind.p75 && 'the analysis rates it among the windiest spots',
    shadier: () => L_[sun][i] >= st[sun].p75 && 'the analysis rates it among the sunniest spots',
    sunnier: () => L_[sun][i] <= st[sun].p25 && 'the analysis rates it among the shadiest spots',
    wet: () => L_.runoff[i] < st.runoff.p50 && 'the analysis shows little runoff here',
  };
  return (note.tags || []).map((t) => (checks[t] ? checks[t]() : false)).filter(Boolean);
}

export function init(app, root) {
  const { site, store, mapView } = app;
  let active = false;

  root.innerHTML = `
    <h2>Insights</h2>
    <p class="lead">For the design team: what people want that the site can't host yet, and where.</p>
    <div class="stats" id="i-stats"></div>
    <section class="insight" aria-labelledby="i-gaps-h">
      <h3 id="i-gaps-h">Can't fit yet</h3>
      <div id="i-gaps"></div>
    </section>
    <section class="insight" aria-labelledby="i-time-h">
      <h3 id="i-time-h">Busy times</h3>
      <div id="i-time"></div>
    </section>
    <section class="insight" aria-labelledby="i-act-h">
      <h3 id="i-act-h">Demand</h3>
      <div id="i-act"></div>
    </section>
    <section class="insight" aria-labelledby="i-notes-h">
      <h3 id="i-notes-h">Notes vs. analysis</h3>
      <div id="i-notes"></div>
    </section>
    <section class="insight" aria-labelledby="i-export-h">
      <h3 id="i-export-h">Data</h3>
      <button type="button" class="btn btn-small" id="i-export">Download JSON</button>
    </section>`;

  function render() {
    const { classes, requests, notes } = store.state;
    const matches = requests.map((r) => ({ r, m: matchRequest(site, classes, r) }));
    const unmet = matches.filter((x) => x.m.unmet);
    const disagreeing = notes.map((n) => ({ n, why: disagreement(site, n) })).filter((x) => x.why.length);

    root.querySelector('#i-stats').innerHTML = [
      [classes.length, 'classes'],
      [requests.filter((r) => r.source !== 'host').length, 'requests'],
      [unmet.length, 'can\'t fit yet'],
      [notes.length, 'notes'],
    ].map(([n, label]) => `<div class="stat"><strong>${n}</strong><span class="stat-label">${label}</span></div>`).join('');

    // Gaps: rank the needs that block requests by how often they block and
    // how much space relaxing them would open; then list each request.
    const tally = NEEDS.map((n) => {
      const hits = unmet.map(({ m }) => m.blockers.find((b) => b.id === n.id)).filter(Boolean);
      return { n, count: hits.length, gain: hits.reduce((sum, b) => sum + b.gain, 0) };
    }).filter((x) => x.count).sort((a, b) => (b.count - a.count) || (b.gain - a.gain));
    const opens = (cells) => (cells ? `would open ${site.formatArea(cells)}` : 'not enough on its own');
    root.querySelector('#i-gaps').innerHTML = unmet.length ?
      `<p class="hint">Design moves, most useful first:</p>
      <ol class="tally">${tally.map(({ n, count, gain }) => `
        <li><strong>${esc(n.label)}</strong> — ${esc(n.short)} <span class="muted">(${opens(gain)} · blocks ${count} of ${unmet.length})</span></li>`).join('')}</ol>
      <ul class="gap-list">${unmet.map(({ r, m }) => `
        <li><p>${activityTag(r.activity)} ${esc(whenText(r))}, ${r.groupSize || 8} people</p>
        <p class="muted">${esc(needsSummary(r.needs))}</p>
        ${r.note ? `<p class="muted">“${esc(r.note)}”</p>` : ''}
        <p>Fits if you fix: ${m.blockers.map((b) => `<strong>${esc(NEEDS.find((n) => n.id === b.id).label)}</strong>`).join(' or ')}</p></li>`).join('')}</ul>` :
      '<p class="empty">Everything fits somewhere.</p>';

    // Season x time table.
    const max = Math.max(1, ...SEASONS.flatMap((se) => SLOTS.map((sl) => classes.filter((c) => c.season === se.id && c.slot === sl.id).length)));
    root.querySelector('#i-time').innerHTML = `<table class="heat-table">
      <caption class="sr-only">Classes by season and time of day</caption>
      <thead><tr><th scope="col">Season</th>${SLOTS.map((sl) => `<th scope="col">${esc(sl.label)}</th>`).join('')}</tr></thead>
      <tbody>${SEASONS.map((se) => `<tr><th scope="row">${esc(se.label)}</th>${SLOTS.map((sl) => {
        const n = classes.filter((c) => c.season === se.id && c.slot === sl.id).length;
        return `<td style="--heat:${(n / max).toFixed(2)}">${n || '–'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>`;

    // Activities: classes vs requests.
    const rows = ACTIVITIES.map((a) => ({
      a,
      c: classes.filter((x) => x.activity === a.id).length,
      r: requests.filter((x) => x.activity === a.id && x.source !== 'host').length,
    })).filter((x) => x.c || x.r).sort((x, y) => (y.r - y.c) - (x.r - x.c));
    const top = Math.max(1, ...rows.map((x) => Math.max(x.c, x.r)));
    root.querySelector('#i-act').innerHTML = `<div class="bars" role="table" aria-label="Classes and requests by activity">
      <div class="bar-legend" aria-hidden="true"><span class="key classes"></span>Classes <span class="key requests"></span>Requests</div>
      ${rows.map((x) => `<div class="bar-row" role="row"><span role="rowheader">${esc(x.a.label)}</span>
        <span role="cell" class="bar-cell"><span class="bar classes" style="width:${(x.c / top) * 100}%"></span><span class="bar-n">${x.c} class${x.c === 1 ? '' : 'es'}</span></span>
        <span role="cell" class="bar-cell"><span class="bar requests" style="width:${(x.r / top) * 100}%"></span><span class="bar-n">${x.r} request${x.r === 1 ? '' : 's'}</span></span></div>`).join('')}
    </div>`;

    root.querySelector('#i-notes').innerHTML = disagreeing.length
      ? `<ul class="gap-list">${disagreeing.map(({ n, why }) => `
      <li><p>${(n.tags || []).map((t) => `<span class="tag">${esc(TAG_LABEL[t] || t)}</span>`).join(' ')}, but ${esc(why.join('; '))}.</p>
      ${n.text ? `<p class="muted">“${esc(n.text)}”</p>` : ''}
      <button type="button" class="btn btn-small btn-ghost" data-note="${esc(n.id)}">Show on map</button></li>`).join('')}</ul>` :
      '<p class="empty">No conflicts yet.</p>';

    if (!active) {
      return;
    }
    const counts = new Array(site.count).fill(0);
    classes.forEach((c) => (c.spot.cells || []).forEach((i) => {
      counts[i] += 1;
    }));
    mapView.showHeat(counts);
    mapView.setMarkers('notes', disagreeing.map(({ n, why }) => L.marker(mapView.toLatLng(n.x, n.y), {
      icon: pinIcon('#b3261e', '!', 'note-pin'),
      title: 'Note that disagrees with the analysis',
      alt: 'Disagreeing note',
      keyboard: true,
    }).bindPopup(`<div class="popup"><p>${(n.tags || []).map((t) => esc(TAG_LABEL[t] || t)).join(', ')}</p><p class="muted">But ${esc(why.join('; '))}.</p></div>`)));
    app.extraLegend = `<div class="legend-block"><strong>Classes using each spot</strong>
      <div class="ramp" style="background:linear-gradient(90deg,rgb(255,222,160),rgb(222,110,40),rgb(128,30,20))" aria-hidden="true"></div>
      <div class="ramp-labels"><span>1</span><span>${Math.max(1, ...counts)}</span></div>
      <p class="legend-note"><span class="pin-mini">!</span> note that disagrees</p></div>`;
    app.refreshLegend();
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-note]');
    if (btn) {
      const n = store.state.notes.find((x) => x.id === btn.dataset.note);
      if (n) {
        mapView.map.setView(mapView.toLatLng(n.x, n.y), Math.max(mapView.map.getZoom(), -0.5));
      }
    }
  });

  root.querySelector('#i-export').addEventListener('click', () => {
    const data = JSON.stringify({ exported: new Date().toISOString(), ...store.state }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'library-of-people-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  store.subscribe(() => render());

  return {
    activate() {
      active = true;
      render();
    },
    deactivate() {
      active = false;
    },
  };
}
