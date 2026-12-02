const reportThreshold = 3;
const searchSurgeThreshold = 15;
const signalWindowMs = 15 * 60 * 1000;
const activityBucketMs = 15 * 60 * 1000;
const activityBucketCount = 25;

function summarizeSignalTimes(reportTimes, searchTimes, nowMs) {
  const windowStart = nowMs - signalWindowMs;
  const recentReportTimes = reportTimes
    .filter((timestamp) => timestamp >= windowStart)
    .sort((first, second) => second - first);
  const recentSearchTimes = searchTimes
    .filter((timestamp) => timestamp >= windowStart)
    .sort((first, second) => second - first);
  const reportCount = recentReportTimes.length;
  const isDisrupted = reportCount >= reportThreshold;

  return {
    reportCount,
    searchCount: recentSearchTimes.length,
    isDisrupted,
    reportExpiresAtMs: reportCount
      ? recentReportTimes[0] + signalWindowMs
      : null,
    disruptionExpiresAtMs: isDisrupted
      ? recentReportTimes[reportThreshold - 1] + signalWindowMs
      : null,
    searchSurgeExpiresAtMs: recentSearchTimes.length >= searchSurgeThreshold
      ? recentSearchTimes[searchSurgeThreshold - 1] + signalWindowMs
      : null,
    searchExpiresAtMs: recentSearchTimes.length
      ? Math.max(...recentSearchTimes) + signalWindowMs
      : null,
  };
}

function addActivityBucket(activityBuckets, kind, nowMs) {
  const currentBucketStartMs = Math.floor(nowMs / activityBucketMs) * activityBucketMs;
  const firstBucketStartMs = currentBucketStartMs -
    (activityBucketCount - 1) * activityBucketMs;
  const buckets = activityBuckets
    .filter((bucket) => (
      bucket.bucketStartMs >= firstBucketStartMs &&
      bucket.bucketStartMs <= currentBucketStartMs
    ))
    .map((bucket) => ({ ...bucket }));
  let currentBucket = buckets.find(
    (bucket) => bucket.bucketStartMs === currentBucketStartMs,
  );

  if (!currentBucket) {
    currentBucket = {
      bucketStartMs: currentBucketStartMs,
      searchCount: 0,
      reportCount: 0,
    };
    buckets.push(currentBucket);
  }

  if (kind === 'search') {
    currentBucket.searchCount += 1;
  } else {
    currentBucket.reportCount += 1;
  }

  return buckets.sort((first, second) => first.bucketStartMs - second.bucketStartMs);
}

module.exports = { addActivityBucket, summarizeSignalTimes };
