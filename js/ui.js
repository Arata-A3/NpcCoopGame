'use strict';
// 画面: 盤面の表示・操作・相談・ターンの進行・保存
(function (G) {
    const U = G.UNITS;
    const $ = (id) => document.getElementById(id);
    const wait = (ms) => new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.min(ms, 80) : ms));

    // ---- アイコン ----
    const ICON_PATHS = {
        menu: 'M4 6h16M4 12h16M4 18h16',
        flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
        swap: 'M7 7h13l-3-3M17 17H4l3 3',
        check: 'M5 12l5 5 9-10',
        food: 'M12 21V9M12 9c-3 0-5-2-5-5 3 0 5 2 5 5zM12 9c3 0 5-2 5-5-3 0-5 2-5 5zM12 15c-3 0-5-2-5-5 3 0 5 2 5 5zM12 15c3 0 5-2 5-5-3 0-5 2-5 5z',
        gold: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9z',
        clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3 3',
        mountain: 'M3 20l6-11 4 6 2-3 6 8z',
        tree: 'M12 3l-6 9h4l-4 6h12l-4-6h4zM12 18v3',
        house: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
        pick: 'M5 20l8-8M6 7c4-3 9-3 12 0M11 6l7 7M18 6c3 3 3 8 0 12',
        castle: 'M4 21V8h3v3h3V8h4v3h3V8h3v13zM10 21v-4h4v4',
        skull: 'M12 3c-4.5 0-8 3-8 7.5 0 2.5 1.2 4 3 5V19h10v-3.5c1.8-1 3-2.5 3-5C20 6 16.5 3 12 3zM9 11h.01M15 11h.01M10 19v2M14 19v2',
        sword: 'M14 4h6v6L9 21l-3-3zM5 14l5 5M3 21l3-3',
        shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
        alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
        eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
        hand: 'M7 11V6a1.5 1.5 0 0 1 3 0v5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 11a1.5 1.5 0 0 1 3 0v3c0 4-3 7-7 7-3 0-5-2-6.5-4L4 14a1.5 1.5 0 0 1 2.5-1.5L7 13',
        users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M21 20c0-3-2-5-4-5',
        target: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z',
        home: 'M4 11l8-7 8 7v9H4z',
        give: 'M12 3v12M7 10l5 5 5-5M5 21h14',
        ask: 'M12 21V9M7 14l5-5 5 5M5 3h14',
    };
    function icon(name, cls) {
        return '<svg class="icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON_PATHS[name] + '"/></svg>';
    }
    const PORTRAIT = '<svg viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" fill="#f3d9b5"/>'
        + '<path d="M8 56c2-10 10-14 20-14s18 4 20 14z" fill="#b87420"/>'
        + '<circle cx="28" cy="28" r="12" fill="#f6c99a"/>'
        + '<path d="M15 27c0-9 6-15 13-15s13 6 13 15h-4v-4H19v4z" fill="#8c95a6"/>'
        + '<path d="M28 9v6" stroke="#e08a1e" stroke-width="3" stroke-linecap="round"/>'
        + '<circle cx="24" cy="30" r="1.6" fill="#333"/><circle cx="32" cy="30" r="1.6" fill="#333"/>'
        + '<path d="M24.5 35c2 1.5 5 1.5 7 0" stroke="#7a4a30" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

    const UNIT_CHAR = { sword: '剣', archer: '弓', cav: '騎', goblin: 'ゴ', orc: 'オ', troll: 'ト' };
    const INTENT_ICON = { capture: 'flag', defend: 'shield', help: 'hand', helpPromise: 'hand', stage: 'users', attack: 'sword', attackJoint: 'sword', guard: 'shield', retreat: 'home' };
    const PING = {
        mine: { icon: 'shield', label: 'ここは任せて' },
        help: { icon: 'hand', label: 'ここを手伝って' },
        danger: { icon: 'alert', label: 'ここが危ない' },
        attack: { icon: 'sword', label: '一緒に巣を攻めよう' },
    };

    // ---- 保存 ----
    const KEY = G.SAVE_KEY;
    const SAVE_VERSION = 1;
    let resetting = false;
    function defaults() { return { saveVersion: SAVE_VERSION, game: null, record: { games: 0, wins: 0, lastTrust: 50, lastResult: null }, settings: { theme: 'auto' } }; }
    function load() {
        const d = defaults();
        let raw = null;
        try {
            raw = localStorage.getItem(KEY);
            if (!raw) return d;
            const s = JSON.parse(raw);
            const out = Object.assign(d, s);
            out.record = Object.assign(defaults().record, s.record || {});
            out.settings = Object.assign(defaults().settings, s.settings || {});
            if (out.game && (typeof out.game.turn !== 'number' || !out.game.ally || !Array.isArray(out.game.units))) out.game = null;
            return out;
        } catch (e) {
            try { if (raw) localStorage.setItem(KEY + '_broken_' + Date.now(), raw); } catch (e2) { /* 退避できなくても初期状態で続ける */ }
            return d;
        }
    }
    function save() {
        if (resetting) return;
        try { data.game = st; localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 保存できない環境でも遊べるようにする */ }
    }

    // ---- 状態 ----
    const data = load();
    let st = data.game;
    const ui = { sel: null, stay: new Set(), busy: false, pingMode: false, warnedPending: false, lastLogLen: 0, unitEls: new Map(), restartArmed: false };

    // ---- 明るさ ----
    function applyTheme() {
        let t = data.settings.theme;
        if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        document.documentElement.dataset.theme = t;
        document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === data.settings.theme));
    }
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

    // ---- 盤面 ----
    const cellEls = [];
    function buildCells() {
        const wrap = $('cells');
        wrap.innerHTML = '';
        for (let y = 0; y < G.H; y++) {
            for (let x = 0; x < G.W; x++) {
                const el = document.createElement('div');
                el.className = 'cell';
                wrap.appendChild(el);
                cellEls.push(el);
            }
        }
    }
    const pos = (x, y) => ({ left: (x * 100 / G.W) + '%', top: (y * 100 / G.H) + '%' });

    function renderCells() {
        const vis = G.vision(st, 'p');
        const sel = selUnit();
        const reach = sel ? G.reach(st, sel) : null;
        for (let y = 0; y < G.H; y++) {
            for (let x = 0; x < G.W; x++) {
                const t = G.tile(st, x, y), el = cellEls[y * G.W + x];
                const c = G.isCastle(st, x, y), b = G.isBase(st, x, y);
                const cls = ['cell', t.t];
                if (t.owner) cls.push('own-' + t.owner);
                if (c) cls.push('castle-' + c);
                if (b) cls.push('base');
                if (!vis.has(G.k(x, y))) cls.push('fog');
                if (reach && reach.has(G.k(x, y))) cls.push('reach');
                el.className = cls.join(' ');
                let inner = '';
                if (b) inner = icon('skull', 'terr') + '<span class="hpTag">' + st.base.hp + '/' + st.base.max + '</span>';
                else if (c) inner = icon('castle', 'terr') + '<span class="hpTag">' + st.castles[c].hp + '/' + st.castles[c].max + '</span>';
                else if (t.res === 'village') inner = icon('house', 'terr');
                else if (t.res === 'mine') inner = icon('pick', 'terr');
                else if (t.t === 'mountain') inner = icon('mountain', 'terr');
                else if (t.t === 'forest') inner = icon('tree', 'terr');
                if (el.dataset.inner !== inner) { el.innerHTML = inner; el.dataset.inner = inner; }
            }
        }
    }

    function shownUnits() {
        const vis = G.vision(st, 'p');
        return G.alive(st).filter((u) => u.side !== 'm' || vis.has(G.k(u.x, u.y)));
    }
    function renderUnits() {
        const layer = $('units');
        const shown = shownUnits();
        const ids = new Set(shown.map((u) => u.id));
        for (const [id, el] of ui.unitEls) {
            if (ids.has(id)) continue;
            ui.unitEls.delete(id);
            el.classList.add('dead');
            setTimeout(() => el.remove(), 320);
        }
        for (const u of shown) {
            let el = ui.unitEls.get(u.id);
            const p = pos(u.x, u.y);
            if (!el) {
                el = document.createElement('div');
                el.className = 'unit';
                el.innerHTML = '<div class="tok"></div><div class="bar"><i></i></div>';
                el.style.transition = 'none';
                el.style.left = p.left; el.style.top = p.top;
                layer.appendChild(el);
                ui.unitEls.set(u.id, el);
                void el.offsetWidth;
                el.style.transition = '';
            }
            el.className = 'unit ' + u.side + ' ' + u.kind + (ui.sel === u.id ? ' sel' : '') + (u.side === 'p' && hasOrder(u) ? ' done' : '');
            el.style.left = p.left; el.style.top = p.top;
            el.querySelector('.tok').textContent = UNIT_CHAR[u.kind];
            const r = u.hp / U[u.kind].hp;
            const bar = el.querySelector('.bar i');
            bar.style.width = Math.max(0, r * 100) + '%';
            bar.classList.toggle('low', r <= 0.4);
        }
    }
    const hasOrder = (u) => Object.prototype.hasOwnProperty.call(st.orders, u.id) || ui.stay.has(u.id);
    const selUnit = () => (ui.sel ? G.alive(st).find((u) => u.id === ui.sel && u.side === 'p') : null);

    function arrowPath(u, path) {
        let d = 'M' + (u.x * 10 + 5) + ' ' + (u.y * 10 + 5);
        for (const p of path) d += ' L' + (p.x * 10 + 5) + ' ' + (p.y * 10 + 5);
        return d;
    }
    function renderArrows(showAlly) {
        const vis = G.vision(st, 'p');
        let s = '<defs>';
        for (const c of ['p', 'a', 'm']) s += '<marker id="ah-' + c + '" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--' + c + ')"/></marker>';
        s += '</defs>';
        for (const u of G.alive(st)) {
            const path = st.orders[u.id];
            if (!path || !path.length) continue;
            if (u.side === 'm' && !vis.has(G.k(u.x, u.y))) continue;
            if (u.side === 'a' && !showAlly) continue;
            s += '<path class="' + u.side + '" d="' + arrowPath(u, path) + '" marker-end="url(#ah-' + u.side + ')"/>';
        }
        $('arrows').innerHTML = s;
    }

    function badge(cls, x, y, inner, title) {
        const p = pos(x, y);
        return '<div class="mark ' + cls + '" style="left:' + p.left + ';top:' + p.top + '" title="' + (title || '') + '"><span class="badge">' + inner + '</span></div>';
    }
    function renderMarks() {
        const a = st.ally;
        let s = '';
        if (a.intent && !st.over) s += badge('intent', a.intent.x, a.intent.y, icon(INTENT_ICON[a.intent.type] || 'flag'), G.ALLY_NAME + 'の狙い');
        for (const p of st.pings) if (p.turn === st.turn) s += badge('ping', p.x, p.y, icon(PING[p.type].icon), PING[p.type].label);
        for (const r of st.reports) s += badge('report', r.x, r.y, icon('eye') + r.n, G.ALLY_NAME + 'が見た魔物');
        for (const p of a.promises) {
            if (p.status !== 'active') continue;
            if (p.type === 'joint') s += badge('joint', st.base.x, st.base.y, icon('users') + (p.turn - st.turn <= 0 ? '今' : 'あと' + (p.turn - st.turn)), '一緒に攻める約束');
            if (p.type === 'help' && p.by === 'a') s += badge('intent', p.x, p.y, icon('hand'), G.ALLY_NAME + 'が向かう');
            if (p.type === 'cover' && p.by === 'p') s += badge('ping', p.x, p.y, icon('shield'), '任された場所');
        }
        $('marks').innerHTML = s;
    }

    // ---- まわりの表示 ----
    function renderHud() {
        const inc = G.income(st, 'p');
        $('hudTurn').innerHTML = icon('clock') + 'ターン ' + st.turn + '/' + G.MAX_TURN;
        $('hudFood').innerHTML = icon('food') + '食料 ' + st.res.p.food + ' <small>+' + inc.food + '</small>';
        $('hudGold').innerHTML = icon('gold') + '金 ' + st.res.p.gold + ' <small>+' + inc.gold + '</small>';
        const w = G.nextWave(st);
        const el = $('hudWave');
        if (w) {
            const n = w.turn - st.turn;
            el.innerHTML = icon('skull') + (n === 0 ? 'このターンの終わりに魔物' : '魔物の群れまで ' + n) + ' <small>' + w.kinds.length + '体</small>';
            el.classList.toggle('warn', n === 0);
            el.hidden = false;
        } else el.hidden = true;
    }
    function renderAlly() {
        const a = st.ally;
        $('allyName').textContent = G.ALLY_NAME;
        $('mood').textContent = '気分 ' + G.moodLabel(a.trust);
        $('moodFill').style.width = a.trust + '%';
        $('intent').textContent = a.intentText || '';
    }
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function renderChat() {
        const box = $('chat');
        const pend = st.ally.pending;
        let s = '', lastTurn = null;
        for (const e of st.log) {
            if (e.turn !== lastTurn) { s += '<div class="turnSep">ターン ' + e.turn + '</div>'; lastTurn = e.turn; }
            s += '<div class="msg ' + e.who + (e.turn < st.turn - 1 ? ' old' : '') + '">' + esc(e.text);
            if (e.proposal) {
                if (pend && pend.id === e.proposal && !e.answered && !st.over) {
                    s += '<div class="opts">' + e.options.map((o) => '<button type="button" data-ans="' + o.key + '" class="' + (o.key === 'yes' ? 'yes' : '') + '">' + esc(o.label) + '</button>').join('') + '</div>';
                } else if (e.answered === 'none') s += '<div class="answered">返事をしなかった</div>';
            }
            s += '</div>';
        }
        box.innerHTML = s;
        if (st.log.length !== ui.lastLogLen) { box.scrollTop = box.scrollHeight; ui.lastLogLen = st.log.length; }
    }
    function canBuild(kind) {
        const c = U[kind].cost, r = st.res.p;
        return r.food >= c.food && r.gold >= c.gold && G.alive(st).filter((u) => u.side === 'p').length < G.MAX_UNITS;
    }
    function renderBuild() {
        let s = '';
        for (const k of G.BUILDABLE) {
            const c = U[k].cost;
            const cost = [c.food ? '食料' + c.food : '', c.gold ? '金' + c.gold : ''].filter(Boolean).join(' ');
            s += '<button type="button" class="bld' + (st.build.p === k ? ' on' : '') + '" data-build="' + k + '"' + (canBuild(k) || st.build.p === k ? '' : ' disabled') + ' title="' + U[k].note + '"><b>' + U[k].name + 'を作る</b><small>' + cost + '</small></button>';
        }
        $('buildRow').innerHTML = s;
        $('btnEnd').disabled = ui.busy || !!st.over;
        $('btnPing').disabled = ui.busy || !!st.over;
        $('btnTrade').disabled = ui.busy || !!st.over;
        $('btnPing').classList.toggle('on', ui.pingMode);
    }
    function render() {
        renderCells(); renderUnits(); renderArrows(false); renderMarks(); renderHud(); renderAlly(); renderChat(); renderBuild();
    }

    function setTip(text) { $('tip').textContent = text || ''; }
    function defaultTip() {
        if (st.over) return 'ゲームは終わった。メニューから最初からやり直せる。';
        if (ui.pingMode) return '合図したいマスを押す。';
        const left = G.alive(st).filter((u) => u.side === 'p' && !hasOrder(u)).length;
        return left ? '自分の兵を押して行き先を決めよう。まだ決めていない兵: ' + left : '準備ができたら「行動を決定」。';
    }
    function describeCell(x, y) {
        const vis = G.vision(st, 'p');
        const parts = [G.placeName(st, x, y, 'p')];
        const t = G.tile(st, x, y);
        if (t.t === 'forest') parts.push('森は守りが 1 上がる');
        if (t.t === 'mountain') parts.push('山は通れない');
        if (t.res) parts.push((t.res === 'village' ? '食料' : '金') + 'が増える' + (t.owner ? '。いまは' + (t.owner === 'p' ? '自分' : G.ALLY_NAME) + 'のもの' : ''));
        if (G.isBase(st, x, y)) parts.push('体力 ' + st.base.hp + '。隣にいる兵を攻撃してくる');
        const u = G.unitAt(st, x, y);
        if (u && (u.side !== 'm' || vis.has(G.k(x, y)))) {
            const T = U[u.kind];
            parts.push((u.side === 'a' ? G.ALLY_NAME + 'の' : '') + T.name + ' 体力 ' + u.hp + '/' + T.hp + ' 攻撃 ' + T.atk + ' 守り ' + T.def + ' 移動 ' + T.mv + ' 射程 ' + T.rng);
        } else if (!vis.has(G.k(x, y))) parts.push('ここは見えていない');
        return parts.join('。');
    }

    // ---- 入力 ----
    function cellFromEvent(e) {
        const r = $('board').getBoundingClientRect();
        const x = Math.floor((e.clientX - r.left) / r.width * G.W);
        const y = Math.floor((e.clientY - r.top) / r.height * G.H);
        return G.inMap(x, y) ? { x, y } : null;
    }
    let press = null;
    function onBoardDown(e) {
        if (ui.busy || !st || st.over) return;
        const c = cellFromEvent(e);
        if (!c) return;
        closePop();
        if (e.button === 2) { openPingMenu(c, e.clientX, e.clientY); return; }
        press = { c, x: e.clientX, y: e.clientY, timer: setTimeout(() => { if (press) { openPingMenu(press.c, press.x, press.y); press = null; } }, 480) };
    }
    function onBoardMove(e) {
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) { clearTimeout(press.timer); press = null; }
    }
    function onBoardUp() {
        if (!press) return;
        clearTimeout(press.timer);
        const c = press.c, x = press.x, y = press.y;
        press = null;
        if (ui.pingMode) { openPingMenu(c, x, y); return; }
        tapCell(c.x, c.y);
    }
    function cancelPress() { if (press) { clearTimeout(press.timer); press = null; } }

    function tapCell(x, y) {
        const u = G.unitAt(st, x, y);
        const sel = selUnit();
        if (u && u.side === 'p') {
            if (sel === u) {
                delete st.orders[u.id];
                ui.stay.add(u.id);
                ui.sel = null;
                setTip(U[u.kind].name + 'はその場に残る。');
            } else {
                ui.sel = u.id;
                setTip(describeCell(x, y) + '。光ったマスで行き先、もう一度押すとその場に残る。');
            }
            render();
            save();
            return;
        }
        if (sel) {
            const path = G.reach(st, sel).get(G.k(x, y));
            if (path) {
                st.orders[sel.id] = path;
                ui.stay.delete(sel.id);
                ui.sel = null;
                render();
                const next = G.alive(st).find((o) => o.side === 'p' && !hasOrder(o));
                setTip(next ? defaultTip() : '準備ができたら「行動を決定」。');
                save();
                return;
            }
        }
        ui.sel = null;
        render();
        setTip(describeCell(x, y));
    }

    // ---- 小さなメニュー ----
    function openPop(html, x, y) {
        const pop = $('pop');
        pop.innerHTML = html;
        pop.hidden = false;
        const r = pop.getBoundingClientRect();
        pop.style.left = Math.max(8, Math.min(window.innerWidth - r.width - 8, x - r.width / 2)) + 'px';
        pop.style.top = Math.max(8, Math.min(window.innerHeight - r.height - 8, y + 8)) + 'px';
        pop.dataset.opened = String(performance.now());
    }
    function closePop() { $('pop').hidden = true; }
    function openPingMenu(c, x, y) {
        ui.pingMode = false;
        const used = new Set(st.pings.filter((p) => p.turn === st.turn).map((p) => p.type));
        let s = '<h3>' + esc(G.placeName(st, c.x, c.y, 'p')) + 'に合図する</h3>';
        for (const [type, p] of Object.entries(PING)) {
            s += '<button type="button" data-ping="' + type + '" data-x="' + c.x + '" data-y="' + c.y + '"' + (used.has(type) ? ' disabled' : '') + '>' + icon(p.icon) + p.label + '</button>';
        }
        openPop(s, x, y);
        renderBuild();
        setTip(defaultTip());
    }
    function openTradeMenu() {
        const r = st.res.p;
        const b = $('btnTrade').getBoundingClientRect();
        let s = '<h3>' + G.ALLY_NAME + 'とのやりとり</h3>';
        s += '<button type="button" data-gift="food"' + (r.food < 2 ? ' disabled' : '') + '>' + icon('give') + '食料を 2 渡す</button>';
        s += '<button type="button" data-gift="gold"' + (r.gold < 2 ? ' disabled' : '') + '>' + icon('give') + '金を 2 渡す</button>';
        s += '<button type="button" data-req="food">' + icon('ask') + '食料を分けてもらう</button>';
        s += '<button type="button" data-req="gold">' + icon('ask') + '金を分けてもらう</button>';
        openPop(s, b.left + b.width / 2, b.top - 200);
    }
    function onPopClick(e) {
        const btn = e.target.closest('button');
        if (!btn || btn.disabled) return;
        if (performance.now() - Number($('pop').dataset.opened || 0) < 250) return;
        closePop();
        if (btn.dataset.ping) G.Ally.onPing(st, btn.dataset.ping, +btn.dataset.x, +btn.dataset.y);
        else if (btn.dataset.gift) G.Ally.onGift(st, btn.dataset.gift, 2);
        else if (btn.dataset.req) G.Ally.onRequest(st, btn.dataset.req);
        render();
        save();
    }

    // ---- ターンを進める ----
    function floatAt(x, y, text, cls) {
        const p = pos(x, y);
        const el = document.createElement('div');
        el.className = 'float' + (cls ? ' ' + cls : '');
        el.style.left = p.left;
        el.style.top = 'calc(' + p.top + ' + 1%)';
        el.textContent = text;
        $('fx').appendChild(el);
        setTimeout(() => el.remove(), 1000);
    }
    async function endTurn() {
        if (ui.busy || st.over) return;
        if (st.ally.pending && !ui.warnedPending) {
            ui.warnedPending = true;
            setTip(G.ALLY_NAME + 'の提案に返事をしていない。このまま進めるなら、もう一度「行動を決定」。');
            return;
        }
        ui.busy = true; ui.sel = null; ui.pingMode = false; closePop();
        renderBuild();
        setTip('みんなが同時に動く。');
        G.Ally.beforeResolve(st);
        render();
        renderArrows(true);
        await wait(700);

        const ev = [];
        ev.push(...G.resolveMoves(st));
        renderUnits(); renderCells(); renderArrows(false);
        await wait(450);

        const vis = G.vision(st, 'p');
        const fight = G.resolveCombat(st);
        ev.push(...fight);
        for (const e of fight) {
            if (e.type === 'hit' && (vis.has(G.k(e.x, e.y)) || e.side === 'm')) floatAt(e.x, e.y, '-' + e.amount);
            if (e.type === 'castleHit' || e.type === 'baseHit') floatAt(e.x, e.y, '-' + e.amount);
        }
        for (const u of G.alive(st)) {
            const el = ui.unitEls.get(u.id);
            if (el) { const b = el.querySelector('.bar i'); b.style.width = (u.hp / U[u.kind].hp * 100) + '%'; }
        }
        await wait(650);
        renderUnits(); renderCells();

        const end = G.resolveEnd(st);
        ev.push(...end);
        const vis2 = G.vision(st, 'p');
        for (const e of end) {
            if (e.type === 'capture' && e.side === 'p') floatAt(e.x, e.y, '占領', 'info');
            if (e.type === 'raze' && vis2.has(G.k(e.x, e.y))) floatAt(e.x, e.y, '荒らされた', 'info');
            if (e.type === 'heal' && e.side === 'p') floatAt(e.x, e.y, '+' + e.amount, 'heal');
            if (e.type === 'spawn' && vis2.has(G.k(e.x, e.y))) floatAt(e.x, e.y, '出現', 'info');
            if (e.type === 'build' && e.side === 'p') { const c = st.castles.p; floatAt(c.x, c.y, U[e.kind].name, 'info'); }
        }
        renderUnits(); renderCells(); renderHud();
        await wait(450);

        G.Ally.afterResolve(st, ev);
        G.finishTurn(st);
        ui.stay.clear();
        ui.warnedPending = false;
        ui.busy = false;
        if (st.over) finishGame();
        save();
        render();
        setTip(defaultTip());
    }

    function finishGame() {
        const r = data.record;
        r.games++;
        if (st.over === 'win') r.wins++;
        r.lastTrust = st.ally.trust;
        r.lastResult = st.over;
        st.endComment = G.Ally.endComment(st);
        showEnd();
    }
    function showEnd() {
        $('endTitle').textContent = st.over === 'win' ? '巣を落とした' : st.over === 'lose' ? '城が落とされた' : '時間切れ';
        $('endComment').textContent = G.ALLY_NAME + '「' + (st.endComment || '') + '」';
        const kept = st.ally.promises.filter((p) => p.status === 'kept').length;
        const broken = st.ally.promises.filter((p) => p.status === 'broken').length;
        $('endStats').innerHTML = [
            'ターン ' + st.turn,
            '巣の体力 ' + st.base.hp + '/' + st.base.max,
            '倒した魔物 自分 ' + st.stats.kills.p + ' 体、' + G.ALLY_NAME + ' ' + st.stats.kills.a + ' 体',
            '失った兵 自分 ' + st.stats.lost.p + '、' + G.ALLY_NAME + ' ' + st.stats.lost.a,
            '守られた約束 ' + kept + '、破られた約束 ' + broken,
            G.ALLY_NAME + 'の気分 ' + G.moodLabel(st.ally.trust),
        ].map((t) => '<li>' + esc(t) + '</li>').join('');
        openDialog('dlgEnd');
    }

    function newGame() {
        st = G.newGame((Date.now() ^ (Math.random() * 1e9)) | 0, data.record);
        ui.sel = null; ui.stay.clear(); ui.lastLogLen = 0; ui.warnedPending = false;
        for (const el of ui.unitEls.values()) el.remove();
        ui.unitEls.clear();
        save();
        render();
        setTip(defaultTip());
    }

    function showStart() {
        const r = data.record;
        $('startRecord').textContent = r.games ? 'これまで ' + G.ALLY_NAME + 'と ' + r.games + ' 回組んで、' + r.wins + ' 回勝った。' : '';
        openDialog('dlgStart');
    }
    function openDialog(id) {
        const d = $(id);
        if (!d.open) d.showModal();
        d.dataset.opened = String(performance.now());
    }
    const dlgReady = (id) => performance.now() - Number($(id).dataset.opened || 0) > 400;

    // ---- 起動 ----
    function init() {
        document.querySelectorAll('[data-icon]').forEach((el) => { el.outerHTML = icon(el.dataset.icon); });
        $('portrait').innerHTML = PORTRAIT;
        buildCells();
        applyTheme();

        const board = $('board');
        board.addEventListener('pointerdown', onBoardDown);
        board.addEventListener('pointermove', onBoardMove);
        board.addEventListener('contextmenu', (e) => e.preventDefault());
        window.addEventListener('pointerup', onBoardUp);
        window.addEventListener('pointercancel', cancelPress);
        window.addEventListener('blur', cancelPress);
        document.addEventListener('pointerdown', (e) => { if (!$('pop').hidden && !e.target.closest('#pop') && !e.target.closest('#board') && !e.target.closest('#btnTrade')) closePop(); });
        $('pop').addEventListener('click', onPopClick);

        $('chat').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-ans]');
            if (!b || ui.busy) return;
            G.Ally.answer(st, b.dataset.ans);
            render(); save();
        });
        $('buildRow').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-build]');
            if (!b || b.disabled || ui.busy) return;
            st.build.p = st.build.p === b.dataset.build ? null : b.dataset.build;
            render(); save();
        });
        $('btnPing').addEventListener('click', () => { ui.pingMode = !ui.pingMode; ui.sel = null; closePop(); render(); setTip(defaultTip()); });
        $('btnTrade').addEventListener('click', () => { if ($('pop').hidden) openTradeMenu(); else closePop(); });
        $('btnEnd').addEventListener('click', endTurn);

        $('btnMenu').addEventListener('click', () => { ui.restartArmed = false; $('btnRestart').textContent = '最初からやり直す'; openDialog('dlgMenu'); });
        $('btnMenuClose').addEventListener('click', () => $('dlgMenu').close());
        $('themeSeg').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-theme]');
            if (!b) return;
            data.settings.theme = b.dataset.theme; applyTheme(); save();
        });
        $('btnRestart').addEventListener('click', () => {
            if (!dlgReady('dlgMenu')) return;
            if (!ui.restartArmed) { ui.restartArmed = true; $('btnRestart').textContent = 'もう一度押すとやり直す'; return; }
            $('dlgMenu').close(); newGame();
        });
        const openHow = () => openDialog('dlgHow');
        $('btnHow').addEventListener('click', openHow);
        $('btnHowFromStart').addEventListener('click', openHow);
        $('btnHowClose').addEventListener('click', () => $('dlgHow').close());
        $('btnStart').addEventListener('click', () => { if (dlgReady('dlgStart')) $('dlgStart').close(); });
        $('btnEndClose').addEventListener('click', () => $('dlgEnd').close());
        $('btnAgain').addEventListener('click', () => { if (!dlgReady('dlgEnd')) return; $('dlgEnd').close(); newGame(); showStart(); });
        if (window.VersionHistory) VersionHistory.attach($('ver'), 'version.json');
        $('ver').textContent = 'v' + G.APP_VERSION;

        window.addEventListener('beforeunload', save);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

        if (!st || st.over) {
            newGame();
            showStart();
        } else {
            render();
            setTip(defaultTip());
        }
    }
    // テストから使う
    G.UI = { get st() { return st; }, render, endTurn, tapCell, newGame };
    init();
})(window.G);
