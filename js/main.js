import { getBuildings } from './buildings.js';
const map = new mapboxgl.Map({
    accessToken: 'pk.eyJ1IjoieWp0aSIsImEiOiJjbXR1amNmYm0wbDYxMndvaXN4eTJvMDRkIn0.bNNFtykpp1aHpvlsFUJ3YA',
    container: 'map', 
    style: 'mapbox://styles/yjti/cmvfktv2g00jl01s81f3df35r',
    center: [103.8, 1.350], 
    zoom: 10.5
});

map.on('load', async () => {
    try {
        const buildings = await getBuildings();

        map.addSource('buildings', {
            type: 'geojson',
            data: buildings,
        });

        map.addLayer({
            id: 'buildings-points',
            type: 'circle',
            source: 'buildings',
            paint: {
                'circle-radius': 5,
                'circle-color': '#2ea7e4',
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 1,
            },
        });
    } catch (error) {
        console.error(error);
    }
});
