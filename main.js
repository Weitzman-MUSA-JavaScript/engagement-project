import {
  CATEGORIES,
  CATEGORY_IDS,
  GROUPS,
  SERIES,
  emptyPercents,
  normalizeTo100,
  sumPercents,
  swatchBackground,
} from './js/categories.js';
import { loadBudget } from './js/budget.js';
import { renderPie, renderPieCarousel } from './js/charts.js';
import { formatMoney, formatPct, formatPct1, formatSignedPoints } from './js/format.js';
import { averageGuesses, loadGuesses, loadMyGuess, saveGuess, startAnalytics, usingFirestore } from './js/store.js';

const state = {
  budget: null,
  guess: emptyPercents(),
  results: null, // { guess, average, actual, count }
  resultsPie: 'actual', // which pie is in the middle of the results carousel
};

const $ = (selector) => document.querySelector(selector);

const CAPTIONS = {
  results: 'Click a pie to bring it to the middle.',
};

// ---------- Guess page ----------

function buildInputs() {
  const container = $('#category-inputs');
  container.innerHTML = '';
  const lists = {};
  GROUPS.forEach((group) => {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'category-group';
    fieldset.innerHTML = `<legend>${group.name}</legend><ol class="category-list"></ol>`;
    container.append(fieldset);
    lists[group.id] = fieldset.querySelector('ol');
  });

  CATEGORIES.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'category-row';
    li.innerHTML = `
      <div class="category-text">
        <label for="pct-${c.id}" class="category-name"><span class="category-swatch" style="background: ${swatchBackground(c)}" aria-hidden="true"></span>${c.name}</label>
        <p id="desc-${c.id}" class="category-desc">${c.description}</p>
      </div>
      <div class="category-controls">
        <span class="pct-field">
          <input type="number" id="pct-${c.id}" inputmode="decimal" min="0" max="100" step="0.01" value="0"
            aria-describedby="desc-${c.id} dollars-${c.id}">
          <span aria-hidden="true">%</span>
        </span>
        <output id="dollars-${c.id}" class="category-dollars" for="pct-${c.id}">$0</output>
      </div>`;
    lists[c.group].append(li);

    // Update the dollar amount and chart as they type; when they leave the
    // box, tidy the value (e.g. 120 → 100).
    const number = li.querySelector(`#pct-${c.id}`);
    number.addEventListener('input', () => setGuess(c.id, number.value, { fromNumber: true }));
    number.addEventListener('change', () => {
      number.value = state.guess[c.id];
    });
    // Clicking into a box that says 0 empties it, so you can type straight
    // away; leaving it empty puts the 0 back.
    number.addEventListener('focus', () => {
      if (Number(number.value) === 0) number.value = '';
    });
    number.addEventListener('blur', () => {
      if (number.value === '') number.value = state.guess[c.id];
    });
  });
}

function clampPct(raw) {
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(100, Math.max(0, n)) * 100) / 100;
}

function setGuess(id, raw, { fromNumber = false } = {}) {
  state.guess[id] = clampPct(raw);
  syncRow(id, { skipNumber: fromNumber });
  updateGuessSummary();
  renderGuessChart();
}

function syncRow(id, { skipNumber = false } = {}) {
  const value = state.guess[id];
  if (!skipNumber) $(`#pct-${id}`).value = value;
  $(`#dollars-${id}`).textContent = state.budget ? formatMoney((value / 100) * state.budget.total) : '';
}

function isComplete() {
  return Math.abs(sumPercents(state.guess) - 100) < 0.005;
}

function updateGuessSummary() {
  const total = Math.round(sumPercents(state.guess) * 100) / 100;
  const fill = $('#total-meter-fill');
  fill.style.width = `${Math.min(100, total)}%`;
  fill.classList.toggle('is-over', total > 100);
  fill.classList.toggle('is-done', isComplete());

  const status = $('#total-status');
  const dollars = state.budget ? ` (${formatMoney((total / 100) * state.budget.total)} of ${formatMoney(state.budget.total)})` : '';
  if (isComplete()) {
    status.textContent = `100% allocated${dollars}. Ready to submit!`;
  } else if (total > 100) {
    status.textContent = `${formatPct(total)} allocated. That’s ${formatPct(total - 100)} too much. Take some away, or scale your guess to 100%.`;
  } else {
    status.textContent = `${formatPct(total)} allocated${dollars}. ${formatPct(100 - total)} left to go`;
  }

  $('#submit-button').disabled = !isComplete();
  $('#scale-button').disabled = total === 0 || isComplete();
}

