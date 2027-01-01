// Wellnest service worker: keeps the app itself on the phone so it opens fast.
// It never stores health data. Entries always come straight from the database.
const VERSION = 'wellnest-v16';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/design.css', 'css/app.css', 'css/workouts.css', 'css/meals.css', 'css/routine.css',
  'js/app.js', 'js/config.js', 'js/util.js', 'js/store.js', 'js/body.js', 'js/charts.js', 'js/cycle.js', 'js/hormones.js', 'js/csv.js',
  'js/workout-plan.js', 'js/milestones.js', 'js/badges.js', 'js/workout-engine.js', 'js/workout-art.js',
  'js/screens/today.js', 'js/screens/history.js', 'js/screens/family.js', 'js/screens/report.js',
  'js/screens/settings.js', 'js/screens/trackers.js', 'js/screens/workouts.js', 'js/screens/meals.js', 'js/recipes.js', 'js/screens/routine.js', 'js/reviews.js', 'js/flares.js', 'js/screens/flares.js', 'js/lib/supabase.js', 'js/lib/fflate.js',
  'img/body.png', 'img/icon-192.png', 'img/icon-512.png', 'img/apple-touch-icon.png',
  // the workout voice
  ...['welcome', 'welcome_demo', 'welcome_walk', 'equip', 'p1', 'p2', 'p3', 'p4', 'x_treadmill', 'x_floorwalk', 'x_march', 'x_sidestep', 'x_sit', 'x_calf',
  'x_curl', 'x_curl_bare', 'x_row', 'x_wall', 'x_side', 'x_leg', 'x_ham', 'x_rest', 'begin', 'begin_warm', 'ten_swap', 'ten_last', 'ten_ready', 'n5', 'n4', 'n3', 'n2', 'n1',
  'rest', 'swap', 'sides', 'newpair', 'round', 'extra', 'cool', 'done', 'walk_begin', 'half', 'minute', 'walk_done', 'demo_done', 'skip'].map((k) => `audio/${k}.mp3`),
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// App files: try the network first so updates show up, fall back to the saved copy when offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))),
  );
});
