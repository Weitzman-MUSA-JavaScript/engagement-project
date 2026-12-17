import * as maplibregl from 'https://unpkg.com/maplibre-gl@6.22.0/dist/maplibre-gl.mjs';
import { dataSources, instanceSettings } from './config.js';
import { deriveStatus } from './components/properties.js';
import { NEIGHBORHOOD_VIEWS } from './components/neighborhoods.js';

let map = null;
const PROPERTY_URL = dataSources.buildings;
const newPropertiesFeatures = [];

/**
 * Highlights the selected location on the map with an orange circle marker.
 *
 * @param {maplibregl.Map} map
 * @param {object} location GeoJSON Point feature
 */
function setSelectedLocation(map, location) {
  const coords = location?.geometry?.coordinates;
  if (!map || !Array.isArray(coords) || coords.length < 2) return;

  const source = map.getSource('selected-location');
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: [location],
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
  const source = map?.getSource('selected-location');
  if (source) {
    source.setData({ type: 'FeatureCollection', features: [] });
  }
}

/**
 * Adds a newly submitted property as a green circle marker on the map.
 *
 * @param {maplibregl.Map} map
 * @param {object} detail Event detail containing location, category, name, comments
 */
function addNewPropertyToMap(map, detail) {
  const { location, category, name, comments } = detail || {};
  if (!map || !location?.geometry) return;

  newPropertiesFeatures.push({
    type: 'Feature',
    geometry: location.geometry,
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
  });

  addMapLayers(map);
  addMapControls(events, map);

  return map;
}

function addMapControls(events, map) {
  // Wire up map click event to select a property or map location
  map.on('click', (e) => {
    // Avoid re-selecting when clicking an existing marker element
    if (e.originalEvent.target.closest('.property-marker-element')) {
      return;
    }

    if (!events) return;

    const clickedFeatures = map.getLayer('vacant-abnd-circle')
      ? map.queryRenderedFeatures(e.point, { layers: ['vacant-abnd-circle'] })
      : [];

    if (clickedFeatures.length > 0) {
      const feature = clickedFeatures[0];
      const coords = feature.geometry?.coordinates || [e.lngLat.lng, e.lngLat.lat];
      const props = feature.properties || {};
      const placeName =
        props['abandoned:name'] ||
        props.name ||
        props.address ||
        `Location: (${coords[1].toFixed(4)}, ${coords[0].toFixed(4)})`;

      events.dispatchEvent(new CustomEvent('set-location', {
        detail: {
          location: feature,
          lng: coords[0],
          lat: coords[1],
          placeName,
          source: 'property-click',
        },
      }));
      return;
    }

    const { lng, lat } = e.lngLat;
    const placeName = `Location: (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    events.dispatchEvent(new CustomEvent('show-suggestion-form', {
      detail: {
        location: {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: { name: placeName },
        },
        lng,
        lat,
        placeName,
        source: 'map-click',
      },
    }));
  });

  events?.addEventListener('set-location', (e) => {
    if (e.detail?.location) setSelectedLocation(map, e.detail.location);
  });

  events?.addEventListener('show-suggestion-form', (e) => {
    if (e.detail?.location) setSelectedLocation(map, e.detail.location);
  });

  events?.addEventListener('unset-location', () => clearSelectedLocation(map));
  events?.addEventListener('close-panel', () => clearSelectedLocation(map));
  events?.addEventListener('cancel-alert-suggestion', () => clearSelectedLocation(map));
  events?.addEventListener('cancel-reuse-suggestion', () => clearSelectedLocation(map));

  events?.addEventListener('submit-new-property', (e) => {
    clearSelectedLocation(map);
    addNewPropertyToMap(map, e.detail);
  });

  // Create a popup, but don't add it to the map yet.
  const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
  });

  // Create hover function: documentation from https://maplibre.org/maplibre-gl-js/docs/examples/display-a-popup-on-hover/
  let currentFeatureCoordinates = undefined;
  map.getCanvas().style.cursor = 'pointer';
  map.on('mousemove', 'vacant-abnd-circle', (e) => {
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

  map.on('mouseleave', 'vacant-abnd-circle', () => {
    currentFeatureCoordinates = undefined;
    popup.remove();
  });
}

function addMapLayers(map) {
  map.on('load', function () {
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

    map.addSource('vacant-abnd', {
      type: 'geojson',
      data: PROPERTY_URL,
    });

    map.addLayer({
      'id': 'vacant-abnd-circle',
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

    map.addSource('new-properties', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });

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

    map.addSource('selected-location', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });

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

    // Add opacity control for the satellite layer: https://makewithmaplibre.com/basemaps/styles/openfreemap-liberty/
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

    // Add zoom and rotation controls
    map.addControl(new maplibregl.NavigationControl({
      visualizePitch: true,
      showZoom: true,
      showCompass: true,
    }), 'top-right');
  });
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
