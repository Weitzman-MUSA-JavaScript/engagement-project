/**
 * Neighborhood Search & Boundary Overlay Component
 *
 * Loads Portland neighborhood GeoJSON boundaries, powers the `#search-neighborhood`
 * autocomplete/dropdown selector, flies the map to the chosen neighborhood, and
 * renders/clears its polygon boundary on the map.
 */

import { dataSources, instanceSettings, fetchJsonSafe } from '../config.js';

const NEIGHBORHOODS_URL = dataSources.neighborhoods;

const NEIGHBORHOOD_VIEWS = {
  all: {
    center: [instanceSettings.initialCenter[1], instanceSettings.initialCenter[0]],
    zoom: instanceSettings.initialZoom,
  },
};

const NEIGHBORHOOD_GEOMETRIES = {};

function getPolygonBounds(geometry) {
  if (!geometry) return null;
  const rings = geometry.type === 'Polygon'
    ? geometry.coordinates
    : geometry.type === 'MultiPolygon'
      ? geometry.coordinates.flat()
      : [];

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  }

  if (!Number.isFinite(minLon)) return null;
  return {
    bounds: [[minLon, minLat], [maxLon, maxLat]],
    center: [(minLat + maxLat) / 2, (minLon + maxLon) / 2],
  };
}

/**
 * Loads Portland neighborhoods from GeoJSON, populates NEIGHBORHOOD_VIEWS
 * and NEIGHBORHOOD_GEOMETRIES, and returns a sorted list of neighborhood entries.
 *
 * @param {string} [url=NEIGHBORHOODS_URL]
 * @returns {Promise<Array<{id: string, name: string, label: string, center: number[]|null, bounds: number[][]|null, feature: object}>>}
 */
async function getNeighborhoods(url = NEIGHBORHOODS_URL) {
  const geojson = await fetchJsonSafe(url);
  const seen = new Set();
  const neighborhoods = [];

  for (const feature of geojson.features || []) {
    if (!feature?.geometry) continue;
    const props = feature.properties || {};
    const name = props.NAME || props.MAPLABEL || props.name || props.label;
    const label = props.MAPLABEL || props.NAME || props.label || props.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);

    const geomInfo = getPolygonBounds(feature.geometry);
    const entry = {
      id: String(props.OBJECTID ?? props.ID ?? props.id ?? name),
      name,
      label,
      center: geomInfo ? geomInfo.center : null,
      bounds: geomInfo ? geomInfo.bounds : null,
      feature,
    };

    neighborhoods.push(entry);

    if (label && !NEIGHBORHOOD_GEOMETRIES[label]) {
      NEIGHBORHOOD_GEOMETRIES[label] = feature.geometry;
    }

    if (entry.center) {
      NEIGHBORHOOD_VIEWS[name] = {
        center: entry.center,
        zoom: 13,
      };
    }
  }

  neighborhoods.sort((a, b) => a.label.localeCompare(b.label));
  return neighborhoods;
}

/**
 * Binds #search-neighborhood to allow typing or selecting a neighborhood
 * from a dropdown list and flies the map to the chosen neighborhood.
 *
 * @param {maplibregl.Map} map
 */
