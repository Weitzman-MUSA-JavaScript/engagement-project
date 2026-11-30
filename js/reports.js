// Where residents' logs and store requests are saved.

// For now this keeps them in the browser's local storage, so they only
// exist on this computer. 
// Set up Firebase later and then change these functions so they can 
// read and write Firestore. They are already async
// so the rest of the app shouldn't need to change.

// co-created alongside Claude Opus 5.5.

const LOGS_KEY = 'ground-truth-logs';
const REQUESTS_KEY = 'ground-truth-requests';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function write(key, items) {
  localStorage.setItem(key, JSON.stringify(items));
}

async function loadLogs() {
  return read(LOGS_KEY);
}

async function loadRequests() {
  return read(REQUESTS_KEY);
}

// Each item gets an id so a planner can hide it later. Firestore will make
// these ids itself.
function stamp(item) {
  return { ...item, id: crypto.randomUUID(), hidden: false, createdAt: new Date().toISOString() };
}

async function addLog(log) {
  const saved = stamp(log);
  write(LOGS_KEY, [...read(LOGS_KEY), saved]);
  return saved;
}

async function addRequest(request) {
  const saved = stamp(request);
  write(REQUESTS_KEY, [...read(REQUESTS_KEY), saved]);
  return saved;
}

// Planners hide input that looks wrong, like a joke or an accidental submission
// Hidden input stays saved so it can be shown again if the planner changes their mind.
async function setHidden(kind, id, hidden) {
  const key = kind === 'request' ? REQUESTS_KEY : LOGS_KEY;
  write(key, read(key).map((item) => (item.id === id ? { ...item, hidden } : item)));
}

// Sums up every log for one store: how many people logged it / what they
// said it has / how they get there.
function summarize(logs) {
  const count = (list, value) => list.filter((v) => v === value).length;
  const all = (field) => logs.flatMap((log) => log[field] || []);
  const one = (field) => logs.map((log) => log[field]);
  const fresh = count(one('fresh'), 'yes');
  const notFresh = count(one('fresh'), 'no');

  let status = 'unknown';
  if (fresh > notFresh) { status = 'fresh'; }
  if (notFresh > fresh) { status = 'none'; }

  return {
    total: logs.length,
    status,
    fresh,
    items: { meat: count(all('items'), 'meat'), milk: count(all('items'), 'milk'), eggs: count(all('items'), 'eggs') },
    takes: { snap: count(all('takes'), 'snap'), wic: count(all('takes'), 'wic') },
    modes: one('mode'),
    times: one('time'),
  };
}

export { loadLogs, loadRequests, addLog, addRequest, summarize, setHidden };