// Accounts. With a Firebase config: Firebase Authentication (email and
// password) plus a profile document in users/{uid}. Without one: demo
// accounts kept in this browser, so the flow can be tried offline.
// A profile is { uid, name, email, phone, notifyEmail, notifySms }.

const ACCOUNTS_KEY = 'library-of-people-accounts';
const SESSION_KEY = 'library-of-people-session';

// Demo account, signed in on the first visit so the app opens with data.
// Password: demo1234
export const DEMO_USER = {
  uid: 'demo-user', name: 'Ivy', email: 'ivy@demo.polacca', phone: '(928) 555-0101',
  notifyEmail: true, notifySms: true,
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) ?? null);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: the session lasts until the page closes.
  }
}

async function hash(text) {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const MESSAGES = {
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'Email or password is wrong.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/invalid-email': 'That email address does not look right.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
};

export function friendlyError(err) {
  return MESSAGES[err.code] || err.message || 'Something went wrong. Please try again.';
}

export async function initAuth(store) {
  const listeners = new Set();
  const auth = {
    user: null,
    mode: store.firebase ? 'firebase' : 'local',
    onChange(cb) {
      listeners.add(cb);
      cb(auth.user);
    },
  };
  const set = (user) => {
    auth.user = user;
    store.setUser(user ? user.uid : null);
    listeners.forEach((cb) => cb(user));
  };

  if (store.firebase) {
    const fa = await import(`${store.firebase.base}/firebase-auth.js`);
    const fbAuth = fa.getAuth(store.firebase.app);
    await new Promise((resolve) => {
      fa.onAuthStateChanged(fbAuth, async (u) => {
        if (!u) {
          set(null);
        } else {
          const profile = await store.getProfile(u.uid);
          set({ uid: u.uid, email: u.email, name: u.email, ...profile });
        }
        resolve();
      });
    });
    auth.signUp = async ({ name, email, password, phone, notifyEmail, notifySms }) => {
      const cred = await fa.createUserWithEmailAndPassword(fbAuth, email, password);
      const profile = { uid: cred.user.uid, name, email, phone, notifyEmail, notifySms };
      await store.saveProfile(cred.user.uid, profile);
      set(profile);
      return profile;
    };
    auth.signIn = async (email, password) => {
      await fa.signInWithEmailAndPassword(fbAuth, email, password);
    };
    auth.signOut = () => fa.signOut(fbAuth);
    auth.updateProfile = async (changes) => {
      await store.saveProfile(auth.user.uid, changes);
      set({ ...auth.user, ...changes });
    };
    return auth;
  }

  // Local demo accounts.
  const accounts = readJSON(ACCOUNTS_KEY, {});
  if (!accounts[DEMO_USER.email]) {
    accounts[DEMO_USER.email] = { ...DEMO_USER, passHash: await hash('demo1234') };
    writeJSON(ACCOUNTS_KEY, accounts);
  }
  let sessionUid = readJSON(SESSION_KEY, undefined);
  if (sessionUid === undefined) {
    sessionUid = DEMO_USER.uid; // first visit: open signed in as the demo account
    writeJSON(SESSION_KEY, sessionUid);
  }
  const byUid = (uid) => Object.values(accounts).find((a) => a.uid === uid);
  const publicProfile = (a) => {
    const { passHash, ...rest } = a;
    return rest;
  };
  set(sessionUid && byUid(sessionUid) ? publicProfile(byUid(sessionUid)) : null);

  auth.signUp = async ({ name, email, password, phone, notifyEmail, notifySms }) => {
    const key = email.trim().toLowerCase();
    if (accounts[key]) {
      throw { code: 'auth/email-already-in-use' };
    }
    if (password.length < 6) {
      throw { code: 'auth/weak-password' };
    }
    const uid = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    accounts[key] = { uid, name, email: key, phone, notifyEmail, notifySms, passHash: await hash(password) };
    writeJSON(ACCOUNTS_KEY, accounts);
    writeJSON(SESSION_KEY, uid);
    const profile = publicProfile(accounts[key]);
    set(profile);
    return profile;
  };
  auth.signIn = async (email, password) => {
    const a = accounts[email.trim().toLowerCase()];
    if (!a || a.passHash !== await hash(password)) {
      throw { code: 'auth/invalid-credential' };
    }
    writeJSON(SESSION_KEY, a.uid);
    set(publicProfile(a));
  };
  auth.signOut = async () => {
    writeJSON(SESSION_KEY, null);
    set(null);
  };
  auth.updateProfile = async (changes) => {
    const key = auth.user.email;
    accounts[key] = { ...accounts[key], ...changes };
    writeJSON(ACCOUNTS_KEY, accounts);
    set(publicProfile(accounts[key]));
  };
  return auth;
}
