// Simulated contributions used to seed an empty database for the demo.
// Every class is placed with the same matching rules the app uses, so the
// sample data is consistent with the site analysis.

import { DEFAULT_DAYS_AHEAD, seasonOf } from './config.js';
import { defaultNeeds, evaluate, findAreas, footprint, requiredCells } from './criteria.js';
import { addDays, isoDate } from './me.js';

// A date for a sample class: a few days ahead for 'soon', otherwise a day
// in the next occurrence of its season, spread out by k.
function sampleDate(season, k) {
  if (season === 'soon') {
    return isoDate(addDays(new Date(), DEFAULT_DAYS_AHEAD));
  }
  let first = 1;
  while (seasonOf(isoDate(addDays(new Date(), first))) !== season && first < 370) {
    first += 1;
  }
  const spread = season === 'winter' ? (k * 3) % 14 + 4 : (k * 11) % 60;
  const d = isoDate(addDays(new Date(), first + spread));
  return seasonOf(d) === season ? d : isoDate(addDays(new Date(), first));
}

const DAY = 24 * 3600 * 1000;

const CLASSES = [
  // 'soon': a few days from now in the morning, the time Teach opens on, so
  // the map starts with places already booked.
  ['pottery', 'soon', 'morning', 'Hand-building pots with local clay', 'Community potter', 16, 'everyone', 0],
  ['food', 'soon', 'morning', 'Grinding corn together', 'Elder cook', 14, 'everyone', 1],
  ['weaving', 'soon', 'morning', 'Plaited mats for beginners', 'Ivy (weaver)', 10, 'adults', 0],
  ['market', 'soon', 'morning', 'Seed swap', 'School garden club', 40, 'everyone', 0],
  ['firing', 'soon', 'afternoon', 'Small kiln firing', 'Community potter', 12, 'adults', 0],
  ['corn', 'spring', 'morning', 'Planting corn: spacing, depth and water', 'Family farmer', 20, 'kids', 0],
  ['play', 'spring', 'afternoon', 'Outdoor games after school', 'Grade 3 teacher', 24, 'kids', 0],
  ['dance', 'spring', 'evening', 'Evening dance practice', 'PE teacher', 30, 'everyone', 0],
  ['pottery', 'summer', 'morning', 'Painting pots with plant-based paint', 'Community potter', 8, 'adults', 1],
  ['market', 'summer', 'morning', 'Weekend produce exchange', 'Farmers group', 60, 'everyone', 0],
  ['drying', 'summer', 'midday', 'Drying peaches and squash', 'Family farmer', 12, 'everyone', 0],
  ['weaving', 'summer', 'afternoon', 'Weaving in the shade', 'Weaver', 8, 'adults', 0],
  ['dance', 'summer', 'evening', 'Movement and dance for kids', 'PE teacher', 24, 'kids', 0],
  ['play', 'summer', 'evening', 'Twilight games', 'Youth club', 30, 'kids', 1],
  ['drying', 'fall', 'midday', 'Drying and braiding corn', 'Corn grower', 16, 'everyone', 0],
  ['food', 'fall', 'afternoon', 'Cooking with the harvest', 'Elder cook', 14, 'everyone', 0],
  ['firing', 'fall', 'morning', 'Outdoor pottery firing', 'Community potter', 18, 'everyone', 0],
  ['market', 'fall', 'midday', 'Harvest market', 'School garden club', 80, 'everyone', 0],
  ['corn', 'fall', 'morning', 'Harvesting and sorting corn', 'Family farmer', 20, 'kids', 0],
  ['weaving', 'winter', 'midday', 'Weaving for beginners', 'Weaver', 8, 'adults', 0],
  ['pottery', 'winter', 'midday', 'Polishing and finishing pots', 'Community potter', 10, 'everyone', 0],
  ['food', 'winter', 'midday', 'Winter soups', 'Elder cook', 12, 'everyone', 1],
  ['dance', 'winter', 'evening', 'Winter social dance', 'PE teacher', 30, 'everyone', 0],
];

