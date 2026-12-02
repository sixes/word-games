/// <reference lib="webworker" />
import { assets, immutable } from '$app/manifest';

const sw = self as unknown as ServiceWorkerGlobalScope;
const at = (path: string) => (path.startsWith('/') ? path : '/' + path);
const BUILD = immutable.map((file) => at(file.path));
const SHELL = ['/', '/play/', '/learn/', '/words/', '/me/', '/about/', '/test/'];

// The cache name follows the hashed build files, so a new build starts from a clean cache.
let hash = 7;
for (const ch of BUILD.join('|')) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
const CACHE = 'wordwave-' + (hash >>> 0).toString(36);
const MATCH = { ignoreVary: true };

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([...BUILD, ...assets.map((file) => at(file.path)), ...SHELL]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => sw.clients.claim())
	);
});

async function refresh(request: Request): Promise<Response> {
	const response = await fetch(request);
	if (response.ok && response.type === 'basic') {
		const cache = await caches.open(CACHE);
		await cache.put(request, response.clone());
	}
	return response;
}

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== sw.location.origin) return;

	// Hashed build files never change, so the cached copy is always right.
	if (url.pathname.startsWith('/_app/immutable/')) {
		event.respondWith(caches.match(request, MATCH).then((hit) => hit ?? refresh(request)));
		return;
	}

	// Word and puzzle data: answer from cache at once, update it in the background.
	if (url.pathname.startsWith('/data/')) {
		event.respondWith(
			caches.match(request, MATCH).then((hit) => {
				const fresh = refresh(request);
				if (!hit) return fresh;
				event.waitUntil(fresh.catch(() => undefined));
				return hit;
			})
		);
		return;
	}

	// Pages and everything else: network first, cached copy when offline.
	event.respondWith(
		refresh(request).catch(async () => {
			const hit =
				(await caches.match(request, MATCH)) ??
				(await caches.match(url.pathname, MATCH)) ??
				(request.mode === 'navigate' ? await caches.match('/', MATCH) : undefined);
			return hit ?? Response.error();
		})
	);
});
