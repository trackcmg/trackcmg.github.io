---
layout: null
---
// ============================================================
//  sw.js — Service Worker del Dashboard Personal
//
//  Estrategia de caché:
//
//  1. CACHE-FIRST   → assets estáticos (JS, CSS, HTML, fuentes)
//     Una caché por publicación; no se modifica hasta el siguiente despliegue.
//     Si NO está en caché → red → guarda en caché → responde.
//
//  2. NETWORK-FIRST → llamadas a la API (GAS / script.google.com)
//     Intenta red (timeout internamente por el propio fetch).
//     Si la red falla → sirve desde caché como fallback offline.
//     Nunca deja la UI en blanco.
//
// ============================================================

// GitHub Pages/Jekyll injects the published commit on EVERY deployment.
const CACHE_VERSION = '{{ site.github.build_revision }}';
const APP_BASE = new URL('./', self.location.href);

// Nombres de cada caché por tipo
const CACHE_STATIC = 'dash-static-' + CACHE_VERSION;
const CACHE_API    = 'dash-api-'    + CACHE_VERSION;
// Public thumbnails only. Intentionally survives app deployments; bounded FIFO.
const CACHE_ARTWORK = 'dash-artwork-v1';
const ARTWORK_HOSTS=['covers.openlibrary.org','upload.wikimedia.org','thumb.wikimedia.org','static.tvmaze.com','ik.imagekit.io','dynamic.indigoimages.ca'];

