/**
 * Vacant & Abandoned Buildings Search and Spatial Analysis
 *
 * Loads vacant/abandoned building features for `#search-address` autocomplete
 * and provides `BuildingAnalysis` Turf.js spatial lookup methods (neighborhood,
 * zoning, nearest park distance, opportunity zone, neighborhood score, and SIA).
 */

import { dataSources, instanceSettings, fetchJsonSafe } from '../config.js';
import { getNeighborhoods } from './neighborhoods.js';
import * as turf from 'https://cdn.jsdelivr.net/npm/@turf/turf@7/+esm';

const PROPERTY_URL = dataSources.buildings;
const ZONING_URL = dataSources.zoning;
const PARKS_URL = dataSources.parks;
const OPPORTUNITY_URL = dataSources.opportunityZones;
const SCORE_URL = dataSources.neighborhoodScore;
const SIA_URL = dataSources.storeImproveArea;

const PROPERTY_VIEWS = {
  all: {
    center: [instanceSettings.initialCenter[1], instanceSettings.initialCenter[0]],
    zoom: instanceSettings.initialZoom,
  },
};

const PROPERTY_GEOMETRIES = {};

/**
 * Extract status from feature.properties and formats it nicely
 * @param {object} property
 * @returns {object|null}
 */
function deriveStatus(props) {
  if (props.status) return props.status;
  if (props['demolished:property']) return 'Demolished';
  if (props.abandoned === 'yes' || props['abandoned:name']) return 'Abandoned';
  if (props.vacant === 'yes' || props.shop === 'vacant') return 'Vacant';
  if (props.disused === 'yes' || props['disused:amenity'] || props['disused:shop'] || props['disused:name']) {
    return 'Disused';
  }
  return 'Empty / Abandoned';
}

/**
 * Loads abandoned/vacant buildings from GeoJSON, populates PROPERTY_VIEWS
 * and PROPERTY_GEOMETRIES, and returns a sorted list of property entries.
 *
 * @param {string} [url=PROPERTY_URL]
 * @returns {Promise<Array<{id: string, name: string, label: string, center: number[]|null, feature: object}>>}
 */
async function getBuildings(url = PROPERTY_URL) {
  const geojson = await fetchJsonSafe(url);
  const seen = new Set();
  const property = [];

  // for every object in the property_url, grab its features, create a list of building entries
  for (const feature of geojson.features || []) {
    if (!feature?.geometry) continue;
    const props = feature.properties || {};
    const address = props.address || null;
    const name = props['abandoned:name'] || props.name || props.old_name || props['disused:name'] || null;
    const label = address || name;
    const id = String(props['@id'] ?? feature.id ?? label ?? '');

    // add if new label
    if (!label || !id || seen.has(id)) continue;
    seen.add(id);

    const coords = Array.isArray(feature.geometry.coordinates) ? feature.geometry.coordinates : null;
    const center = coords && coords.length >= 2 ? [coords[1], coords[0]] : null;

    const entry = {
      id,
      name: name || label,
      address,
      label,
      center,
      feature,
    };

    property.push(entry);

    if (!PROPERTY_GEOMETRIES[id]) {
      PROPERTY_GEOMETRIES[id] = feature.geometry;
    }

    if (entry.center) {
      PROPERTY_VIEWS[id] = {
        center: entry.center,
        zoom: 16,
      };
    }
  }

  property.sort((a, b) => a.label.localeCompare(b.label));
  return property;
}

/**
 * Binds #search-address to allow typing or selecting a property address
 * from a dropdown list and flies the map to the chosen property.
 *
 * @param {maplibregl.Map} map
 */
