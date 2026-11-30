// sw.js — the "service worker": a small script the phone keeps in the background.
// It stores the app's own files (HTML, JS, CSS, font, icons) so the app opens
// instantly and can be installed. It NEVER stores /api data — that is always live.
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

// A new version takes over straight away (the app reloads itself once).
self.skipWaiting();
clientsClaim();

// self.__WB_MANIFEST is replaced at build time with the list of app files.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Opening /people, /upload … directly → serve the app shell (React picks the screen).
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }));
