// Shared helpers for the four tabs: labels, small HTML builders and the
// request-matching logic used by Learn and Insights.

import { AUDIENCES, SEASONS, SLOTS } from './config.js';
import { icon } from './icons.js';
import { ACTIVITY_BY_ID, NEEDS, NEED_BY_ID, blockers, evaluate, findAreas, requiredCells } from './criteria.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;',
})[c]);

export const seasonLabel = (id) => (SEASONS.find((s) => s.id === id) || { label: id }).label;
export const slotLabel = (id) => (SLOTS.find((s) => s.id === id) || { label: id }).label;
export const audienceLabel = (id) => (AUDIENCES.find((a) => a.id === id) || { label: id }).label;
export const activityLabel = (id) => (ACTIVITY_BY_ID[id] || { label: id }).label;
export const activityColor = (id) => (ACTIVITY_BY_ID[id] || { color: '#555' }).color;

export function whenText(item) {
  if (item.date) {
    const [y, m, d] = item.date.split('-').map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const slot = SLOTS.find((s) => s.id === item.slot);
    return `${day} · ${slot ? slot.start : ''}`;
  }
  return `${seasonLabel(item.season)} · ${slotLabel(item.slot)}`;
}

export function activityTag(id) {
  return `<span class="act-tag" style="--act:${activityColor(id)}">${icon(id)}${esc(activityLabel(id))}</span>`;
}

// Radio buttons rendered as chips.
export function chipGroup(name, options, selected, legend, { hint = '' } = {}) {
  const items = options.map((o) => `
    <label class="chip">
      <input class="chip-input" type="radio" name="${name}" value="${o.id}" ${o.id === selected ? 'checked' : ''}>
      <span class="chip-label">${esc(o.label)}</span>
    </label>`).join('');
  return `<fieldset class="chip-group"><legend>${esc(legend)}</legend>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}<div class="chips">${items}</div></fieldset>`;
}

export function readRadio(root, name) {
  const el = root.querySelector(`input[name="${name}"]:checked`);
  return el ? el.value : null;
}

// Which cells are taken by other classes on the same day and time slot.
export function bookedCells(classes, date, slot, exceptId = null) {
  const set = new Set();
  classes.forEach((c) => {
    if (c.date === date && c.slot === slot && c.id !== exceptId && c.spot) {
      (c.spot.cells || []).forEach((i) => set.add(i));
    }
  });
  return set;
}

// Can the site host this request at its time, given current bookings?
export function matchRequest(site, classes, req) {
  // Requests name a season, not a day: count classes in that season and slot.
  const booked = new Set();
  classes.forEach((c) => {
    if (c.season === req.season && c.slot === req.slot && c.spot) {
      (c.spot.cells || []).forEach((i) => booked.add(i));
    }
  });
  const ctx = { slot: req.slot, booked };
  const need = requiredCells(site, req.activity, req.groupSize || 8);
  const areas = findAreas(site, evaluate(site, req.needs, ctx), need).filter((a) => !a.tooSmall);
  const served = classes.some((c) => c.activity === req.activity && c.season === req.season && c.slot === req.slot);
  return {
    areas,
    best: areas.length ? areas[0].best : null,
    served,
    unmet: areas.length === 0,
    blockers: areas.length ? [] : blockers(site, req.needs, ctx, need),
    blockerIds() {
      return this.blockers.map((b) => b.id);
    },
  };
}

export function needsSummary(needs) {
  return NEEDS.filter((n) => needs[n.id] && needs[n.id].value !== 'any')
    .map((n) => {
      const opt = n.options.find((o) => o.id === needs[n.id].value);
      return `${opt.label}${needs[n.id].must ? '' : ' (nice to have)'}`;
    }).join(' · ') || 'No special needs';
}

export function explanationList(rows) {
  return `<ul class="checks">${rows.map((r) => {
    if (r.pass === null) {
      return '';
    }
    const cls = r.pass ? 'ok' : (r.must ? 'fail' : 'miss');
    const mark = r.pass ? '✓' : '✕';
    const label = r.pass ? 'meets' : 'misses';
    return `<li class="${cls}"><span class="mark" aria-hidden="true">${mark}</span>
      <span><strong>${esc(r.option.label)}</strong><span class="sr-only"> ${label}</span> <span class="muted">${esc(r.value)} (needs ${esc(r.rule)})</span></span></li>`;
  }).join('')}</ul>`;
}

export function needLabel(id) {
  return NEED_BY_ID[id] ? NEED_BY_ID[id].label : id;
}

export function relativeTime(ms) {
  const d = Math.round((Date.now() - ms) / 86400000);
  if (d <= 0) {
    return 'today';
  }
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
