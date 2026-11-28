// Adapted from Week 8 address_autocomplete_with_storage

/**
 * Create the map.
 *
 * @param {HTMLElement} el The map box
 * @param {{hoods: object}} data The neighborhood data
 * @returns {L.Map} The map
 */
function initMap(el, data) {
    // Start the map over Philly
    const map = L.map(el, { maxZoom: 18, zoomSnap: 0 })
        .setView([39.95, -75.16], 12);

    // Add the dark Esri map behind the housing data
    L.tileLayer(
        'https://server.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
            maxZoom: 18,
            attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community',
        }
    ).addTo(map);

    // Draw the neighborhood borders and let clicks go through
    // Adapted from Week 6 dom_manipulation
    const hoodsLayer = L.geoJSON(data.hoods, {
        interactive: false,
        style: {
            fill: false,
            color: '#119a04',
            weight: 0.5,
        },
    });

    // Put the borders on the map
    hoodsLayer.addTo(map);

    // Zoom so all the neighborhoods fit on the map
    map.fitBounds(hoodsLayer.getBounds(), { padding: [20, 20] });

    // Give the map back to main.js
    return map;
}

// Let main.js use initMap
export { initMap };