// Assets precargados en install (shell de la app)
const PRECACHE_URLS = [
  new URL('icons/companies/exor.svg', APP_BASE).href,
  new URL('icons/companies/nomura-corporation.png', APP_BASE).href,
  new URL('icons/companies/encore-energy.svg', APP_BASE).href,
  new URL('icons/companies/kaspi.svg', APP_BASE).href,
  new URL('new/positions.js', APP_BASE).href,
  new URL('new/closed-trades.js', APP_BASE).href,
  new URL('js/trade-model.js', APP_BASE).href,
  new URL('new/editors.css', APP_BASE).href,
  new URL('new/modern.css', APP_BASE).href,
  new URL('new/data-tools.js', APP_BASE).href,
  new URL('new/media-editor.js', APP_BASE).href,
  new URL('new/editors.js', APP_BASE).href,
  new URL('js/finance-editor-model.js', APP_BASE).href,
  new URL('js/data-validation.js', APP_BASE).href,
  new URL('js/company-logos.js', APP_BASE).href,
  new URL('js/company-logo-catalog.js', APP_BASE).href,
  new URL('css/company-logos.css', APP_BASE).href,
  new URL('icons/companies/alpha-metallurgical.png', APP_BASE).href,
  new URL('icons/companies/terago.webp', APP_BASE).href,
  new URL('icons/companies/bqe-water.jpg', APP_BASE).href,
  new URL('icons/companies/spectra-systems.ico', APP_BASE).href,
  new URL('icons/companies/northern-bear.jpg', APP_BASE).href,
  new URL('icons/companies/renault-diamond.png', APP_BASE).href,
  new URL('icons/companies/zoomd.svg', APP_BASE).href,
  new URL('icons/companies/tesla.ico', APP_BASE).href,
  new URL('icons/companies/total-energy.png', APP_BASE).href,
  new URL('icons/companies/alzchem.png', APP_BASE).href,
  new URL('icons/companies/repsol.svg', APP_BASE).href,
  new URL('icons/companies/atresmedia.png', APP_BASE).href,
  new URL('icons/companies/twc-enterprises.png', APP_BASE).href,
  new URL('icons/companies/brookfield.png', APP_BASE).href,
  new URL('icons/companies/pool.ico', APP_BASE).href,
  new URL('icons/companies/science-group.png', APP_BASE).href,
  new URL('icons/companies/water-intelligence.png', APP_BASE).href,
  new URL('icons/companies/kamux.png', APP_BASE).href,
  new URL('icons/companies/biorem.jpg', APP_BASE).href,
  new URL('icons/companies/inmocemento.ico', APP_BASE).href,
  new URL('icons/companies/berkshire-hathaway.png', APP_BASE).href,
  new URL('icons/companies/central-asia-metals.png', APP_BASE).href,
  new URL('icons/companies/denali.png', APP_BASE).href,
  new URL('icons/companies/clarke.png', APP_BASE).href,
  new URL('icons/companies/ultimate-products.webp', APP_BASE).href,
  new URL('icons/companies/kenmare.svg', APP_BASE).href,
  new URL('icons/companies/hilton-foods.png', APP_BASE).href,
  new URL('icons/companies/occidental.png', APP_BASE).href,
  new URL('icons/companies/marklines.ico', APP_BASE).href,
  new URL('icons/companies/evs.svg', APP_BASE).href,
  new URL('icons/companies/jensen.ico', APP_BASE).href,
  new URL('icons/companies/yu-group.png', APP_BASE).href,
  new URL('icons/companies/ix-knowledge.png', APP_BASE).href,
  new URL('icons/companies/ej-holdings.png', APP_BASE).href,
  new URL('icons/companies/software-service.ico', APP_BASE).href,
  new URL('icons/companies/enghouse.png', APP_BASE).href,
  new URL('icons/companies/dotdigital.png', APP_BASE).href,
  new URL('icons/companies/ubisoft.ico', APP_BASE).href,
  new URL('icons/companies/elve.png', APP_BASE).href,
  new URL('icons/companies/arcontech.jpg', APP_BASE).href,
  new URL('icons/companies/tps.svg', APP_BASE).href,
  new URL('icons/companies/skillcast.svg', APP_BASE).href,
  new URL('icons/companies/ncsa.png', APP_BASE).href,
  new URL('icons/companies/moury.png', APP_BASE).href,
  new URL('icons/companies/sra.png', APP_BASE).href,
  new URL('icons/companies/sig-japan.png', APP_BASE).href,
  new URL('icons/companies/ips.png', APP_BASE).href,
  new URL('icons/companies/system-research.png', APP_BASE).href,
  new URL('icons/companies/text.png', APP_BASE).href,
  new URL('icons/companies/omer.svg', APP_BASE).href,
  new URL('icons/companies/telecom-plus.svg', APP_BASE).href,
  new URL('icons/companies/stellantis.svg', APP_BASE).href,
  new URL('icons/companies/mp-evans.png', APP_BASE).href,
  new URL('icons/companies/fugro.png', APP_BASE).href,
  new URL('css/layout.css', APP_BASE).href,
  new URL('js/layout-model.js', APP_BASE).href,
  new URL('js/layout-bridge.js', APP_BASE).href,
  new URL('new/app.js', APP_BASE).href,
  new URL('new/home.js', APP_BASE).href,
  new URL('new/finance.js', APP_BASE).href,
  new URL('new/media.js', APP_BASE).href,
  new URL('new/training.js', APP_BASE).href,
  new URL('new/ui.js', APP_BASE).href,
  new URL('new/icons.js', APP_BASE).href,
  new URL('new/charts.js', APP_BASE).href,
  new URL('new/style.css', APP_BASE).href,
  new URL('new/portfolio.css', APP_BASE).href,
  new URL('js/portfolio-day.js', APP_BASE).href,
  new URL('js/watchlist-model.js', APP_BASE).href,
  new URL('new/index.html', APP_BASE).href,
  new URL('new/core.js', APP_BASE).href,
  new URL('new/original/broker-model.js', APP_BASE).href,
  new URL('new/original/artwork-model.js', APP_BASE).href,
  new URL('', APP_BASE).href,
  new URL('index.html', APP_BASE).href,
  new URL('css/styles.css', APP_BASE).href,
  new URL('js/brokers.js', APP_BASE).href,
  new URL('js/broker-model.js', APP_BASE).href,
  new URL('js/app.js', APP_BASE).href,
  new URL('js/app-update.js', APP_BASE).href,
  new URL('js/config.js', APP_BASE).href,
  new URL('js/state.js', APP_BASE).href,
  new URL('js/utils.js', APP_BASE).href,
  new URL('js/storage.js', APP_BASE).href,
  new URL('js/cloud.js', APP_BASE).href,
  new URL('js/portfolio.js', APP_BASE).href,
  new URL('js/trades.js', APP_BASE).href,
  new URL('js/gym.js', APP_BASE).href,
  new URL('js/media.js', APP_BASE).href,
  new URL('js/games.js', APP_BASE).href,
  new URL('js/i18n.js', APP_BASE).href,
  new URL('js/settings.js', APP_BASE).href,
  new URL('js/life-schema.js', APP_BASE).href,
  new URL('js/training.js', APP_BASE).href,
  new URL('js/media-editor.js', APP_BASE).href,
  new URL('css/life.css', APP_BASE).href,
  new URL('css/library.css', APP_BASE).href,
  new URL('icons/covers/the-little-book-of-valuation.jpg', APP_BASE).href,
  new URL('js/library.js', APP_BASE).href,
  new URL('js/artwork.js', APP_BASE).href,
  new URL('js/artwork-model.js', APP_BASE).href,
  new URL('js/artwork-store.js', APP_BASE).href,
  new URL('js/game-schema.js', APP_BASE).href,
  new URL('js/modals.js', APP_BASE).href,
  new URL('js/auth.js', APP_BASE).href,
  new URL('js/analytics.js', APP_BASE).href,
  new URL('js/calculator.js', APP_BASE).href,
  new URL('js/insights.js', APP_BASE).href,
  new URL('js/watchlist.js', APP_BASE).href,
  new URL('js/importer.js', APP_BASE).href,
  new URL('manifest.json', APP_BASE).href,
  new URL('icons/icon-192.png', APP_BASE).href,
  new URL('icons/icon-512.png', APP_BASE).href,
  // Chart.js desde CDN (también cacheado)
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
];