async function buildingSelect(map) {
  const input = document.querySelector('#search-address');
  const suggestionsList = document.querySelector('#address-suggestions');

  if (!input || !suggestionsList) return;

  let property = [];
  property = await getBuildings();

  const flyToView = (view) => {
    if (!map || !view) return;
    map.flyTo({
      center: [view.center[1], view.center[0]],
      zoom: view.zoom,
      essential: true,
    });
  };

  const selectProperty = (entry) => {
    if (!entry) {
      input.value = '';
      suggestionsList.classList.add('hidden');
      flyToView(PROPERTY_VIEWS.all);
      return;
    }
    input.value = entry.label;
    suggestionsList.classList.add('hidden');
    flyToView(PROPERTY_VIEWS[entry.id]);
  };

  const getFiltered = (query) => {
    const q = query.trim().toLowerCase();
    if (!q) return property;
    return property.filter((n) =>
      n.label.toLowerCase().includes(q) || (n.name && n.name.toLowerCase().includes(q)),
    );
  };

  const renderSuggestions = (query = '') => {
    const matches = getFiltered(query);
    suggestionsList.replaceChildren();

    if (!query.trim()) {
      const allItem = document.createElement('li');
      allItem.textContent = 'All Properties';
      allItem.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectProperty(null);
      });
      suggestionsList.appendChild(allItem);
    }

    for (const entry of matches) {
      const li = document.createElement('li');
      li.textContent = entry.label;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectProperty(entry);
      });
      suggestionsList.appendChild(li);
    }

    suggestionsList.classList.toggle('hidden', suggestionsList.children.length === 0);
  };

  input.addEventListener('focus', () => renderSuggestions(input.value));
  input.addEventListener('click', () => renderSuggestions(input.value));
  input.addEventListener('input', () => {
    renderSuggestions(input.value);
  });

  input.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      suggestionsList.classList.add('hidden');
      return;
    }
    if (evt.key === 'Enter') {
      evt.preventDefault();
      const q = input.value.trim().toLowerCase();
      if (!q) {
        selectProperty(null);
        return;
      }
      const exact = property.find(
        (n) =>
          n.label.toLowerCase() === q ||
          (n.name && n.name.toLowerCase() === q),
      );
      const match = exact || getFiltered(input.value)[0];
      if (match) selectProperty(match);
    }
  });

  const form = input.closest('form');
  if (form) {
    form.addEventListener('submit', (evt) => evt.preventDefault());
    form.addEventListener('reset', () => selectProperty(null));
  };

  document.addEventListener('click', (evt) => {
    if (!evt.target.closest('#address-search-container')) {
      suggestionsList.classList.add('hidden');
    }
  });
}

/**
 * Property spatial analysis service for fetching reference layers and
 * calculating neighborhood, zoning, park distance, opportunity zone,
 * neighborhood score, and storefront improvement area metrics.
 */
