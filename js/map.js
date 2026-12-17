/**
 * Map Controller
 *
 * Initializes the MapLibre GL JS map, basemap/satellite overlays, vacant building
 * layer, selection/new-property markers, hover popups, and map click/event handlers.
 */

import * as maplibregl from 'https://unpkg.com/maplibre-gl@6.22.0/dist/maplibre-gl.mjs';
import { dataSources, instanceSettings } from './config.js';
import { deriveStatus } from './components/vacant-buildings.js';
import { NEIGHBORHOOD_VIEWS } from './components/neighborhoods.js';

let map;
const BUILDINGS_URL = dataSources.buildings;
const newPropertiesFeatures = [];

/**
 * Initializes the MapLibre map. Also handles the selection of different islands.
 *
 * @param {HTMLElement|string} el Element or selector for the map container.
 * @param {EventTarget} events Application event bus
 * @returns {maplibregl.Map} The initialized Leaflet map instance.
 */
function initMap(el, events) {
  const center = [NEIGHBORHOOD_VIEWS.all.center[1], NEIGHBORHOOD_VIEWS.all.center[0]];

  const defaultStyle = instanceSettings.basemapStyles[instanceSettings.defaultBasemap];

  map = new maplibregl.Map({
    container: el,
    style: defaultStyle,
    center: center,
    zoom: NEIGHBORHOOD_VIEWS.all.zoom,
    attributionControl: { compact: true },
  });

  map.on('load', () => {
    addSatelliteLayer(map);
    const OpacityCtrl = window.OpacityControl;
    if (OpacityCtrl && map.getLayer('esri-world-imagery')) {
      map.addControl(
        new OpacityCtrl({
          overLayers: {
            'esri-world-imagery': 'Satellite',
          },
          opacityControl: true,
        }),
        'top-right',
      );
    }
    addSelectedLocationLayer(map);
    addNewPropertiesLayer(map);
    displayVacantBuildings(map);
    setupEventListeners(events);
    setupMapEvents(events, map);
  });

  return map;
}

/**
 * Setup map events on the shared event bus.
 */
