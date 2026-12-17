const endpoint = 'https://data.cityofnewyork.us/resource/43nn-pn8j.json';
const columns = ['camis', 'dba', 'boro', 'building', 'street', 'zipcode',
  'cuisine_description', 'latitude', 'longitude', 'grade', 'grade_date', 'inspection_date', 'action'];
const pageSize = 10000;
const compareDate = (a, b) => a.localeCompare(b);

function normalizedDate(value) {
  if (!value) return '';
  // NYC Open Data exports can contain ISO dates or M/D/YYYY.
  const text = String(value).trim();
  let date = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (date) return date[1] === '1900' ? '' : date[1] + '-' + date[2] + '-' + date[3];
  date = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (date && date[3] !== '1900') return date[3] + '-' + date[1].padStart(2, '0') + '-' + date[2].padStart(2, '0');
  return '';
}

// There may be one row per violation. Group by CAMIS (restaurant ID), retain
// newest dated details/action and most recent explicitly dated grade.
export function cleanRestaurants(rows) {
  const byId = new Map();
  for (const row of rows) {
    const id = String(row.camis ?? '').trim();
    const lat = Number(row.latitude);
    const lng = Number(row.longitude);
    if (!id || !row.dba || !Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < 40.45 || lat > 41.05 || lng < -74.30 || lng > -73.65) continue;
    const inspection = normalizedDate(row.inspection_date);
    const gradeDate = normalizedDate(row.grade_date);
    let current = byId.get(id);
    if (!current) {
      current = { id, name: '', lat, lng, borough: '', address: '', cuisine: '', grade: '', gradeDate: '', inspectionDate: '', action: '' };
      byId.set(id, current);
    }
    if (!current.name || compareDate(inspection, current.inspectionDate) > 0) {
      Object.assign(current, {
        name: String(row.dba), lat, lng,
        borough: String(row.boro || ''),
        address: [row.building, row.street].filter(Boolean).join(' '),
        cuisine: String(row.cuisine_description || 'Unspecified'),
        inspectionDate: inspection,
        action: String(row.action || ''),
      });
    } else if (inspection && inspection === current.inspectionDate && /establishment (re-opened|re-closed|closed)/i.test(row.action || '')) {
      // For conflicting same-day actions, prefer reopen over closed (no time of day is supplied).
      if (!/re-opened/i.test(current.action)) current.action = String(row.action);
    }
    const grade = String(row.grade || '').trim().toUpperCase();
    if (grade && gradeDate && (!current.gradeDate || compareDate(gradeDate, current.gradeDate) > 0)) {
      current.gradeDate = gradeDate;
      current.grade = grade;
    }
  }
  return [...byId.values()].filter((r) => !/establishment (re-closed|closed)/i.test(r.action));
}

export async function fetchRestaurants(bounds, signal, onProgress = () => {}) {
  // Spatial prefilter in the data API; group identical violation rows before paging.
  const [west, south, east, north] = bounds.map((n) => Number(n.toFixed(6)));
  const where = 'latitude between ' + south + ' and ' + north +
    ' and longitude between ' + west + ' and ' + east +
    ' and camis is not null';
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({
      '$select': columns.join(','),
      '$where': where,
      '$group': columns.join(','),
      '$order': columns.join(','),
      '$limit': String(pageSize),
      '$offset': String(offset),
    });
    const response = await fetch(endpoint + '?' + query, { signal });
    if (!response.ok) throw new Error('NYC Open Data returned error ' + response.status + '. Try importing its CSV.');
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Unexpected NYC Open Data response.');
    rows.push(...batch);
    onProgress(rows.length);
    if (batch.length < pageSize) break;
  }
  return cleanRestaurants(rows);
}

// A small CSV reader that honors quoted commas, escaped quotes and newlines.
export function parseCSV(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      row.push(value); value = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(value);
      if (row.some((v) => v !== '')) rows.push(row);
      row = []; value = '';
    } else value += ch;
  }
  if (quoted) throw new Error('CSV ends inside a quoted field.');
  if (value || row.length) { row.push(value); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map((v) => v.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, '_'));
  for (const field of ['camis', 'dba', 'latitude', 'longitude']) {
    if (!headers.includes(field)) throw new Error('The CSV is missing the ' + field + ' column.');
  }
  return rows.map((values) => Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ''])));
}
