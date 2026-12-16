<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue';
import { local, storageLabel } from './backend.js';
import { watchAccount, logOut } from './auth.js';
import { watchRecords, saveRecord } from './reports.js';
import { examples, exampleReviews } from './config.js';
import ReportFilters from './components/ReportFilters.vue';
import ReportList from './components/ReportList.vue';
import ReportMap from './components/ReportMap.vue';
import ReportForm from './components/ReportForm.vue';
import ReportDetails from './components/ReportDetails.vue';
import AuthPanel from './components/AuthPanel.vue';

const reports = ref([]);
const reviews = ref([]);
const support = ref([]);
const following = ref([]);
const user = ref('');
const canReview = ref(false);
const authOpen = ref(false);
const about = ref(null);
const panel = ref(null);
const view = ref('Reports');
const mobileMap = ref(false);
const selectedId = ref('');
const reportPhoto = ref('');
watch(selectedId, () => { reportPhoto.value = ''; });
const drafting = ref(false);
const location = ref(null);
const filters = ref({ search: '', category: '', status: '' });
const busy = ref(false);
const loading = ref(true);
const loadError = ref('');
const failure = ref('');
const success = ref('');
const editCount = ref(0);
let unsubscribe = [];
let stopFollowing;

function loadData() {
  for (const stop of unsubscribe) stop();
  stopFollowing?.();
  loadError.value = '';
  loading.value = true;
  function failed() {
    loading.value = false;
    loadError.value = 'Unable to load shared data. Check your connection and try again.';
  }
  unsubscribe = [
    watchRecords('reports', (rows) => {
      reports.value = rows;
      loading.value = false;
    }, failed),
    watchRecords('reviews', (rows) => { reviews.value = rows; }, failed),
    watchRecords('support', (rows) => { support.value = rows; }, failed),
    watchAccount((uid, reviewer) => {
      user.value = uid || '';
      canReview.value = reviewer;
      if (!reviewer && view.value === 'Review queue') navigate('Reports');
      if (!uid && view.value === 'Following') navigate('Reports');
      stopFollowing?.();
      following.value = [];
      if (uid) {
        stopFollowing = watchRecords('users/' + uid + '/following', (rows) => {
          following.value = rows.map((row) => row.id);
        }, failed);
      }
    }, (message) => { loadError.value = message; }),
  ];
}

onMounted(loadData);
onBeforeUnmount(() => {
  for (const stop of unsubscribe) stop();
  stopFollowing?.();
});

const allReports = computed(() => {
  const rows = [...reports.value, ...examples];
  const history = [...reviews.value, ...exampleReviews];
  return rows.map((report) => {
    const updates = history.filter((row) => row.report === report.id);
    updates.sort((a, b) => b.created.localeCompare(a.created));
    const latest = updates[0];
    const supporters = support.value.filter((row) => row.report === report.id);
    return {
      ...report,
      reviews: updates,
      status: latest?.status || 'Submitted',
      team: latest?.team,
      priority: latest?.priority,
      support: (report.support || 0) + supporters.length,
      supported: supporters.some((row) => row.author === user.value),
      followed: following.value.includes(report.id),
    };
  }).sort((a, b) => b.created.localeCompare(a.created));
});

const filtered = computed(() => {
  const { category, status, search } = filters.value;
  return allReports.value.filter((report) => {
    const text = [report.landmark, report.id, report.description].join(' ').toLowerCase();
    return (!category || category === report.category) &&
      (!status || status === report.status) &&
      (view.value !== 'Following' || report.followed) &&
      text.includes(search.toLowerCase().trim());
  });
});
const selected = computed(() => allReports.value.find((report) => report.id === selectedId.value));
const reviewing = computed(() => canReview.value && view.value === 'Review queue');

async function showPanel() {
  mobileMap.value = false;
  failure.value = '';
  success.value = '';
  await nextTick();
  panel.value.scrollTop = 0;
  panel.value.focus();
}

function navigate(name) {
  if (busy.value) return;
  if (name === 'Following' && !user.value) {
    authOpen.value = true;
    return;
  }
  view.value = name;
  drafting.value = false;
  location.value = null;
  selectedId.value = '';
  filters.value = { search: '', category: '', status: '' };
  showPanel();
}

function selectReport(report) {
  if (busy.value) return;
  selectedId.value = report.id;
  showPanel();
}

function newReport() {
  if (drafting.value) {
    back();
  } else {
    navigate('Reports');
    drafting.value = true;
  }
}

function startReport(coords) {
  if (busy.value || reviewing.value || selected.value) return;
  if (!drafting.value) newReport();
  location.value = coords ? [Number(coords[0].toFixed(6)), Number(coords[1].toFixed(6))] : null;
}

function back() {
  selectedId.value = '';
  showPanel();
}

async function save(path, id, data, confirmation) {
  if (busy.value) return;
  if (!user.value) {
    authOpen.value = true;
    return;
  }
  if (!local && !navigator.onLine) {
    failure.value = 'You are offline. Reconnect and try again.';
    return;
  }
  busy.value = true;
  failure.value = '';
  success.value = '';
  try {
    await saveRecord(path, id, data);
    if (path === 'reports') {
      drafting.value = false;
      location.value = null;
      selectedId.value = id;
    }
    if (path === 'reviews' || path === 'observations') editCount.value++;
    if (path.startsWith('users/') && !data && view.value === 'Following') selectedId.value = '';
    success.value = confirmation;
  } catch {
    failure.value = 'Could not save. Check your connection and available storage, then try again.';
  } finally {
    busy.value = false;
    await nextTick();
    panel.value.scrollTop = 0;
    panel.value.focus();
  }
}

function submitReport(id, data) {
  save('reports', id, { ...data, author: user.value }, 'Report saved · ' + id + ' · ' + storageLabel + '. This demo does not notify the assembly.');
}

