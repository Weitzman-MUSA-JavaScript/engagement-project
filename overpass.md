# Overpass Turbo query

[out:json][timeout:120];

// Search area: Portland, Oregon, USA
area["wikidata"="Q6106"]->.searchArea;

(
  // ── ABANDONED ──────────────────────────────────────────

  // Namespace prefix: abandoned:building=*
  node["abandoned:building"="yes"](area.searchArea);
  way["abandoned:building"="yes"](area.searchArea);
  relation["abandoned:building"="yes"](area.searchArea);

  // Simple abandoned=yes flag on any building
  node["building"]["abandoned"="yes"](area.searchArea);
  way["building"]["abandoned"="yes"](area.searchArea);
  relation["building"]["abandoned"="yes"](area.searchArea);

  // Ruined / derelict structures
  node["building"="ruins"](area.searchArea);
  way["building"="ruins"](area.searchArea);
  relation["building"="ruins"](area.searchArea);

  node["building"="abandoned"](area.searchArea);
  way["building"="abandoned"](area.searchArea);
  relation["building"="abandoned"](area.searchArea);

  // Disused buildings (closed but intact)
  node["disused:building"](area.searchArea);
  way["disused:building"](area.searchArea);
  relation["disused:building"](area.searchArea);

  node["building"]["disused"="yes"](area.searchArea);
  way["building"]["disused"="yes"](area.searchArea);
  relation["building"]["disused"="yes"](area.searchArea);

  // ── VACANT ─────────────────────────────────────────────

  // Vacant flag directly on buildings
  node["building"]["vacant"="yes"](area.searchArea);
  way["building"]["vacant"="yes"](area.searchArea);
  relation["building"]["vacant"="yes"](area.searchArea);

  // Vacant shops / retail units inside buildings
  node["shop"="vacant"](area.searchArea);
  way["shop"="vacant"](area.searchArea);
  relation["shop"="vacant"](area.searchArea);

  // Vacant office spaces
  node["office"="vacant"](area.searchArea);
  way["office"="vacant"](area.searchArea);
  relation["office"="vacant"](area.searchArea);

  // Vacant amenity spaces (restaurants, banks, etc.)
  node["amenity"]["vacant"="yes"](area.searchArea);
  way["amenity"]["vacant"="yes"](area.searchArea);
  relation["amenity"]["vacant"="yes"](area.searchArea);

  // building:use=vacant
  node["building:use"="vacant"](area.searchArea);
  way["building:use"="vacant"](area.searchArea);
  relation["building:use"="vacant"](area.searchArea);

  // Unfinished / construction halted
  node["building"="construction"]["construction:abandoned"="yes"](area.searchArea);
  way["building"="construction"]["construction:abandoned"="yes"](area.searchArea);
  relation["building"="construction"]["construction:abandoned"="yes"](area.searchArea);
);

out center tags;
