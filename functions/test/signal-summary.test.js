const assert = require('node:assert/strict');
const test = require('node:test');
const {
  addActivityBucket,
  summarizeSignalTimes,
} = require('../signal-summary');

const now = 1_700_000_000_000;
const minute = 60 * 1000;
const activityBucketMs = 15 * minute;

test('does not flag fewer than three recent reports', () => {
  const summary = summarizeSignalTimes(
    [now - minute, now - 2 * minute],
    [],
    now,
  );

  assert.equal(summary.reportCount, 2);
  assert.equal(summary.isDisrupted, false);
  assert.equal(summary.disruptionExpiresAtMs, null);
});

test('flags three reports and expires when the threshold reports age out', () => {
  const summary = summarizeSignalTimes(
    [now - 2 * minute, now - 8 * minute, now - 14 * minute],
    [],
    now,
  );

  assert.equal(summary.isDisrupted, true);
  assert.equal(summary.disruptionExpiresAtMs, now + minute);
});

test('excludes expired reports and counts recent searches separately', () => {
  const summary = summarizeSignalTimes(
    [now - 16 * minute, now - minute],
    [now - 2 * minute, now - minute],
    now,
  );

  assert.equal(summary.reportCount, 1);
  assert.equal(summary.isDisrupted, false);
  assert.equal(summary.searchCount, 2);
});

test('requires 15 recent searches for a surge and expires when the threshold ages out', () => {
  const searches = Array.from({ length: 15 }, (_, index) => now - index * minute);
  const belowThreshold = summarizeSignalTimes([], searches.slice(0, 14), now);
  const summary = summarizeSignalTimes([], searches, now);

  assert.equal(belowThreshold.searchCount, 14);
  assert.equal(belowThreshold.searchSurgeExpiresAtMs, null);
  assert.equal(summary.searchCount, 15);
  assert.equal(summary.searchSurgeExpiresAtMs, now + minute);
});

test('increments a 15-minute activity bucket and drops buckets outside six hours', () => {
  const currentBucketStartMs = Math.floor(now / activityBucketMs) * activityBucketMs;
  const activityBuckets = [
    {
      bucketStartMs: currentBucketStartMs - 25 * activityBucketMs,
      searchCount: 4,
      reportCount: 0,
    },
    {
      bucketStartMs: currentBucketStartMs,
      searchCount: 2,
      reportCount: 1,
    },
  ];

  const withSearch = addActivityBucket(activityBuckets, 'search', now);
  const result = addActivityBucket(withSearch, 'report', now);

  assert.equal(result.length, 1);
  assert.deepEqual(result[0], {
    bucketStartMs: currentBucketStartMs,
    searchCount: 3,
    reportCount: 2,
  });
});
