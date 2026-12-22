const prefix = 'DeltaTune:' + self.registration.scope + ':';
const version = prefix + '6-b5-tala31';
const url = path => new URL(path, self.registration.scope).href;
const shell = ['js/tala-validation.js','js/tala-iems.js','js/tala-reference.js','js/tala-model.js','js/tala-fit.js','js/tala-target.js','js/tala-export.js','tala.html','tala.webmanifest','js/tala-history.js','js/tala-sweep.js','js/tala-store.js','js/tala.js','js/tala-core.js','js/tala-audio.js','css/base.css', 'css/interface.css', 'js/dsp.js', 'js/state.js', 'js/auto-clip.js', 'js/clip-worker.js', 'js/fft-binary.js', 'js/sessions.js', 'js/audio-engine.js', 'js/learning.js', 'js/joint.js', 'js/test-engine.js', 'js/reliability.js', 'js/save-session.js', 'js/results.js', 'js/export.js', 'js/ui.js', 'js/app.js', 'js/install.js','index.html','manifest.webmanifest','icon-192.png',
  'icon-512.png','maskable-512.png','apple-touch-icon.png'].map(url);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(shell.map(src => new Request(src,{cache:'reload'})))));
});
// Allow an active listening session to finish before activating an update.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  requestUrl.search = requestUrl.hash = '';
  const key = requestUrl.href === url('./') ? url('index.html') : requestUrl.href;
  if (!shell.includes(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return await cache.match(key) || fetch(event.request);
  })());
});
