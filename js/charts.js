// D3 pie chart. renderPie takes a container element and an
// array of series: { key, label, values: { categoryId: percent } }.
// d3 is loaded as a global from the CDN <script> tag in index.html.
import { CATEGORIES, swatchBackground } from './categories.js';
import { formatMoney, formatPct } from './format.js';

const catFill = (id) => `var(--cat-${id})`;
const catInk = (id) => `var(--on-cat-${id})`;

// ---------- Tooltip ----------

let tip;
function tooltip() {
  if (!tip) {
    tip = d3.select('body').append('div').attr('class', 'viz-tooltip').attr('aria-hidden', 'true');
  }
  return tip;
}

function showTip(event, html) {
  tooltip().html(html).classed('is-visible', true);
  moveTip(event);
}

function moveTip(event) {
  const node = tooltip().node();
  const pad = 14;
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + node.offsetWidth > window.innerWidth - 8) x = event.clientX - node.offsetWidth - pad;
  if (y + node.offsetHeight > window.innerHeight - 8) y = event.clientY - node.offsetHeight - pad;
  tooltip().style('left', `${x}px`).style('top', `${y}px`);
}

function hideTip() {
  tooltip().classed('is-visible', false);
}

function swatch(fill) {
  return `<span class="tip-swatch" style="background:${fill}"></span>`;
}

// One tooltip body listing a category's value in every series.
function categoryTip(category, series, total, highlightIndex = -1) {
  const rows = series.map((s, i) => {
    const pct = s.values[category.id] || 0;
    const money = total ? ` <span class="tip-muted">${formatMoney((pct / 100) * total)}</span>` : '';
    const label = series.length > 1 ? `${s.label}: ` : '';
    return `<div class="${i === highlightIndex ? 'tip-strong' : ''}">${label}${formatPct(pct)}${money}</div>`;
  }).join('');
  return `<div class="tip-title">${swatch(swatchBackground(category))}${category.name}</div>${rows}`;
}

// ---------- Labels inside the slices ----------

// Split a name into lines of about `max` characters, breaking between words.
function wrapWords(text, max) {
  const lines = [];
  text.split(' ').forEach((word) => {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  });
  return lines;
}

// Write the lines into a <text> element, centered on its position.
function setLines(text, lines) {
  text.selectAll('tspan').remove();
  const lineHeight = 1.15; // em
  lines.forEach((line, i) => {
    text.append('tspan')
      .attr('x', 0)
      .attr('dy', i === 0 ? `${(-(lines.length - 1) / 2) * lineHeight}em` : `${lineHeight}em`)
      .attr('class', line.strong ? 'pie-label-pct' : null)
      .text(line.text);
  });
}

function fitsInSlice(node, d, center, outer, inner = 0) {
  const box = node.getBBox();
  const pad = 2;
  const corners = [
    [box.x - pad, box.y - pad], [box.x + box.width + pad, box.y - pad],
    [box.x - pad, box.y + box.height + pad], [box.x + box.width + pad, box.y + box.height + pad],
  ];
  return corners.every(([x, y]) => {
    const px = center[0] + x;
    const py = center[1] + y;
    const dist = Math.hypot(px, py);
    if (dist > outer - pad || dist < inner + pad) return false;
    // d3 measures angles clockwise from 12 o'clock.
    let angle = Math.atan2(px, -py);
    if (angle < 0) angle += 2 * Math.PI;
    return angle >= d.startAngle && angle <= d.endAngle;
  });
}

function labelSlice(text, d, center, outer, inner, name, pct) {
  const tries = [
    [...wrapWords(name, 14).map((t) => ({ text: t })), { text: pct, strong: true }],
    [{ text: pct, strong: true }],
  ];
  for (const lines of tries) {
    setLines(text, lines);
    if (fitsInSlice(text.node(), d, center, outer, inner)) return;
  }
  text.remove();
}

function clear(el) {
  const root = d3.select(el);
  root.selectAll('*').remove();
  return root;
}

// ---------- Pie, one per series ----------

// hole: for a donut, the size of the hole as a share of the pie (0 = a full pie).
// arcLabel: curve the pie's name over its top, instead of a caption underneath.
export function renderPie(el, series, { total, hole = 0, arcLabel = false } = {}) {
  const root = clear(el);
  const width = el.clientWidth || 600;
  const cols = width < 420 ? 1 : series.length;
  const GUESS_PIE_SCALE = 1; // the guess pie's size, as a share of the room it has (lower = smaller)
  const single = series.length === 1;
  const cap = single ? Math.min(1100, window.innerHeight - 140) : 450;
  const fit = Math.min(cap, (width - (cols - 1) * 24) / cols);
  const size = Math.max(160, single ? fit * GUESS_PIE_SCALE : fit);
  const grid = root.append('div')
    .attr('class', 'pie-grid')
    .style('grid-template-columns', `repeat(${cols}, minmax(0, 1fr))`);

  series.forEach((s) => drawPie(grid, s, { size, total, hole, arcLabel }));
}

// One pie in a <figure> (with its label as the caption), added to parent.
// Room above the pie for a name curved over its top (arcLabel), in px.
const ARC_LABEL_ROOM = 34;
let arcLabelCount = 0; // gives each curve its own id

