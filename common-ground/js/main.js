/* global SITES */

// ---------- setup ----------
const PHILLY = [-75.28, 39.87, -74.96, 40.14];
const ZONING = 'https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Zoning_BaseDistricts/FeatureServer/0/query';
const LIMITS = 'https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/City_Limits/FeatureServer/0/query?where=1%3D1&outSR=4326&geometryPrecision=6&maxAllowableOffset=0.00002&f=geojson';
const GEOCODE = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates';
// basemap: read the style chosen in your CARTO Builder map (falls back to Positron)
const CARTO_API = 'https://gcp-us-east1.api.carto.com';
const CARTO_MAP = 'd9b27a48-0914-47d2-af25-cf9bc20b839c';
const CARTO_KEY = 'cb1_5jy9_1_7db0a7e363eeae956105479b';
const STYLES = { 'positron': 'light_all', 'dark-matter': 'dark_all', 'voyager': 'rastertiles/voyager' };
let basemap = 'light_all';
// one list of development types, shared by residents (what they'd welcome) and developers (filter)
const TYPES = ['Adaptive reuse', 'Multifamily housing', 'Missing-middle housing', 'Affordable housing', 'Senior housing',
  'Mixed-use retail', 'Grocery', 'Office / co-working', 'Light industrial / maker', 'Healthcare / clinic',
  'Childcare', 'Community space', 'Green space'];
const CLASS_TYPE = { 'Office to housing': 'Adaptive reuse', 'Teardown to multifamily': 'Multifamily housing', 'Vacant / underused': 'Multifamily housing', 'Wildcard': 'Other' };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is blocked */ } };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const code = (s) => s.z.toUpperCase().match(/\b(?:IRMX|ICMX|RMX|CMX|RSD|RSA|RTA|RM|SP-[A-Z]+|I)-?[\d.]*\d\b|\b(?:IRMX|ICMX)\b/)?.[0] || s.z.slice(0, 20);
// zoning codes in plain language
const ZONES = [
  [/^RSD/, 'Single-family homes (detached)'], [/^RSA/, 'Single-family rowhomes'], [/^RTA/, 'Twins & duplexes'],
  [/^RMX/, 'Homes with some shops'], [/^RM/, 'Apartments'], [/^CMX-?1/, 'Small corner shops & homes'],
  [/^CMX-?2/, 'Main street: shops with homes above'], [/^CMX-?3/, 'Bigger shops, offices & apartments'],
  [/^CMX-?[45]/, 'Downtown towers'], [/^CA/, 'Car-oriented shopping'], [/^IRMX/, 'Workshops mixed with homes'],
  [/^ICMX/, 'Light industry & businesses'], [/^I-?P/, 'Port & shipping'], [/^I/, 'Industrial'],
  [/^SP-?PO/, 'Parks & open space'], [/^SP-?INS/, 'Hospitals & universities'], [/^SP-?ENT/, 'Entertainment'],
  [/^SP-?STA/, 'Stadiums'], [/^SP-?AIR/, 'Airport'],
];
const plainZone = (c) => { const z = ZONES.find(([re]) => re.test(String(c).toUpperCase())); return z ? `${z[1]} (${c})` : c; };
const housingOK = (s) => s.r ? /allow|yes|by.?right/i.test(s.r) && !/not|prohibit/i.test(s.r) : /housing|reuse/i.test(s.plans.join());

let role = 'resident', adding = false;
let wishes = load('cg.wishes', []);
let mySites = load('cg.sites', []); // developer pins: { id, ll, a, plans, note, z }
const allSites = () => [...SITES, ...mySites]; // neighbor pins: { id, ll, wants, note, votes }
const voted = new Set(load('cg.voted', []));
SITES.forEach((s, i) => { s.id = 'site' + i; s.plans = [CLASS_TYPE[s.t]]; });

// ---------- map ----------
const svg = d3.select('#map');
const W = () => svg.node().clientWidth, H = () => svg.node().clientHeight;
const tiles = svg.append('g'), limits = svg.append('path'), pins = svg.append('g'), found = svg.append('g'); // found = searched address marker
const projection = d3.geoMercator();
const tile = d3.tile().tileSize(256);

