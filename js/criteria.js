// The link between everyday needs and the studio's analysis layers.
// Every need card maps to exactly one layer, so a candidate area is always
// backed by the same data the site analysis used.

export const NEEDS = [
  {
    id: 'ground',
    label: 'Ground',
    question: 'How flat does the ground need to be?',
    layer: 'slope',
    options: [
      { id: 'flat', label: 'Flat' },
      { id: 'gentle', label: 'Gentle slope OK' },
      { id: 'any', label: 'Any' },
    ],
    action: 'grade small flat terraces',
    short: 'level small terraces',
  },
  {
    id: 'sun',
    label: 'Sun',
    question: 'Does it need sun or shade?',
    layer: 'sun',
    options: [
      { id: 'sunny', label: 'Sunny' },
      { id: 'shade', label: 'Shady' },
      { id: 'any', label: 'Any' },
    ],
    action: 'add shade (ramadas, trees) or open sunny ground',
    short: 'add shade or open up sun',
  },
  {
    id: 'wind',
    label: 'Wind',
    question: 'Does it need shelter from wind?',
    layer: 'wind',
    options: [
      { id: 'sheltered', label: 'Sheltered' },
      { id: 'any', label: 'Any' },
    ],
    action: 'add windbreaks (walls, planting)',
    short: 'add windbreaks',
  },
  {
    id: 'water',
    label: 'Rainwater',
    question: 'How should it relate to runoff after rain?',
    layer: 'runoff',
    options: [
      { id: 'avoid', label: 'Stays dry' },
      { id: 'collect', label: 'Gets rainwater' },
      { id: 'any', label: 'Any' },
    ],
    action: 'improve drainage or harvest runoff',
    short: 'fix drainage',
  },
  {
    id: 'facing',
    label: 'Facing',
    question: 'Which way should the slope face?',
    layer: 'aspect',
    options: [
      { id: 'north', label: 'Faces north' },
      { id: 'south', label: 'Faces south' },
      { id: 'any', label: 'Any' },
    ],
    action: 'reshape slopes',
    short: 'reshape slopes',
  },
];

export const NEED_BY_ID = Object.fromEntries(NEEDS.map((n) => [n.id, n]));

