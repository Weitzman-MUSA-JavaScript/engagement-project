//this code has been adapted from week 6 example dom_manipulation 

// Load the reference layers
async function loadReferenceData() {
  // Load the neighborhood data...
  const hoodsResponse = await fetch('data/philadelphia-neighborhoods.json');
  const hoods = await hoodsResponse.json();

  // Hand back the layers the map needs
  return { hoods };
}

// Share loadReferenceData with main.js
export { loadReferenceData };