// city limits: green dashes like the logo
let limitRings = [];
limits.attr('fill', 'none').attr('stroke', '#5a8f26').attr('stroke-width', 3).attr('stroke-dasharray', '6 6').attr('pointer-events', 'none');
const drawLimits = () => limits.attr('d', limitRings.map((ring) => 'M' + ring.map((ll) => projection(ll)).join('L') + 'Z').join(''));

// keep the view inside the city
const unit = d3.geoMercator().scale(1 / (2 * Math.PI)).translate([0, 0]);
const [x0, y0] = unit([PHILLY[0], PHILLY[3]]), [x1, y1] = unit([PHILLY[2], PHILLY[1]]);
const k0 = 0.95 / Math.max((x1 - x0) / W(), (y1 - y0) / H());

const zoom = d3.zoom()
  .scaleExtent([k0, 256 * 2 ** 20]) // street level: up to web zoom 20
  .translateExtent([[x0, y0], [x1, y1]])
  .on('zoom', ({ transform: t }) => {
    projection.scale(t.k / (2 * Math.PI)).translate([t.x, t.y]);
    // CARTO tiles stop at zoom 18: past that, stretch zoom-18 tiles instead of requesting missing ones
    const ts = tile.extent([[0, 0], [W(), H()]]).tileSize(Math.max(256, t.k / 2 ** 18))(t);
    tiles.selectAll('image').data(ts, (d) => d).join('image')
      .attr('href', ([x, y, z]) => `https://basemaps.cartocdn.com/${basemap}/${z}/${x}/${y}@2x.png?key=${CARTO_KEY}`)
      .attr('x', ([x]) => (x + ts.translate[0]) * ts.scale)
      .attr('y', ([, y]) => (y + ts.translate[1]) * ts.scale)
      .attr('width', ts.scale).attr('height', ts.scale);
    drawLimits();
    pins.selectAll('g').attr('transform', (d) => `translate(${projection(d.ll)})`);
    found.selectAll('circle').attr('transform', (d) => `translate(${projection(d)})`);
  });
svg.call(zoom).call(zoom.transform, d3.zoomIdentity
  .translate(W() / 2 - k0 * (x0 + x1) / 2, H() / 2 - k0 * (y0 + y1) / 2).scale(k0));

fetch(LIMITS)
  .then((r) => r.json())
  .then(({ features }) => {
    limitRings = features.flatMap(({ geometry: g }) => g.type === 'MultiPolygon' ? g.coordinates.flat() : g.coordinates);
    drawLimits();
  })
  .catch((err) => console.warn('City limits did not load', err));

fetch(`${CARTO_API}/v3/maps/public/${CARTO_MAP}`)
  .then((r) => r.json())
  .then((m) => {
    const style = m.keplerMapConfig?.config?.mapStyle?.styleType;
    if (STYLES[style]) { basemap = STYLES[style]; tiles.selectAll('image').remove(); svg.call(zoom.transform, d3.zoomTransform(svg.node())); }
  })
  .catch(() => {});

function drawPins() {
  const dev = role === 'developer';
  const data = [...allSites().filter((s) => s.ll && (!dev || show(s))), ...wishes.filter((w) => !dev || showWishType(w))];
  pins.selectAll('g').data(data, (d) => d.id).join((enter) => {
    const g = enter.append('g').style('cursor', 'pointer');
    g.append('circle');
    g.append('title');
    return g;
  })
    .on('click', (e, d) => { e.stopPropagation(); d.wants ? showWish(d) : showSite(d); })
    .attr('transform', (d) => `translate(${projection(d.ll)})`)
    .call((g) => g.select('title').text((d) => d.wants ? d.wants.join(', ') : d.a))
    .select('circle')
    .attr('r', (d) => d.wants ? 7 + Math.sqrt(d.votes) * 2 : 5.5)
    .attr('fill', (d) => d.wants ? '#2e6b12' : '#8cc63f')
    .attr('stroke', (d) => d.id === selected ? '#111' : '#fff')
    .attr('stroke-width', (d) => d.id === selected ? 3 : 2);
}

