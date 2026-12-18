// サービスワーカーが登録され、ゲームのファイルがすべて保存され、電波がなくても開けるかを確かめる
// 実行: node tests/sw-check.js （中で http サーバーと Chrome を動かす）
'use strict';
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 8766;
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
        res.end(data);
    });
}).listen(PORT);

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swcheck-'));
    const chrome = spawn(CHROME, ['--headless', '--remote-debugging-port=9333', '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
    let result = { ok: false };
    try {
        let target;
        for (let i = 0; i < 50 && !target; i++) {
            await sleep(200);
            try { target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'); } catch (e) { /* 起動待ち */ }
        }
        const ws = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((ok) => ws.addEventListener('open', ok));
        let id = 0;
        const wait = {};
        ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) wait[d.id](d); });
        const send = (method, params) => new Promise((ok) => { const n = ++id; wait[n] = ok; ws.send(JSON.stringify({ id: n, method, params })); });
        const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;

        await send('Page.enable');
        await send('Network.enable');
        const url = 'http://localhost:' + PORT + '/';
        await send('Page.navigate', { url });
        await sleep(1500);
        result.controlledWait = await evalJs(`(async () => {
            await navigator.serviceWorker.ready;
            for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((ok) => setTimeout(ok, 100));
            return !!navigator.serviceWorker.controller;
        })()`);
        result.cache = await evalJs(`(async () => {
            const keys = (await caches.keys()).filter((k) => k.startsWith('npccoopgame-'));
            if (!keys.length) return null;
            const c = await caches.open(keys[0]);
            return { name: keys[0], files: (await c.keys()).map((r) => new URL(r.url).pathname) };
        })()`);

        // 電波なしで開き直す
        await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        server.close();
        await send('Page.navigate', { url });
        await sleep(2000);
        result.offline = await evalJs(`({ title: document.title, ver: (document.getElementById('ver') || {}).textContent, G: typeof G, version: typeof G === 'object' ? G.APP_VERSION : null })`);
        result.ok = result.controlledWait && result.offline && result.offline.G === 'object' && !!result.offline.ver;
        ws.close();
    } catch (e) {
        result.error = String(e.stack || e);
    } finally {
        chrome.kill();
        server.close();
    }
    console.log(JSON.stringify(result, null, 1));
    process.exit(result.ok ? 0 : 1);
})();
