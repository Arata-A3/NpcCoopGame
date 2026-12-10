'use strict';
// 一度開いたら電波がなくても遊べるように、ゲームのファイルを保存する。
// ページ類はネットワーク優先で取り、つながらないときだけ保存分を返す。
const CACHE = 'npccoopgame-v1';
const FILES = [
    './',
    'index.html',
    'css/style.css',
    'js/data.js',
    'js/rules.js',
    'js/ally.js',
    'js/ui.js',
    'version-history.js',
    'version.json',
    'manifest.webmanifest',
    'icon.svg',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE)
        .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' }))))
        .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    // 同じドメインのほかのアプリの保存は消さない
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('npccoopgame-') && k !== CACHE).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    // navigate のリクエストは init 付きで作り直せないので、URL から作る
    const fresh = req.mode === 'navigate'
        ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        : new Request(req, { cache: 'no-cache' });
    e.respondWith(fetch(fresh)
        .then((res) => {
            if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
            .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
            .then((hit) => hit || Response.error())));
});