let selected = null;
function select(d) {
  selected = d?.id;
  drawPins();
  if (d) flyTo(d.ll);
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function flyTo(ll) {
  svg.transition().duration(reduceMotion ? 0 : 700).call(zoom.transform,
    d3.zoomIdentity.translate(W() / 2, H() / 2).scale(256 * 2 ** 17).translate(...unit(ll).map((v) => -v)));
}

// geocode class sites (a few at a time) inside the city
// street address -> [lon, lat] inside Philadelphia (or null)
async function findAddress(text) {
  const q = new URLSearchParams({ SingleLine: text + ', Philadelphia, PA', searchExtent: PHILLY.join(','), maxLocations: 1, f: 'json' });
  try {
    const c = (await (await fetch(`${GEOCODE}?${q}`)).json()).candidates?.[0];
    return c && c.score > 80 ? [c.location.x, c.location.y] : null;
  } catch { return null; }
}
async function geocode(s) { s.ll = await findAddress(s.a); }
(async () => {
  for (let i = 0; i < SITES.length; i += 8) {
    await Promise.all(SITES.slice(i, i + 8).map(geocode));
    drawPins();
  }
})();

async function zoningAt([x, y]) {
  const q = new URLSearchParams({ where: '1=1', geometry: `${x},${y}`, geometryType: 'esriGeometryPoint', inSR: 4326,
    spatialRel: 'esriSpatialRelIntersects', outFields: '*', returnGeometry: false, f: 'json' });
  try {
    const a = (await (await fetch(`${ZONING}?${q}`)).json()).features?.[0]?.attributes || {};
    const get = (name) => Object.entries(a).find(([k]) => k.toLowerCase() === name)?.[1]; // field case varies
    return get('long_code') ?? get('code') ?? 'not found';
  } catch (err) { console.warn('Zoning lookup failed', err); return 'not found'; }
}

svg.on('click', (e) => {
  if (!adding) return;
  adding = false; svg.classed('adding', false);
  showForm(projection.invert(d3.pointer(e)));
});

// ---------- panel ----------
const panel = document.getElementById('panel');
const back = '<button class="back" data-action="home">‹ Back to the list</button>';
const startAdding = () => { adding = true; svg.classed('adding', true); };
// after the panel changes, move focus to its heading so keyboard and screen reader users land on the new content
const focusPanel = () => panel.querySelector('h2')?.focus({ preventScroll: true });
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.action === 'home') home();
  if (b?.dataset.action === 'add') startAdding();
  if (b?.dataset.id) {
    const d = [...allSites(), ...wishes].find((x) => x.id === b.dataset.id);
    if (d.wants) showWish(d); else showSite(d);
    focusPanel();
  }
});
const item = (id, html) => `<li><button type="button" data-id="${id}">${html}</button></li>`;
const near = (ll) => wishes.filter((w) => d3.geoDistance(ll, w.ll) * 6371 < 0.5);

