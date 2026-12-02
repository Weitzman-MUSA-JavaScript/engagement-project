// Paste the web-app config from the Firebase console here
// (Project settings > Your apps > SDK setup and configuration > Config).
// While it is null, contributions are kept in this browser's local storage.
export const firebaseConfig = null;

export const FIREBASE_VERSION = '13.4.0';

// Labels for the analysis layers in site_grid.json.
export const LAYER_INFO = {
  slope: { label: 'Slope', unit: '%', decimals: 1 },
  aspect: { label: 'Aspect (facing)', unit: '°', decimals: 0 },
  sun: { label: 'Direct sun, 1 Dec (whole day)', unit: 'h', decimals: 1 },
  sun_morning: { label: 'Morning sun', unit: 'h', decimals: 1 },
  sun_afternoon: { label: 'Afternoon sun', unit: 'h', decimals: 1 },
  wind: { label: 'Wind on a windy SW day', unit: 'm/s', decimals: 1 },
  runoff: { label: 'Runoff (upstream area)', unit: 'cells', decimals: 0 },
};

// Teach opens on this many days from today (the sample data is busy then).
export const DEFAULT_DAYS_AHEAD = 3;

export const SEASONS = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'fall', label: 'Fall' },
  { id: 'winter', label: 'Winter' },
];

export const SLOTS = [
  { id: 'morning', label: 'Morning', hours: '8–11 am', startHour: 8, start: '8 am' },
  { id: 'midday', label: 'Midday', hours: '11 am–2 pm', startHour: 11, start: '11 am' },
  { id: 'afternoon', label: 'Afternoon', hours: '2–5 pm', startHour: 14, start: '2 pm' },
  { id: 'evening', label: 'Evening', hours: '5–8 pm', startHour: 17, start: '5 pm' },
];

// Season of a YYYY-MM-DD date (northern hemisphere, by month).
export function seasonOf(date) {
  const m = Number(date.slice(5, 7));
  if (m >= 3 && m <= 5) {
    return 'spring';
  }
  if (m >= 6 && m <= 8) {
    return 'summer';
  }
  return m >= 9 && m <= 11 ? 'fall' : 'winter';
}

export const AUDIENCES = [
  { id: 'kids', label: 'Kids' },
  { id: 'adults', label: 'Adults' },
  { id: 'everyone', label: 'Everyone' },
];
