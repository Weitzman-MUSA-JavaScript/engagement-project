export function formatMoney(value) {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
}

// Up to two decimal places, so small shares like 0.05% don't round to 0%.
export function formatPct(value) {
  return `${(Math.round(value * 100) / 100).toLocaleString('en-US')}%`;
}

// Always one decimal place, so a column of percents lines up: 0.0%, 13.4%.
export function formatPct1(value) {
  return `${value.toFixed(1)}%`;
}

// A difference in percentage points, with its sign: +49.8, −2.7, 0.0.
export function formatSignedPoints(value) {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return '0.0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)}`;
}
