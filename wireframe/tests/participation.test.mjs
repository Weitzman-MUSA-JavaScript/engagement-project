import test from 'node:test';
import assert from 'node:assert/strict';
import { places, searchPlaces, validateLocation, validateDescription, responseSummary, seedContributions, filterContributions, escapeText } from '../js/data.js';
import { emptyData, putContribution, putResponse, readDemo, saveDemo } from '../js/storage.js';

test('location search accepts familiar intersection wording and returns ambiguous matches', () => {
  assert.equal(searchPlaces('46th and Baltimore')[0].id, 'p1');
  assert.equal(searchPlaces('Clark Park')[0].id, 'p2');
  assert.equal(searchPlaces('Walnut').length, 2);
  assert.equal(searchPlaces('').length, 0);
});

test('pin coordinates must be present, finite, in bounds, and named', () => {
  assert.equal(validateLocation(places[0]), '');
  for (const value of [null, { x: NaN, y: 10, label: 'A' }, { x: 101, y: 2, label: 'A' }, { x: 1, y: 2, label: ' ' }]) assert.ok(validateLocation(value));
});

test('contribution validation does not select answers on behalf of a participant', () => {
  assert.equal(validateDescription({}).length, 3);
  assert.equal(validateDescription({ kind: 'concern', topic: 'other', description: 'A place that matters.' }).length, 0);
  assert.equal(validateDescription({ kind: 'asset', topic: 'gathering', description: 'x'.repeat(601) }).length, 1);
});

test('retries upsert a stable draft ID instead of creating another contribution', () => {
  const pin = { id: 'draft-1', description: 'Example' };
  const once = putContribution(emptyData(), pin);
  const twice = putContribution(once, { ...pin, description: 'Updated example' });
  assert.equal(twice.contributions.length, 1);
  assert.equal(twice.contributions[0].description, 'Updated example');
  assert.equal(once.contributions[0].description, 'Example');
});

test('changing a response replaces its previous answer and keeps the denominator stable', () => {
  const pin = seedContributions[0];
  let data = putResponse(emptyData(), pin.id, 0, 'Similar');
  const first = responseSummary(pin, data.responses[pin.id]);
  data = putResponse(data, pin.id, 1, 'Different');
  const second = responseSummary(pin, data.responses[pin.id]);
  assert.equal(first.total, second.total);
  assert.equal(second.counts[0], first.counts[0] - 1);
  assert.equal(second.counts[1], first.counts[1] + 1);
  assert.throws(() => putResponse(data, pin.id, 3, ''), /Choose/);
  assert.equal(responseSummary({ exampleCounts: [0, 0, 0] }).total, 0);
});

test('session and topic filters intersect without rewriting stored data', () => {
  const filtered = filterContributions(seedContributions, { session: 'earlier', topic: 'walking' });
  assert.deepEqual(filtered.map((pin) => pin.id), ['example-1']);
  assert.equal(seedContributions.length, 6);
});

test('corrupt or blocked storage is recoverable and write failures propagate', () => {
  assert.deepEqual(readDemo({ getItem: () => '{broken' }), emptyData());
  assert.deepEqual(readDemo(null), emptyData());
  assert.throws(() => saveDemo({ setItem() { throw new Error('Quota'); } }, emptyData()), /Quota/);
  let stored;
  const storage = { setItem(key, value) { stored = value; }, getItem() { return stored; } };
  const data = putResponse(emptyData(), 'one', 2, 'Unsure');
  saveDemo(storage, data);
  assert.deepEqual(readDemo(storage), data);
});

test('participant descriptions and attribute values are escaped as text', () => {
  assert.equal(escapeText('<img onerror="alert(1)">'), '&lt;img onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(escapeText("a'b & c"), 'a&#39;b &amp; c');
});