function home() {
  select(null);
  found.selectAll('*').remove();
  if (role === 'resident') {
    panel.innerHTML = `
      <h2 tabindex="-1">What would you welcome?</h2>
      <p class="small">Click “Add a pin”, then click a lot or building on the map. Or search an address below.</p>
      <button class="btn go" data-action="add">+ Add a pin</button>
      <h3>Neighbor wishes (${wishes.length})</h3>
      <ul class="list">${wishes.map((w) => item(w.id, `${esc(w.wants.join(', '))} · ${w.votes} +1`)).join('') || '<p class="small">None yet.</p>'}</ul>`;
  } else {
    const list = allSites().filter(show);
    panel.innerHTML = `
      <h2 tabindex="-1">Sites</h2>
      <p class="small">Click “Add a site”, then click your site on the map. Or search an address below.</p>
      <button class="btn go" data-action="add">+ Add a site</button>
      <p></p>
      <label for="type" class="field-label" style="display:block">Development type</label>
      <select id="type" class="btn">${['All types', ...TYPES, 'Other'].map((t) => `<option ${t === filter.type ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label class="small"><input type="checkbox" id="ok" ${filter.ok ? 'checked' : ''}> Housing allowed</label>
      <h3>${list.length} site${list.length === 1 ? '' : 's'}</h3>
      <ul class="list">${list.map((s) => item(s.id, `${esc(s.a)} <span class="tag">${esc(code(s))}</span>${near(s.ll || [0, 0]).length ? ' <span class="tag">♥ wished by neighbors</span>' : ''}`)).join('') || '<p class="small">No sites of this type yet.</p>'}</ul>
      <h3>Neighbors want this (${wishes.filter(showWishType).length})</h3>
      <ul class="list">${wishes.filter(showWishType).map((w) => item(w.id, `${esc(w.wants.join(', '))} · ${w.votes} +1`)).join('') || '<p class="small">No neighbor pins yet.</p>'}</ul>`;
    document.getElementById('type').onchange = (e) => { filter.type = e.target.value; home(); document.getElementById('type').focus(); };
    document.getElementById('ok').onchange = (e) => { filter.ok = e.target.checked; home(); document.getElementById('ok').focus(); };
  }
  drawPins();
}

const filter = { type: 'All types', ok: false };
const show = (s) => (filter.type === 'All types' || s.plans.includes(filter.type)) && (!filter.ok || housingOK(s));
const showWishType = (w) => filter.type === 'All types' || w.wants.includes(filter.type);

function showSite(s) {
  select(s.ll && s);
  const rows = [['Zoning', s.mine ? plainZone(s.z) : s.z], ['Overlay', s.o], ['Height', s.h], ['FAR', s.f], ['Parking', s.p], ['Housing', s.r]].filter((r) => r[1]);
  const w = s.ll ? near(s.ll) : [];
  panel.innerHTML = `${back}
    <h2 tabindex="-1">${esc(s.a)}</h2>
    ${s.plans.map((x) => `<span class="tag">${esc(x)}</span>`).join('')} <span class="small">${esc(s.t || 'Developer site')}</span>${s.n > 1 ? ` <span class="small">picked by ${s.n} students</span>` : ''}
    ${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
    <table><caption class="sr-only">Zoning details</caption>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v) || '—'}</td></tr>`).join('')}</table>
    <h3>Neighbors want nearby</h3>
    ${w.length ? w.map((x) => `<span class="tag">${esc(x.wants.join(', '))} · ${x.votes} +1</span>`).join(' ') : '<p class="small">No wishes within 500 m yet.</p>'}
    ${s.ll ? '' : '<p class="small">Address not found on the map.</p>'}`;
}

function showWish(w) {
  select(w);
  panel.innerHTML = `${back}
    <h2 tabindex="-1">Neighbor wish</h2>
    ${w.address ? `<p class="small">📍 ${esc(w.address)}</p>` : ''}
    <p>${w.wants.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</p>
    ${w.note ? `<div class="note">${esc(w.note)}</div>` : ''}
    <table><caption class="sr-only">Wish details</caption><tr><th scope="row">Zoning</th><td>${esc(plainZone(w.zoning))}</td></tr><tr><th scope="row">Support</th><td>${w.votes} neighbors</td></tr></table>
    <p><button class="btn go" id="vote" ${voted.has(w.id) ? 'disabled' : ''}>${voted.has(w.id) ? '✓ You added your +1' : '+1 Me too'}</button></p>
    ${w.justAdded ? '<p class="small" role="status">✓ Your pin was added.</p>' : ''}`;
  delete w.justAdded;
  document.getElementById('vote').onclick = () => {
    w.votes++; voted.add(w.id);
    save('cg.wishes', wishes); save('cg.voted', [...voted]);
    showWish(w);
    document.getElementById('vote').focus();
  };
}

async function showForm(ll, address = '') {
  const dev = role === 'developer';
  found.selectAll('circle').data([ll]).join('circle')
    .attr('r', 9).attr('fill', 'none').attr('stroke', '#2e6b12').attr('stroke-width', 2).attr('stroke-dasharray', '3 2')
    .attr('transform', (d) => `translate(${projection(d)})`);
  panel.innerHTML = `${back}
    <h2 tabindex="-1">${dev ? 'What do you plan here?' : 'What would you welcome here?'}</h2>
    ${address ? `<p class="small">📍 ${esc(address)}</p>` : ''}
    <p class="small" aria-live="polite">Zoned for: <b id="z">looking up…</b></p>
    <form id="wish" novalidate>
      <p class="error" id="wish-error" role="alert"></p>
      ${dev ? `<label for="site-name" class="field-label" style="display:block">Site name or address</label><input id="site-name" class="field" autocomplete="street-address" value="${esc(address)}">` : ''}
      <fieldset class="chips" aria-describedby="wish-error"><legend>${dev ? 'What you plan (pick one or more)' : 'What you’d welcome (pick one or more)'}</legend>${TYPES.map((x) => `<label><input type="checkbox" value="${x}"><span>${x}</span></label>`).join('')}</fieldset>
      <label for="wish-note" class="field-label" style="display:block">${dev ? 'Project notes (optional)' : 'Why? (optional)'}</label>
      <textarea id="wish-note"></textarea>
      <button class="btn go">${dev ? 'Add site' : 'Add pin'}</button>
    </form>`;
  const zoneLabel = document.getElementById('z'), form = document.getElementById('wish'); // this form, even if the panel changes while we wait
  const zoning = await zoningAt(ll);
  zoneLabel.textContent = plainZone(zoning);
  form.onsubmit = (e) => {
    e.preventDefault();
    const wants = [...e.target.querySelectorAll(':checked')].map((c) => c.value);
    if (!wants.length) {
      e.target.querySelector('#wish-error').textContent = 'Pick at least one type below.';
      return e.target.querySelector('.chips input').focus();
    }
    const note = e.target.querySelector('textarea').value.trim();
    if (dev) {
      const site = { id: 's' + Date.now(), ll, a: e.target.querySelector('.field').value.trim() || 'Developer site', plans: wants, note, z: zoning, mine: true };
      mySites.push(site); save('cg.sites', mySites);
      showSite(site);
      return focusPanel();
    }
    const w = { id: 'w' + Date.now(), ll, address, wants, note: e.target.querySelector('textarea').value.trim(), votes: 0, zoning };
    wishes.push(w); save('cg.wishes', wishes);
    w.justAdded = true;
    showWish(w);
    focusPanel();
  };
}

// ---------- tabs + search ----------
document.querySelectorAll('.tabs [data-role]').forEach((b) => b.onclick = () => {
  role = b.dataset.role;
  document.querySelectorAll('.tabs [data-role]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  home();
});
// search: open an existing site if it matches, otherwise look up the address and start a pin there
document.getElementById('search').onsubmit = async (e) => {
  e.preventDefault();
  const text = document.getElementById('q').value.trim();
  if (!text) return;
  const s = allSites().find((s) => s.ll && s.a.toLowerCase() === text.toLowerCase());
  if (s) { showSite(s); return focusPanel(); }
  const ll = await findAddress(text);
  panel.querySelector('.msg')?.remove();
  if (!ll) return panel.insertAdjacentHTML('afterbegin', '<p class="small msg">Couldn\'t find that address in Philadelphia.</p>');
  flyTo(ll);
  showForm(ll, text);
  focusPanel();
};

home();

// ---------- tutorial ----------
const STEPS = {
  resident: [
    ['#panel .btn.go', 'Click “+ Add a pin”'],
    ['.map-wrap', 'Click a lot or building'],
    ['#wish', 'Pick what you’d welcome, then click “Add pin”'],
  ],
  developer: [
    ['#panel .btn.go', 'Click “+ Add a site”'],
    ['.map-wrap', 'Click your site'],
    ['#wish', 'Name it, pick your plan, then click “Add site”'],
  ],
};
const tutorial = document.getElementById('tutorial'), tip = document.getElementById('tip');
const spot = document.getElementById('spot'), arrow = document.getElementById('arrow');
let step = -1; // -1 = welcome screen

function showStep() {
  if (step < 0) {
    tip.innerHTML = `
      <h2 id="tip-title" tabindex="-1">Welcome to Common Ground</h2>
      <p>Residents pin what they’d welcome.<br>Developers pin what they plan.</p>
      <button class="btn go" data-start="resident">I’m a resident</button>
      <button class="btn go" data-start="developer">I’m a developer</button><br>
      <button class="skip">Skip</button>`;
  } else {
    const steps = STEPS[role], last = step === steps.length - 1;
    if (last) showForm([-75.1636, 39.9526]); // sample form at City Hall, nothing is saved
    tip.innerHTML = `
      <div class="${step === 1 ? 'box' : ''}">
        <h2 id="tip-title" tabindex="-1">${steps[step][1]}</h2>
        <p>${step + 1} of ${steps.length}</p>
        <button class="btn go" data-next>${last ? 'Start' : 'Next'}</button>
        ${last ? '' : '<br><button class="skip">Skip</button>'}
      </div>`;
    document.querySelector(steps[step][0]).scrollIntoView({ block: 'center' });
  }
  placeTip();
  tip.querySelector('h2').focus({ preventScroll: true });
}

// light up the real button, map or form, and put the words next to it
function placeTip() {
  if (!tutorial.open) return;
  const vw = innerWidth, vh = innerHeight, w = tip.offsetWidth, h = tip.offsetHeight;
  const put = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  const putTip = (x, y) => put(tip, Math.max(16, Math.min(x, vw - w - 16)), Math.max(8, Math.min(y, vh - h - 8)));
  arrow.style.display = 'none';
  if (step < 0) {
    spot.style.width = spot.style.height = 0;
    put(spot, vw / 2, vh / 2);
    return putTip((vw - w) / 2, (vh - h) / 2);
  }
  const b = document.querySelector(STEPS[role][step][0]).getBoundingClientRect();
  const left = Math.max(b.left - 6, 4), top = Math.max(b.top - 6, 4);
  const right = Math.min(b.right + 6, vw - 4), bottom = Math.min(b.bottom + 6, vh - 4);
  put(spot, left, top);
  spot.style.width = right - left + 'px'; spot.style.height = bottom - top + 'px';
  const midX = (left + right) / 2, midY = (top + bottom) / 2;
  if (step === 1) return putTip(midX - w / 2, midY - h / 2); // the map: words go on top of it
  arrow.style.display = '';
  if (left > w + 90) { // beside it
    const y = Math.max(8, Math.min(midY - h / 2, vh - h - 8));
    putTip(left - w - 76, y);
    put(arrow, left - 66, midY - 24); // arrowhead lands level with the middle
    arrow.style.transform = '';
  } else if (vh - bottom > top) { // below it
    putTip(midX - w / 2, bottom + 54);
    put(arrow, midX - 28, bottom + 8);
    arrow.style.transform = 'rotate(-120deg)';
  } else { // above it
    putTip(midX - w / 2, top - h - 54);
    put(arrow, midX - 28, top - 48);
    arrow.style.transform = 'rotate(60deg)';
  }
}

function openTutorial() { step = -1; tutorial.showModal(); showStep(); }
tip.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.start) {
    document.querySelector(`.tabs [data-role="${b.dataset.start}"]`).click();
    step = 0;
    return showStep();
  }
  if ('next' in b.dataset && step < STEPS[role].length - 1) { step++; return showStep(); }
  tutorial.close();
};
tutorial.onclose = () => { save('cg.tutorial', true); if (step >= 0) home(); }; // also runs on Esc
document.getElementById('help').onclick = openTutorial;
addEventListener('resize', placeTip);
document.fonts?.ready.then(placeTip);
if (!load('cg.tutorial', false)) openTutorial();
