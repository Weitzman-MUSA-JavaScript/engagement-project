// The signed-in person and their relation to classes. bind() connects it
// to the store (for sign-ups) and to the account (for the user id).

import { SLOTS } from './config.js';

let store = null;
let auth = null;

export const me = {
  bind(s, a) {
    store = s;
    auth = a;
  },
  get user() {
    return auth ? auth.user : null;
  },
  get id() {
    return auth && auth.user ? auth.user.uid : null;
  },
  hasJoined: (classId) => Boolean(store && store.state.joins.some((j) => j.classId === classId)),
  // 'hosting', 'joined' or null
  role(c) {
    if (!me.id) {
      return null;
    }
    if (c.ownerId === me.id) {
      return 'hosting';
    }
    return me.hasJoined(c.id) ? 'joined' : null;
  },
};

// Start of a class as a local Date, from its date and time slot.
export function startOf(c) {
  if (!c.date) {
    return null;
  }
  const [y, m, d] = c.date.split('-').map(Number);
  const slot = SLOTS.find((s) => s.id === c.slot) || SLOTS[0];
  return new Date(y, m - 1, d, slot.startHour, 0, 0);
}

export function countdown(start, now = new Date()) {
  const ms = start - now;
  if (ms <= 0) {
    return ms > -3 * 3600e3 ? 'happening now' : 'finished';
  }
  const mins = Math.floor(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) {
    return `in ${d} d ${h} h`;
  }
  return h > 0 ? `in ${h} h ${m} min` : `in ${m} min`;
}

export function dateLabel(c) {
  const start = startOf(c);
  if (!start) {
    return '';
  }
  return start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function isoDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(base, days) {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}
