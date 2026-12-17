import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { defaultSession, encodeSession, decodeSession, validLocation, shareUrl } from '../src/session.js';
import { cleanRestaurants, parseCSV } from '../src/data.js';
import { createIsochrone, sharedArea, restaurantsInside } from '../src/spatial.js';

const context = {};
vm.runInNewContext(fs.readFileSync(new URL('../vendor/turf.min.js', import.meta.url), 'utf8'), context);
const turf = context.turf;
const base = { camis: '101', dba: 'Test fixture', latitude: '40.73', longitude: '-73.99', cuisine_description: 'Thai' };

test('share link round trip preserves participant data but not key', () => {
  const s = defaultSession();
  Object.assign(s.a, { lat: 40.73586, lng: -73.99108, mode: 'cycling-regular', time: 15 });
  s.apiKey = 'not-to-be-shared';
  const fragment = encodeSession(s);
  assert.equal(fragment.includes('not-to-be-shared'), false);
  assert.deepEqual(decodeSession(fragment).a, s.a);
  assert.deepEqual(decodeSession(fragment).b, s.b);
  assert.equal(new URL(shareUrl(s, 'https://example.test/')).origin, 'https://example.test');
  assert.deepEqual(decodeSession('#meeting=bad'), defaultSession());
  assert.equal(validLocation({ lat: 0, lng: 0 }), false);
});

test('duplicate inspections collapse to CAMIS; latest dated grade kept', () => {
  const result = cleanRestaurants([
    { ...base, grade: 'B', grade_date: '2025-01-01', inspection_date: '2025-01-01' },
    { ...base, grade: 'A', grade_date: '2026-01-01', inspection_date: '2026-01-01' },
    { ...base, grade: 'A', grade_date: '2026-01-01', inspection_date: '2026-01-01' },
    { ...base, camis: '102', latitude: '0' },
    { ...base, camis: '103', inspection_date: '2026-06-01', action: 'Establishment Closed by DOHMH' },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].grade, 'A');
  assert.equal(result[0].gradeDate, '2026-01-01');
});

test('official CSV headers and quoted values parse', () => {
  const [r] = parseCSV('CAMIS,DBA,Latitude,Longitude,Cuisine Description,Grade Date\r\n1,"Cafe, ""Hello""",40.73,-73.99,Coffee/Tea,12/1/2026');
  assert.equal(r.dba, 'Cafe, "Hello"');
  assert.equal(r.cuisine_description, 'Coffee/Tea');
  assert.equal(r.grade_date, '12/1/2026');
});

test('Turf computes polygon intersection and finds only interior restaurants', async () => {
  const a = await createIsochrone({ lng: -73.99108, lat: 40.73586, mode: 'foot-walking', time: 15 }, 'preview', '', turf);
  const b = await createIsochrone({ lng: -73.99733, lat: 40.73082, mode: 'foot-walking', time: 15 }, 'preview', '', turf);
  const overlap = sharedArea(a, b, turf);
  assert.ok(overlap);
  assert.ok(turf.area(overlap) > 0);
  const inside = restaurantsInside([{ id: 'in', lng: -73.994, lat: 40.733 }, { id: 'out', lng: -74.2, lat: 40.6 }], overlap, turf);
  assert.equal(inside.length, 1);
  assert.equal(inside[0].id, 'in');
  const far = await createIsochrone({ lng: -74.2, lat: 40.6, mode: 'foot-walking', time: 15 }, 'preview', '', turf);
  assert.equal(sharedArea(a, far, turf), null);
});
