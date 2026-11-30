// Set up how the map colors income and crime
// Written and adapted on my own using lecture examples and internet resources
// Claude and ChatGPT helped explain and correct the code as I worked through it + suggested what was needed. if there was logical flaw etc
// AI use has been an iterative process and has been used as a guide in this process
// Adapted from the Week 2, 3, and 11 examples
const MEASURES = {
  income: {
    title: 'Median household income',
    property: 'median_household_income',
    breaks: [
      { max: 40000, color: '#d2f2d4', label: 'Under $40,000' },
      { max: 55000, color: '#7be382', label: '$40,000 to $54,999' },
      { max: 70000, color: '#26cc00', label: '$55,000 to $69,999' },
      { max: 80000, color: '#22b600', label: '$70,000 to $79,999' },
      { max: 90000, color: '#009c1a', label: '$80,000 to $89,999' },
      { max: Infinity, color: '#043f03', label: '$90,000 or more' },
    ],
  },
  crime: {
    title: 'Crimes per sq km (2026)',
    property: 'crimes_per_km2',
    breaks: [
      { max: 50, color: '#d2f2d4', label: 'Under 50' },
      { max: 250, color: '#7be382', label: '50 to under 250' },
      { max: 450, color: '#26cc00', label: '250 to under 450' },
      { max: 650, color: '#22b600', label: '450 to under 650' },
      { max: 850, color: '#009c1a', label: '650 to under 850' },
      { max: Infinity, color: '#043f03', label: '850 or more' },
    ],
  },
};

// Color of the affordable housing dots
const HOUSING_COLOR = '#a90505';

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

  // Use the same solid color for the tract and its outline
  const color = getColor(value, measure.breaks);
  return {
    fillColor: color,
    fillOpacity: 1,
    stroke: true,
    opacity: 1,
    color: color,
    weight: 1,
  };
}

// Adapted from Week 8 address_autocomplete_with_storage

/**
 * Create the map.
 *
 * @param {HTMLElement} el The map box
 * @param {{hoods: object, tracts: object, housing: object}} data The map data
 * @returns {L.Map} The map
 */