async function neighborhoodSelect(map) {
  const input = document.querySelector('#search-neighborhood');
  const resetButton = document.querySelector('#neighborhood-clear');
  const suggestionsList = document.querySelector('#neighborhood-suggestions');

  if (!input || !suggestionsList) return;

  let neighborhoods = [];
  neighborhoods = await getNeighborhoods();

  const flyToView = (view) => {
    if (!map || !view) return;
    map.flyTo({
      center: [view.center[1], view.center[0]],
      zoom: view.zoom,
      essential: true,
    });
  };

  const selectNeighborhood = (entry) => {
    if (!entry) {
      input.value = '';
      suggestionsList.classList.add('hidden');
      updateNeighborhoodPolygon(map, null);
      flyToView(NEIGHBORHOOD_VIEWS.all);
      return;
    }
    input.value = entry.label;
    suggestionsList.classList.add('hidden');
    updateNeighborhoodPolygon(map, entry);
    flyToView(NEIGHBORHOOD_VIEWS[entry.name]);
  };

  const getFiltered = (query) => {
    const q = query.trim().toLowerCase();
    if (!q) return neighborhoods;
    return neighborhoods.filter(
      (n) => n.label.toLowerCase().includes(q) || n.name.toLowerCase().includes(q),
    );
  };

  const renderSuggestions = (query = '') => {
    const matches = getFiltered(query);
    suggestionsList.replaceChildren();

    if (!query.trim()) {
      const allItem = document.createElement('li');
      allItem.textContent = 'All Neighborhoods';
      allItem.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectNeighborhood(null);
      });
      suggestionsList.appendChild(allItem);
    }

    for (const entry of matches) {
      const li = document.createElement('li');
      li.textContent = entry.label;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectNeighborhood(entry);
      });
      suggestionsList.appendChild(li);
    }

    suggestionsList.classList.toggle('hidden', suggestionsList.children.length === 0);
  };

  input.addEventListener('focus', () => renderSuggestions(input.value));
  input.addEventListener('click', () => renderSuggestions(input.value));
  input.addEventListener('input', () => {
    if (!input.value.trim()) {
      updateNeighborhoodPolygon(map, null);
    }
    renderSuggestions(input.value);
  });

  input.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter') {
      evt.preventDefault();
      const q = input.value.trim().toLowerCase();
      if (!q) {
        selectNeighborhood(null);
        return;
      }
      const exact = neighborhoods.find(
        (n) => n.label.toLowerCase() === q || n.name.toLowerCase() === q,
      );
      const match = exact || getFiltered(input.value)[0];
      if (match) selectNeighborhood(match);
    }
  });

  const form = input.closest('form');
  if (form) {
    form.addEventListener('submit', (evt) => evt.preventDefault());
    form.addEventListener('reset', () => selectNeighborhood(null));
  } else if (resetButton) {
    resetButton.addEventListener('click', () => selectNeighborhood(null));
  }

  document.addEventListener('click', (evt) => {
    if (!evt.target.closest('#neighborhood-search-container')) {
      suggestionsList.classList.add('hidden');
    }
  });
}

const SELECTED_NEIGHBORHOOD_SOURCE = 'selected-neighborhood';
const SELECTED_NEIGHBORHOOD_FILL = 'selected-neighborhood-fill';
const SELECTED_NEIGHBORHOOD_OUTLINE = 'selected-neighborhood-outline';

/**
 * Shows the selected neighborhood polygon on the map, or removes it when deselected.
 *
 * @param {maplibregl.Map} map
 * @param {object|null} entry
 */
function updateNeighborhoodPolygon(map, entry) {
  if (!map) return;

  const removePolygon = () => {
    if (map.getLayer(SELECTED_NEIGHBORHOOD_OUTLINE)) {
      map.removeLayer(SELECTED_NEIGHBORHOOD_OUTLINE);
    }
    if (map.getLayer(SELECTED_NEIGHBORHOOD_FILL)) {
      map.removeLayer(SELECTED_NEIGHBORHOOD_FILL);
    }
    if (map.getSource(SELECTED_NEIGHBORHOOD_SOURCE)) {
      map.removeSource(SELECTED_NEIGHBORHOOD_SOURCE);
    }
  };

  if (!entry) {
    removePolygon();
    return;
  }

  const geometry = NEIGHBORHOOD_GEOMETRIES[entry.label] || entry.feature?.geometry;
  if (!geometry) {
    removePolygon();
    return;
  }

  const data = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: entry.name, label: entry.label },
        geometry,
      },
    ],
  };

  const existingSource = map.getSource(SELECTED_NEIGHBORHOOD_SOURCE);
  if (existingSource) {
    existingSource.setData(data);
    return;
  }

  const beforeId = map.getLayer('vacant-abnd-circle') ? 'vacant-abnd-circle' : undefined;

  map.addSource(SELECTED_NEIGHBORHOOD_SOURCE, {
    type: 'geojson',
    data,
  });

  map.addLayer({
    id: SELECTED_NEIGHBORHOOD_FILL,
    type: 'fill',
    source: SELECTED_NEIGHBORHOOD_SOURCE,
    paint: {
      'fill-color': '#2563eb',
      'fill-opacity': 0.15,
    },
  }, beforeId);

  map.addLayer({
    id: SELECTED_NEIGHBORHOOD_OUTLINE,
    type: 'line',
    source: SELECTED_NEIGHBORHOOD_SOURCE,
    paint: {
      'line-color': '#2563eb',
      'line-width': 2,
    },
  }, beforeId);
}

export {
  neighborhoodSelect,
  getNeighborhoods,
  NEIGHBORHOOD_VIEWS,
};
