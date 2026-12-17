const PARKS_API =
  'https://data.cityofnewyork.us/resource/enfh-gkve.json';

const BENCHES_API =
  'https://data.cityofnewyork.us/resource/esmy-s8q5.json';

const parkTypes = new Set([
  'Neighborhood Park',
  'Community Park',
  'Flagship Park',
  'Garden',
  'Triangle/Plaza',
  'Historic House Park',
  'Waterfront Facility',
  'Mall',
]);

const benchTypes = new Set([
  'BACKLESS 2.0',
  'BACKED 1.0',
  'BACKED 2.0',
  'BACKLESS 1.0',
  'WORLDS FAIR',
  'UNKNOWN BENCH',
]);

async function fetchRows(endpoint, params, signal) {
  const rows = [];
  const limit = 10000;

  for (let offset = 0; ; offset += limit) {
    const query = new URLSearchParams({
      ...params,
      '$limit': String(limit),
      '$offset': String(offset),
    });

    const response = await fetch(
      endpoint + '?' + query,
      { signal },
    );

    if (!response.ok) {
      throw new Error('Outdoor data unavailable');
    }

    const batch = await response.json();

    if (!Array.isArray(batch)) {
      throw new Error('Invalid data response');
    }

    rows.push(...batch);

    if (batch.length < limit) return rows;
  }
}

