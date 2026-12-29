/* Hong's Site service worker.
 * Replaces the Jekyll-era huxpro service worker (old caches precache-v1 / runtime are removed on activate).
 * Strategy: pages and JSON data network-first with cache fallback; fingerprinted CSS/JS cache-first;
 * images stale-while-revalidate with a bounded cache; cross-origin requests are left to the browser.
 */
'use strict';

const VERSION = 'v1';
const PAGES = 'pages-' + VERSION;
const ASSETS = 'assets-' + VERSION;
const IMAGES = 'images-' + VERSION;
const DATA = 'data-' + VERSION;
const KEEP = [PAGES, ASSETS, IMAGES, DATA];
const MAX_IMAGES = 60;
const OFFLINE_URL = '/offline.html';
const PRECACHE_PAGES = ['/', '/about/', '/academic/', '/vibecoding/car-finance/', OFFLINE_URL];
const PRECACHE_DATA = ['/index.json', '/vibecoding/car-finance/index.json'];
const DATA_PATHS = ['/index.json', '/vibecoding/car-finance/index.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const pageCache = await caches.open(PAGES);
    const dataCache = await caches.open(DATA);
    const jobs = []
      .concat(PRECACHE_PAGES.map(url => pageCache.add(new Request(url, { cache: 'reload' })).catch(() => {})))
      .concat(PRECACHE_DATA.map(url => dataCache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await Promise.all(jobs);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => KEEP.indexOf(name) === -1).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function normalizeUrl(url) {
  return url.origin + url.pathname;
}

async function networkFirstPage(request) {
  const url = new URL(request.url);
  const cache = await caches.open(PAGES);
  const key = normalizeUrl(url);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) {
      try { await cache.put(key, response.clone()); } catch (e) {}
    }
    return response;
  } catch (e) {
    const cached = await cache.match(key);
    if (cached) return cached;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response('<!DOCTYPE html><meta charset="utf-8"><title>Offline</title><p>网络未连接，且此页面尚未缓存。</p>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}

async function networkFirstData(request) {
  const url = new URL(request.url);
  const cache = await caches.open(DATA);
  const key = normalizeUrl(url);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) {
      try { await cache.put(key, response.clone()); } catch (e) {}
    }
    return response;
  } catch (e) {
    const cached = await cache.match(key);
    if (cached) return cached;
    return new Response('{"error":"offline"}', {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    try { await cache.put(request, response.clone()); } catch (e) {}
  }
  return response;
}

async function trimCache(cache, max) {
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map(key => cache.delete(key)));
}

async function staleWhileRevalidateImage(request) {
  const cache = await caches.open(IMAGES);
  const cached = await cache.match(request);
  const network = fetch(request).then(async response => {
    if (response && response.ok) {
      try {
        await cache.put(request, response.clone());
        await trimCache(cache, MAX_IMAGES);
      } catch (e) {}
    }
    return response;
  }).catch(() => null);
  if (cached) return cached;
  const response = await network;
  if (response) return response;
  return new Response('', { status: 504, statusText: 'Offline' });
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  const network = fetch(request).then(response => {
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  }).catch(() => null);
  if (cached) return cached;
  const response = await network;
  return response || new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (DATA_PATHS.indexOf(url.pathname) !== -1) {
    event.respondWith(networkFirstData(request));
    return;
  }
  const dest = request.destination;
  if (dest === 'style' || dest === 'script' || dest === 'font' || dest === 'manifest') {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (dest === 'image') {
    event.respondWith(staleWhileRevalidateImage(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