// The guess pie is a donut, with its title in the hole. DONUT_HOLE is the
// hole's size as a share of the donut: raise it for a thinner ring and more
// room for the title.
const DONUT_HOLE = 0.45;

// Center the title in the donut's hole, sized to fit inside it. If the hole
// is too small to read it there (e.g. on phones), leave it above the donut.
function placePieTitle() {
  const title = $('.pie-title');
  const svg = $('#guess-chart svg');
  if (!title || !svg) return;
  const body = title.parentElement.getBoundingClientRect();
  const pie = svg.getBoundingClientRect();
  const hole = (pie.width / 2 - 4) * DONUT_HOLE; // the hole's radius
  const inside = hole >= 95;
  title.classList.toggle('is-inside', inside);
  if (!inside) {
    title.removeAttribute('style');
    return;
  }
  // A box about 1.5 radii wide fits inside the circle with room to spare.
  Object.assign(title.style, {
    left: `${pie.left - body.left + pie.width / 2}px`,
    top: `${pie.bottom - body.top - pie.width / 2}px`, // the pie is the square at the bottom of the svg
    width: `${hole * 1.5}px`,
    fontSize: `${Math.min(22, hole * 0.115)}px`,
  });
}

function renderGuessChart() {
  renderPie($('#guess-chart'), [{ key: 'guess', label: SERIES.guess, values: state.guess }], {
    total: state.budget?.total,
    hole: DONUT_HOLE,
    arcLabel: true, // "Your guess" curved over the top
  });
  placePieTitle();
  keepPieAboveRiver(); // the pie's height may have changed
}

async function submitGuess(event) {
  event.preventDefault();
  if (!isComplete()) return;
  const button = $('#submit-button');
  const error = $('#submit-error');
  button.disabled = true;
  button.textContent = 'Submitting…';
  error.hidden = true;
  try {
    await saveGuess(state.guess);
    window.location.hash = 'results';
  } catch (err) {
    console.error(err);
    error.textContent = 'Sorry, your guess couldn’t be saved. Check your connection and try again.';
    error.hidden = false;
  } finally {
    button.textContent = 'Submit my guess';
    button.disabled = !isComplete();
  }
}

// ---------- Results page ----------

async function showResults() {
  const myGuess = loadMyGuess();
  if (!myGuess) {
    window.location.hash = 'guess';
    return;
  }
  const actual = state.budget.percents;
  state.results = { guess: myGuess, actual, average: null, count: 0 };
  renderResults();

  try {
    const guesses = await loadGuesses();
    state.results.average = averageGuesses(guesses);
    state.results.count = guesses.length;
  } catch (err) {
    console.error(err);
    $('#average-note').textContent = 'The average voter’s guess couldn’t be loaded right now. Try reloading the page.';
  }
  renderResults();
}

function resultSeries() {
  const { guess, average, actual } = state.results;
  const list = [{ key: 'guess', label: SERIES.guess, values: guess }];
  if (average) list.push({ key: 'average', label: SERIES.average, values: average });
  list.push({ key: 'actual', label: SERIES.actual, values: actual });
  return list;
}

