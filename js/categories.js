// The budget categories a participant guesses at, organized into groups.
// Every General Fund line item in data/budget-fy2027.json is tagged with one category id.
//
// Each category has its own muted color (--cat-<id> in index.css), and each
// group is one color family (greens, blues, roses, browns, ochres). Groups are
// the headings on the input form.
export const GROUPS = [
  { id: 'people', name: 'People & neighborhoods' },
  { id: 'safety', name: 'Public safety' },
  { id: 'services', name: 'City services' },
  { id: 'government', name: 'Running the government' },
  { id: 'fixed', name: 'Fixed costs' },
];

// Order matters: it is the input order and the order of slices around the pies.
// The colors in index.css were chosen for this order, so that neighboring
// slices (including last next to first) stay easy to tell apart, also for
// colorblind readers. Reordering means re-checking them.
export const CATEGORIES = [
    // City services
  { id: 'sanitation', group: 'services', name: 'Sanitation', description: 'Trash and recycling collection' },
  { id: 'library', group: 'services', name: 'Free Library', description: 'The Free Library of Philadelphia and its neighborhood branches' },
  { id: 'parks', group: 'services', name: 'Parks & Recreation', description: 'Parks, recreation centers, pools, playgrounds and street trees' },
  { id: 'arts', group: 'services', name: 'Arts & culture', description: 'Mural Arts, the Art Museum and the Office of Arts, Culture & the Creative Economy' },
  { id: 'transit', group: 'services', name: 'SEPTA subsidy', description: 'The City’s payment to SEPTA for buses, trolleys, subways and Regional Rail' },
    // Public safety
  { id: 'police', group: 'safety', name: 'Police', description: 'Philadelphia Police Department' },
  { id: 'fire', group: 'safety', name: 'Fire & EMS', description: 'Fire Department, which also runs emergency medical services' },
  { id: 'courts', group: 'safety', name: 'Courts, Sheriff, Public Defenders & District Attorney', description: 'The courts, the Sheriff (courtroom security, prisoner transport and sheriff sales), the Defender Association and the District Attorney’s Office' },
  { id: 'publicsafety', group: 'safety', name: 'Public Safety & Oversight Offices', description: 'Office of Public Safety (violence prevention programs), the Citizens Police Oversight Commission and the Office of Prison Oversight' },
  { id: 'prisons', group: 'safety', name: 'Prisons', description: 'Philadelphia Department of Prisons, which runs the City’s jails' },
  // People & neighborhoods
  { id: 'social', group: 'people', name: 'Health, Homelessness Programs, & Human services', description: 'Human Services (child welfare, foster care, juvenile justice), Public Health, Behavioral Health & Intellectual Disability Services, Homeless Services and Neighborhood Community Action Centers' },
  { id: 'planning', group: 'people', name: 'Planning and Development', description: 'The Department of Planning and Development (housing, zoning and city planning) and the City’s payment to the Housing Trust Fund' },
  { id: 'education', group: 'people', name: 'Schools & education', description: 'The City’s contribution to the School District, Community College subsidy and Office of Education' },
  { id: 'commerce', group: 'people', name: 'Commerce & Economic Development', description: 'Commerce Department, business incentives (economic stimulus) and the Convention Center subsidy' },
  // Running the government
  { id: 'facilities', group: 'government', name: 'Buildings, Vehicles & Utilities', description: 'Public Property (City buildings, rent and utility bills) and Fleet Services (City vehicles)' },
  { id: 'elected', group: 'government', name: 'Elected Offices', description: 'City Council, the Mayor’s Office, City Commissioners (elections), City Controller and Register of Wills' },
  { id: 'other', group: 'government', name: 'Internal Government Offices and Code Enforcement', description: 'Technology & 911, the Finance Department, Managing Director, Licenses & Inspections, Law, Revenue, Property Assessment, Human Resources, City Treasurer, the Civil Service Commission, legal claims, a budget reserve and other small offices' },
  // Fixed costs
  { id: 'benefits', group: 'fixed', name: 'Employee Benefits & Pensions', description: 'Pensions, health insurance and other benefits for employees of every City department. The budget pays these from one central account instead of through each department.' },
  { id: 'debt', group: 'fixed', name: 'Debt Payments', description: 'Paying back money the City has borrowed (Sinking Fund Commission)' },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

// A CSS background for an HTML swatch (legend, inputs, table) that matches the chart fill.
export function swatchBackground(category) {
  return `var(--cat-${category.id})`;
}

// The three data sets compared on the results page, in the order they are drawn.
export const SERIES = {
  guess: 'Your guess',
  average: 'Average guess',
  actual: 'Actual distribution',
};

export function emptyPercents() {
  return Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0]));
}

export function sumPercents(percents) {
  return CATEGORY_IDS.reduce((sum, id) => sum + (percents[id] || 0), 0);
}

// Round every value to two decimal places, then push any rounding drift
// onto the largest category so the set still sums to exactly 100.
export function normalizeTo100(percents) {
  const total = sumPercents(percents);
  if (total === 0) return { ...percents };
  const result = {};
  CATEGORY_IDS.forEach((id) => {
    result[id] = Math.round(((percents[id] || 0) / total) * 10000) / 100;
  });
  const drift = Math.round((100 - sumPercents(result)) * 100) / 100;
  const largest = CATEGORY_IDS.reduce((a, b) => (result[a] >= result[b] ? a : b));
  result[largest] = Math.round((result[largest] + drift) * 100) / 100;
  return result;
}
