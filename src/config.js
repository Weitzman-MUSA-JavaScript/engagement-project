export const categories = {
  'Blocked drain': ['Blocked without flooding', 'Water on the road or footpath', 'Water entering property'],
  'Uncollected waste': ['Waste accumulating', 'Blocking a walkway', 'Blocking a road'],
  'Damaged drain cover': ['Loose cover', 'Partly exposed drain', 'Open drain'],
};

export const statuses = ['Submitted', 'Acknowledged', 'In progress', 'Resolved', 'Referred'];
export const teams = ['Drainage', 'Waste management', 'Roads', 'External referral'];

export function statusClass(status) {
  return status.toLowerCase().replace(' ', '-');
}

export function displayDate(date) {
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

// Fictional examples for the class demonstration.
export const examples = [
  {
    id: 'AMA-108', category: 'Blocked drain', landmark: 'Makola Market',
    description: 'Water spills onto the pavement by the market entrance after rain.',
    impact: 'Water on the road or footpath', lat: 5.5481, lng: -0.2071, support: 14,
  },
  {
    id: 'AMA-107', category: 'Uncollected waste', landmark: 'Jamestown High Street',
    description: 'Bags of rubbish have piled up beside the shops, leaving little space to walk.',
    impact: 'Blocking a walkway', lat: 5.5356, lng: -0.2117, support: 9,
  },
  {
    id: 'AMA-106', category: 'Damaged drain cover', landmark: 'Rawlings Park',
    description: 'A slab near the crossing rocks when people step on it.',
    impact: 'Loose cover', lat: 5.5445, lng: -0.2094, support: 6,
  },
  {
    id: 'AMA-105', category: 'Blocked drain', landmark: 'Agbogbloshie Road',
    description: 'Plastic bottles and silt have collected inside the roadside drain.',
    impact: 'Blocked without flooding', lat: 5.5508, lng: -0.218, support: 11,
  },
  {
    id: 'AMA-104', category: 'Uncollected waste', landmark: 'Ussher Town',
    description: 'The collection point near the junction is overflowing.',
    impact: 'Waste accumulating', lat: 5.5418, lng: -0.2143, support: 5,
  },
  {
    id: 'AMA-103', category: 'Damaged drain cover', landmark: 'Frimpongwe Street',
    description: 'A broken cover leaves a gap next to the crossing.',
    impact: 'Partly exposed drain', lat: 5.583613, lng: -0.238625, support: 8,
  },
  {
    id: 'AMA-102', category: 'Blocked drain', landmark: 'Korle Lagoon footpath',
    description: 'Water covers the edge of the path after showers.',
    impact: 'Water on the road or footpath', lat: 5.5459, lng: -0.22, support: 3,
  },
  {
    id: 'AMA-101', category: 'Uncollected waste', landmark: 'Nii Saka Street',
    description: 'Bags of refuse are blocking the crossing.',
    impact: 'Blocking a walkway', lat: 5.534990, lng: -0.241068, support: 4,
  },
];

export const exampleReviews = [
  { report: 'AMA-107', status: 'In progress', team: 'Waste management', reason: 'Pedestrian access is limited.', message: 'A collection crew is on the way.' },
  { report: 'AMA-106', status: 'Acknowledged', team: 'Roads', reason: 'The slab needs inspection.', message: 'An inspection has been requested.' },
  { report: 'AMA-105', status: 'Resolved', team: 'Drainage', reason: 'Routine cleaning.', message: 'The drain has been cleared.' },
  { report: 'AMA-103', status: 'In progress', team: 'Roads', reason: 'A gap is exposed.', message: 'A replacement slab has been ordered.' },
  { report: 'AMA-101', status: 'Referred', team: 'External referral', reason: 'Collection falls outside the team.', message: 'Referred to the local contractor.' },
];

examples.forEach((report, index) => {
  report.observed = '2026-12-0' + (8 - index);
  report.created = report.observed + 'T09:00:00Z';
  report.sample = true;
});

for (const review of exampleReviews) {
  review.created = '2026-12-09T10:00:00Z';
  review.priority = 'Normal';
  review.previous = 'Submitted';
  review.author = 'Sample reviewer';
}
