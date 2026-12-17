/**
 * Portland, OR Adaptive Reuse - Configuration
 *
 * Central settings for map camera, basemap styles, GeoJSON data sources,
 * adaptive reuse categories, property filter types, and Firebase config.
 */

export const instanceSettings = {
  // Title and tagline shown in the header / browser
  instanceTitle: 'Portland, OR Adaptive Reuse',
  instanceTagline: 'Exploring the potential for adaptive reuse of vacant and abandoned buildings in Portland, OR',

  // Starting MapLibre Camera (Portland, OR: [lng, lat])
  initialCenter: [-122.6784, 45.5152],
  initialZoom: 11,

  // Default Basemap Layer ('hybrid' | 'map' | 'satellite')
  defaultBasemap: 'map',

  // MapLibre Basemap Styles
  basemapStyles: {
    map: 'https://tiles.openfreemap.org/styles/liberty',
    dark: 'https://styles.maptoolkit.org/dark.json',
    satellite: {
      version: 8,
      sources: {
        esriWorldImagery: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          attribution: 'Tiles &copy; Esri',
        },
      },
      layers: [
        {
          id: 'esri-world-imagery',
          type: 'raster',
          source: 'esriWorldImagery',
        },
      ],
    },
  },

  // Default Property Type Filter
  // '' (All) | 'Residential' | 'Commercial' | 'Mixed-Use' | 'Industrial' | 'Institutional'
  defaultPropertyType: '',
};

export const dataSources = {
  buildings: 'data/vacant_buildings.geojson',
  zoning: 'data/portland_zoning.geojson',
  parks: 'data/portland_parks.geojson',
  neighborhoods: 'data/portland_neighborhoods.geojson',
  opportunityZones: 'data/portland_OZ.geojson',
  neighborhoodScore: 'data/neighborhood_scoring.geojson',
  storeImproveArea: 'data/portland_SIA.geojson',
};

export const propertyTypes = [
  'Residential',
  'Commercial',
  'Mixed-Use',
  'Industrial',
  'Institutional',
];

export const reuseTypes = [
  'Affordable Housing',
  'Mixed-Use',
  'Open Space & Parks',
  'Small Business / Market',
  'Commercial Space',
  'Community / Cultural Space',
];

export const reuseCategories = {
  'Affordable Housing': {
    id: 'affordable_housing',
    label: 'Affordable Housing',
    color: '#fbf600',
    description: 'Housing that is affordable to low- and moderate-income households',
  },
  'Mixed-Use Development': {
    id: 'mixed_use_development',
    label: 'Mixed-Use Development',
    color: '#ff9800',
    description: 'Developments that combine residential, commercial, and/or cultural uses in one space',
  },
  'Open Space & Parks': {
    id: 'open_space_parks',
    label: 'Open Space & Parks',
    color: '#4caf50',
    description: 'Public parks, green spaces, and recreational areas for community use',
  },
  'Small Business / Market': {
    id: 'small_business_market',
    label: 'Small Business / Market',
    color: '#fbc02d',
    description: 'Spaces for small businesses, local markets, and retail shops',
  },
  'Commercial Space': {
    id: 'commercial_space',
    label: 'Commercial Space',
    color: '#e20000',
    description: 'Housing that is affordable to low- and moderate-income households',
  },
  'Community / Cultural Space': {
    id: 'community_cultural_space',
    label: 'Community / Cultural Space',
    color: '#9c27b0',
    description: 'Spaces for community gatherings, cultural events, and arts activities',
  },
};

export const fetchJsonSafe = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

/**
 * Shared Cloud Firestore configuration
 * project: 'engagement-project-87f9d'
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyAWB8qbzd6yPZoBXORb0Xx--S3nf6z7_Hk',
  authDomain: 'engagement-project-87f9d.firebaseapp.com',
  projectId: 'engagement-project-87f9d',
  storageBucket: 'engagement-project-87f9d.firebasestorage.app',
  messagingSenderId: '792785076298',
  appId: '1:792785076298:web:6a3159e35c5b2d53d666b3',
  measurementId: 'G-MQ8EH47DJJ',
};