const REQUESTS = [
  ['weaving', 'winter', 'afternoon', 'adults', 8, 'I can come after work.', null],
  ['weaving', 'winter', 'afternoon', 'adults', 8, '', null],
  ['weaving', 'winter', 'afternoon', 'everyone', 8, 'With my daughter.', null],
  ['pottery', 'summer', 'evening', 'everyone', 10, '', null],
  ['pottery', 'summer', 'evening', 'kids', 10, 'For our summer camp.', null],
  ['dance', 'fall', 'evening', 'kids', 20, '', null],
  ['corn', 'summer', 'morning', 'kids', 16, 'For our class garden.', null],
  ['drying', 'fall', 'morning', 'everyone', 12, '', null],
  ['firing', 'spring', 'midday', 'adults', 10, 'First time firing.', null],
  ['market', 'winter', 'midday', 'everyone', 40, 'A winter craft market?', null],
  ['play', 'fall', 'afternoon', 'kids', 20, '', null],
  ['food', 'spring', 'evening', 'everyone', 12, '', null],
  // Searches by hosts that found no place: recorded for the design team.
  ['market', 'summer', 'afternoon', 'everyone', 60, 'Needs shade and shelter from the wind.',
    { ground: ['flat', true], sun: ['shade', true], wind: ['sheltered', true], water: ['avoid', true], facing: ['any', false] }],
  ['drying', 'summer', 'midday', 'everyone', 30, 'Racks need full sun but blow over in the wind.',
    { ground: ['flat', true], sun: ['sunny', true], wind: ['sheltered', true], water: ['avoid', true], facing: ['south', true] }],
  ['dance', 'summer', 'afternoon', 'everyone', 80, 'A big shaded floor for a summer gathering.',
    { ground: ['flat', true], sun: ['shade', true], wind: ['any', false], water: ['avoid', true], facing: ['any', false] }],
];

const SUN = (s) => s.layers.sun || s.layers.sun_afternoon;
const SUN_STATS = (s) => s.stats.sun || s.stats.sun_afternoon;
const NOTES = [
  [['windier'], 'Afternoon gusts knock things over.', (s, i) => s.layers.wind[i] <= s.stats.wind.p25],
  [['wet'], 'Water sits here after summer storms.', (s, i) => s.layers.runoff[i] >= s.stats.runoff.p75 && s.layers.runoff[i] < s.stats.runoff.p90],
  [['gathering', 'shadier'], 'Kids already gather in the shade here.', (s, i) => SUN(s)[i] <= SUN_STATS(s).p10],
  [['gathering'], 'Good view of the whole site.', (s, i) => s.layers.z[i] >= s.stats.z.p90],
  [['sunnier'], 'Gets the full afternoon sun.', (s, i) => SUN(s)[i] >= SUN_STATS(s).p90],
  [['hard-access'], 'Steep to carry materials up.', (s, i) => s.layers.slope[i] >= s.stats.slope.p90],
  [['calmer'], 'Sheltered behind the old building.', (s, i) => s.layers.wind[i] >= s.stats.wind.p75],
  [['wet', 'hard-access'], 'Muddy path in late summer.', (s, i) => s.layers.runoff[i] >= s.stats.runoff.p90],
  [['gathering'], 'Elders sit here in the evening.', (s, i) => s.layers.slope[i] <= 3 && s.layers.wind[i] <= s.stats.wind.p40],
  [['shadier'], 'Cool even at midday.', (s, i) => SUN(s)[i] <= SUN_STATS(s).p25],
];

function needsFrom(spec) {
  return Object.fromEntries(Object.entries(spec).map(([k, [value, must]]) => [k, { value, must }]));
}

