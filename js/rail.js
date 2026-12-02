export async function getRail() {
  const response = await fetch('./data/sg-rail.geojson');

  if (!response.ok) {
    throw new Error(`Failed to load rail: ${response.status}`);
  }

  return response.json();
}