function drawPie(parent, s, { size, total, hole = 0, arcLabel = false }) {
  const outer = size / 2 - 4;
  const inner = outer * hole;
  const top = arcLabel ? ARC_LABEL_ROOM : 0; // room above the pie for its curved name
  // Labels sit 60% of the way out on a full pie, or halfway across a donut's ring.
  const labelR = hole ? (outer + inner) / 2 : outer * 0.6;
  const arc = d3.arc().innerRadius(inner).outerRadius(outer);
  const labelArc = d3.arc().innerRadius(labelR).outerRadius(labelR);
  const pie = d3.pie().sort(null).value((d) => d.value);
  const slices = CATEGORIES.map((c) => ({ category: c, value: s.values[c.id] || 0 }));
  const sum = d3.sum(slices, (d) => d.value);
  if (sum < 99.95) slices.push({ category: null, value: 100 - sum });

  const description = slices
    .filter((d) => d.category && d.value > 0)
    .map((d) => `${d.category.name} ${formatPct(d.value)}`)
    .join(', ');
  const figure = parent.append('figure').attr('class', 'pie');
  const svg = figure.append('svg')
    .attr('viewBox', `${-size / 2} ${-size / 2 - top} ${size} ${size + top}`)
    .attr('width', size)
    .attr('height', size + top)
    .attr('role', 'img')
    .attr('aria-label', `${s.label}: ${description || 'nothing allocated yet'}`);

  const arcs = pie(slices).filter((d) => d.data.value > 0);

  svg.append('g')
    .selectAll('path')
    .data(arcs)
    .join('path')
    .attr('class', 'pie-slice')
    .attr('d', arc)
    .style('fill', (d) => (d.data.category ? catFill(d.data.category.id) : 'var(--unallocated)'))
    .on('pointerenter pointermove', (event, d) => {
      if (d.data.category) {
        showTip(event, categoryTip(d.data.category, [s], total));
      } else {
        showTip(event, `<div class="tip-title">Not yet allocated</div><div>${formatPct(d.data.value)}</div>`);
      }
    })
    .on('pointerleave', hideTip);

  // Small pies (side by side on the results page) use smaller text.
  const small = size < 220;
  const labels = svg.append('g')
    .attr('class', 'pie-labels')
    .style('font-size', size < 320 ? '10px' : null);
  arcs.forEach((d) => {
    const center = labelArc.centroid(d);
    const text = labels.append('text')
      .attr('transform', `translate(${center})`)
      .style('fill', d.data.category ? catInk(d.data.category.id) : 'var(--muted)');
    const name = d.data.category ? d.data.category.name : 'Not yet allocated';
    // The gray "not yet allocated" slice only gets a label once there's a guess.
    if (!d.data.category && sum === 0) { text.remove(); return; }
    labelSlice(text, d, center, outer, inner, name, formatPct(d.data.value));
  });

  // Before anything is entered the pie is all gray
  // (The running total sits next to the pie, so it isn't repeated here.)
  if (!small && !hole && sum === 0) {
    svg.append('g').attr('class', 'pie-center')
      .append('text').attr('dy', '0.35em').text('Enter a percent');
  }

  if (arcLabel) {
    // The name, centered over the top of the pie on an arc just outside it.
    const r = outer + 10;
    const id = `pie-arc-label-${++arcLabelCount}`;
    const g = svg.append('g').attr('class', 'pie-arc-label').attr('aria-hidden', 'true');
    g.append('path')
      .attr('id', id)
      .attr('d', `M ${-r},0 A ${r},${r} 0 0 1 ${r},0`) // 9 o'clock, over the top, to 3 o'clock
      .attr('fill', 'none');
    g.append('text').append('textPath')
      .attr('href', `#${id}`)
      .attr('startOffset', '50%')
      .attr('text-anchor', 'middle')
      .text(s.label);
  } else {
    figure.append('figcaption').text(s.label);
  }
  return figure;
}

// ---------- Results: pies on a carousel ----------

// The selected pie is large in the middle; the others sit smaller to its
// sides. Click a side pie (or Tab to it and press Enter or Space) to bring
// it to the middle. onSelect(index) is told about each change, so the page can keep
// the same pie in the middle when it redraws.
export function renderPieCarousel(el, series, { total, selected = 0, onSelect } = {}) {
  const root = clear(el);
  const width = el.clientWidth || 600;
  const n = series.length;
  const size = Math.max(200, Math.min(600, width * 0.55, window.innerHeight * 0.65));
  const sideScale = 0.5; // side pies are half the size
  // How far the side pies sit from the middle: tucked partly behind the big
  // one, but never past the edge of the box. Lower 0.65 to tuck them in
  // further; at 0.75 they only touch the middle pie.
  const shift = Math.min(width / 2 - (size * sideScale) / 2, size * 0.65);

  const stage = root.append('div').attr('class', 'pie-carousel');

  const figures = series.map((s, i) => {
    const figure = drawPie(stage, s, { size, total })
      .style('width', `${size}px`)
      .style('margin-left', `${-size / 2}px`)
      .on('click', () => { if (i !== selected) select(i); })
      .on('keydown', (event) => {
        if (i !== selected && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          select(i);
        }
      });
    return figure;
  });

  // Place every pie for the current selection. offset 0 is the middle,
  // -1 the left, 1 the right.
  function place() {
    figures.forEach((figure, i) => {
      let offset = (i - selected + n) % n;
      if (offset > n / 2) offset -= n;
      const middle = offset === 0;
      // Side pies work as buttons, also from the keyboard.
      figure
        .classed('is-selected', middle)
        .attr('role', middle ? null : 'button')
        .attr('tabindex', middle ? null : 0)
        .attr('aria-label', middle ? null : `Show ${series[i].label}`)
        .style('z-index', middle ? 2 : 1)
        .style('transform', `translateX(${offset * shift}px) scale(${middle ? 1 : sideScale})`);
    });
  }

  function select(i) {
    selected = i;
    hideTip();
    place();
    if (onSelect) onSelect(i);
  }

  place();
  stage.style('height', `${d3.max(figures, (f) => f.node().offsetHeight)}px`);
  stage.node().getBoundingClientRect();
  stage.classed('is-ready', true);
}