// Default needs per activity, written as [option, mustHave].
// perPerson / minArea are in square feet; they are converted for metric sites.
export const ACTIVITIES = [
  {
    id: 'pottery', label: 'Pottery making', color: '#a34a24', perPerson: 60, minArea: 600,
    needs: { ground: ['flat', true], sun: ['shade', false], wind: ['sheltered', true], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'firing', label: 'Pottery firing', color: '#6e3218', perPerson: 80, minArea: 1200,
    needs: { ground: ['flat', true], sun: ['any', false], wind: ['sheltered', true], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'drying', label: 'Drying corn & materials', color: '#946c00', perPerson: 50, minArea: 800,
    needs: { ground: ['gentle', true], sun: ['sunny', true], wind: ['any', false], water: ['avoid', true], facing: ['south', false] },
  },
  {
    id: 'weaving', label: 'Weaving', color: '#56662b', perPerson: 45, minArea: 400,
    needs: { ground: ['gentle', true], sun: ['shade', true], wind: ['sheltered', false], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'corn', label: 'Corn planting', color: '#2f6b3e', perPerson: 200, minArea: 3200,
    needs: { ground: ['flat', true], sun: ['any', false], wind: ['any', false], water: ['collect', true], facing: ['north', true] },
  },
  {
    id: 'food', label: 'Food preparation', color: '#9a5714', perPerson: 50, minArea: 600,
    needs: { ground: ['flat', true], sun: ['shade', false], wind: ['sheltered', true], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'market', label: 'Market & exchange', color: '#6a3f7d', perPerson: 80, minArea: 3000,
    needs: { ground: ['flat', true], sun: ['any', false], wind: ['sheltered', false], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'dance', label: 'Dance', color: '#235d78', perPerson: 80, minArea: 2000,
    needs: { ground: ['flat', true], sun: ['shade', false], wind: ['any', false], water: ['avoid', true], facing: ['any', false] },
  },
  {
    id: 'play', label: 'Outdoor play', color: '#a8344f', perPerson: 150, minArea: 3000,
    needs: { ground: ['gentle', true], sun: ['shade', false], wind: ['any', false], water: ['avoid', true], facing: ['any', false] },
  },
];

export const ACTIVITY_BY_ID = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));

export function defaultNeeds(activityId) {
  const act = ACTIVITY_BY_ID[activityId];
  return Object.fromEntries(NEEDS.map((n) => {
    const [value, must] = act ? act.needs[n.id] : ['any', false];
    return [n.id, { value, must }];
  }));
}

// Which sun layer to read for a time slot: morning/afternoon layers are used
// when the export provides them, otherwise the single "sun" layer.
export function sunLayer(site, slot) {
  if (slot === 'morning' && site.hasLayer('sun_morning')) {
    return 'sun_morning';
  }
  if ((slot === 'afternoon' || slot === 'evening') && site.hasLayer('sun_afternoon')) {
    return 'sun_afternoon';
  }
  if (site.hasLayer('sun')) {
    return 'sun';
  }
  return site.hasLayer('sun_afternoon') ? 'sun_afternoon' : 'sun_morning';
}

// Thresholds that turn each option into a yes/no test on its layer.
export function thresholds(site, slot) {
  const s = site.stats;
  const sun = s[sunLayer(site, slot)];
  return {
    flat: 5,
    gentle: 10,
    sunny: sun.p75,
    shade: sun.p25,
    sheltered: s.wind.p25,
    channel: s.runoff.p90,
    collect: s.runoff.p50,
  };
}

function angleGap(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Test one cell against one need option. Returns null for "any".
export function testCell(site, i, needId, option, t, slot) {
  if (option === 'any') {
    return null;
  }
  const v = (name) => site.layers[name][i];
  switch (needId) {
    case 'ground':
      return option === 'flat' ? v('slope') <= t.flat : v('slope') <= t.gentle;
    case 'sun': {
      const hours = v(sunLayer(site, slot));
      return option === 'sunny' ? hours >= t.sunny : hours <= t.shade;
    }
    case 'wind':
      return v('wind') <= t.sheltered;
    case 'water':
      return option === 'avoid' ? v('runoff') < t.channel : v('runoff') >= t.collect && v('runoff') < t.channel;
    case 'facing': {
      if (v('slope') < 1) {
        return true; // nearly level ground faces every way
      }
      return angleGap(v('aspect'), option === 'north' ? 0 : 180) <= 45;
    }
    default:
      return null;
  }
}

// Plain-language rule for an option, with the numbers behind it.
export function ruleText(site, needId, option, t, slot) {
  const n = (x, d = 1) => Number(x).toFixed(d);
  switch (`${needId}:${option}`) {
    case 'ground:flat': return `slope ≤ ${t.flat}%`;
    case 'ground:gentle': return `slope ≤ ${t.gentle}%`;
    case 'sun:sunny': return `≥ ${n(t.sunny)} h sun`;
    case 'sun:shade': return `≤ ${n(t.shade)} h sun`;
    case 'wind:sheltered': return `≤ ${n(t.sheltered)} m/s`;
    case 'water:avoid': return 'outside runoff paths';
    case 'water:collect': return 'some runoff';
    case 'facing:north': return 'faces north';
    case 'facing:south': return 'faces south';
    default: return 'no requirement';
  }
}

export function valueText(site, i, needId, slot) {
  const v = (name) => site.layers[name][i];
  switch (needId) {
    case 'ground': return `slope ${v('slope').toFixed(1)}%`;
    case 'sun': return `${v(sunLayer(site, slot)).toFixed(1)} h sun`;
    case 'wind': return `${v('wind').toFixed(1)} m/s`;
    case 'water': {
      const r = v('runoff');
      return r >= 50 ? 'runoff path' : (r >= 5 ? 'some runoff' : 'dry');
    }
    case 'facing': {
      if (v('slope') < 1) {
        return 'nearly level';
      }
      const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
      return `faces ${dirs.at(Math.round(v('aspect') / 45) % 8)}`;
    }
    default: return '';
  }
}

export const STATUS = { OUT: -1, FAIL: 0, PARTIAL: 1, FULL: 2, BOOKED: 3 };

// Score every cell: FULL meets every chosen need, PARTIAL meets every
// must-have but misses a nice-to-have, FAIL misses a must-have.
export function evaluate(site, needs, { slot, booked } = {}) {
  const t = thresholds(site, slot);
  const status = new Int8Array(site.count);
  const active = NEEDS.filter((n) => needs[n.id] && needs[n.id].value !== 'any');
  for (let i = 0; i < site.count; i += 1) {
    if (!site.valid[i]) {
      status[i] = STATUS.OUT;
      continue;
    }
    let s = STATUS.FULL;
    for (const n of active) {
      const ok = testCell(site, i, n.id, needs[n.id].value, t, slot);
      if (!ok) {
        if (needs[n.id].must) {
          s = STATUS.FAIL;
          break;
        }
        s = STATUS.PARTIAL;
      }
    }
    if (s > STATUS.FAIL && booked && booked.has(i)) {
      s = STATUS.BOOKED;
    }
    status[i] = s;
  }
  return status;
}

export function explainCell(site, i, needs, slot) {
  const t = thresholds(site, slot);
  return NEEDS.map((n) => {
    const { value, must } = needs[n.id];
    return {
      need: n,
      option: n.options.find((o) => o.id === value),
      must,
      pass: testCell(site, i, n.id, value, t, slot),
      value: valueText(site, i, n.id, slot),
      rule: ruleText(site, n.id, value, t, slot),
    };
  });
}

// Cells needed for a group: people x space per person, never below the
// activity's minimum footprint.
export function requiredCells(site, activityId, groupSize) {
  const act = ACTIVITY_BY_ID[activityId];
  const factor = site.units === 'm' ? 1 / 10.764 : 1;
  const area = Math.max(act.minArea, act.perPerson * groupSize) * factor;
  return Math.max(1, Math.ceil(area / site.cellArea));
}

// How many people a number of cells can hold for an activity.
export function capacity(site, activityId, cells) {
  const act = ACTIVITY_BY_ID[activityId];
  const factor = site.units === 'm' ? 10.764 : 1;
  return Math.floor((cells * site.cellArea * factor) / act.perPerson);
}

// Group usable cells into connected candidate areas and find each area's
// best spot (the cell deepest inside it).
export function findAreas(site, status, minCells) {
  const usable = (i) => status[i] === STATUS.FULL || status[i] === STATUS.PARTIAL;
  const seen = new Uint8Array(site.count);
  const areas = [];
  for (let i = 0; i < site.count; i += 1) {
    if (seen[i] || !usable(i)) {
      continue;
    }
    const cells = [];
    const queue = [i];
    seen[i] = 1;
    while (queue.length) {
      const c = queue.pop();
      cells.push(c);
      for (const nb of site.neighbors(c, true)) {
        if (!seen[nb] && usable(nb)) {
          seen[nb] = 1;
          queue.push(nb);
        }
      }
    }
    const full = cells.filter((c) => status[c] === STATUS.FULL).length;
    areas.push({ cells, size: cells.length, fullShare: full / cells.length, tooSmall: cells.length < minCells });
  }

  for (const area of areas) {
    area.best = deepestCell(site, area.cells, status);
  }
  const rank = (a) => a.size * (0.4 + 0.6 * a.fullShare);
  areas.sort((a, b) => (a.tooSmall - b.tooSmall) || (rank(b) - rank(a)));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  areas.filter((a) => !a.tooSmall).forEach((a, k) => {
    a.label = k < letters.length ? letters.at(k) : `${k + 1}`;
  });
  return areas;
}

// Distance (in cells) from the area's edge, by repeated peeling; prefers
// fully matching cells.
function deepestCell(site, cells, status) {
  const inside = new Set(cells);
  const depth = new Map();
  let frontier = cells.filter((c) => site.neighbors(c).some((nb) => !inside.has(nb)));
  let d = 0;
  frontier.forEach((c) => depth.set(c, d));
  while (frontier.length) {
    d += 1;
    const next = [];
    for (const c of frontier) {
      for (const nb of site.neighbors(c)) {
        if (inside.has(nb) && !depth.has(nb)) {
          depth.set(nb, d);
          next.push(nb);
        }
      }
    }
    frontier = next;
  }
  let best = cells[0];
  let bestScore = -1;
  for (const c of cells) {
    const score = (depth.get(c) || 0) + (status[c] === STATUS.FULL ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

// The class footprint: the usable cells nearest to the chosen spot.
export function footprint(site, center, status, target) {
  const usable = (i) => status[i] === STATUS.FULL || status[i] === STATUS.PARTIAL;
  if (!usable(center)) {
    return [];
  }
  const [cx, cy] = site.center(center);
  const seen = new Set([center]);
  const queue = [center];
  const found = [];
  while (queue.length && found.length < target * 4) {
    const c = queue.shift();
    found.push(c);
    for (const nb of site.neighbors(c, true)) {
      if (!seen.has(nb) && usable(nb)) {
        seen.add(nb);
        queue.push(nb);
      }
    }
  }
  const dist = (i) => {
    const [x, y] = site.center(i);
    return (x - cx) ** 2 + (y - cy) ** 2;
  };
  return found.sort((a, b) => dist(a) - dist(b)).slice(0, target);
}

// For a request no area can host: which must-have needs block it? A need is
// a blocker when relaxing it alone opens up a large-enough area. Blockers
// are ranked by how much usable space relaxing them would open.
export function blockers(site, needs, ctx, minCells) {
  const musts = NEEDS.filter((n) => needs[n.id].must && needs[n.id].value !== 'any');
  const found = musts.map((n) => {
    const relaxed = { ...needs, [n.id]: { value: 'any', must: false } };
    const areas = findAreas(site, evaluate(site, relaxed, ctx), minCells).filter((a) => !a.tooSmall);
    return { id: n.id, gain: areas.reduce((sum, a) => sum + a.size, 0) };
  }).filter((b) => b.gain > 0).sort((a, b) => b.gain - a.gain);
  return found.length ? found : musts.map((n) => ({ id: n.id, gain: 0 }));
}
