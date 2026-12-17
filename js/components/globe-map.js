import { BAR_CATEGORIES } from '../config.js';

let mapInstance = null;
let currentMarkers = [];
let selectionMarker = null;

export function initGlobeMap(events, mapElement) {
  mapInstance = new maplibregl.Map({
    container: mapElement,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [-75.1932, 39.9522],
    zoom: 2.2,
    pitch: 0,
    maxPitch: 75,
  });

  // Ensure globe projection is enabled on style load
  mapInstance.on('style.load', () => {
    try {
      mapInstance.setProjection({ type: 'globe' });
    } catch (err) {
      console.warn('[globe-map] Could not set globe projection:', err);
    }
  });

  // Add zoom and rotation controls
  mapInstance.addControl(new maplibregl.NavigationControl({
    visualizePitch: true,
    showZoom: true,
    showCompass: true,
  }), 'bottom-right');

  // Wire up map click event to select a location
  mapInstance.on('click', (e) => {
    // Avoid re-selecting when clicking an existing marker element
    if (e.originalEvent.target.closest('.vibe-marker-element, .top50-marker,  .maplibregl-popup')) {
      return;
    }

    const { lng, lat } = e.lngLat;
    events.dispatchEvent(new CustomEvent('set-location', {
      detail: {
        lng,
        lat,
        placeName: `Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: 'map-click',
      },
    }));
  });

  // Setup event bus listeners
  setupMapEventListeners(events);

  loadTop50Bars();

  return mapInstance;
}

/**
 * Setup listeners on the shared event bus.
 */
function setupMapEventListeners(events) {
  // Fly to selected location and display selection indicator
  events.addEventListener('set-location', (e) => {
    const { lng, lat, zoom = 14 } = e.detail;
    if (typeof lng === 'number' && typeof lat === 'number') {
      flyToLocation([lng, lat], zoom);
      updateSelectionMarker([lng, lat]);
    }
  });

  // Clear selection indicator when panel closes
  events.addEventListener('unset-location', () => {
    clearSelectionMarker();
  });

  // Update rendered vibe markers when backend data arrives
  events.addEventListener('pins-updated', (e) => {
    const pins = e.detail?.pins || [];
    renderVibePins(events, pins);
  });
}

/**
 * Smoothly flies the 3D globe camera to a given coordinate.
 */
export function flyToLocation(coordinates, targetZoom = 14) {
  if (!mapInstance) return;
  mapInstance.flyTo({
    center: coordinates,
    zoom: targetZoom,
    duration: 2200,
    essential: true,
  });
}

/**
 * Returns current center point of the 3D globe.
 */
export function getMapCenter() {
  if (!mapInstance) return { lng: 0, lat: 0 };
  const center = mapInstance.getCenter();
  return { lng: center.lng, lat: center.lat };
}

/**
 * Updates the dotted selection marker on the map.
 */
function updateSelectionMarker(coordinates) {
  clearSelectionMarker();
  if (!mapInstance) return;

  const el = document.createElement('div');
  el.className = 'selected-point-marker';
  el.style.width = '30px';
  el.style.height = '30px';
  el.style.borderRadius = '50%';
  el.style.border = '2.5px dashed #356859';
  el.style.backgroundColor = 'rgba(53, 104, 89, 0.2)';
  el.style.pointerEvents = 'none';

  selectionMarker = new maplibregl.Marker({ element: el })
    .setLngLat(coordinates)
    .addTo(mapInstance);
}

/**
 * Clears the selection marker.
 */
function clearSelectionMarker() {
  if (selectionMarker) {
    selectionMarker.remove();
    selectionMarker = null;
  }
}

/**
 * Renders all vibe pins as custom color-coded HTML markers on the 3D globe.
 */
export function renderVibePins(events, pins = []) {
  if (!mapInstance) return;

  // Clear existing markers
  currentMarkers.forEach(m => m.remove());
  currentMarkers = [];

  // Single popup used for all markers
  const popup = new maplibregl.Popup({
    offset: 16,
    closeButton: true,
    closeOnClick: false,
  });

  pins.forEach((pin) => {
    const coords = pin.location?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return;

    const [lng, lat] = coords;
    const categoryInfo = BAR_CATEGORIES[pin.barCategory] || {
      icon: '📍',
      color: '#222',
      label: 'Bar',
    };

    // Create custom DOM element for marker
    const el = document.createElement('div');
    el.className = 'vibe-marker-element';
    el.setAttribute('data-id', pin.id);
    el.setAttribute('data-category', pin.vibeCategory || 'other');
    el.style.backgroundColor = categoryInfo.color;
    el.innerHTML = categoryInfo.icon;
    el.title = `${pin.placeName || 'Bar'}: ${categoryInfo.label}`;

    // Create MUSA-styled popup
    const popupContent = `
      <div class="vibe-popup-content">
        <strong style="color: #356859; font-size: 0.85rem; display: block; margin-bottom: 2px;">
          ${categoryInfo.icon} ${categoryInfo.label}
        </strong>
        <h4 style="font-size: 0.95rem; margin-bottom: 4px; color: #011f5b;">
          ${pin.placeName || 'Vibe Pin'}
        </h4>
        <p style="font-size: 0.85rem; margin-bottom: 6px; font-style: italic;">
          "${pin.sensoryNote || ''}"
        </p>
        <div style="font-size: 0.75rem; color: #666; display: flex; justify-content: space-between; align-items: center;">
          <span>Rating: ${Number.isInteger(pin.rating) ? pin.rating + '/5' : 'Not rated'}</span>
          <span>Recommendations: ${pin.endorsements || 1}</span>
        </div>
      </div>
    `;

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .addTo(mapInstance);

    // Also dispatch pin-selected event when marker is clicked so the panel opens
    el.addEventListener('click', () => {
      popup
        .setLngLat([lng, lat])
        .setHTML(popupContent)
        .addTo(mapInstance);
      events.dispatchEvent(new CustomEvent('pin-selected', {
        detail: { pin },
      }));
    });

    currentMarkers.push(marker);
  });

}

async function loadTop50Bars() {
  try {
    const response = await fetch('./top50.geojson');

    if (!response.ok) {
      throw new Error(`GeoJSON loading failed: ${response.status}`);
    }

    const data = await response.json();

    data.features.forEach((feature) => {
      const coordinates = feature.geometry.coordinates;
      const properties = feature.properties;

      const rank = properties.USER_Rank;
      const name = properties.USER_Name;
      const address = properties.Match_addr;

      const markerElement = document.createElement('button');

      markerElement.className = 'top50-marker';
      markerElement.textContent = rank;
      markerElement.title = `#${rank} ${name}`;

      if (rank <= 10) {
        markerElement.classList.add('top10-marker');
      }

      const popupContent = document.createElement('div');
      popupContent.className = 'top50-popup';

      const rankText = document.createElement('div');
      rankText.className = 'popup-rank';
      rankText.textContent = `WORLD'S 50 BEST BARS · #${rank}`;

      const barName = document.createElement('h3');
      barName.textContent = name;

      const barAddress = document.createElement('p');
      barAddress.textContent = address;

      popupContent.append(rankText, barName, barAddress);

      const popup = new maplibregl.Popup({
        offset: 25,
        closeButton: true,
        closeOnClick: true,
        maxWidth: '280px',
        className: 'ranked-bar-popup',
      }).setDOMContent(popupContent);

      new maplibregl.Marker({
        element: markerElement,
      })
        .setLngLat(coordinates)
        .setPopup(popup)
        .addTo(mapInstance);
    });

  } catch (error) {
    console.error('Failed to load Top 50 bars:', error);
  }
}
