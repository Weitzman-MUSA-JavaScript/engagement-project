// The URL fragment carries the session snapshot. The API key is never included.
export const profiles = ['foot-walking', 'cycling-regular', 'driving-car'];
export const durations = [15, 30, 60];
export const emptyPerson = () => ({ lng: null, lat: null, mode: 'foot-walking', time: 30 });
export const defaultSession = () => ({
  people: 2,
  a: emptyPerson(),
  b: emptyPerson(),
  method: 'preview',
  cuisine: '',
  grade: '',
});

export function validLocation(person) {
  return Number.isFinite(person?.lat) && Number.isFinite(person?.lng) &&
    person.lat >= 40.45 && person.lat <= 41.05 &&
    person.lng >= -74.30 && person.lng <= -73.65;
}

function sanitizePerson(p) {
  const person = emptyPerson();
  if (p && validLocation(p)) {
    person.lat = Number(p.lat.toFixed(5));
    person.lng = Number(p.lng.toFixed(5));
  }
  if (profiles.includes(p?.mode)) person.mode = p.mode;
  if (durations.includes(p?.time)) person.time = p.time;
  return person;
}

export function encodeSession(session) {
  // Only explicitly listed properties may be shared.
  return new URLSearchParams({ meeting: JSON.stringify({
    v: 1,
    people: session.people === 1 ? 1 : 2,
    a: sanitizePerson(session.a),
    b: session.people === 1
      ? emptyPerson()
      : sanitizePerson(session.b),
    method: session.method === 'network' ? 'network' : 'preview',
    cuisine: String(session.cuisine || '').slice(0, 100),
    grade: ['A', 'B', 'C', 'unknown'].includes(session.grade) ? session.grade : '',
  }) }).toString();
}

export function decodeSession(hash) {
  try {
    const raw = new URLSearchParams(hash.replace(/^#/, '')).get('meeting');
    if (!raw || raw.length > 3000) return defaultSession();
    const p = JSON.parse(raw);
    if (p.v !== 1) return defaultSession();
    return {
      people: p.people === 1 ? 1 : 2,
      a: sanitizePerson(p.a), b: sanitizePerson(p.b),
      method: p.method === 'network' ? 'network' : 'preview',
      cuisine: typeof p.cuisine === 'string' ? p.cuisine.slice(0, 100) : '',
      grade: ['A', 'B', 'C', 'unknown'].includes(p.grade) ? p.grade : '',
    };
  } catch {
    return defaultSession();
  }
}

export function shareUrl(session, href) {
  const url = new URL(href);
  url.hash = encodeSession(session);
  return url.href;
}
