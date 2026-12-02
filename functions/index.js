const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const { addActivityBucket, summarizeSignalTimes } = require('./signal-summary');

initializeApp();

const db = getFirestore();
const signalWindowMs = 15 * 60 * 1000;
const stationCodePattern = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

exports.submitStationSignal = onCall(
  {
    region: 'asia-southeast1',
    maxInstances: 10,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in anonymously before sending a signal.');
    }

    const { stationCode, kind } = request.data || {};
    if (
      typeof stationCode !== 'string' ||
      stationCode.length > 64 ||
      !stationCodePattern.test(stationCode)
    ) {
      throw new HttpsError('invalid-argument', 'A valid station code is required.');
    }

    if (kind !== 'search' && kind !== 'report') {
      throw new HttpsError('invalid-argument', 'Signal kind must be search or report.');
    }

    const nowMs = Date.now();
    const windowStart = Timestamp.fromMillis(nowMs - signalWindowMs);
    const createdAt = Timestamp.fromMillis(nowMs);
    const collectionName = kind === 'report' ? 'reports' : 'searches';
    const eventRef = db
      .collection(collectionName)
      .doc(`${request.auth.uid}_${stationCode}`);
    const signalRef = db.collection('stationSignals').doc(stationCode);

    return db.runTransaction(async (transaction) => {
      const previousEvent = await transaction.get(eventRef);
      if (
        previousEvent.exists &&
        previousEvent.get('createdAt').toMillis() > windowStart.toMillis()
      ) {
        return { accepted: false, reason: 'cooldown' };
      }

      const reportsQuery = db
        .collection('reports')
        .where('stationCode', '==', stationCode)
        .where('createdAt', '>=', windowStart);
      const searchesQuery = db
        .collection('searches')
        .where('stationCode', '==', stationCode)
        .where('createdAt', '>=', windowStart);
      const [reportsSnapshot, searchesSnapshot, signalSnapshot] = await Promise.all([
        transaction.get(reportsQuery),
        transaction.get(searchesQuery),
        transaction.get(signalRef),
      ]);

      const reportTimes = new Map(
        reportsSnapshot.docs.map((document) => [
          document.id,
          document.get('createdAt').toMillis(),
        ]),
      );
      const searchTimes = new Map(
        searchesSnapshot.docs.map((document) => [
          document.id,
          document.get('createdAt').toMillis(),
        ]),
      );

      if (kind === 'report') {
        reportTimes.set(eventRef.id, nowMs);
      } else {
        searchTimes.set(eventRef.id, nowMs);
      }

      const summary = summarizeSignalTimes(
        [...reportTimes.values()],
        [...searchTimes.values()],
        nowMs,
      );
      const activityBuckets = addActivityBucket(
        signalSnapshot.get('activityBuckets') || [],
        kind,
        nowMs,
      );
      const revision = (signalSnapshot.get('revision') || 0) + 1;

      transaction.set(eventRef, {
        stationCode,
        uid: request.auth.uid,
        createdAt,
      });
      transaction.set(signalRef, {
        stationCode,
        revision,
        reportCount: summary.reportCount,
        searchCount: summary.searchCount,
        isDisrupted: summary.isDisrupted,
        activityBuckets,
        reportExpiresAt: summary.reportExpiresAtMs
          ? Timestamp.fromMillis(summary.reportExpiresAtMs)
          : null,
        disruptionExpiresAt: summary.disruptionExpiresAtMs
          ? Timestamp.fromMillis(summary.disruptionExpiresAtMs)
          : null,
        searchSurgeExpiresAt: summary.searchSurgeExpiresAtMs
          ? Timestamp.fromMillis(summary.searchSurgeExpiresAtMs)
          : null,
        searchExpiresAt: summary.searchExpiresAtMs
          ? Timestamp.fromMillis(summary.searchExpiresAtMs)
          : null,
        updatedAt: createdAt,
      });

      return { accepted: true };
    });
  },
);