const BuildingAnalysis = {
  zoning: null,
  parks: null,
  opportunityZones: null,
  neighborhoodScores: null,
  storeImproveAreas: null,
  neighborhoods: null,

  _promises: {},

  /**
   * Fetch and cache a GeoJSON reference layer once.
   * @param {string} key - Cache key on BuildingAnalysis
   * @param {string} url - GeoJSON URL
   * @returns {Promise<Object|null>}
   */
  _getLayer: async (key, url) => {
    if (BuildingAnalysis[key]) return BuildingAnalysis[key];
    BuildingAnalysis._promises[key] ||= fetchJsonSafe(url).then((data) => {
      BuildingAnalysis[key] = data;
      return data;
    });
    return BuildingAnalysis._promises[key];
  },

  /**
   * Extract a Turf.js Point ([lon, lat]) from a GeoJSON feature or property entry.
   * @param {object} property
   * @returns {object|null}
   */
  _getPoint: (property) => {
    const coords = property?.geometry?.coordinates || property?.feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    return turf.point([coords[0], coords[1]]);
  },

  getNeighborhoods: async () => {
    if (BuildingAnalysis.neighborhoods) return BuildingAnalysis.neighborhoods;
    BuildingAnalysis._promises.neighborhoods ||= getNeighborhoods().then((data) => {
      BuildingAnalysis.neighborhoods = data;
      return data;
    });
    return BuildingAnalysis._promises.neighborhoods;
  },

  getZoning: () => BuildingAnalysis._getLayer('zoning', ZONING_URL),
  getParks: () => BuildingAnalysis._getLayer('parks', PARKS_URL),
  getOpportunityZones: () => BuildingAnalysis._getLayer('opportunityZones', OPPORTUNITY_URL),
  getNeighborhoodScores: () => BuildingAnalysis._getLayer('neighborhoodScores', SCORE_URL),
  getStoreImproveAreas: () => BuildingAnalysis._getLayer('storeImproveAreas', SIA_URL),

  /**
   * Extract status from feature.properties and formats it nicely
   * @param {object} property
   * @returns {object|null}
    */
  getStatus: (property) => {
    if (!property) return 'Empty / Abandoned';
    const props = property.properties || property;
    if (props.status) return props.status;
    if (props['demolished:property']) return 'Demolished';
    if (props.abandoned === 'yes' || props['abandoned:name']) return 'Abandoned';
    if (props.vacant === 'yes' || props.shop === 'vacant') return 'Vacant';
    if (props.disused === 'yes' || props['disused:amenity'] || props['disused:shop'] || props['disused:name']) {
      return 'Disused';
    }
    return 'Empty / Abandoned';
  },

  /**
   * Determines the neighborhood entry containing a given property feature using Turf.js.
   *
   * @param {object} property GeoJSON Point feature or property entry from getProperty()
   * @returns {Promise<object|null>} Matching neighborhood entry, or null if not found
   */
  getNeighborhoodForProperty: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return null;

    const neighborhoods = await BuildingAnalysis.getNeighborhoods();
    for (const neighborhood of neighborhoods || []) {
      if (neighborhood.feature && turf.booleanPointInPolygon(propertyPoint, neighborhood.feature)) {
        return neighborhood;
      }
    }
    return null;
  },

  /**
   * Determines zoning of a property.
   * @param {object} property GeoJSON Point feature or property entry from getProperty()
   * @returns {Promise<object|null>} Matching zoning description entry, or null if not found
   */
  zoningForProperty: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return null;

    const zoningGeojson = await BuildingAnalysis.getZoning();
    if (!zoningGeojson) return null;

    for (const feature of zoningGeojson.features || []) {
      if (feature?.geometry && turf.booleanPointInPolygon(propertyPoint, feature)) {
        return {
          Description: feature.properties?.ZONE_DESC ?? null,
          Corridor: feature.properties?.CMP_DESC ?? null,
        };
      }
    }
    return null;
  },

  /**
   * Calculates the distance from a property to the nearest park.
   * @param {object} property - The property for which to calculate distance.
   * @returns {Promise<number|null>} The distance to the nearest park in miles, or null if not found.
   */
  parkDistance: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return null;

    const parksGeojson = await BuildingAnalysis.getParks();
    if (!parksGeojson) return null;

    let minDistance = Infinity;
    for (const feature of parksGeojson.features || []) {
      if (!feature?.geometry) continue;
      const distance = turf.pointToPolygonDistance(propertyPoint, feature, { units: 'miles' });
      if (distance < minDistance) {
        minDistance = distance;
      }
    }
    return Number.isFinite(minDistance) ? minDistance : null;
  },

  /**
   * Determines if a property is located in an opportunity zone.
   * @param {object} property - The property for which to check opportunity zone status.
   * @returns {Promise<boolean>} True if the property is in an opportunity zone, false otherwise.
   */
  getOpportunityZoneStatus: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return false;

    const opportunityGeojson = await BuildingAnalysis.getOpportunityZones();
    if (!opportunityGeojson) return false;

    for (const feature of opportunityGeojson.features || []) {
      if (feature?.geometry && turf.booleanPointInPolygon(propertyPoint, feature)) {
        return true;
      }
    }
    return false;
  },

  /**
   * Gets the score for a property's neighborhood.
   * @param {object} property - The property for which to get the neighborhood score.
   * @returns {Promise<number|null>} The neighborhood score, or null if not found.
   */
  getNeighborhoodScore: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return null;

    const scoreGeojson = await BuildingAnalysis.getNeighborhoodScores();
    if (!scoreGeojson) return null;

    for (const feature of scoreGeojson.features || []) {
      if (feature?.geometry && turf.booleanPointInPolygon(propertyPoint, feature)) {
        return feature.properties?.CN_score ?? null;
      }
    }
    return null;
  },

  /**
   * Gets the Storefront Improvement Area funding percent for a property.
   * @param {object} property - The property for which to check SIA status.
   * @returns {Promise<number|string|null>} The SIA funding value, or null if not in an SIA.
   */
  getStoreImproveAreaPercent: async (property) => {
    const propertyPoint = BuildingAnalysis._getPoint(property);
    if (!propertyPoint) return null;

    const siaGeojson = await BuildingAnalysis.getStoreImproveAreas();
    if (!siaGeojson) return null;

    for (const feature of siaGeojson.features || []) {
      if (feature?.geometry && turf.booleanPointInPolygon(propertyPoint, feature)) {
        return feature.properties?.FUNDING ?? null;
      }
    }
    return null;
  },
};

export {
  buildingSelect,
  getBuildings,
  deriveStatus,
  BuildingAnalysis,
};
