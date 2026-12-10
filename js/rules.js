'use strict';
// ルール: 盤面・視界・経路・同時解決
(function (G) {
    const U = G.UNITS;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    G.k = (x, y) => x + ',' + y;
    G.dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    G.inMap = (x, y) => x >= 0 && y >= 0 && x < G.W && y < G.H;
    G.tile = (st, x, y) => st.tiles[y * G.W + x];
    G.alive = (st) => st.units.filter((u) => u.hp > 0);
    G.unitAt = (st, x, y) => st.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
    G.isCastle = (st, x, y) => ['p', 'a'].find((s) => st.castles[s].x === x && st.castles[s].y === y) || null;
    G.isBase = (st, x, y) => st.base.x === x && st.base.y === y;

    // 乱数（試合ごとに再現できるよう、状態に種を持つ）
    G.rand = function (st) {
        let t = (st.seed = (st.seed + 0x6D2B79F5) | 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    G.pick = (st, arr) => arr[Math.floor(G.rand(st) * arr.length)];
    G.minBy = (arr, f) => arr.reduce((best, x) => (best === null || f(x) < f(best) ? x : best), null);

    // 場所の呼び方。who は話し手（'a' は相棒、'p' はプレイヤー）
    G.placeName = function (st, x, y, who = 'a') {
        if (G.isBase(st, x, y)) return '魔物の巣';
        const c = G.isCastle(st, x, y);
        const mine = who === 'a' ? 'わたくしのお城' : '自分の城';
        const yours = who === 'a' ? 'あなたのお城' : G.ALLY_NAME + 'の城';
        if (c) return c === 'a' ? mine : yours;
        const t = G.tile(st, x, y);
        const ns = y <= 3 ? '北' : y >= 7 ? '南' : '';
        const ew = x <= 2 ? '西' : x >= 6 ? '東' : '';
        const dir = ns + ew || '真ん中';
        if (t.res === 'village') return dir + 'の村';
        if (t.res === 'mine') return dir + 'の鉱山';
        if (G.dist({ x, y }, st.castles.a) <= 1) return mine + 'のそば';
        if (G.dist({ x, y }, st.castles.p) <= 1) return yours + 'のそば';
        return dir + 'のあたり';
    };

    G.addUnit = function (st, side, kind, x, y) {
        const u = { id: st.nextId++, side, kind, x, y, hp: U[kind].hp };
        st.units.push(u);
        return u;
    };

    G.newGame = function (seed, record) {
        const st = {
            v: 1, turn: 1, over: null, seed: seed | 0, tiles: [], units: [], nextId: 1, spawnCount: 0,
            castles: {}, base: null,
            res: { p: { food: 3, gold: 3 }, a: { food: 3, gold: 3 } },
            orders: {}, build: { p: null, a: null }, pings: [], reports: [], log: [],
            stats: { kills: { p: 0, a: 0 }, lost: { p: 0, a: 0 }, built: { p: 0, a: 0 } },
        };
        for (let y = 0; y < G.H; y++) {
            for (let x = 0; x < G.W; x++) {
                const ch = G.MAP_ROWS[y][x];
                st.tiles.push({
                    t: ch === 'M' ? 'mountain' : ch === 'F' ? 'forest' : 'plain',
                    res: ch === 'v' ? 'village' : ch === 'g' ? 'mine' : null,
                    owner: null,
                });
                if (ch === 'P') st.castles.p = { x, y, hp: G.CASTLE_HP, max: G.CASTLE_HP };
                if (ch === 'A') st.castles.a = { x, y, hp: G.CASTLE_HP, max: G.CASTLE_HP };
                if (ch === 'B') st.base = { x, y, hp: G.BASE_HP, max: G.BASE_HP };
            }
        }
        G.addUnit(st, 'p', 'sword', 2, 7);
        G.addUnit(st, 'p', 'archer', 2, 8);
        G.addUnit(st, 'a', 'sword', 6, 7);
        G.addUnit(st, 'a', 'archer', 6, 8);
        G.addUnit(st, 'm', 'goblin', 3, 1);
        G.addUnit(st, 'm', 'goblin', 5, 1);
        G.Ally.init(st, record);
        G.planMonsters(st);
        G.Ally.startTurn(st);
        return st;
    };

    G.passable = function (st, x, y, side) {
        if (!G.inMap(x, y)) return false;
        if (G.tile(st, x, y).t === 'mountain') return false;
        if (G.isBase(st, x, y)) return false;
        if (side === 'm' && G.isCastle(st, x, y)) return false;
        return true;
    };

    // 幅優先探索。goalFn に合う最初のマスまでの経路（出発点を含まない）を返す
    G.bfs = function (st, from, side, blocked, goalFn, maxDepth = 99) {
        const start = G.k(from.x, from.y);
        const prev = new Map([[start, null]]);
        const q = [{ x: from.x, y: from.y, d: 0 }];
        for (let qi = 0; qi < q.length; qi++) {
            const c = q[qi];
            if (c.d > 0 && goalFn(c.x, c.y)) {
                const path = [];
                let n = c;
                while (n && n.d > 0) { path.unshift({ x: n.x, y: n.y }); n = prev.get(G.k(n.x, n.y)); }
                return path;
            }
            if (c.d >= maxDepth) continue;
            for (const [dx, dy] of DIRS) {
                const nx = c.x + dx, ny = c.y + dy, key = G.k(nx, ny);
                if (prev.has(key) || !G.passable(st, nx, ny, side) || (blocked && blocked.has(key))) continue;
                prev.set(key, c);
                q.push({ x: nx, y: ny, d: c.d + 1 });
            }
        }
        return null;
    };

    // 視界（チェビシェフ距離 2）
    G.vision = function (st, side) {
        const set = new Set();
        const srcs = st.units.filter((u) => u.side === side && u.hp > 0).concat([st.castles[side]]);
        for (const s of srcs) {
            for (let dy = -G.VISION; dy <= G.VISION; dy++) {
                for (let dx = -G.VISION; dx <= G.VISION; dx++) {
                    if (G.inMap(s.x + dx, s.y + dy)) set.add(G.k(s.x + dx, s.y + dy));
                }
            }
        }
        return set;
    };

    // プレイヤーの兵が今ターン行けるマス（key -> 経路）
    G.reach = function (st, u) {
        const vis = G.vision(st, u.side);
        const blocked = new Set(G.alive(st).filter((m) => m.side === 'm' && vis.has(G.k(m.x, m.y))).map((m) => G.k(m.x, m.y)));
        const taken = new Set();
        for (const o of G.alive(st)) {
            if (o === u) continue;
            if (o.side !== 'm' || vis.has(G.k(o.x, o.y))) taken.add(G.k(o.x, o.y));
            const p = st.orders[o.id];
            if (o.side === u.side && p && p.length) taken.add(G.k(p[p.length - 1].x, p[p.length - 1].y));
        }
        const out = new Map();
        const mv = U[u.kind].mv;
        const prev = new Map([[G.k(u.x, u.y), null]]);
        const q = [{ x: u.x, y: u.y, d: 0 }];
        for (let qi = 0; qi < q.length; qi++) {
            const c = q[qi];
            if (c.d > 0 && !taken.has(G.k(c.x, c.y))) {
                const path = [];
                let n = c;
                while (n && n.d > 0) { path.unshift({ x: n.x, y: n.y }); n = prev.get(G.k(n.x, n.y)); }
                out.set(G.k(c.x, c.y), path);
            }
            if (c.d >= mv) continue;
            for (const [dx, dy] of DIRS) {
                const nx = c.x + dx, ny = c.y + dy, key = G.k(nx, ny);
                if (prev.has(key) || !G.passable(st, nx, ny, u.side) || blocked.has(key)) continue;
                prev.set(key, c);
                q.push({ x: nx, y: ny, d: c.d + 1 });
            }
        }
        return out;
    };

    // 魔物の動きを決める（魔物はすべて見えている）
    // 近く（3 マス以内）に兵がいればそれを狙い、いなければ近いほうの城へ進む
    G.planMonsters = function (st) {
        const live = G.alive(st);
        const units = live.filter((u) => u.side !== 'm');
        const mons = live.filter((u) => u.side === 'm').map((m) => {
            const near = G.minBy(units.filter((u) => G.dist(m, u) <= 3), (u) => G.dist(m, u) * 100 + u.hp);
            const castle = G.minBy(['p', 'a'].map((s) => st.castles[s]), (c) => G.dist(m, c) * 10 + (m.id % 2 ? 1 : -1));
            return { m, t: near || castle, hunting: !!near };
        });
        mons.sort((p, q) => G.dist(p.m, p.t) - G.dist(q.m, q.t));
        // 先に動きを決めた魔物のうち、動かないもののマスは通れないものとして回り道をする
        const still = new Set();
        for (const { m, t, hunting } of mons) {
            let path = [];
            if (G.dist(m, t) > 1) {
                path = G.bfs(st, m, 'm', still, (x, y) => G.dist({ x, y }, t) <= 1)
                    || G.bfs(st, m, 'm', null, (x, y) => G.dist({ x, y }, t) <= 1) || [];
                path = path.slice(0, U[m.kind].mv);
            }
            st.orders[m.id] = path;
            if (!path.length) still.add(G.k(m.x, m.y));
        }
    };

    // 1. 移動: 全員が 1 歩ずつ同時に動く。空いていなければ待ち、最後まで空かなければ止まる
    G.resolveMoves = function (st) {
        const ev = [];
        const live = G.alive(st);
        const occ = new Map(live.map((u) => [G.k(u.x, u.y), u]));
        const stuck = new Set();
        for (let step = 0; step < 2; step++) {
            let pending = live.filter((u) => { const p = st.orders[u.id]; return p && p.length > step && !stuck.has(u.id); });
            let moved = true;
            while (moved && pending.length) {
                moved = false;
                pending = pending.filter((u) => {
                    const n = st.orders[u.id][step];
                    if (G.dist(u, n) !== 1 || !G.passable(st, n.x, n.y, u.side)) { stuck.add(u.id); return false; }
                    const key = G.k(n.x, n.y);
                    if (occ.has(key)) return true;
                    occ.delete(G.k(u.x, u.y));
                    const from = { x: u.x, y: u.y };
                    u.x = n.x; u.y = n.y;
                    occ.set(key, u);
                    moved = true;
                    ev.push({ type: 'move', id: u.id, side: u.side, from, to: { x: u.x, y: u.y } });
                    return false;
                });
            }
            for (const u of pending) stuck.add(u.id);
        }
        return ev;
    };

    G.defOf = function (st, u) {
        return U[u.kind].def + (G.tile(st, u.x, u.y).t === 'forest' ? 1 : 0) + (G.isCastle(st, u.x, u.y) ? 1 : 0);
    };

    // 2. 戦闘: 届く敵のうち一番弱っているものを、全員が同時に攻撃する
    G.resolveCombat = function (st) {
        const ev = [];
        const live = G.alive(st);
        const hits = [];
        const weakest = (arr) => G.minBy(arr, (o) => o.hp * 100 + o.id);
        for (const u of live) {
            const T = U[u.kind];
            if (u.side === 'm') {
                const foes = live.filter((o) => o.side !== 'm' && G.dist(u, o) <= T.rng);
                if (foes.length) { const t = weakest(foes); hits.push({ from: u, to: t, amount: Math.max(1, T.atk - G.defOf(st, t)) }); continue; }
                const c = ['p', 'a'].find((s) => G.dist(u, st.castles[s]) <= 1);
                if (c) hits.push({ from: u, castle: c, amount: T.atk });
            } else {
                const foes = live.filter((o) => o.side === 'm' && G.dist(u, o) <= T.rng);
                if (foes.length) { const t = weakest(foes); hits.push({ from: u, to: t, amount: Math.max(1, T.atk - G.defOf(st, t)) }); continue; }
                if (G.dist(u, st.base) <= T.rng) hits.push({ from: u, base: true, amount: T.atk });
            }
        }
        const adj = live.filter((o) => o.side !== 'm' && G.dist(o, st.base) === 1);
        if (adj.length) { const t = weakest(adj); hits.push({ from: null, to: t, amount: Math.max(1, G.BASE_ATK - G.defOf(st, t)) }); }

        const hitBy = new Map();
        for (const h of hits) {
            const side = h.from ? h.from.side : 'm';
            if (h.to) {
                h.to.hp -= h.amount;
                if (!hitBy.has(h.to.id)) hitBy.set(h.to.id, new Set());
                hitBy.get(h.to.id).add(side);
                ev.push({ type: 'hit', side, fromId: h.from ? h.from.id : null, toId: h.to.id, x: h.to.x, y: h.to.y, amount: h.amount });
            } else if (h.castle) {
                st.castles[h.castle].hp = Math.max(0, st.castles[h.castle].hp - h.amount);
                ev.push({ type: 'castleHit', target: h.castle, side, x: st.castles[h.castle].x, y: st.castles[h.castle].y, amount: h.amount });
            } else if (h.base) {
                st.base.hp = Math.max(0, st.base.hp - h.amount);
                ev.push({ type: 'baseHit', side, x: st.base.x, y: st.base.y, amount: h.amount });
            }
        }
        for (const u of live) {
            if (u.hp > 0) continue;
            const friends = live.filter((o) => o !== u && (o.side === 'm') === (u.side === 'm') && G.dist(o, u) <= 1).length;
            const by = [...(hitBy.get(u.id) || [])];
            ev.push({ type: 'death', id: u.id, side: u.side, kind: u.kind, x: u.x, y: u.y, by, alone: friends === 0 });
            if (u.side === 'm') { for (const s of by) if (st.stats.kills[s] !== undefined) st.stats.kills[s]++; }
            else st.stats.lost[u.side]++;
        }
        st.units = st.units.filter((u) => u.hp > 0);
        return ev;
    };

    // 3. 占領・収入・生産・魔物の出現
    G.resolveEnd = function (st) {
        const ev = [];
        for (const u of G.alive(st)) {
            const t = G.tile(st, u.x, u.y);
            if (!t.res) continue;
            if (u.side === 'm') {
                if (t.owner) { ev.push({ type: 'raze', owner: t.owner, x: u.x, y: u.y }); t.owner = null; }
            } else if (t.owner !== u.side) {
                t.owner = u.side;
                ev.push({ type: 'capture', side: u.side, x: u.x, y: u.y });
            }
        }
        for (const u of G.alive(st)) {
            const c = G.isCastle(st, u.x, u.y);
            if (c && u.side !== 'm' && u.hp < U[u.kind].hp) {
                const heal = Math.min(G.CASTLE_HEAL, U[u.kind].hp - u.hp);
                u.hp += heal;
                ev.push({ type: 'heal', id: u.id, side: u.side, x: u.x, y: u.y, amount: heal });
            }
        }
        for (const s of ['p', 'a']) {
            const inc = G.income(st, s);
            st.res[s].food += inc.food;
            st.res[s].gold += inc.gold;
        }
        for (const s of ['p', 'a']) {
            const kind = st.build[s];
            if (!kind || G.alive(st).filter((u) => u.side === s).length >= G.MAX_UNITS) continue;
            const cost = U[kind].cost, r = st.res[s];
            if (r.food < cost.food || r.gold < cost.gold) continue;
            const c = st.castles[s];
            const cells = [{ x: c.x, y: c.y }].concat([[0, -1], [-1, 0], [1, 0], [0, 1]].map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy })));
            const cell = cells.find((p) => G.passable(st, p.x, p.y, s) && !G.unitAt(st, p.x, p.y));
            if (!cell) continue;
            r.food -= cost.food; r.gold -= cost.gold;
            const u = G.addUnit(st, s, kind, cell.x, cell.y);
            st.stats.built[s]++;
            ev.push({ type: 'build', side: s, id: u.id, kind });
        }
        st.build = { p: null, a: null };

        // 魔物は WAVE_EVERY ターンごとに群れで出る。群れの間は巣が手薄になる
        for (const kind of G.waveAt(st, st.turn)) {
            const b = st.base;
            const cells = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => ({ x: b.x + dx, y: b.y + dy }))
                .filter((p) => G.passable(st, p.x, p.y, 'm') && !G.unitAt(st, p.x, p.y));
            if (!cells.length) { ev.push({ type: 'spawnBlocked' }); continue; }
            const cell = G.pick(st, cells);
            const m = G.addUnit(st, 'm', kind, cell.x, cell.y);
            st.spawnCount++;
            ev.push({ type: 'spawn', id: m.id, kind, x: cell.x, y: cell.y });
        }
        return ev;
    };

    // ターン t の終わりに出る魔物（乱数は使わず、画面に次の群れを予告できるようにする）
    G.waveAt = function (st, t) {
        if (t % G.WAVE_EVERY !== 0) return [];
        const n = 2 + Math.floor(t / 8);
        const kinds = [];
        for (let i = 0; i < n; i++) {
            if (t < 6) kinds.push('goblin');
            else if (t < 12) kinds.push(i % 2 ? 'goblin' : 'orc');
            else kinds.push(i === 0 ? 'troll' : i % 2 ? 'orc' : 'goblin');
        }
        return kinds;
    };
    G.nextWave = function (st) {
        for (let t = st.turn; t <= G.MAX_TURN; t++) { const w = G.waveAt(st, t); if (w.length) return { turn: t, kinds: w }; }
        return null;
    };

    G.income = function (st, side) {
        const inc = { food: 2, gold: 2 };
        for (const t of st.tiles) {
            if (t.owner !== side) continue;
            if (t.res === 'village') inc.food += G.TILE_INCOME;
            if (t.res === 'mine') inc.gold += G.TILE_INCOME;
        }
        return inc;
    };

    // 4. 勝ち負けを見て、次のターンへ
    G.finishTurn = function (st) {
        if (st.base.hp <= 0) st.over = 'win';
        else if (st.castles.p.hp <= 0 || st.castles.a.hp <= 0) st.over = 'lose';
        else if (st.turn >= G.MAX_TURN) st.over = 'timeup';
        if (st.over) return;
        st.turn++;
        st.orders = {};
        st.pings = st.pings.filter((p) => p.turn >= st.turn - 1);
        st.reports = [];
        G.planMonsters(st);
        G.Ally.startTurn(st);
    };

    // 1 ターンをまとめて進める（自動テスト用。画面は段階ごとに呼ぶ）
    G.runTurn = function (st) {
        G.Ally.beforeResolve(st);
        const ev = [].concat(G.resolveMoves(st), G.resolveCombat(st), G.resolveEnd(st));
        G.Ally.afterResolve(st, ev);
        G.finishTurn(st);
        return ev;
    };
})(window.G);
