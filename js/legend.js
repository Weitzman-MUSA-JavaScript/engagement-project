// Map legend for whatever the current mode is

import { FILLS, SCORE_BREAKS, SCORE_FILLS, UNSCORED, PLAN_FILLS } from './tracts.js';
import { STATUS_COLORS, DEMAND_COLOR } from './input.js';

function row(fill, label) {
  return `<p class="legend-row"><span class="swatch fill" style="background-color: ${fill}"></span>${label}</p>`;
}

function dot(fill, label, opacity = 1) {
  return `<p class="legend-row"><span class="swatch dot" style="background-color: ${fill}; opacity: ${opacity}"></span>${label}</p>`;
}

function renderLegend(el, mode) {
  if (mode === 'input') {
    el.innerHTML = `
      <p class="legend-title">Stores</p>
      ${dot(STATUS_COLORS.fresh, 'Sells fresh food')}
      ${dot(STATUS_COLORS.unknown, 'Unknown', 0.35)}
      ${dot(STATUS_COLORS.none, 'No fresh food')}
      ${dot(DEMAND_COLOR, 'Store request')}
      ${row(FILLS.lila, 'Food desert tract')}`;
    return;
  }
  if (mode === 'plan') {
    el.innerHTML = `
      <p class="legend-title">Where recruitment funds can go</p>
      ${row(PLAN_FILLS.desert, 'Food desert tract')}
      ${row(PLAN_FILLS.zone, 'Opportunity Zone eligible')}
      ${row(PLAN_FILLS.closed, 'Not eligible')}
      <p class="legend-row"><span class="legend-ring"></span>1 mile reach of a new store</p>`;
    return;
  }
  if (mode === 'rank') {
    const edges = [0, ...SCORE_BREAKS, 100];
    const rows = SCORE_FILLS.map((fill, i) => row(fill, `${edges[i]} to ${edges[i + 1]}`)).reverse();
    el.innerHTML = `
      <p class="legend-title">Site score</p>
      ${rows.join('')}
      ${row(UNSCORED, 'Not scored')}
      <p class="legend-row"><span class="rank-key">1</span>Shortlist pick</p>`;
    return;
  }
  el.innerHTML = `
    <p class="legend-title">Census tracts</p>
    ${row(FILLS.lila, 'Low income and low access')}
    ${row(FILLS.la, 'Low access only')}
    ${row(FILLS.ok, 'Within reach of a store')}`;
}

export { renderLegend };