function initMap(el, data, events) {
  // Start the map over Philly
  const map = L.map(el, { maxZoom: 18, zoomSnap: 0 })
    .setView([39.95, -75.16], 12);

  // Add the dark Esri background map
  L.tileLayer(
    'https://server.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 18,
      attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community',
    },
  ).addTo(map);

  // Draw the census tracts using the current measure
  const tractsLayer = L.geoJSON(data.tracts, {
    style: calcTractStyle,
  });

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
  }, { offset: [45, 0] });

  // Give the tract a border when the tooltip opens
  tractsLayer.on('tooltipopen', (evt) => {
    evt.layer.setStyle({
      stroke: true,
      weight: 7,
      color: '#64e0f6',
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
      color: '#f9fcfd',
      weight: 0.71,
      opacity: 1,
    },
  });

  // Show affordable housing as green dots
  const housingLayer = L.geoJSON(data.housing, {
    pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
      radius: 4,
      fillColor: HOUSING_COLOR,
      color: 'white',
      weight: 0.35,
      opacity: 1,
      fillOpacity: 1,
    }),
  });

  // From the Week 11 USGS earthquake example
  housingLayer.bindPopup((layer) => {
    const p = layer.feature.properties;

    return `
      <strong>${p.project_name || 'Unnamed'}</strong><br>
      ${p.address || 'Not Listed'}<br>
      Developer: ${p.developer_name || 'Not Listed'}<br>
      Type: ${p.project_type || 'Not Listed'}<br>
      Status: ${p.status || 'Not Listed'}
    `;
  });

  // projectselected notification
  // adapted from week 9 global_vibe_atlas
  housingLayer.on('click', (evt) => {
    events.dispatchEvent(new CustomEvent('project-selected', {
      detail: { project: evt.layer.feature },
    }));
  });

  // week 11 bikeshare_station_suggestions
  // Listen for a project picked from the search
  events.addEventListener('project-selected', (e) => {
    if (e.detail.source === 'search') {
      setSelectedProject(e.detail.project);
    }
  });

  function setSelectedProject(project) {
    const latlng = [
      project.geometry.coordinates[1], // lat
      project.geometry.coordinates[0], // lng
    ];

    // From Week 4 scrollytelly slidedeck.js
    // Show the project's name on its dot
    housingLayer.eachLayer((l) => {
      if (l.feature === project) {
        l.bindTooltip(l.feature.properties.project_name, { permanent: true });
        l.openTooltip();
      }
    });

    // Center the map on the location
    map.setView(latlng, Math.max(map.getZoom(), 16));
  }

  // Add the map legend using the Week 2 example
  function legendHTML() {
  // Get the measure the map is showing
    const measure = MEASURES[tractMeasure];

    return `
    <h2 id= "legend-title">${measure.title}</h2>
    <ul class = "legend-entries">
      ${measure.breaks.map((group) => `
        <li class="legend-entry">
          <span class="legend-icon" style="background-color :${group.color};"></span>
          <span class="legend-label">${group.label.replace(/ /g, '&nbsp;')}</span>
        </li>
      `).join('')}
    </ul>

    <p class="legend-description"><em>
    Tracts with no data are left blank.
    </em></p>

    <h2>Other layers</h2>
    <ul class="legend-entries">
        <li class="legend-entry">
        <span class="legend-icon point" style="background-color: ${HOUSING_COLOR};"></span>
        <span class="legend-label">Affordable&nbsp;housing&nbsp;project</span>
        </li>
    </ul>
    `;
  }

  tractsLayer.addTo(map);
  hoodsLayer.addTo(map);
  housingLayer.addTo(map);

  // Zoom so all the neighborhoods fit on the map
  map.fitBounds(hoodsLayer.getBounds(), { padding: [20, 20] });

  function initLegend() {
    const legend = L.control({ position:
        'bottomright' });
    legend.onAdd = (map) => {
      const div = L.DomUtil.create('div', 'info legend');
      div.id = 'map-legend';
      div.setAttribute('aria-labelledby', 'legend-title');
      div.setAttribute ('role', 'region');
      div.setAttribute('aria-roledescription', 'Legend');
      div.setAttribute ('tabindex', 0);

      div.innerHTML = legendHTML();

      return div;
    };

    return legend;
  }

  const legend = initLegend();
  legend.addTo(map);
  // claude and chat helped with thiscode chunk
  // Add a reset button under the zoom buttons (from Week 2 accessibility).
  const resetControl = L.control({ position: 'topleft' });
  resetControl.onAdd = () => {
    const div = L.DomUtil.create('div', 'reset-control');
    div.innerHTML = `<button type="button" id="reset-map-btn">Reset map</button>`;
    return div;
  };
  resetControl.addTo(map);

  document.querySelector('#reset-map-btn').addEventListener('click', () => {
    // Zoom back out to all of Philly (from Week 6 dom_manipulation).
    map.fitBounds(hoodsLayer.getBounds(), { padding: [20, 20] });
    // Claude helped clear the search labels and close the popup.
    housingLayer.eachLayer((l) => {
      l.unbindTooltip();
    });
    map.closePopup();
  });

  // adapted from week 6 dom_manipulation and week 2 accessibility
  // now giving each layer a name to match the value in the checkboxes on panel
  const layers = { tracts: tractsLayer, hoods: hoodsLayer, housing: housingLayer };

  // connecting whether something is checked with the box checked
  events.addEventListener('layer-visibility', (evt) => {
    const { name, visible } = evt.detail;
    if (visible) {
      layers[name].addTo(map);
      // ENSURING LAYERS STAY IN PLACE and dont move front back etc. this is a claude's original contribution
      tractsLayer.bringToBack();
      housingLayer.bringToFront();
    } else {
      map.removeLayer(layers[name]);
    }
  });

  // change color with change in dropdown
  events.addEventListener('tract-measure-changed', (evt) => {
    tractMeasure = evt.detail.measure;
    tractsLayer.resetStyle();
    document.querySelector('#map-legend').innerHTML = legendHTML();
  });

  // Give the map back to main.js
  return map;
}

// Let main.js use initMap
export { initMap };
