// Teach tab: a host describes a class and the map filters the site, live,
// down to candidate areas that meet the class's needs at that time.

import { AUDIENCES, DEFAULT_DAYS_AHEAD, SLOTS, seasonOf } from './config.js';
import { addDays, isoDate, me } from './me.js';
import {
  ACTIVITIES, ACTIVITY_BY_ID, NEEDS, STATUS, capacity, defaultNeeds, evaluate, explainCell,
  findAreas, footprint, requiredCells,
} from './criteria.js';
import { pinIcon } from './mapview.js';
import { icon } from './icons.js';
import {
  activityLabel, activityTag, bookedCells, chipGroup, esc, explanationList, needLabel, needsSummary,
  readRadio, seasonLabel, slotLabel, whenText,
} from './ui.js';

// First date from today that falls in a season.
function nextDateIn(season) {
  for (let k = 1; k < 370; k += 1) {
    const d = isoDate(addDays(new Date(), k));
    if (seasonOf(d) === season) {
      return d;
    }
  }
  return isoDate(new Date());
}

export function init(app, root) {
  const { site, store, mapView } = app;
  const s = {
    activity: 'pottery',
    groupSize: 10,
    audience: 'everyone',
    date: isoDate(addDays(new Date(), DEFAULT_DAYS_AHEAD)),
    season: 'winter',
    slot: 'morning',
    needs: defaultNeeds('pottery'),
    status: null,
    areas: [],
    target: 1,
    selection: null,
    active: false,
  };

  const STEPS = ['What', 'When', 'Needs', 'Where', 'Post'];
  const SHOW = 5; // candidate places listed and pinned
  let step = 0;

  root.innerHTML = `
    <h2>Host a class</h2>
    <ol class="wizard-steps" aria-label="Steps">
      ${STEPS.map((name, k) => `<li><button type="button" class="wizard-step" data-goto="${k}"><span class="wizard-n" aria-hidden="true">${k + 1}</span>${name}</button></li>`).join('')}
    </ol>
    <form id="teach-form" class="wizard" novalidate>
      <section class="wstep" data-step="0" aria-labelledby="t-h0">
        <h3 id="t-h0">What will you teach?</h3>
        <fieldset class="activity-grid">
          <legend class="sr-only">Activity</legend>
          ${ACTIVITIES.map((a) => `
            <label class="activity-card" style="--act:${a.color}">
              <input class="chip-input" type="radio" name="t-activity" value="${a.id}" ${a.id === s.activity ? 'checked' : ''}>
              <span class="act-icon">${icon(a.id)}</span><span>${esc(a.label)}</span>
            </label>`).join('')}
        </fieldset>
        <div class="row">
          <label class="field small">People
            <input type="number" name="t-size" min="2" max="150" value="${s.groupSize}" inputmode="numeric">
          </label>
          ${chipGroup('t-audience', AUDIENCES, s.audience, 'For')}
        </div>
      </section>

      <section class="wstep" data-step="1" aria-labelledby="t-h1" hidden>
        <h3 id="t-h1">When?</h3>
        <label class="field small">Date
          <input type="date" name="t-date" value="${s.date}" min="${isoDate(new Date())}" required>
        </label>
        ${chipGroup('t-slot', SLOTS, s.slot, 'Time')}
        <p class="hint">Places other classes have booked at this time are shown as Taken.</p>
      </section>

      <section class="wstep" data-step="2" aria-labelledby="t-h2" hidden>
        <h3 id="t-h2">What does the place need?</h3>
        <p class="hint" id="t-needs-hint"></p>
        <div id="t-needs" class="needs"></div>
      </section>

      <section class="wstep" data-step="3" aria-labelledby="t-h3" hidden>
        <h3 id="t-h3">Pick a place</h3>
        <p class="hint">The best ${SHOW} places, or tap anywhere coloured on the map.</p>
        <div id="t-areas"></div>
        <div id="t-spot" aria-live="polite"></div>
      </section>

      <section class="wstep" data-step="4" aria-labelledby="t-h4" hidden>
        <h3 id="t-h4">Name it and post</h3>
        <label class="field">Title
          <input type="text" name="t-title" maxlength="80" autocomplete="off" aria-describedby="t-title-err">
        </label>
        <p class="field-error" id="t-title-err"></p>
        <label class="field">Host <span class="muted">(optional)</span>
          <input type="text" name="t-host" maxlength="60" autocomplete="off" placeholder="e.g. community potter">
        </label>
        <label class="field">Notes <span class="muted">(optional)</span>
          <textarea name="t-desc" rows="2" maxlength="300"></textarea>
        </label>
        <div id="t-summary" class="summary-card"></div>
      </section>

      <div class="wizard-bar">
        <p class="wizard-result" id="t-count" aria-live="polite"></p>
        <p class="field-error" id="t-step-err"></p>
        <div class="wizard-nav">
          <button type="button" class="btn btn-ghost" id="t-back">Back</button>
          <button type="button" class="btn btn-primary" id="t-next">Next</button>
        </div>
      </div>
    </form>`;

  const form = root.querySelector('#teach-form');
  const needsEl = root.querySelector('#t-needs');
  const backBtn = root.querySelector('#t-back');
  const nextBtn = root.querySelector('#t-next');
  const stepErr = root.querySelector('#t-step-err');

  function goTo(k, { focus = true } = {}) {
    step = Math.max(0, Math.min(STEPS.length - 1, k));
    form.querySelectorAll('.wstep').forEach((sec) => {
      sec.hidden = Number(sec.dataset.step) !== step;
    });
    root.querySelectorAll('.wizard-step').forEach((btn) => {
      const n = Number(btn.dataset.goto);
      btn.classList.toggle('done', n < step);
      if (n === step) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
    backBtn.hidden = step === 0;
    nextBtn.textContent = step === STEPS.length - 1 ? 'Post class' : `Next: ${STEPS[step + 1]}`;
    stepErr.textContent = '';
    if (focus) {
      root.querySelector(`#t-h${step}`).setAttribute('tabindex', '-1');
      root.querySelector(`#t-h${step}`).focus({ preventScroll: true });
      root.querySelector('.wizard-steps').scrollIntoView({ block: 'nearest' });
    }
    renderCount();
  }

  function renderNeeds() {
    root.querySelector('#t-needs-hint').textContent = `Set for ${activityLabel(s.activity).toLowerCase()}. Turn on Required for anything you can't do without.`;
    needsEl.innerHTML = NEEDS.map((n) => {
      const cur = s.needs[n.id];
      return `
        <fieldset class="need-row" data-need="${n.id}">
          <legend class="need-name"><span class="need-icon">${icon(n.id)}</span>${esc(n.label)}</legend>
          <label class="req-switch"><input class="req-input" type="checkbox" role="switch" name="must-${n.id}" ${cur.must ? 'checked' : ''} ${cur.value === 'any' ? 'disabled' : ''}><span class="switch-track" aria-hidden="true"></span>Required</label>
          <div class="chips need-opts">
            ${n.options.map((o) => `
              <label class="chip"><input class="chip-input" type="radio" name="need-${n.id}" value="${o.id}" ${o.id === cur.value ? 'checked' : ''}><span class="chip-label chip-sm">${esc(o.label)}</span></label>`).join('')}
          </div>
        </fieldset>`;
    }).join('');
  }

  function readForm() {
    s.groupSize = Math.min(150, Math.max(2, parseInt(form.elements['t-size'].value, 10) || 10));
    s.audience = readRadio(form, 't-audience');
    s.date = form.elements['t-date'].value || s.date;
    s.season = seasonOf(s.date);
    s.slot = readRadio(form, 't-slot');
    NEEDS.forEach((n) => {
      const value = readRadio(form, `need-${n.id}`);
      const mustBox = form.elements[`must-${n.id}`];
      mustBox.disabled = value === 'any';
      if (value === 'any') {
        mustBox.checked = false;
      }
      s.needs[n.id] = { value, must: value !== 'any' && mustBox.checked };
    });
  }

  let pending = false;
  function scheduleUpdate() {
    if (pending) {
      return;
    }
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      readForm();
      recompute();
    });
  }

  const shownAreas = () => s.shown || [];

  // Places worth showing: big enough for the group, not tiny fragments and
  // not right next to each other. They are lettered A, B, C...
  function pickShown() {
    const ok = s.areas.filter((a) => !a.tooSmall);
    const min = Math.max(s.target * 2, 4);
    const big = ok.filter((a) => a.size >= min);
    // Skip places right next to one already listed, so pins don't overlap.
    const gap = (site.units === 'm' ? 60 : 200) ** 2;
    const picked = [];
    for (const a of big.length ? big : ok) {
      const [x, y] = site.center(a.best);
      if (picked.every((p) => {
        const [px, py] = site.center(p.best);
        return (px - x) ** 2 + (py - y) ** 2 > gap;
      })) {
        picked.push(a);
      }
      if (picked.length === SHOW) {
        break;
      }
    }
    s.areas.forEach((a) => {
      a.label = null;
    });
    picked.forEach((a, k) => {
      a.label = 'ABCDE'.at(k);
    });
    return picked;
  }

  const roomText = (cells) => {
    const n = capacity(site, s.activity, cells);
    return n >= 150 ? 'room for 150+' : `room for ~${n}`;
  };
  const fitText = (a) => (a.fullShare > 0.99 ? 'great fit' : 'OK fit');

  function renderCount() {
    const el = root.querySelector('#t-count');
    if (!s.status) {
      return;
    }
    const shown = shownAreas();
    if (s.selection) {
      el.innerHTML = `<strong>${s.selection.area ? `Area ${s.selection.area}` : 'Your spot'} picked</strong> · ${esc(site.describe(s.selection.cell))}`;
    } else if (shown.length) {
      el.innerHTML = `<strong>${shown.length} good place${shown.length === 1 ? '' : 's'}</strong> for ${s.groupSize} people`;
    } else {
      el.innerHTML = '<strong>No place fits.</strong> Turn off a Required need.';
    }
    el.classList.toggle('none', !shown.length && !s.selection);
  }

  function recompute() {
    const booked = bookedCells(store.state.classes, s.date, s.slot);
    s.status = evaluate(site, s.needs, { slot: s.slot, booked });
    s.target = requiredCells(site, s.activity, s.groupSize);
    s.areas = findAreas(site, s.status, s.target);
    s.shown = pickShown();

    if (s.selection) {
      const still = s.selection.cells.every((c) => s.status[c] === STATUS.FULL || s.status[c] === STATUS.PARTIAL);
      if (!still || s.selection.cells.length < s.target) {
        s.selection = null;
      }
    }
    if (s.active) {
      drawMap();
    }
    renderAreas();
    renderSpot();
    renderSummary();
    renderCount();
  }

  function drawMap() {
    app.setAnalysisSlot(s.slot);
    mapView.showStatus(s.status);
    mapView.setMarkers('areas', shownAreas().map((a) => L.marker(mapView.cellLatLng(a.best), {
      icon: pinIcon('#111', a.label, 'area-pin'),
      title: `Area ${a.label}`,
      alt: `Area ${a.label}`,
      keyboard: true,
    }).on('click', () => selectSpot(a.best))));
    // Classes already booked at this time, so hosts see what is taken.
    mapView.setMarkers('classes', store.state.classes
      .filter((c) => c.date === s.date && c.slot === s.slot && c.spot)
      .map((c) => L.marker(mapView.toLatLng(c.spot.x, c.spot.y), {
        icon: pinIcon('#ff40a0', icon(c.activity), 'act-pin'),
        title: `Taken: ${c.title}`,
        alt: `Taken: ${c.title}`,
        keyboard: true,
      }).bindPopup(`<div class="popup"><p class="popup-kicker">Taken at this time</p>${activityTag(c.activity)}<h4>${esc(c.title)}</h4><p class="muted">${esc(c.host || '')}</p></div>`)));
    mapView.showSelection(s.selection ? s.selection.cells : null);
    mapView.setMarkers('pick', s.selection ?
        [L.marker(mapView.cellLatLng(s.selection.cell), { icon: pinIcon(ACTIVITY_BY_ID[s.activity].color, icon(s.activity), 'pick-pin act-pin'), title: 'Your class', keyboard: false })] :
        []);
  }

  function renderAreas() {
    const box = root.querySelector('#t-areas');
    const shown = shownAreas();
    if (!shown.length) {
      const blocking = NEEDS.filter((n) => s.needs[n.id].must && s.needs[n.id].value !== 'any').map((n) => n.label.toLowerCase());
      box.innerHTML = `
        <div class="notice">
          <p>No place fits ${esc(blocking.join(' + ') || 'these needs')} at this time. Go back to Needs and turn off a Required need, or tell the design team.</p>
          <button type="button" class="btn btn-small" id="t-record">Tell the design team</button>
        </div>`;
      box.querySelector('#t-record').addEventListener('click', recordUnmet);
      return;
    }
    box.innerHTML = `<ul class="area-list">${shown.map((a) => `
      <li><button type="button" class="area-btn ${s.selection && a.cells.includes(s.selection.cell) ? 'selected' : ''}" data-best="${a.best}">
        <span class="area-letter" aria-hidden="true">${a.label}</span>
        <span class="area-text"><strong>Area ${a.label}</strong> · ${roomText(a.size)}<br><span class="muted">${esc(site.describe(a.best))} · ${fitText(a)}</span></span>
      </button></li>`).join('')}</ul>`;
    box.querySelectorAll('.area-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectSpot(Number(btn.dataset.best)));
    });
  }

  function selectSpot(cell) {
    const cells = footprint(site, cell, s.status, s.target);
    if (cells.length < s.target) {
      app.toast('Not enough room here for the group.', 'warn');
      return;
    }
    const area = s.areas.find((a) => a.cells.includes(cell));
    s.selection = { cell, cells, area: area ? area.label : null, areaSize: area ? area.size : cells.length };
    if (s.active) {
      drawMap();
    }
    renderAreas();
    renderSpot();
    renderSummary();
    renderCount();
    stepErr.textContent = '';
    if (step < 3) {
      goTo(3, { focus: false });
    }
  }

  function renderSpot() {
    const box = root.querySelector('#t-spot');
    if (!s.selection) {
      box.innerHTML = '';
      return;
    }
    const rows = explainCell(site, s.selection.cell, s.needs, s.slot);
    box.innerHTML = `
      <div class="spot-card">
        <p><strong>${s.selection.area ? `Area ${s.selection.area}` : 'Your spot'}</strong> · ${roomText(s.selection.areaSize)} · <span class="muted">${esc(site.describe(s.selection.cell))}</span></p>
        <p class="muted">Your class of ${s.groupSize} uses the marked patch.</p>
        ${explanationList(rows)}
      </div>`;
  }

  function renderSummary() {
    const box = root.querySelector('#t-summary');
    let where = '<em>no place yet</em>';
    if (s.selection) {
      where = s.selection.area ? `area ${s.selection.area}` : 'your spot';
    }
    box.innerHTML = `
      <p><strong>${esc(activityLabel(s.activity))}</strong> · ${s.groupSize} people · ${esc(whenText(s))} · ${where}</p>`;
  }

  function popupWhyNot(cell, latlng) {
    if (cell < 0) {
      return;
    }
    let body;
    if (s.status[cell] === STATUS.BOOKED) {
      const c = store.state.classes.find((x) => x.date === s.date && x.slot === s.slot && x.spot && (x.spot.cells || []).includes(cell));
      body = `<p class="popup-kicker">Already booked</p>${c ? `${activityTag(c.activity)}<h4>${esc(c.title)}</h4><p class="muted">${esc(c.host || '')}</p>` : ''}`;
    } else if (s.status[cell] > STATUS.FAIL) {
      body = '<p class="popup-kicker">Not enough room here</p>';
    } else {
      body = `<p class="popup-kicker">Doesn't fit</p>${explanationList(explainCell(site, cell, s.needs, s.slot))}`;
    }
    L.popup({ maxWidth: 300 }).setLatLng(latlng).setContent(`<div class="popup">${body}</div>`).openOn(mapView.map);
  }

  async function recordUnmet() {
    readForm();
    const user = await app.requireAuth('Sign in to send this to the design team.');
    if (!user) {
      return;
    }
    await store.add('requests', {
      userId: user.uid,
      source: 'host',
      activity: s.activity,
      season: s.season,
      slot: s.slot,
      audience: s.audience,
      groupSize: s.groupSize,
      needs: s.needs,
      note: form.elements['t-title'].value.trim().slice(0, 200),
    });
    app.toast('Recorded. The design team will see it under Insights.');
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 't-activity') {
      s.activity = e.target.value;
      s.needs = defaultNeeds(s.activity);
      s.selection = null;
      renderNeeds();
    }
    scheduleUpdate();
  });
  form.addEventListener('input', (e) => {
    if (e.target.name === 't-size') {
      scheduleUpdate();
    }
    if (e.target.name === 't-title') {
      root.querySelector('#t-title-err').textContent = '';
      e.target.removeAttribute('aria-invalid');
    }
  });

  backBtn.addEventListener('click', () => goTo(step - 1));
  nextBtn.addEventListener('click', () => {
    if (step === STEPS.length - 1) {
      form.requestSubmit();
      return;
    }
    if (step === 3 && !s.selection) {
      stepErr.textContent = shownAreas().length ? 'Pick a place first.' : 'No place fits yet. Go back and change a need.';
      return;
    }
    goTo(step + 1);
  });
  root.querySelectorAll('.wizard-step').forEach((btn) => {
    btn.addEventListener('click', () => goTo(Number(btn.dataset.goto)));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (step !== STEPS.length - 1) {
      return;
    }
    readForm();
    const titleEl = form.elements['t-title'];
    const title = titleEl.value.trim();
    if (!s.selection) {
      goTo(3);
      stepErr.textContent = 'Pick a place first.';
      return;
    }
    if (!title) {
      titleEl.setAttribute('aria-invalid', 'true');
      root.querySelector('#t-title-err').textContent = 'Give the class a short title.';
      titleEl.focus();
      return;
    }
    const user = await app.requireAuth('Sign in to post your class.');
    if (!user) {
      return;
    }
    const [x, y] = site.center(s.selection.cell);
    const submitBtn = nextBtn;
    submitBtn.disabled = true;
    try {
      const newId = await store.add('classes', {
        activity: s.activity,
        title: title.slice(0, 80),
        host: (form.elements['t-host'].value.trim() || user.name).slice(0, 60),
        description: form.elements['t-desc'].value.trim().slice(0, 300),
        groupSize: s.groupSize,
        audience: s.audience,
        date: s.date,
        season: s.season,
        slot: s.slot,
        needs: s.needs,
        spot: { cell: s.selection.cell, cells: s.selection.cells, x, y, area: s.selection.area },
        joined: 0,
        ownerId: user.uid,
      });
      await app.classPosted({ title, date: s.date, slot: s.slot, ownerId: user.uid });
      app.toast(`Posted "${title}". It's on your list.`);
      form.elements['t-title'].value = '';
      form.elements['t-desc'].value = '';
      s.selection = null;
      goTo(0, { focus: false });
      app.showTab('learn', { part: 'join', focus: newId });
    } catch (err) {
      console.error(err);
      app.toast('Could not save the class. Check your connection and try again.', 'warn');
    } finally {
      submitBtn.disabled = false;
    }
  });

  store.subscribe(() => {
    if (s.active) {
      recompute();
    }
  });

  renderNeeds();
  goTo(0, { focus: false });

  return {
    activate(options = {}) {
      s.active = true;
      app.statusLegend = true;
      const pre = options.prefill;
      if (pre) {
        s.activity = pre.activity;
        s.needs = JSON.parse(JSON.stringify(pre.needs || defaultNeeds(pre.activity)));
        s.selection = null;
        form.querySelector(`input[name="t-activity"][value="${pre.activity}"]`).checked = true;
        form.elements['t-size'].value = pre.groupSize || 10;
        form.elements['t-date'].value = nextDateIn(pre.season);
        form.querySelector(`input[name="t-slot"][value="${pre.slot}"]`).checked = true;
        form.querySelector(`input[name="t-audience"][value="${pre.audience || 'everyone'}"]`).checked = true;
        renderNeeds();
        goTo(3, { focus: false });
        app.toast(`Filled in from a request: ${activityLabel(pre.activity)}, ${seasonLabel(pre.season).toLowerCase()} ${slotLabel(pre.slot).toLowerCase()}.`);
      }
      readForm();
      recompute();
    },
    deactivate() {
      s.active = false;
    },
    onMapClick(cell, latlng) {
      if (cell < 0 || !s.status) {
        return;
      }
      const st = s.status[cell];
      if (st === STATUS.FULL || st === STATUS.PARTIAL) {
        const cells = footprint(site, cell, s.status, s.target);
        if (cells.length >= s.target) {
          selectSpot(cell);
          return;
        }
      }
      popupWhyNot(cell, latlng);
    },
    needLabel,
  };
}
