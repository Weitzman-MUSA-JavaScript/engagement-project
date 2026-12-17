/**
 * Backend Service - Completed Version (app_final/)
 *
 * Persists all vibe observations and endorsements to Google Cloud Firestore!
 *
 * Demonstrates:
 * 1. Initializing Firebase & Firestore (initializeApp, getFirestore)
 * 2. Writing documents to a collection (addDoc, collection)
 * 3. Server-side query filtering (query, where)
 * 4. Real-time push subscriptions (onSnapshot)
 * 5. Atomic document field increments (doc, updateDoc, increment)
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  increment,
} from 'https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js';
import { firebaseConfig } from './config.js';

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initalize Firestore connection. The following security policy is implemented
// on the collection:
//
// rules_version = '2';

// service cloud.firestore {
//   match /databases/{database}/documents {
//     match /newProperties/{document=**} {
//       allow read, create: if true;
//       allow update, delete: if false;
//     }

//     match /reuseIdeas/{document=**} {
//       allow read, create: if true;
//       allow update: if request.resource.data.diff(resource.data).affectedKeys().hasOnly(['votes']);
//       allow delete: if false;
//     }

//     match /{buildingCollection}/{document=**} {
//       allow read, create: if true;
//       allow update: if request.resource.data.diff(resource.data).affectedKeys().hasOnly(['votes']);
//       allow delete: if false;
//     }
//   }
// }

const db = getFirestore(app);

const NEW_PROPERTIES_COLLECTION = 'newProperties';
const REUSE_IDEAS_COLLECTION = 'reuseIdeas';

/**
 * Backend service for persisting new properties and adaptive reuse ideas to Firestore.
 */