export function buildDemo(site) {
  const now = Date.now();
  const booked = {};
  const classes = CLASSES.map(([activity, when, slot, title, host, groupSize, audience, pick], k) => {
    const date = sampleDate(when, k);
    const season = seasonOf(date);
    const key = `${date}:${slot}`;
    booked[key] = booked[key] || new Set();
    const needs = defaultNeeds(activity);
    const status = evaluate(site, needs, { slot, booked: booked[key] });
    const target = requiredCells(site, activity, groupSize);
    const areas = findAreas(site, status, target).filter((a) => !a.tooSmall);
    const area = areas[Math.min(pick, areas.length - 1)];
    const cells = area ? footprint(site, area.best, status, target) : [];
    cells.forEach((c) => booked[key].add(c));
    const center = area ? area.best : 0;
    const [x, y] = site.center(center);
    return {
      id: `demo-class-${k + 1}`,
      demo: true,
      activity, date, season, slot, title, host, groupSize, audience, ownerId: 'sample',
      description: '',
      needs,
      spot: { cell: center, cells, x, y, area: area ? area.label : null },
      joined: 3 + ((k * 7) % 11),
      createdAt: now - (k + 2) * DAY,
    };
  });

  const requests = REQUESTS.map(([activity, season, slot, audience, groupSize, note, spec], k) => ({
    id: `demo-request-${k + 1}`,
    demo: true,
    source: spec ? 'host' : 'learner',
    activity, season, slot, audience, groupSize, note,
    needs: spec ? needsFrom(spec) : defaultNeeds(activity),
    createdAt: now - (k + 1) * DAY / 2,
  }));

  const used = new Set();
  const notes = NOTES.map(([tags, text, test], k) => {
    let cell = -1;
    for (let i = (k * 977) % site.count, n = 0; n < site.count; i = (i + 131) % site.count, n += 1) {
      if (site.valid[i] && !used.has(i) && test(site, i)) {
        cell = i;
        break;
      }
    }
    if (cell < 0) {
      return null;
    }
    used.add(cell);
    const [x, y] = site.center(cell);
    return { id: `demo-note-${k + 1}`, demo: true, tags, text, cell, x, y, createdAt: now - k * DAY };
  }).filter(Boolean);

  // The demo account (signed in on first visit) hosts one class, has
  // joined two, and has a few messages. People and contacts are fictional.
  const byTitle = (t) => classes.find((c) => c.title === t);
  const hosted = byTitle('Plaited mats for beginners');
  hosted.ownerId = 'demo-user';
  const joiners = [
    ['Ana', 'ana@example.com', '(928) 555-0134'],
    ['Leo', 'leo@example.com', ''],
    ['Mae', 'mae@example.com', '(928) 555-0178'],
  ];
  hosted.joined = joiners.length;
  const joinedTitles = ['Weaving for beginners', 'Winter social dance'];
  const joins = [
    ...joiners.map(([name, email, phone], k) => ({
      id: `demo-join-h${k}`, demo: true, classId: hosted.id, hostId: 'demo-user', userId: `demo-person-${k}`,
      name, email, phone, createdAt: now - (k + 1) * 3600e3,
    })),
    ...joinedTitles.map((t, k) => ({
      id: `demo-join-m${k}`, demo: true, classId: byTitle(t).id, hostId: 'sample', userId: 'demo-user',
      name: 'Ivy', email: 'ivy@demo.polacca', phone: '(928) 555-0101', createdAt: now - (k + 2) * DAY,
    })),
  ];
  const msg = (k, text, ago, read) => ({ id: `demo-msg-${k}`, demo: true, to: 'demo-user', text, read, createdAt: now - ago });
  const messages = [
    msg(1, 'Welcome, Ivy! Host a class in Teach, or join one in Learn.', 5 * DAY, true),
    msg(2, `You're in: Weaving for beginners. Add it to your calendar for reminders.`, 2 * DAY, true),
    msg(3, `Your class Plaited mats for beginners is posted.`, DAY, true),
    msg(4, 'Leo joined Plaited mats for beginners.', 2 * 3600e3, false),
    msg(5, 'Ana joined Plaited mats for beginners.', 1 * 3600e3, false),
  ];

  return { classes, requests, notes, joins, messages };
}