function setupMapEvents(events, map) {
  // Wire up map click event to select a property or map location
  map.on('click', (e) => {
    const clickedFeatures = map.getLayer('vacant-building')
      ? map.queryRenderedFeatures(e.point, { layers: ['vacant-building'] })
      : [];

    if (clickedFeatures.length > 0) {
      const feature = clickedFeatures[0];
      const coords = feature.geometry.coordinates;
      const props = feature.properties || {};
      const placeName =
        props['abandoned:name'] ||
        props.name ||
        props.address ||
        `Location: (${coords[1].toFixed(4)}, ${coords[0].toFixed(4)})`;

      events.dispatchEvent(new CustomEvent('new-idea', {
        detail: {
          location: feature,
          lng: coords[0],
          lat: coords[1],
          placeName,
        },
      }));
      return;
    }

    const { lng, lat } = e.lngLat;
    const placeName = `Location: (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    events.dispatchEvent(new CustomEvent('new-property', {
      detail: {
        placeName,
        location: {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
        },
      },
    }));
  });

  // Create a popup, but don't add it to the map yet.
  const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
  });

  // Create hover function: documentation from https://maplibre.org/maplibre-gl-js/docs/examples/display-a-popup-on-hover/
  let currentFeatureCoordinates = undefined;
  map.getCanvas().style.cursor = 'pointer';
  map.on('mousemove', 'vacant-building', (e) => {
    if (!e.features?.length) return;
    const featureCoordinates = e.features[0].geometry.coordinates.toString();
    if (currentFeatureCoordinates !== featureCoordinates) {
      currentFeatureCoordinates = featureCoordinates;

      const coordinates = e.features[0].geometry.coordinates.slice();
      const description = buildPopupHtml(e.features[0].properties);

      // Ensure that if the map is zoomed out such that multiple
      // copies of the feature are visible, the popup appears
      // over the copy being pointed to.
      while (Math.abs(e.lngLat.lng - coordinates[0]) > 180) {
        coordinates[0] += e.lngLat.lng > coordinates[0] ? 360 : -360;
      }

      // Populate the popup and set its coordinates
      // based on the feature found.
      popup.setLngLat(coordinates).setHTML(description).addTo(map);
    }
  });

  map.on('mouseleave', 'vacant-building', () => {
    currentFeatureCoordinates = undefined;
    popup.remove();
  });

  // Add zoom and rotation controls
  map.addControl(new maplibregl.NavigationControl({
    visualizePitch: true,
    showZoom: true,
    showCompass: true,
  }), 'top-right');
}

/**
 * Setup listeners on the shared event bus.
 */
function setupEventListeners(events) {
  events.addEventListener('unset-location', () => clearSelectedLocation(map));
  events.addEventListener('close-panel', () => clearSelectedLocation(map));
  events.addEventListener('cancel-alert', () => clearSelectedLocation(map));
  events.addEventListener('cancel-reuse', () => clearSelectedLocation(map));
  events.addEventListener('cancel-alert-suggestion', () => clearSelectedLocation(map));
  events.addEventListener('cancel-reuse-suggestion', () => clearSelectedLocation(map));

  events.addEventListener('new-idea', (e) => {
    if (e.detail?.location) setSelectedLocation(map, e.detail.location);
  });

  events.addEventListener('new-property', (e) => {
    if (e.detail?.location) setSelectedLocation(map, e.detail.location);
  });

  events.addEventListener('submit-new-property', (e) => {
    clearSelectedLocation(map);
    addNewPropertyToMap(map, e.detail);
  });

  events.addEventListener('load-new-properties:success', (e) => {
    const saved = e.detail?.newProperties || [];
    for (const item of saved) {
      addNewPropertyToMap(map, item);
    }
  });
}

function addSatelliteLayer(map) {
  const satelliteSource = instanceSettings.basemapStyles.satellite.sources.esriWorldImagery;
  if (satelliteSource && !map.getSource('esriWorldImagery')) {
    map.addSource('esriWorldImagery', satelliteSource);
    map.addLayer({
      id: 'esri-world-imagery',
      type: 'raster',
      source: 'esriWorldImagery',
      layout: {
        visibility: 'none',
      },
    });
  }
}

function addSelectedLocationLayer(map) {
  if (!map.getSource('selected-location')) {
    map.addSource('selected-location', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  if (!map.getLayer('selected-location-circle')) {
    map.addLayer({
      id: 'selected-location-circle',
      type: 'circle',
      source: 'selected-location',
      paint: {
        'circle-radius': 14,
        'circle-opacity': 0.25,
        'circle-color': '#ff6b35',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ff6b35',
      },
    });
  }
}

function addNewPropertiesLayer(map) {
  if (!map.getSource('new-properties')) {
    map.addSource('new-properties', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: newPropertiesFeatures },
    });
  }

  if (!map.getLayer('new-properties-circle')) {
    map.addLayer({
      id: 'new-properties-circle',
      type: 'circle',
      source: 'new-properties',
      paint: {
        'circle-radius': 8,
        'circle-opacity': 0.7,
        'circle-color': '#28a745',
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
      },
    });
  }
}

function addNewPropertyToMap(map, detail) {
  const { location, category, name, comments } = detail || {};
  const coords = location?.geometry?.coordinates;
  if (!map || !Array.isArray(coords) || coords.length < 2) return;

  newPropertiesFeatures.push({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [coords[0], coords[1]],
    },
    properties: {
      name: name || location.properties?.name || 'New Property',
      category: category || null,
      comments: comments || null,
      status: 'Submitted Property',
    },
  });

  const source = map.getSource('new-properties');
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: newPropertiesFeatures,
    });
  }
}

function displayVacantBuildings(map) {
  map.addSource('vacant-abnd', {
    type: 'geojson',
    data: BUILDINGS_URL,
  });

  map.addLayer({
    'id': 'vacant-building',
    'type': 'circle',
    'source': 'vacant-abnd',
    'paint': {
      'circle-radius': 5,
      'circle-opacity': 0.6,
      'circle-color': '#fd3b00',
      'circle-stroke-width': 1,
      'circle-stroke-color': '#ffffff',
    },
  });
}

/**
 * Highlights the selected location on the map with an orange circle marker.
 *
 * @param {maplibregl.Map} map
 * @param {object} location GeoJSON Point feature
 */
function setSelectedLocation(map, location) {
  const coords = location.geometry.coordinates;
  const source = map.getSource('selected-location');

  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [coords[0], coords[1]],
          },
          properties: {},
        },
      ],
    });
  }

  map.flyTo({
    center: [coords[0], coords[1]],
    zoom: Math.max(map.getZoom(), 15),
    essential: true,
  });
}

/**
 * Clears the selected location circle from the map.
 *
 * @param {maplibregl.Map} map
 */
function clearSelectedLocation(map) {
  const source = map.getSource('selected-location');
  if (source) {
    source.setData({ type: 'FeatureCollection', features: [] });
  }
}

/**
 * Transforms a string into a safe HTML representation by escaping special characters.
 *
 * @param {value} string
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Creates popup HTML for user hovering over a map feature, displaying the name, address, and status.
 *
 * @param {props} object
 */
function buildPopupHtml(props = {}) {
  const name =
    props['abandoned:name'] ||
    props['disused:name'] ||
    props.name ||
    props.old_name ||
    null;

  const address = props.address;
  const status = deriveStatus(props);

  const lines = [];
  if (name) {
    lines.push(`<strong>${escapeHtml(name)}</strong>`);
  }
  if (address) {
    lines.push(`<div>${escapeHtml(address)}</div>`);
  }
  lines.push(`<div>Status: ${escapeHtml(status)}</div>`);
  return lines.join('');
}

/**
 * Smoothly flies the 3D globe camera to a given coordinate.
 */
export function flyToLocation(coordinates, targetZoom = 14) {
  if (!map) return;
  map.flyTo({
    center: coordinates,
    zoom: targetZoom,
    duration: 2200,
    essential: true,
  });
}

/**
 * Returns current center point of the map.
 */
export function getMapCenter() {
  if (!map) return { lng: 0, lat: 0 };
  const center = map.getCenter();
  return { lng: center.lng, lat: center.lat };
}

export {
  initMap,
  NEIGHBORHOOD_VIEWS,
};