const Backend = {
  events: null,
  newProperties: [],
  reuseIdeas: [],
  _loadNewPropertiesPromise: null,
  _loadReuseIdeasPromise: null,

  /**
   * Initializes event listeners and loads initial Firestore collections.
   * @param {EventTarget} events
   */
  init(events) {
    Backend.events = events;

    events.addEventListener('upvote-idea', async (e) => {
      const { docId, id } = e.detail || {};
      await Backend.voteIdea(docId || id, 'upvote', events);
    });

    events.addEventListener('downvote-idea', async (e) => {
      const { docId, id } = e.detail || {};
      await Backend.voteIdea(docId || id, 'downvote', events);
    });

    Backend.loadNewProperties(events);
    Backend.loadReuseIdeas(events);
  },

  _toPlainGeoJSON(location) {
    if (!location.geometry) return null;
    return {
      type: 'Feature',
      geometry: {
        type: location.geometry.type,
        coordinates: Array.isArray(location.geometry.coordinates)
          ? [...location.geometry.coordinates]
          : [],
      },
      properties: location.properties
        ? JSON.parse(JSON.stringify(location.properties))
        : {},
    };
  },

  /**
   * Save a new abandoned/vacant property report to the `newProperties` collection.
   * @param {Object} newPropertyData
   * @param {EventTarget} [events=Backend.events]
   * @returns {Promise<Object>}
   */
  async saveNewProperty(newPropertyData, events = Backend.events) {
    const newProperty = JSON.parse(JSON.stringify({
      id: `newProperty_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      ...newPropertyData,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    }));

    try {
      const coll = collection(db, NEW_PROPERTIES_COLLECTION);
      const docRef = await addDoc(coll, newProperty);
      newProperty.docId = docRef.id;
      console.log('New property added!');
    } catch (e) {
      console.error('Error adding new property:', e);
      throw e;
    }

    Backend.newProperties.push(newProperty);
    events.dispatchEvent(new CustomEvent('new-properties:updated', {
      detail: { newProperties: Backend.newProperties, newProperty },
    }));
    return newProperty;
  },

  _toCollectionName(propertyName) {
    const cleaned = String(propertyName || 'Selected Property')
      .trim()
      .replaceAll('/', '-');
    return cleaned || 'Selected Property';
  },

  /**
   * Save an adaptive reuse idea to a Firestore collection named after the property
   * (and index it in `reuseIdeas` so the sidebar can load all ideas across buildings).
   * @param {Object} reuseData
   * @param {EventTarget} [events=Backend.events]
   * @returns {Promise<Object>}
   */
  async saveReuseIdea(reuseData, events = Backend.events) {
    const props = reuseData.location.properties || {};
    const propertyName =
      reuseData.propertyName ||
      props['abandoned:name'] ||
      props.name ||
      props.old_name ||
      props['disused:name'] ||
      props.address ||
      'Selected Property';

    const collectionName = Backend._toCollectionName(propertyName);

    const reuseIdea = JSON.parse(JSON.stringify({
      id: `reuseIdea_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      ...reuseData,
      propertyName,
      collectionName,
      location: Backend._toPlainGeoJSON(reuseData.location),
      votes: 0,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
    }));

    // Save to the property-named Firestore collection and the `reuseIdeas` index
    try {
      const buildingColl = collection(db, collectionName);
      const buildingDocRef = await addDoc(buildingColl, reuseIdea);
      reuseIdea.buildingDocId = buildingDocRef.id;

      const indexColl = collection(db, REUSE_IDEAS_COLLECTION);
      const indexDocRef = await addDoc(indexColl, reuseIdea);
      reuseIdea.docId = indexDocRef.id;
      console.log('Reuse idea added!');
    } catch (e) {
      console.error('Error adding reuse idea:', e);
      throw e;
    }

    Backend.reuseIdeas.unshift(reuseIdea);
    events.dispatchEvent(new CustomEvent('reuse-ideas:updated', {
      detail: { reuseIdeas: Backend.reuseIdeas, reuseIdea },
    }));
    return reuseIdea;
  },

  async _loadCollectionHelper(collectionName) {
    const coll = collection(db, collectionName);
    const snapshot = await getDocs(coll);
    return snapshot.docs.map((d) => ({ docId: d.id, ...d.data() }));
  },

  async loadNewProperties(events = Backend.events) {
    if (Backend.newProperties.length > 0) return Backend.newProperties;

    events.dispatchEvent(new CustomEvent('load-new-properties'));
    Backend._loadNewPropertiesPromise ||= Backend._loadCollectionHelper(NEW_PROPERTIES_COLLECTION);
    try {
      const newProperties = await Backend._loadNewPropertiesPromise;
      Backend.newProperties = newProperties;
      events.dispatchEvent(new CustomEvent('load-new-properties:success', {
        detail: { newProperties },
      }));
      return newProperties;
    } catch (error) {
      console.error('Error loading new properties:', error);
      events.dispatchEvent(new CustomEvent('load-new-properties:error', { detail: { error } }));
      return [];
    }
  },

  async loadReuseIdeas(events = Backend.events) {
    if (Backend.reuseIdeas.length > 0) return Backend.reuseIdeas;

    events.dispatchEvent(new CustomEvent('load-reuse-ideas'));
    Backend._loadReuseIdeasPromise ||= Backend._loadCollectionHelper(REUSE_IDEAS_COLLECTION);
    try {
      const reuseIdeas = await Backend._loadReuseIdeasPromise;
      reuseIdeas.sort((a, b) => {
        const bVotes = b.votes ?? ((b.upvotes || 0) - (b.downvotes || 0));
        const aVotes = a.votes ?? ((a.upvotes || 0) - (a.downvotes || 0));
        const scoreDiff = bVotes - aVotes;
        if (scoreDiff !== 0) return scoreDiff;
        return String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''));
      });
      Backend.reuseIdeas = reuseIdeas;
      events.dispatchEvent(new CustomEvent('load-reuse-ideas:success', {
        detail: { reuseIdeas },
      }));
      return reuseIdeas;
    } catch (error) {
      console.error('Error loading reuse ideas:', error);
      events.dispatchEvent(new CustomEvent('load-reuse-ideas:error', { detail: { error } }));
      return [];
    }
  },

  async getNewProperties() {
    await Backend.loadNewProperties();
    return Backend.newProperties;
  },

  async getReuseIdeas() {
    await Backend.loadReuseIdeas();
    return Backend.reuseIdeas;
  },

  /**
   * Increment or decrement the net vote count (`votes`) for a reuse idea in Firestore and memory.
   * @param {string} identifier Firestore docId or idea.id
   * @param {'upvote'|'downvote'} type
   * @param {EventTarget} [events=Backend.events]
   */
  async voteIdea(identifier, type, events = Backend.events) {
    if (!identifier) return null;
    const idea = Backend.reuseIdeas.find((item) => item.docId === identifier || item.id === identifier);
    if (!idea) return null;

    const delta = type === 'downvote' ? -1 : 1;
    const currentVotes = idea.votes ?? ((idea.upvotes || 0) - (idea.downvotes || 0));
    idea.votes = currentVotes + delta;

    if (idea.docId) {
      try {
        await updateDoc(doc(db, REUSE_IDEAS_COLLECTION, idea.docId), {
          votes: increment(delta),
        });
      } catch (e) {
        console.error('Error updating votes:', e);
      }
    }

    if (idea.collectionName && idea.buildingDocId) {
      try {
        await updateDoc(doc(db, idea.collectionName, idea.buildingDocId), {
          votes: increment(delta),
        });
      } catch (e) {
        console.error(`Error updating votes in ${idea.collectionName}:`, e);
      }
    }

    Backend.reuseIdeas.sort((a, b) => {
      const bVotes = b.votes ?? ((b.upvotes || 0) - (b.downvotes || 0));
      const aVotes = a.votes ?? ((a.upvotes || 0) - (a.downvotes || 0));
      return bVotes - aVotes;
    });

    events?.dispatchEvent(new CustomEvent('reuse-ideas:updated', {
      detail: { reuseIdeas: Backend.reuseIdeas, reuseIdea: idea },
    }));
    return idea;
  },
};

export { Backend };
