// Adapted from the Week 6 dom_manipulation example

async function loadReferenceData() {
  // Load the neighborhood outlines
  const hoodsResponse = await fetch('data/philadelphia-neighborhoods.json');
  const hoods = await hoodsResponse.json();

  // Load the census tract shapes
  const tractsResponse = await fetch('data/Census_Tracts_2010.json');
  const tracts = await tractsResponse.json();

  // Load the income and poverty numbers
  const acsResponse = await fetch('data/ACSDATA.json');
  const acsByGeoid = await acsResponse.json();

  // Load the crime counts
  const crimeResponse = await fetch('data/crime_counts_by_tract.json');
  const crimeByGeoid = await crimeResponse.json();

  // loading affordable housing points
  const housingResponse = await fetch('data/Affordable_Housing.json');
  const housing = await housingResponse.json();

  // Use the tract ID to match each tract with its numbers
  // Add numbers to each tract's properties like in the Week 6 and Week 4 examples
  for (const tract of tracts.features) {
    const geoid = tract.properties.GEOID10;
    Object.assign(tract.properties, acsByGeoid[geoid], crimeByGeoid[geoid]);
  }

  // Give back the neighborhoods and the updated tracts and housing points
  return { hoods, tracts, housing };
}

// Let main.js use this function
export { loadReferenceData };
