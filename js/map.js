//adapting code from week 8 address_autocomplete_with_storage

/**
 * Create the map.
 *
 * @param {HTMLElement} el The #map element
 * @returns {L.Map} The map
 */
function initMap(el) {
    //making the map show up in the map box and starting it over philly
    const map = L.map(el, { maxZoom: 18, zoomSnap: 0 })
        .setView([39.95, -75.16], 12);

    //adding the same dark esri map behind my housing data
    L.tileLayer(
        'https://server.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
            maxZoom: 18,
            attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community',
        }
    ).addTo(map);

    //handing the map back to main.js
    return map;
}

//letting main.js import initMap
export { initMap };