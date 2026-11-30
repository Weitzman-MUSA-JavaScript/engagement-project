export const TEMPERATURES = [
  { value: 'hot', label: 'Hot', color: '#b83241' },
  { value: 'comfortable', label: 'Comfortable', color: '#5e6c80' },
  { value: 'cold', label: 'Cold', color: '#2865aa' },
];

export const WINDS = [
  { value: 'low', label: 'Light wind' },
  { value: 'moderate', label: 'Moderate wind' },
  { value: 'strong', label: 'Strong wind' },
];

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const shortMonthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
export const MONTHS = Array.from({ length: 12 }, (_, month) => {
  const date = Date.UTC(2020, month, 1);
  return { value: month + 1, label: monthFormatter.format(date), shortLabel: shortMonthFormatter.format(date) };
});

export const DAY_PERIODS = [
  { value: 'morning', label: 'Morning' },
  { value: 'midday', label: 'Midday' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'night', label: 'Night' },
];

export const TRAVEL_MODES = [
  { value: 'walking', label: 'Walking' },
  { value: 'biking', label: 'Biking' },
  { value: 'waiting', label: 'Waiting / standing' },
  { value: 'other', label: 'Other' },
];

export const STUDY_BOUNDS = [[39.84, -75.29], [40.16, -74.93]];
export const COMMENT_LIMIT = 500;

export function isInStudyArea({ lat, lng }) {
  const [southwest, northeast] = STUDY_BOUNDS;
  return lat >= southwest[0] && lat <= northeast[0] && lng >= southwest[1] && lng <= northeast[1];
}

export function optionLabel(options, value) {
  return options.find((option) => option.value === value)?.label;
}

export function observationLabel({ temperature, wind }) {
  return [optionLabel(TEMPERATURES, temperature), optionLabel(WINDS, wind)].filter(Boolean).join(' · ');
}

export function observationColor({ temperature }) {
  return TEMPERATURES.find((option) => option.value === temperature)?.color ?? '#6b4c91';
}

const philadelphiaClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function philadelphiaNow() {
  const parts = Object.fromEntries(philadelphiaClock.formatToParts().map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function coarseObservationTime(value) {
  const match = /^\d{4}-(0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/.exec(value);
  if (!match) return null;
  const hour = Number(match[2]);
  let observedPeriod = 'night';
  if (hour >= 5 && hour < 11) observedPeriod = 'morning';
  if (hour >= 11 && hour < 14) observedPeriod = 'midday';
  if (hour >= 14 && hour < 18) observedPeriod = 'afternoon';
  return { observedMonth: Number(match[1]), observedPeriod };
}

export function observationTimeLabel({ observedAt, observedMonth, observedPeriod }) {
  if (observedAt) return formatObservationTime(observedAt);
  return [optionLabel(MONTHS, observedMonth), optionLabel(DAY_PERIODS, observedPeriod)].filter(Boolean).join(' · ');
}

function formatObservationTime(value) {
  // Stored times represent a Philadelphia wall clock reading, regardless of the viewer's time zone.
  const date = new Date(`${value}:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date);
}
