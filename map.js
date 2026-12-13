/* global mapboxgl */
const accessToken = 'pk.eyJ1IjoiY3RyYWMiLCJhIjoiY214bTZpdjJ1MWd2MjJ6b2syYXBjOGM3ZSJ9.QyFRxPh5gosSvrLfNYPigg';

mapboxgl.accessToken = accessToken;

const map = new mapboxgl.Map({
  container: 'map',
  style: 'mapbox://styles/ctrac/cmxatogdc013g01s5hg4ech4r',
  center: [-75.1935, 39.9470],
  zoom: 14.5,
  pitch: 0,
  bearing: 0,
  zoomWheel: true,
});

map.addControl(new mapboxgl.NavigationControl(), 'top-right');
map.addControl(
  new mapboxgl.GeolocateControl({
    positionOptions: {
      enableHighAccuracy: true,
    },
    trackUserLocation: true,
    showUserHeading: true,
  }),
);

map.on('load', () => {
  map.addSource('campus-boundary', {
    type: 'geojson',
    data: '432.geojson',
  });

  map.addLayer({
    id: 'campus-boundary-line',
    type: 'line',
    source: 'campus-boundary',
    paint: {
      'line-color': '#123d69',
      'line-width': 2,
      'line-opacity': 0.9,
    },
  });

  map.fitBounds([
    [-75.2044407, 39.9398131],
    [-75.183441, 39.9555813],
  ], {
    padding: 40,
    maxZoom: 15,
  });
});
