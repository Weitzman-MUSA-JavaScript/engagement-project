// OpenRouteService returns GeoJSON; coordinates are [longitude, latitude].
export async function createIsochrone(person, method, key, turf, signal) {
  if (method === 'preview') {
    // An approximate straight-line reach only, never a network isochrone.
    const speeds = { 'foot-walking': 4.5, 'cycling-regular': 15, 'driving-car': 30 };
    const radiusKm = speeds[person.mode] * person.time / 60;
    return turf.circle([person.lng, person.lat], radiusKm, { steps: 80, units: 'kilometers' });
  }
  const response = await fetch('https://api.openrouteservice.org/v2/isochrones/' + person.mode, {
    method: 'POST',
    headers: { 'Authorization': key, 'Content-Type': 'application/json', 'Accept': 'application/geo+json, application/json' },
    body: JSON.stringify({
      locations: [[person.lng, person.lat]],
      range: [person.time * 60],
      range_type: 'time',
      location_type: 'start',
    }),
    signal,
  });
  if (!response.ok) {
    if ([401, 403].includes(response.status)) throw new Error('OpenRouteService rejected the API key. Check that it is valid.');
    if (response.status === 429) throw new Error('OpenRouteService rate limit reached. Please wait and try again.');
    throw new Error('OpenRouteService returned error ' + response.status + '. Try another origin or shorter time.');
  }
  const data = await response.json();
  const polygon = data.features?.find((f) => ['Polygon', 'MultiPolygon'].includes(f.geometry?.type));
  if (!polygon) throw new Error('No travel-time polygon was returned for this location.');
  return polygon;
}

export function sharedArea(first, second, turf) {
  return turf.intersect(turf.featureCollection([first, second]));
}

export function restaurantsInside(restaurants, area, turf) {
  return restaurants.filter((r) => turf.booleanPointInPolygon([r.lng, r.lat], area));
}