function toggleSupport() {
  const report = selected.value;
  const data = report.supported ? null : { report: report.id, author: user.value };
  save('support', report.id + '_' + user.value, data, data ? 'Support added.' : 'Support withdrawn.');
}

function toggleFollow() {
  const report = selected.value;
  save('users/' + user.value + '/following', report.id, report.followed ? null : {},
    report.followed ? 'Removed from Following.' : 'Saved to Following.');
}

function postUpdate(path, data) {
  const report = selected.value;
  const id = path === 'reviews' ? report.id + '_' + report.reviews.length : crypto.randomUUID();
  save(path, id, { ...data, report: report.id, author: user.value },
    path === 'reviews' ? 'Demo update published.' : 'Observation added.');
}
</script>

<template>
  <header :class="{ 'review-access': canReview, 'writing-report': drafting }">
    <h1>Assembly Connect</h1>
    <nav aria-label="Reports">
      <button v-for="name in ['Reports', 'Following']" :key="name" :aria-current="view === name && !drafting ? 'page' : undefined" @click="navigate(name)">
        {{ name }}
      </button>
      <button v-if="canReview" :aria-current="reviewing ? 'page' : undefined" @click="navigate('Review queue')">Review queue</button>
    </nav>
    <button class="account" :disabled="busy" @click="user ? logOut() : authOpen = true">
      {{ user ? 'Sign out' : 'Sign in' }}
    </button>
    <button class="new-report" :disabled="busy" @click="newReport">
      {{ drafting ? 'Draft' : 'Report an issue' }}
    </button>
  </header>
  <main :class="{ 'show-map': mobileMap, 'split-view': drafting || selected }">
    <aside ref="panel" tabindex="-1" aria-label="Report panel">
      <ReportForm v-if="drafting" v-show="!selected" :location="location" :reports="allReports" :busy="busy" :failure="failure" :user="user"
        @locate="startReport" @select="selectReport" @submit="submitReport" @step="showPanel" @login="authOpen = true" @cancel="navigate('Reports')" />
      <ReportDetails v-if="selected" :key="selected.id + '-' + editCount" :report="selected" :reviewer="reviewing" :drafting="drafting"
        :busy="busy" :success="success" :failure="failure" @back="back" @support="toggleSupport" @follow="toggleFollow"
        @photo-loaded="reportPhoto = $event" @observe="postUpdate('observations', $event)" @publish="postUpdate('reviews', $event)" />
      <template v-else-if="!drafting">
        <div class="list-header">
          <div class="spread">
            <h2>{{ view === 'Reports' ? 'Community reports' : view }}</h2>
            <button class="toggle" @click="mobileMap = true">Map</button>
          </div>
          <ReportFilters :filters="filters" @change="filters = $event" />
          <div class="spread count">
            <span role="status">{{ filtered.length }} {{ filtered.length === 1 ? 'report' : 'reports' }}</span>
            <button v-if="filters.category || filters.search || filters.status" @click="navigate(view)">Clear filters</button>
            <span v-else>Newest first</span>
          </div>
        </div>
        <p v-if="success" class="notice" role="status">{{ success }}</p>
        <p v-if="loading" class="notice" role="status">Loading reports…</p>
        <p v-else-if="!filtered.length" class="notice">No matching reports. {{ view === 'Following' ? 'Follow a report to find it here.' : 'Try clearing the filters.' }}</p>
        <ReportList :reports="filtered" :reviewer="reviewing" @select="selectReport" />
      </template>
    </aside>
    <ReportMap :reports="drafting ? allReports : filtered" :selected="selected" :location="selected ? null : location" :picking="drafting && !selected" :visible="mobileMap || (drafting && !selected)"
      :photo="selected?.photo || reportPhoto" @select="selectReport" @locate="startReport" />
    <button v-if="mobileMap" class="toggle return" @click="mobileMap = false">Show list ({{ filtered.length }})</button>
  </main>
  <footer>
    <span>Accra · {{ storageLabel }} · No reports sent to the assembly</span>
    <button @click="about.showModal()">About &amp; sources</button>
  </footer>
  <p v-if="loadError" class="load-error" role="alert">{{ loadError }} <button @click="loadData">Retry</button></p>
  <AuthPanel v-if="authOpen" @close="authOpen = false" />
  <dialog ref="about" aria-labelledby="about-title">
    <div class="spread">
      <h2 id="about-title">About Assembly Connect</h2>
      <button aria-label="Close" @click="about.close()">Close</button>
    </div>
    <p>Explore and report neighborhood issues in the Accra Metropolitan Assembly pilot area. This class demo has no connection to the assembly.</p>
    <p>Sample reports, support counts and example reviews are fictional. Other reports, photos, support and observations come from participants. Demo reviewers assign priority independently of support.</p>
    <p>{{ local ? 'Changes are saved in this browser only. Both roles are simulations.' : 'Contributions are shared using Firebase. Use test information only.' }} Following saves a report in the app.</p>
    <p>The dashed pilot boundary follows the Accra Metro outline in the <a href="https://ama.gov.gh/documents/Drainage_Map_AMA0.pdf">Assembly’s drainage map</a> of 27 February 2023. It is approximate and may differ from current service boundaries.</p>
    <p>Map by <a href="https://openfreemap.org/">OpenFreeMap</a>, <a href="https://openmaptiles.org/">OpenMapTiles</a> and <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>
    <p>Address search sends your text to <a href="https://photon.komoot.io/">Photon</a> when you pause after typing three or more characters or press Search or Enter. Suggestions use <a href="https://www.openstreetmap.org/copyright">OpenStreetMap data</a>. Check the point on the map before submitting.</p>
  </dialog>
</template>
