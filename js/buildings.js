export async function getBuildings() {
    const response = await fetch('./data/buildings.geojson');

    if (!response.ok) {
        throw new Error(`Failed to load buildings: ${response.status}`);
    }

    return response.json();
}