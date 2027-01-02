// Service worker: caches the app shell so the home page opens offline, answers saved sessions from the phone first, and shows the /offline/ page for anything not saved.
// Keep SHELL_CACHE / SHELL_URLS in step with src/lib/shell.ts (a unit test checks this).
const SHELL_CACHE = 'island-shell-v1';
const SHELL_URLS = ['/', '/offline/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
// Sessions the listener saved for offline (keep in step with SESSION_CACHE in src/lib/shell.ts).
const SESSION_CACHE = 'island-sessions-v1';
// Filled in at build time by scripts/precache-assets.mjs with the hashed CSS/JS files.
const BUILT_ASSETS = [];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll([...SHELL_URLS, ...BUILT_ASSETS])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== SESSION_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// "Save for offline": the page asks the worker to cache a session's page and audio.
// Only same-origin paths are accepted; the reply says whether every file was stored.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'save-session' || !Array.isArray(data.urls)) return;
  const port = event.ports && event.ports[0];
  const urls = data.urls.filter((u) => typeof u === 'string' && u.startsWith('/') && !u.startsWith('//'));
  event.waitUntil(
    caches.open(SESSION_CACHE)
      .then((cache) => Promise.all(urls.map((u) => fetch(u, { cache: 'reload' }).then((res) => {
        if (res.status !== 200) throw new Error('bad status ' + res.status);
        return cache.put(u, res);
      }))))
      .then(() => port && port.postMessage({ ok: true }))
      .catch(() => port && port.postMessage({ ok: false })),
  );
});

// Audio elements ask for byte ranges; a stored full response must be answered with a 206 slice.
function rangeResponse(req, hit) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || hit.status !== 200) return Promise.resolve(hit);
  return hit.arrayBuffer().then((buf) => {
    const size = buf.byteLength;
    let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    let end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    return new Response(buf.slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': String(end - start + 1),
      },
    });
  });
}

// A saved session is answered from the phone at once, so a weak signal never holds it up.
// Behind it, the whole session (page, picture, sound) is asked for again. Every body is read in full
// first, and the files the new page points to are included, so nothing is stored until all of it arrived.
// Then the files are swapped in together, and if one cannot be stored the old ones are put back.
let refreshing = false;

// The page lists the files it needs (as the props of the save button); read them from the page text.
function pageFiles(html) {
  const found = [];
  const walk = (v) => {
    if (Array.isArray(v) && v.length === 2 && (v[0] === 0 || v[0] === 1)) return walk(v[1]);
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//')) found.push(v);
  };
  const re = /<astro-island[^>]*\sprops="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      const props = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      if (props && props.urls) walk(props.urls);
    } catch (e) { /* not the save button */ }
  }
  return found;
}

function stage(url) {
  return fetch(url, { cache: 'no-cache' }).then((res) => {
    if (res.status !== 200) throw new Error('bad status ' + res.status);
    return res.arrayBuffer().then((buf) => ({ url: new URL(url, self.location.origin).pathname + new URL(url, self.location.origin).search, buf, headers: [...res.headers.entries()] }));
  });
}

function refreshSavedSessions() {
  if (refreshing) return Promise.resolve();
  refreshing = true;
  return caches.open(SESSION_CACHE)
    .then((cache) => cache.keys().then((keys) => {
      const have = new Set(keys.map((k) => new URL(k.url).pathname + new URL(k.url).search));
      return Promise.all(keys.map((k) => stage(k.url))).then((staged) => {
        const extra = new Set();
        staged.forEach((f) => {
          if ((new Headers(f.headers).get('Content-Type') || '').includes('text/html')) {
            pageFiles(new TextDecoder().decode(f.buf)).forEach((u) => { if (!have.has(u)) extra.add(u); });
          }
        });
        return Promise.all([...extra].map(stage)).then((more) => staged.concat(more));
      }).then((files) => Promise.all(files.map((f) => cache.match(f.url))).then((olds) => {
        return files.reduce((chain, f) => chain.then(() => cache.put(f.url, new Response(f.buf.slice(0), { status: 200, headers: f.headers }))), Promise.resolve())
          .catch((err) => Promise.all(files.map((f, i) => (olds[i] ? cache.put(f.url, olds[i]) : cache.delete(f.url)))).then(() => { throw err; }));
      }));
    }))
    .catch(() => {})
    .then(() => { refreshing = false; });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(SESSION_CACHE).then((sessions) => sessions.match(req.url)).then((saved) => {
      if (saved) {
        event.waitUntil(refreshSavedSessions());
        return rangeResponse(req, saved);
      }
      return fetch(req)
        .then((res) => {
          if (res.status === 200) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => {
          if (hit) return rangeResponse(req, hit);
          // A page that is not on the phone gets the calm "no connection" page at the address asked for,
          // so one tap on "Try again" opens it once the connection is back. Anything else just fails.
          if (req.mode === 'navigate') return caches.match('/offline/').then((page) => page || caches.match('/'));
          return Response.error();
        }));
    }),
  );
});