export function createOutdoorLayer({ map, L, turf }) {
  const parkLayer = L.layerGroup().addTo(map);
  const benchLayer = L.layerGroup().addTo(map);

  let controller = null;
  let generation = 0;

  const section = document.createElement('section');
  section.className = 'results';

  section.innerHTML = `
    <h3>Outdoor meeting places</h3>

    <label style="display:flex; flex-direction:row;
                  align-items:center; gap:8px; margin:10px 0;">
      <input type="checkbox" id="show-parks" checked
             style="width:auto;">
      Parks and plazas
    </label>

    <label style="display:flex; flex-direction:row;
                  align-items:center; gap:8px; margin:10px 0;">
      <input type="checkbox" id="show-benches" checked
             style="width:auto;">
      Public benches
    </label>

    <p id="outdoor-status" class="small" role="status">
      Calculate the common area to find outdoor meeting places.
    </p>

    <ul id="park-list" class="result-list"></ul>

    <p class="small">
      Park seating and current bench availability
      are not guaranteed.
    </p>

    <p class="small">
      Sources:
      <a href="https://data.cityofnewyork.us/Recreation/Parks-Properties/enfh-gkve">
        NYC Parks Properties
      </a> |
      <a href="https://data.cityofnewyork.us/Transportation/Seating-Locations/esmy-s8q5">
        NYC DOT Seating Locations
      </a>
    </p>
  `;

  document.querySelector('.panel .results').before(section);

  const status = section.querySelector('#outdoor-status');
  const list = section.querySelector('#park-list');

  const showParks = section.querySelector('#show-parks');
  const showBenches = section.querySelector('#show-benches');

  showParks.addEventListener('change', () => {
    if (showParks.checked) {
      map.addLayer(parkLayer);
      list.hidden = false;
    } else {
      map.removeLayer(parkLayer);
      list.hidden = true;
    }
  });

  showBenches.addEventListener('change', () => {
    if (showBenches.checked) {
      map.addLayer(benchLayer);
    } else {
      map.removeLayer(benchLayer);
    }
  });

  function popup(title, description) {
    const box = document.createElement('div');
    const heading = document.createElement('strong');
    const detail = document.createElement('p');

    heading.textContent = title;
    detail.textContent = description;
    box.append(heading, detail);

    return box;
  }

  function clear() {
    generation++;

    if (controller) controller.abort();

    controller = null;
    parkLayer.clearLayers();
    benchLayer.clearLayers();
    list.replaceChildren();

    status.textContent =
      'Calculate the common area to find outdoor meeting places.';
  }

  async function load(overlap) {
    clear();

    if (!overlap) return;

    const job = generation;

    controller = new AbortController();
    const signal = controller.signal;

    status.textContent = 'Loading parks and public benches...';

    try {
      const [w, s, e, n] = turf.bbox(overlap);

      const boundsPolygon = 'POLYGON ((' + [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ].map((p) => p.join(' ')).join(', ') + '))';

      const parksRequest = fetchRows(PARKS_API, {
        '$select':
          'gispropnum,signname,typecategory,multipolygon',

        '$where':
          "intersects(multipolygon, '" + boundsPolygon + "')",

        '$order': 'gispropnum,signname',
      }, signal);

      const benchesRequest = fetchRows(BENCHES_API, {
        '$select':
          'asset_id,asset_subtype,nearest_add,on_street,latitude,longitude',

        '$where':
          'latitude between ' + s + ' and ' + n +
          ' and longitude between ' + w + ' and ' + e,

        '$order': 'asset_id',
      }, signal);

      const [parkResponse, benchResponse] =
        await Promise.allSettled([
          parksRequest,
          benchesRequest,
        ]);

      if (job !== generation || signal.aborted) return;

      const parks = parkResponse.status === 'fulfilled'
        ? parkResponse.value
        : [];

      const benches = benchResponse.status === 'fulfilled'
        ? benchResponse.value
        : [];

      const parkIds = new Set();
      const benchIds = new Set();

      for (const park of parks) {
        if (!parkTypes.has(park.typecategory)) continue;
        if (!park.multipolygon || !park.signname) continue;
        if (!park.gispropnum) continue;

        try {
          const polygon = turf.feature(park.multipolygon);

          const clipped = turf.intersect(
            turf.featureCollection([overlap, polygon]),
          );

          if (!clipped) continue;

          L.geoJSON(clipped, {
            interactive: false,
            style: {
              color: '#7753a9',
              fillColor: '#7753a9',
              fillOpacity: 0.3,
              weight: 2,
            },
          }).addTo(parkLayer);

          if (parkIds.has(park.gispropnum)) continue;
          parkIds.add(park.gispropnum);

          const point = turf.pointOnFeature(clipped);
          const [lng, lat] = point.geometry.coordinates;

          const marker = L.circleMarker([lat, lng], {
            radius: 7,
            color: 'white',
            weight: 2,
            fillColor: '#7753a9',
            fillOpacity: 1,
            bubblingMouseEvents: false,
          }).bindPopup(
            popup(
              park.signname,
              park.typecategory + ' — seating not verified',
            ),
          ).addTo(parkLayer);

          const item = document.createElement('li');
          item.className = 'restaurant';

          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = park.signname;

          const type = document.createElement('small');
          type.textContent = park.typecategory;
          button.append(type);

          button.addEventListener('click', () => {
            map.setView([lat, lng], 16);
            marker.openPopup();
          });

          item.append(button);
          list.append(item);
        } catch (error) {
          console.warn('Park geometry skipped:', error);
        }
      }

      for (const bench of benches) {
        if (!benchTypes.has(bench.asset_subtype)) continue;
        if (!bench.asset_id) continue;
        if (benchIds.has(bench.asset_id)) continue;
        if (bench.latitude == null || bench.longitude == null) continue;

        const lat = Number(bench.latitude);
        const lng = Number(bench.longitude);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        if (!turf.booleanPointInPolygon([lng, lat], overlap)) {
          continue;
        }

        benchIds.add(bench.asset_id);

        L.circleMarker([lat, lng], {
          radius: 5,
          color: 'white',
          weight: 1.5,
          fillColor: '#c48b18',
          fillOpacity: 1,
          bubblingMouseEvents: false,
        }).bindPopup(
          popup(
            'Public bench',
            bench.nearest_add ||
            bench.on_street ||
            'NYC DOT recorded seating',
          ),
        ).addTo(benchLayer);
      }

      status.textContent =
        parkIds.size + ' parks and plazas · ' +
        benchIds.size + ' recorded public benches.';

      if (parkResponse.status === 'rejected') {
        status.textContent += ' Park data unavailable.';
      }

      if (benchResponse.status === 'rejected') {
        status.textContent += ' Bench data unavailable.';
      }
    } catch (error) {
      if (job === generation && !signal.aborted) {
        status.textContent =
          'Unable to load outdoor destinations.';
      }
    }
  }

  return { clear, load };
}
