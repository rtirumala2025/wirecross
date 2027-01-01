/**
 * Keeps pages that were opened before working without a connection.
 * Online, pages always come from the network, so nobody is stuck on an old version.
 * Only files whose name changes with their content are served from the cache first.
 */
const PAGES = "pages-v1";
const FILES = "files-v1";
const MAX_PAGES = 120;
const MAX_FILES = 400;

const OFFLINE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · WireCross</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#0a0b0a;color:#e6edf3;font:15px/22px system-ui,sans-serif}main{max-width:22rem;padding:1rem}h1{font-size:22px;line-height:28px}p{color:#8b949e}a{display:block;margin-top:1rem;padding:.7rem;border-radius:8px;background:#e87a3e;color:#0a0b0a;font-weight:600;text-align:center;text-decoration:none}</style>
<main><h1>You are offline</h1><p>This page was not opened on this device before. Pages you have opened still work, and so does everything saved in them.</p><a href="/path">Your path</a></main></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== PAGES && name !== FILES) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

/** Stores a copy and drops the oldest ones beyond the limit. */
async function keep(name, key, response, max) {
  const cache = await caches.open(name);
  await cache.delete(key);
  await cache.put(key, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(old);
}

const good = (response) => response.ok && response.type === "basic" && !response.redirected;

async function fileFirst(event) {
  const hit = await caches.match(event.request, { cacheName: FILES });
  if (hit) return hit;
  const response = await fetch(event.request);
  if (good(response)) event.waitUntil(keep(FILES, event.request.url, response.clone(), MAX_FILES).catch(() => {}));
  return response;
}

async function networkFirst(event, key) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (good(response)) event.waitUntil(keep(PAGES, key, response.clone(), MAX_PAGES).catch(() => {}));
    return response;
  } catch (error) {
    // The server varies its answer by request headers; the address alone is enough here.
    const hit = await caches.match(key, { cacheName: PAGES, ignoreVary: true });
    if (hit) return hit;
    if (request.mode === "navigate") return new Response(OFFLINE, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Sign-in addresses carry one-time codes, so they are never kept.
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/auth")) return;
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(fileFirst(event));
  else if (request.mode === "navigate") event.respondWith(networkFirst(event, url.origin + url.pathname));
  else if (url.searchParams.has("_rsc")) event.respondWith(networkFirst(event, url.href));
});
