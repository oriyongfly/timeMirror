// src/sw.ts
/// <reference lib="webworker" />

import { SHELL_URLS, CACHE_VERSION_TOKEN } from './sw-manifest';

declare const self: ServiceWorkerGlobalScope;

const CACHE_NAME = `timemirror-shell-${CACHE_VERSION_TOKEN}`;
const DOCUMENT_URL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(SHELL_URLS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Non-GET and cross-origin requests pass through untouched (keeps the
  // Telegram SDK request outside the worker's caching scope).
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedDoc =
          (await cache.match(DOCUMENT_URL)) ??
          (await cache.match(request));
        if (cachedDoc) return cachedDoc;
        try {
          const response = await fetch(request);
          if (response.ok) {
            cache.put(DOCUMENT_URL, response.clone());
          }
          return response;
        } catch {
          // Last-resort: return whatever cached document exists.
          const fallback = await cache.match(DOCUMENT_URL);
          if (fallback) return fallback;
          throw new Error('offline and no cached document');
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      } catch (err) {
        const fallback = await cache.match(request);
        if (fallback) return fallback;
        throw err;
      }
    })()
  );
});