// Hosts cuyas peticiones se tratan con Network-First (APIs externas)
const API_HOSTS = [
  'script.google.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

// ── Install: precachear el shell de la app ──────────────────
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (!/^[a-f0-9]{40}$/.test(CACHE_VERSION)) throw new Error('Missing deployment revision');
    const cache = await caches.open(CACHE_STATIC);
    const results = await Promise.allSettled([...new Set(PRECACHE_URLS)].map(async url => {
      const local = new URL(url).origin === APP_BASE.origin;
      const fresh = new URL(url);
      if (local) fresh.searchParams.set('release', CACHE_VERSION);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(fresh.href, { cache: 'no-store', signal: controller.signal });
        if (!res.ok) throw new Error('Incomplete release: ' + url);
        if (local && (url === APP_BASE.href || url === new URL('index.html', APP_BASE).href)) {
          const html = await res.clone().text();
          if (!html.includes('content="' + CACHE_VERSION + '"')) throw new Error('Deployment not ready');
        }
        await cache.put(url, res);
      } catch (e) {
        if (local) throw e;
      } finally { clearTimeout(timer); }
    }));
    if (results.some(r => r.status === 'rejected')) {
      await caches.delete(CACHE_STATIC);
      throw new Error('New app version is incomplete; retaining previous version');
    }
    await self.skipWaiting();
  })());
});

// ── Activate: eliminar cachés de versiones anteriores ───────
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => (k.startsWith('dash-static-') || k.startsWith('dash-api-')) && k !== CACHE_STATIC && k !== CACHE_API).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'APP_VERSION') event.source?.postMessage({ type: 'APP_VERSION', version: CACHE_VERSION });
});

// ── Fetch: enrutador de estrategias ─────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Solo interceptar GET
  if (request.method !== 'GET') return;

  // Ignorar peticiones chrome-extension o no-http
  if (!request.url.startsWith('http')) return;

  // FX freshness is managed by portfolio.js, never by the static/offline cache.
  if (['api.exchangerate-api.com', 'open.er-api.com'].includes(url.hostname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  if(request.destination==='image'&&url.protocol==='https:'&&ARTWORK_HOSTS.includes(url.hostname)){
    event.respondWith(artworkImage(request));return;
  }
  // Searches never go in the app shell or thumbnail cache.
  if (['en.wikipedia.org','es.wikipedia.org','openlibrary.org','covers.openlibrary.org','upload.wikimedia.org','thumb.wikimedia.org','api.tvmaze.com','static.tvmaze.com'].includes(url.hostname)) return;

  // Live quote proxy requests (?url=...) must NEVER fall back to stale SW cache.
  if (url.hostname.includes('script.google.com') && url.searchParams.has('url')) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // ── Network-First para APIs (GAS, fuentes de Google)
  if (API_HOSTS.some(h => url.hostname.includes(h))) {
    event.respondWith(networkFirst(request));
    return;
  }

  // ── Cache-First para todo lo demás (assets estáticos)
  event.respondWith(cacheFirst(request));
});

async function artworkImage(request){
  const cache=await caches.open(CACHE_ARTWORK),cached=await cache.match(request);
  if(cached)return cached;
  let response;
  try{response=await fetch(request,{mode:'cors',credentials:'omit'});}catch{return fetch(request);}
  // Opaque responses have inflated quota costs and hide errors: don't persist them.
  if(response.ok&&response.type!=='opaque'&&response.headers.get('Content-Type')?.startsWith('image/')){
    try{
      await cache.put(request,response.clone());
      const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-240)))await cache.delete(key);
    }catch{/* Storage pressure must never break a poster or evict private dashboard data. */}
  }
  return response;
}

// ── Estrategia Cache-First ───────────────────────────────────
// Responde desde caché si existe; si no, va a red y cachea la respuesta.
async function cacheFirst(request) {
  const cached = await (await caches.open(CACHE_STATIC)).match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type !== 'error') {
      const cache = await caches.open(CACHE_STATIC);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    // Último recurso: devolver index.html cacheado para navegación offline
    if (request.destination === 'document') {
      return (await caches.open(CACHE_STATIC)).match(new URL('index.html', APP_BASE).href);
    }
    throw e;
  }
}

// ── Estrategia Network-First ────────────────────────────────
// Intenta la red; si falla (offline / timeout de GAS), sirve desde caché.
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      const cache = await caches.open(CACHE_API);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = await (await caches.open(CACHE_API)).match(request);
    if (cached) return cached;
    throw e;
  }
}
