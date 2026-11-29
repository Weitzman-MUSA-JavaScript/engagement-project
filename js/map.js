// Set up how the map colors income and crime
//written and adapted code on my own using lecture examples and internet resources
// Claude and chat have helped decipher understand and correct the codes as appropriate and in an iterative way
// Adapted from the Week 2, 3, and 11 examples
const MEASURES = {
  income: {
    title: 'Median household income',
    property: 'median_household_income',
    breaks: [
      { max: 40000, color: '#F2E6D5', label: 'Under $40,000' },
      { max: 55000, color: '#DFC0A6', label: '$40,000 to $54,999' },
      { max: 70000, color: '#CD9786', label: '$55,000 to $69,999' },
      { max: 90000, color: '#BF6E79', label: '$70,000 to $89,999' },
      { max: Infinity, color: '#AD4565', label: '$90,000 or more' },
    ],
  },
  crime: {
    title: 'Crimes per sq km (2026)',
    property: 'crimes_per_km2',
    breaks: [
      { max: 200, color: '#F2E6D5', label: 'Under 200' },
      { max: 450, color: '#DFC0A6', label: '200 to under 450' },
      { max: 650, color: '#CD9786', label: '450 to under 650' },
      { max: 950, color: '#BF6E79', label: '650 to under 950' },
      { max: Infinity, color: '#AD4565', label: '950 or more' },
    ],
  },
};

// Color of the affordable housing dots
const HOUSING_COLOR = '#55C6A9';

let tractMeasure = 'income';

function getColor(value, breaks) {
  // Use the color from the first cutoff the number is under
  for (const group of breaks) {
    if (value < group.max) {
      return group.color;
    }
  }
}

function calcTractStyle(feature) {
  // Get this tract's income or crime number
  const measure = MEASURES[tractMeasure];
  const value = feature.properties[measure.property];

  // Hide the tract if its number is missing
  if (value === null || value === undefined) {
    return {
      fill: false,
      stroke: false,
    };
  }

  const color = getColor(value, measure.breaks);
  const opacity = 0.8;
  return {
    fillColor: color,
    fillOpacity: opacity,
    stroke: true,
    opacity: opacity / 2,
    color: color,
    weight: 1,
  };
}

// Adapted from Week 8 address_autocomplete_with_storage

/**
 * Create the map.
 *
 * @param {HTMLElement} el The map box
 * @param {{hoods: object, tracts: object}} data The neighborhood and tract data
 * @returns {L.Map} The map
 */
function initMap(el, data) {
  // Start the map over Philly
  const map = L.map(el, { maxZoom: 18, zoomSnap: 0 })
    .setView([39.95, -75.16], 12);

  // Add the dark Esri background map
  L.tileLayer(
    'https://server.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 18,
      attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community',
    }
  ).addTo(map);

  // Draw the census tracts using the current measure
  const tractsLayer = L.geoJSON(data.tracts, {
    style: calcTractStyle,
  }).addTo(map);

  // Show tract info when hovering
  // Adapted from the Week 2 and Week 4 examples
  tractsLayer.bindTooltip((layer) => {
    const p = layer.feature.properties;

    // Format the numbers or show a message if they're missing
    const income = p.median_household_income === null || p.median_household_income === undefined
      ? 'No Estimate'
      : `$${p.median_household_income.toLocaleString()}`;

    const poverty = p.poverty_rate === null || p.poverty_rate === undefined
      ? 'No Estimate'
      : `${p.poverty_rate.toFixed(1)}%`;

    const missingCrimeCount = p.crime_count === null || p.crime_count === undefined;
    const missingCrimeRate = p.crimes_per_km2 === null || p.crimes_per_km2 === undefined;
    const crimes = missingCrimeCount || missingCrimeRate
      ? 'No data'
      : `${p.crime_count.toLocaleString()} (${p.crimes_per_km2.toFixed(1)} per sq km)`;

    return `
      <dl>
        <dt>Tract:</dt>
        <dd>${p.NAMELSAD10}</dd>
        <dt>Median household income:</dt>
        <dd>${income}</dd>
        <dt>Poverty Rate:</dt>
        <dd>${poverty}</dd>
        <dt>Crimes in 2026:</dt>
        <dd>${crimes}</dd>
      </dl>
    `;
  });

  // Give the tract a border when the tooltip opens
  tractsLayer.on('tooltipopen', (evt) => {
    evt.layer.setStyle({
      stroke: true,
      weight: 2,
      color: '#3b9499',
      opacity: 1,
    });
  });

  // Put the tracts back to normal when the tooltip closes
  tractsLayer.on('tooltipclose', () => {
    tractsLayer.resetStyle();
  });

  // Draw the neighborhood borders and let clicks go through
  // Adapted from Week 6 dom_manipulation
  const hoodsLayer = L.geoJSON(data.hoods, {
    interactive: false,
    style: {
      fill: false,
      color: '#fff',
      weight: 1,
    },
  }).addTo(map);

  // Zoom so all the neighborhoods fit on the map
  map.fitBounds(hoodsLayer.getBounds(), { padding: [20, 20] });

  // Give the map back to main.js
  return map;
}

// Let main.js use initMap
export { initMap };