function renderResults() {
  const { guess, average, actual, count } = state.results;

  // The average voter column only says something once others have guessed.
  $('#results-table').classList.toggle('no-average', !(average && count > 1));

  // Comparison table (also the accessible view of every chart), one block
  // per group, in the same order as the guess form.
  const tbody = $('#results-table tbody');
  tbody.innerHTML = '';
  const groupIds = [...new Set(CATEGORIES.map((c) => c.group))];
  groupIds.forEach((groupId) => {
    const group = GROUPS.find((g) => g.id === groupId);
    const head = document.createElement('tr');
    head.className = 'group-row';
    head.innerHTML = `<th scope="colgroup" colspan="5">${group.name}</th>`;
    tbody.append(head);

    CATEGORIES.filter((c) => c.group === groupId).forEach((c) => {
      const diff = guess[c.id] - actual[c.id];
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <th scope="row"><span class="category-swatch" style="background: ${swatchBackground(c)}" aria-hidden="true"></span>${c.name}</th>
        <td>${formatPct1(guess[c.id])}</td>
        <td class="col-average">${average ? formatPct1(average[c.id]) : '–'}</td>
        <td><span class="actual-pct">${formatPct1(actual[c.id])}</span><span class="actual-dollars">${formatMoney(state.budget.amounts[c.id])}</span></td>
        <td>${formatSignedPoints(diff)}<span class="visually-hidden"> points ${diff >= 0 ? 'over' : 'under'}</span></td>`;
      tbody.append(tr);
    });
  });

  if (average) {
    $('#average-note').textContent =
      `The average voter’s guess is the mean of ${count.toLocaleString('en-US')} ` +
      `${count === 1 ? 'guess' : 'guesses'} submitted through this tool, including yours` +
      `${usingFirestore ? '' : ' (demo mode: only guesses made in this browser)'}.`;
  }

  renderResultsChart();
}

function renderResultsChart() {
  if (!state.results) return;
  $('#results-chart-caption').textContent = CAPTIONS.results;
  const series = resultSeries();
  const selected = Math.max(0, series.findIndex((s) => s.key === state.resultsPie));
  renderPieCarousel($('#results-chart'), series, {
    total: state.budget.total,
    selected,
    onSelect: (i) => {
      state.resultsPie = series[i].key;
      renderPieNote();
    },
  });
  renderPieNote();
}

// The little note under the pies, about whichever one is in the middle.
function renderPieNote() {
  const { guess, average, actual, count } = state.results;
  const short = (v) => `${Math.round(v * 10) / 10}%`; // 50%, 0.2%
  // The category where two pies differ the most.
  const biggestGap = (a, b) => CATEGORIES.reduce((best, c) =>
    (Math.abs(a[c.id] - b[c.id]) > Math.abs(a[best.id] - b[best.id]) ? c : best));
  // How much of the pie two splits share: 100% means identical.
  const overlap = (a, b) => CATEGORIES.reduce((sum, c) => sum + Math.min(a[c.id], b[c.id]), 0);

  let text;
  // Before the average loads, its pie isn't there and the carousel shows yours.
  const key = average || state.resultsPie !== 'average' ? state.resultsPie : 'guess';
  if (key === 'guess') {
    const c = biggestGap(guess, actual);
    text = Math.abs(guess[c.id] - actual[c.id]) < 0.5
      ? 'You were within half a point of the actual budget in every category. Wow!'
      : `You gave ${c.name} ${guess[c.id] === 0 ? 'nothing' : short(guess[c.id])}. ` +
        `It actually gets ${short(actual[c.id])}.`;
  } else if (key === 'average') {
    if (count <= 1) {
      text = 'You’re the only guess so far, so the average voter is… you!';
    } else {
      const c = biggestGap(guess, average);
      text = `Your guess matches the average voter’s on <strong>${short(overlap(guess, average))}</strong> of the budget. ` +
        `You disagree most about ${c.name}: you said ${short(guess[c.id])}, they said ${short(average[c.id])}.`;
    }
  } else {
    const right = overlap(guess, actual);
    text = `You put ${short(right)}of the budget in the right place, ` +
      `and ${short(100 - right)} in the wrong place.`;
  }

  const note = $('#pie-note');
  if (note.dataset.text !== text) {
    note.dataset.text = text;
    $('#pie-note-text').innerHTML = text;
    // Replay the little pop each time the note changes.
    note.classList.remove('is-popping');
    void note.offsetWidth;
    note.classList.add('is-popping');
  }
  drawSquiggle(note); // every time: the note's size may have changed
}

// A squiggly outline around a box: a pill shape that bulges in and out in
// evenly spaced, same-sized lumps (blob tall, one every `lump` pixels), with
// small ripples on top (amp tall, every `wave` pixels). Raise blob for a
// lumpier shape, lump for fewer, wider lumps, or lower radius for squarer corners.
function drawSquiggle(box, { blob = 10, lump = 25, amp = 3, wave = 15, radius = Infinity, pad = 2 } = {}) {
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  if (!w || !h) return;
  const r = Math.min(radius, h / 2, w / 2);
  const [x0, y0, x1, y1] = [pad, pad, pad + w, pad + h];
  const sideW = w - 2 * r;
  const sideH = h - 2 * r;
  const arc = (Math.PI * r) / 2;
  // The edge, clockwise from the top-left, as pieces of
  // [length, (distance along it) => [x, y, outward normal x, normal y]].
  const corner = (cx, cy, start) => (s) => {
    const a = start + s / r;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)];
  };
  const pieces = [
    [sideW, (s) => [x0 + r + s, y0, 0, -1]],
    [arc, corner(x1 - r, y0 + r, -Math.PI / 2)],
    [sideH, (s) => [x1, y0 + r + s, 1, 0]],
    [arc, corner(x1 - r, y1 - r, 0)],
    [sideW, (s) => [x1 - r - s, y1, 0, 1]],
    [arc, corner(x0 + r, y1 - r, Math.PI / 2)],
    [sideH, (s) => [x0, y1 - r - s, -1, 0]],
    [arc, corner(x0 + r, y0 + r, Math.PI)],
  ];
  const perimeter = pieces.reduce((sum, [length]) => sum + length, 0);
  // Whole numbers of lumps and ripples, so the ends meet.
  const lumps = Math.max(4, Math.round(perimeter / lump));
  const waves = Math.max(8, Math.round(perimeter / wave));
  const points = [];
  let walked = 0;
  pieces.forEach(([length, at]) => {
    for (let s = 0; s < length; s += 2) {
      const [x, y, nx, ny] = at(s);
      const t = (2 * Math.PI * (walked + s)) / perimeter; // 0 to 2π once round
      const off = blob * Math.sin(lumps * t) + amp * Math.sin(waves * t);
      points.push(`${(x + nx * off).toFixed(1)},${(y + ny * off).toFixed(1)}`);
    }
    walked += length;
  });

  let svg = box.querySelector('.pie-note-squiggle');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'pie-note-squiggle');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    box.prepend(svg);
  }
  svg.setAttribute('width', w + 2 * pad);
  svg.setAttribute('height', h + 2 * pad);
  svg.style.left = `${-pad}px`;
  svg.style.top = `${-pad}px`;
  svg.querySelector('path').setAttribute('d', `M${points.join('L')}Z`);
}

// ---------- Routing, resize ----------

function route() {
  const onResults = window.location.hash === '#results';
  $('#guess-page').hidden = onResults;
  $('#results-page').hidden = !onResults;
  document.body.classList.toggle('on-results', onResults); // shows the curved results heading
  $('#already-submitted').hidden = !loadMyGuess();
  if (onResults) {
    showResults();
    $('#results-heading').focus();
  } else {
    renderGuessChart();
  }
}

function observeResize() {
  let frame;
  let lastWidth = 0;
  const observer = new ResizeObserver((entries) => {
    const width = Math.round(entries[0].contentRect.width);
    if (width === lastWidth) return;
    lastWidth = width;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!$('#results-page').hidden) renderResultsChart();
      else renderGuessChart();
    });
  });
  observer.observe($('#main'));
}

// The guess pie sticks to the top of the window while you scroll, but stops
// just above the footer river image, so the running total under the pie
// never ends up on top of the river. The river fades in from transparent at
// its top: RIVER_FADE is how much of it (0 to 1) the pie may still overlap.
// Raise it to let the pie ride further down, lower it to stop sooner.
const RIVER_FADE = 0.15;
const STICKY_TOP = 16; // the gap above the pie while it sticks, in px

function keepPieAboveRiver() {
  const chart = $('.guess-chart');
  const river = $('.footer-river');
  if (!chart || !river || $('#guess-page').hidden) return;
  const box = river.getBoundingClientRect();
  const riverStart = box.top + box.height * RIVER_FADE;
  // Stick where it normally would, or higher if the river is coming up.
  chart.style.top = `${Math.min(STICKY_TOP, riverStart - chart.offsetHeight - STICKY_TOP)}px`;
}

function observeScroll() {
  let frame;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(keepPieAboveRiver);
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update); // once the river image has its height
  update();
}

async function init() {
  buildInputs();
  updateGuessSummary();

  $('#guess-form').addEventListener('submit', submitGuess);
  $('#scale-button').addEventListener('click', () => {
    state.guess = normalizeTo100(state.guess);
    CATEGORY_IDS.forEach((id) => syncRow(id));
    updateGuessSummary();
    renderGuessChart();
  });
  $('#reset-button').addEventListener('click', () => {
    state.guess = emptyPercents();
    CATEGORY_IDS.forEach((id) => syncRow(id));
    updateGuessSummary();
    renderGuessChart();
  });

  try {
    state.budget = await loadBudget();
    $('#budget-total').textContent = formatMoney(state.budget.total);
    CATEGORY_IDS.forEach((id) => syncRow(id));
    updateGuessSummary();
  } catch (err) {
    console.error(err);
    const error = $('#load-error');
    error.textContent = 'The budget data couldn’t be loaded. If you opened this file directly, run it from a local web server instead.';
    error.hidden = false;
    return;
  }

  window.addEventListener('hashchange', route);
  route();
  observeResize();
  observeScroll();
}

init();
startAnalytics();
