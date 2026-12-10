'use strict';
// 相棒の頭脳（ルールで作る）
// 見る → 目標を選ぶ → プレイヤーを読む → 意図を言う → 約束を覚える → 振り返る
(function (G) {
    const U = G.UNITS;
    const A = G.Ally = {};
    const BASE_WEIGHT = { defend: 1.3, help: 1.2, capture: 1.0, attack: 0.9 }; // 慎重だが仲間思い
    const power = (u) => U[u.kind].atk + U[u.kind].hp / 4;

    function fill(s, vars) {
        return s.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : ''));
    }
    function line(st, key, vars) { return fill(G.pick(st, G.LINES[key]), vars); }
    function say(st, key, vars, extra) {
        const text = line(st, key, vars);
        st.log.push(Object.assign({ turn: st.turn, who: 'ally', text }, extra || {}));
        return text;
    }
    function me(st, text) { st.log.push({ turn: st.turn, who: 'me', text }); }
    function addTrust(st, d) { st.ally.trust = Math.max(0, Math.min(100, st.ally.trust + d)); }
    const placeOf = (st, p) => G.placeName(st, p.x, p.y, 'a');

    A.init = function (st, record) {
        const games = record && record.games ? record.games : 0;
        const lastTrust = games ? record.lastTrust : 50;
        st.ally = {
            trust: Math.round(50 + (lastTrust - 50) * 0.3),
            promises: [], pending: null, propSeq: 0, lastProposalTurn: -9,
            flags: {}, said: {}, model: { aggro: 0, n: 0 }, w: Object.assign({}, BASE_WEIGHT),
            intent: null, intentText: '', lastIntentKey: null, reported: [], starve: 0,
        };
        let key = 'open_first';
        if (games) {
            if (lastTrust < 30) key = 'open_cold';
            else if (record.lastResult === 'win') key = 'open_win';
            else if (lastTrust >= 50) key = 'open_loss';
            else key = 'open_normal';
        }
        say(st, key);
    };

    // 自分に見えている範囲と、プレイヤーの合図だけを使って状況を見る
    function assess(st) {
        const vis = G.vision(st, 'a');
        const live = G.alive(st);
        const mons = live.filter((u) => u.side === 'm' && vis.has(G.k(u.x, u.y)));
        const ac = st.castles.a, pc = st.castles.p;
        const threatA = mons.filter((m) => G.dist(m, ac) <= 4).reduce((s, m) => s + power(m), 0);
        const nearP = mons.filter((m) => G.dist(m, pc) <= 4);
        let threatP = nearP.reduce((s, m) => s + power(m), 0);
        for (const p of st.pings) if (p.type === 'danger' && G.dist(p, pc) <= 4) threatP += 3;
        const pUnits = live.filter((u) => u.side === 'p');
        const aUnits = live.filter((u) => u.side === 'a');
        const pDef = pUnits.filter((u) => G.dist(u, pc) <= 3).reduce((s, u) => s + power(u), 0);
        return { vis, mons, ac, pc, threatA, nearP, threatP, pUnits, aUnits, pDef };
    }

    function activePromise(st, f) { return st.ally.promises.find((p) => p.status === 'active' && f(p)); }

    // 目標の候補を点数にする
    function goals(st, s) {
        const a = st.ally, w = a.w, out = [];
        const trustF = 0.6 + a.trust / 125;
        if (s.threatA > 0) {
            const m = G.minBy(s.mons, (o) => G.dist(o, s.ac));
            out.push({ type: 'defend', x: m.x, y: m.y, enemy: true, need: Math.max(1, Math.ceil(s.threatA / 6)), score: 4 + s.threatA * w.defend * 0.5 + (a.flags.castleLesson ? 2 : 0) });
        }
        const hp = activePromise(st, (p) => p.by === 'a' && p.type === 'help');
        if (hp) out.push({ type: 'helpPromise', x: hp.x, y: hp.y, range: 1, need: 2, score: 12 });
        else if (s.threatP > s.pDef) {
            const m = G.minBy(s.nearP, (o) => G.dist(o, s.pc));
            const t = m || G.minBy(st.pings.filter((p) => p.type === 'danger'), (o) => G.dist(o, s.pc)) || s.pc;
            out.push({ type: 'help', x: t.x, y: t.y, enemy: !!m, range: 1, need: Math.max(1, Math.ceil((s.threatP - s.pDef) / 6)), score: 2 + (s.threatP - s.pDef) * 0.5 * w.help * trustF });
        }
        const jp = activePromise(st, (p) => p.type === 'joint');
        if (jp) {
            const left = jp.turn - st.turn;
            if (left <= 2) out.push({ type: 'attackJoint', x: st.base.x, y: st.base.y, enemy: true, need: 99, score: 11 });
            else out.push({ type: 'stage', x: 6, y: 3, range: 1, need: 99, score: 7 });
        } else if (s.aUnits.length >= 4 && st.turn >= 7) {
            out.push({ type: 'attack', x: st.base.x, y: st.base.y, enemy: true, need: 99, score: 3.5 * w.attack + (st.base.hp < st.base.max / 2 ? 2 : 0) });
        }
        const caps = [];
        st.tiles.forEach((t, i) => {
            if (!t.res || t.owner) return;
            const x = i % G.W, y = Math.floor(i / G.W);
            if (activePromise(st, (p) => p.by === 'p' && p.type === 'cover' && G.dist(p, { x, y }) <= 1)) return;
            if (st.pings.some((p) => p.type === 'danger' && G.dist(p, { x, y }) <= 1)) return;
            const d = G.dist({ x, y }, s.ac);
            if (d > 7) return;
            caps.push({ type: 'capture', x, y, range: 0, need: 1, score: 4 * w.capture - d * 0.35 });
        });
        caps.sort((p, q) => q.score - p.score);
        out.push(...caps.slice(0, 2));
        out.push({ type: 'guard', x: s.ac.x, y: s.ac.y - 1, range: 1, need: 99, score: 0.5 });
        return out.sort((p, q) => q.score - p.score);
    }

    // 兵を目標に割り当てる
    function assign(st, s, gs) {
        const plan = new Map();
        let free = s.aUnits.slice();
        const take = (u, g) => { plan.set(u.id, g); free = free.filter((o) => o !== u); };
        const fighting = gs.some((g) => g.type === 'attackJoint');
        for (const u of free.slice()) {
            if (u.hp <= 3 && G.dist(u, s.ac) > 1 && !fighting) take(u, { type: 'retreat', x: s.ac.x, y: s.ac.y, range: 0 });
        }
        if (st.ally.flags.castleLesson && gs.some((g) => g.type === 'attack' || g.type === 'stage' || g.type === 'attackJoint') && free.length >= 2) {
            take(G.minBy(free, (u) => G.dist(u, s.ac)), { type: 'guard', x: s.ac.x, y: s.ac.y - 1, range: 1 });
        }
        for (const g of gs) {
            let n = g.need;
            const order = free.slice().sort((p, q) => G.dist(p, g) - G.dist(q, g));
            for (const u of order) {
                if (n <= 0) break;
                if (g.type === 'capture' && G.dist(u, g) > 8) continue;
                take(u, g);
                n--;
            }
        }
        return plan;
    }

    function topGoal(plan, gs) {
        const used = new Set(plan.values());
        return gs.find((g) => used.has(g) && g.type !== 'guard') || [...used].find((g) => g.type === 'retreat') || gs.find((g) => g.type === 'guard');
    }

    function moveFor(st, s, u, g, reserved) {
        const T = U[u.kind];
        const range = g.enemy ? T.rng : (g.range !== undefined ? g.range : 1);
        if (G.dist(u, g) <= range) return [];
        const blocked = new Set(s.mons.map((m) => G.k(m.x, m.y)));
        const pCells = new Set(s.pUnits.map((p) => G.k(p.x, p.y)));
        const endBlocked = (x, y) => reserved.has(G.k(x, y)) || pCells.has(G.k(x, y));
        let path = G.bfs(st, u, 'a', blocked, (x, y) => G.dist({ x, y }, g) <= range && !endBlocked(x, y));
        if (!path) path = G.bfs(st, u, 'a', blocked, (x, y) => G.dist({ x, y }, g) <= range + 2 && !endBlocked(x, y));
        if (!path) return [];
        path = path.slice(0, T.mv);
        while (path.length && endBlocked(path[path.length - 1].x, path[path.length - 1].y)) path.pop();
        if (st.ally.flags.pairUp && path.length && !['attackJoint', 'attack', 'helpPromise', 'defend'].includes(g.type)) {
            const e = path[path.length - 1];
            const danger = s.mons.some((m) => G.dist(m, e) <= 2);
            if (danger && G.dist(e, s.ac) > 2) {
                const friends = s.aUnits.filter((o) => o !== u && G.dist(o, e) <= 1).length
                    + s.pUnits.filter((o) => G.dist(o, e) <= 1).length
                    + [...reserved].filter((key) => key !== G.k(u.x, u.y) && G.dist(e, { x: +key.split(',')[0], y: +key.split(',')[1] }) <= 1).length;
                if (friends === 0) return [];
            }
        }
        return path;
    }

    function chooseBuild(st, s) {
        const r = st.res.a;
        const has = (k) => s.aUnits.filter((u) => u.kind === k).length;
        const can = (k) => r.food >= U[k].cost.food && r.gold >= U[k].cost.gold;
        let pick = null;
        if (s.aUnits.length >= G.MAX_UNITS) { st.build.a = null; return; }
        if (can('cav') && has('cav') < 1 && st.turn >= 3) pick = 'cav';
        else if (can('archer') && has('archer') < has('sword')) pick = 'archer';
        else if (can('sword')) pick = 'sword';
        else if (can('archer')) pick = 'archer';
        st.build.a = pick;
        st.ally.starve = pick ? 0 : st.ally.starve + 1;
    }

    const INTENT_KEY = { capture: 'intent_capture', defend: 'intent_defend', help: 'intent_help', helpPromise: 'intent_helpPromise', stage: 'intent_stage', attack: 'intent_attack', attackJoint: 'intent_attackJoint', guard: 'intent_guard', retreat: 'intent_retreat' };

    // ターンの始め: 意図を言う・見たものを報告する・提案する
    A.startTurn = function (st) {
        const a = st.ally;
        const s = assess(st);
        const gs = goals(st, s);
        const plan = assign(st, s, gs);
        const top = topGoal(plan, gs);
        if (top) {
            const place = placeOf(st, top);
            a.intent = { type: top.type, x: top.x, y: top.y };
            const key = top.type + ':' + (top.enemy && top.type !== 'attack' && top.type !== 'attackJoint' ? '' : place);
            if (key !== a.lastIntentKey) {
                a.intentText = say(st, INTENT_KEY[top.type], { place });
                a.lastIntentKey = key;
            }
        }
        report(st, s);
        propose(st, s, top);
    };

    // 自分にだけ見えている魔物を知らせる
    function report(st, s) {
        const a = st.ally;
        const pvis = G.vision(st, 'p');
        const unseen = s.mons.filter((m) => !pvis.has(G.k(m.x, m.y)) && !a.reported.includes(m.id) && G.dist(m, s.pc) <= 6);
        if (!unseen.length) return;
        const c = G.minBy(unseen, (m) => G.dist(m, s.pc));
        say(st, 'report', { place: placeOf(st, c), n: unseen.length });
        st.reports.push({ x: c.x, y: c.y, n: unseen.length, turn: st.turn });
        a.reported.push(...unseen.map((m) => m.id));
    }

    function makeProposal(st, kind, text, options, data) {
        const a = st.ally;
        a.pending = { id: ++a.propSeq, kind, data: data || {}, turn: st.turn };
        st.log.push({ turn: st.turn, who: 'ally', text, proposal: a.pending.id, options });
        a.lastProposalTurn = st.turn;
    }

    function propose(st, s, top) {
        const a = st.ally;
        if (a.pending || st.turn - a.lastProposalTurn < 3) return;
        const hasJoint = activePromise(st, (p) => p.type === 'joint');
        const hasHelp = activePromise(st, (p) => p.by === 'a' && p.type === 'help');
        if (a.flags.pCastleHitTurn === st.turn - 1 && !hasHelp && s.aUnits.length >= 2 && s.threatA < 6) {
            makeProposal(st, 'offerHelp', line(st, 'prop_offerHelp'), [{ key: 'yes', label: 'お願い' }, { key: 'no', label: '大丈夫' }]);
            return;
        }
        if (a.starve >= 2) {
            const res = st.res.a.food < 2 ? 'food' : 'gold';
            if (st.res.p[res] >= 5) {
                makeProposal(st, 'resource', line(st, 'prop_resource', { res: G.RES_NAME[res], n: 3 }), [{ key: 'yes', label: '渡す' }, { key: 'no', label: '今は無理' }], { res, n: 3 });
                return;
            }
        }
        const lastJoint = a.promises.filter((p) => p.type === 'joint').pop();
        const jointCool = !lastJoint || st.turn - lastJoint.turn >= (lastJoint.status === 'broken' ? 6 : 3);
        if (!hasJoint && jointCool && st.turn >= 6 && s.aUnits.length >= 3 && s.pUnits.length >= 2) {
            makeProposal(st, 'joint', line(st, 'prop_joint', { n: 3 }), [{ key: 'yes', label: '乗った' }, { key: 'no', label: 'まだ早い' }], { turn: st.turn + 3 });
            return;
        }
        if (top && ['attack', 'stage', 'attackJoint', 'help', 'helpPromise'].includes(top.type) && s.threatA > 0) {
            const c = s.ac;
            makeProposal(st, 'cover', line(st, 'prop_cover', { place: placeOf(st, c) }), [{ key: 'yes', label: '任せて' }, { key: 'no', label: '無理' }], { x: c.x, y: c.y, r: 2 });
            return;
        }
        const village = { x: 4, y: 6 };
        if (top && top.type !== 'defend' && s.mons.some((m) => G.dist(m, village) <= 3) && s.pUnits.some((u) => G.dist(u, village) <= 4)) {
            makeProposal(st, 'cover', line(st, 'prop_coverVillage', { place: placeOf(st, village) }), [{ key: 'yes', label: '任せて' }, { key: 'no', label: '無理' }], { x: village.x, y: village.y, r: 1 });
        }
    }

    // 提案への返事
    A.answer = function (st, key) {
        const a = st.ally, p = a.pending;
        if (!p) return;
        a.pending = null;
        const entry = st.log.find((e) => e.proposal === p.id);
        const opt = entry && entry.options.find((o) => o.key === key);
        if (entry) entry.answered = key;
        if (opt) me(st, opt.label);
        const yes = key === 'yes';
        switch (p.kind) {
            case 'joint':
            case 'counterJoint':
                if (yes) {
                    a.promises.push({ by: 'both', type: 'joint', turn: p.data.turn, status: 'active', x: st.base.x, y: st.base.y });
                    addTrust(st, 2);
                    say(st, 'ans_joint_yes', { n: p.data.turn - st.turn });
                } else say(st, p.kind === 'joint' ? 'ans_joint_no' : 'ans_counter_no');
                break;
            case 'cover':
                if (yes) {
                    a.promises.push({ by: 'p', type: 'cover', x: p.data.x, y: p.data.y, r: p.data.r, until: st.turn + 2, status: 'active' });
                    say(st, 'ans_cover_yes');
                } else say(st, 'ans_cover_no');
                break;
            case 'resource':
                if (yes && st.res.p[p.data.res] >= p.data.n) {
                    st.res.p[p.data.res] -= p.data.n;
                    st.res.a[p.data.res] += p.data.n;
                    addTrust(st, 5);
                    a.starve = 0;
                    say(st, 'ans_res_yes');
                } else say(st, 'ans_res_no');
                break;
            case 'offerHelp':
                if (yes) {
                    a.promises.push({ by: 'a', type: 'help', x: st.castles.p.x, y: st.castles.p.y, until: st.turn + 4, status: 'active' });
                    addTrust(st, 1);
                    say(st, 'ans_offer_yes');
                } else say(st, 'ans_offer_no');
                break;
        }
    };

    // プレイヤーからの合図
    A.onPing = function (st, type, x, y) {
        const a = st.ally;
        const pPlace = G.placeName(st, x, y, 'p');
        const aPlace = G.placeName(st, x, y, 'a');
        st.pings.push({ type, x, y, turn: st.turn });
        if (type === 'mine') {
            me(st, '「' + pPlace + 'は任せて」と合図した。');
            a.promises.push({ by: 'p', type: 'cover', x, y, r: 1, until: st.turn + 2, status: 'active' });
            say(st, 'ping_mine', { place: aPlace });
        } else if (type === 'help') {
            me(st, '「' + pPlace + 'を頼む」と合図した。');
            const s = assess(st);
            if (!s.aUnits.length) say(st, 'ping_help_nounit');
            else if (a.trust < 25) say(st, 'ping_help_trust');
            else if (s.threatA >= 6 && G.dist({ x, y }, s.ac) > 3) say(st, 'ping_help_busy');
            else {
                const d = Math.min(...s.aUnits.map((u) => G.dist(u, { x, y })));
                const n = Math.max(1, Math.ceil((d - 1) / 1.5));
                a.promises = a.promises.filter((p) => !(p.by === 'a' && p.type === 'help' && p.status === 'active'));
                a.promises.push({ by: 'a', type: 'help', x, y, until: st.turn + n + 1, status: 'active' });
                say(st, n >= 3 ? 'ping_help_far' : 'ping_help_ok', { place: aPlace, n });
            }
        } else if (type === 'danger') {
            me(st, '「' + pPlace + 'が危ない」と合図した。');
            say(st, 'ping_danger', { place: aPlace });
        } else if (type === 'attack') {
            me(st, '「一緒に巣を攻めよう」と合図した。');
            const jp = activePromise(st, (p) => p.type === 'joint');
            const n = G.alive(st).filter((u) => u.side === 'a').length;
            if (jp) say(st, 'ping_attack_dup', { n: Math.max(0, jp.turn - st.turn) });
            else if (n >= 3) {
                a.promises.push({ by: 'both', type: 'joint', turn: st.turn + 3, status: 'active', x: st.base.x, y: st.base.y });
                addTrust(st, 1);
                say(st, 'ping_attack_ok', { n: 3 });
            } else if (!a.pending) {
                makeProposal(st, 'counterJoint', line(st, 'ping_attack_counter', { n: 5 }), [{ key: 'yes', label: '了解' }, { key: 'no', label: 'やめておく' }], { turn: st.turn + 5 });
            } else say(st, 'ping_attack_counter', { n: 5 });
        }
    };

    // 資源を渡す・頼む
    A.onGift = function (st, res, n) {
        const a = st.ally;
        if (st.res.p[res] < n) return;
        st.res.p[res] -= n;
        st.res.a[res] += n;
        me(st, G.RES_NAME[res] + 'を' + n + 'つ渡した。');
        const p = a.pending;
        if (p && p.kind === 'resource' && p.data.res === res) {
            a.pending = null;
            const entry = st.log.find((e) => e.proposal === p.id);
            if (entry) entry.answered = 'yes';
        }
        const needed = a.starve >= 1 || (p && p.kind === 'resource');
        addTrust(st, needed ? 4 : 1);
        a.starve = 0;
        say(st, needed ? 'gift_needed' : 'gift_thanks');
    };

    A.onRequest = function (st, res) {
        const a = st.ally;
        me(st, G.RES_NAME[res] + 'を少し分けてほしいと頼んだ。');
        if (a.flags.reqTurn === st.turn) { say(st, 'req_no'); return; }
        a.flags.reqTurn = st.turn;
        if (a.trust < 35) say(st, 'req_cold');
        else if (st.res.a[res] >= 5) {
            st.res.a[res] -= 2;
            st.res.p[res] += 2;
            say(st, 'req_give', { res: G.RES_NAME[res], n: 2 });
        } else say(st, 'req_no');
    };

    // 行動を決める（プレイヤーの命令は見ない。合図と返事だけを使う）
    A.beforeResolve = function (st) {
        const a = st.ally;
        if (a.pending) {
            const entry = st.log.find((e) => e.proposal === a.pending.id);
            if (entry) entry.answered = 'none';
            a.pending = null;
            say(st, 'no_reply');
        }
        const s = assess(st);
        const gs = goals(st, s);
        const plan = assign(st, s, gs);
        const reserved = new Set(s.aUnits.map((u) => G.k(u.x, u.y)));
        for (const u of s.aUnits) {
            const g = plan.get(u.id) || { type: 'guard', x: s.ac.x, y: s.ac.y - 1, range: 1 };
            reserved.delete(G.k(u.x, u.y));
            const path = moveFor(st, s, u, g, reserved);
            st.orders[u.id] = path;
            const end = path.length ? path[path.length - 1] : u;
            reserved.add(G.k(end.x, end.y));
        }
        chooseBuild(st, s);
    };

    // 結果を見て、約束・信頼・学びを更新し、反応する
    A.afterResolve = function (st, ev) {
        const a = st.ally;
        const s = assess(st);
        const out = [];
        const push = (pri, key, vars) => out.push({ pri, key, vars });

        for (const p of a.promises) {
            if (p.status !== 'active') continue;
            if (p.type === 'cover') {
                if (s.pUnits.some((u) => G.dist(u, p) <= p.r)) {
                    p.status = 'kept'; addTrust(st, 6); push(8, 'kept_cover', { place: placeOf(st, p) });
                    continue;
                }
                if (s.mons.some((m) => G.dist(m, p) <= 2) || ev.some((e) => e.type === 'castleHit' && e.target === 'a' && G.dist(e, p) <= 2)) p.threatened = true;
                if (st.turn >= p.until) {
                    p.status = p.threatened ? 'broken' : 'expired';
                    if (p.threatened) { addTrust(st, -8); push(9, 'broken_cover', { place: placeOf(st, p) }); }
                }
            } else if (p.type === 'help') {
                if (s.aUnits.some((u) => G.dist(u, p) <= 1)) { p.status = 'kept'; push(6, 'help_arrived'); }
                else if (st.turn >= p.until) { p.status = 'failed'; push(6, 'help_late', { place: placeOf(st, p) }); }
            } else if (p.type === 'joint') {
                if (st.base.hp <= 0) { p.status = 'kept'; continue; }
                if (st.turn < p.turn) continue;
                const pc = s.pUnits.filter((u) => G.dist(u, st.base) <= 2).length;
                const ac = s.aUnits.filter((u) => G.dist(u, st.base) <= 2).length;
                if (pc > 0) { p.status = 'kept'; addTrust(st, 10); push(10, 'kept_joint'); }
                else { p.status = 'broken'; addTrust(st, -12); push(10, 'broken_joint'); }
                if (ac === 0) push(9, 'late_joint');
            }
        }

        let thanked = false, castleSaid = false;
        for (const e of ev) {
            if (e.type === 'death' && e.side === 'a') {
                push(7, 'lost_unit', { kind: U[e.kind].name });
                if (e.alone && !a.flags.pairUp && G.dist(e, s.ac) > 2) { a.flags.pairUp = true; push(7.5, 'lesson_alone'); }
            }
            if (e.type === 'death' && e.side === 'm' && e.by.includes('p') && !thanked) {
                if (G.dist(e, s.ac) <= 3 || s.aUnits.some((u) => G.dist(u, e) <= 1)) { thanked = true; addTrust(st, 2); push(5, 'thanks'); }
            }
            if (e.type === 'castleHit' && e.target === 'a' && !castleSaid) {
                castleSaid = true;
                const home = s.aUnits.filter((u) => G.dist(u, s.ac) <= 2).length;
                if (home === 0 && !a.flags.castleLesson) { a.flags.castleLesson = true; push(7, 'lesson_castle'); }
                else push(4, 'castle_hit');
            }
            if (e.type === 'castleHit' && e.target === 'p') a.flags.pCastleHitTurn = st.turn;
            if (e.type === 'capture' && e.side === 'a' && G.rand(st) < 0.6) push(2, 'captured', { place: placeOf(st, e) });
        }
        if (!a.said.baseLow && st.base.hp > 0 && st.base.hp <= st.base.max * 0.4) { a.said.baseLow = true; push(3, 'base_low'); }

        // プレイヤーの動きを読む（どれだけ前に出ているか）
        if (s.pUnits.length) {
            const sample = s.pUnits.reduce((sum, u) => sum + (s.pc.y - u.y), 0) / s.pUnits.length;
            a.model.aggro = (a.model.aggro * a.model.n + sample) / (a.model.n + 1);
            a.model.n++;
        }
        if (a.model.n >= 4 && !a.said.complement) {
            if (a.model.aggro >= 3.5) { a.said.complement = true; a.w.defend = 1.6; a.w.help = 1.5; push(3, 'complement_aggro'); }
            else if (a.model.aggro <= 1.5 && st.turn >= 5) { a.said.complement = true; a.w.attack = 1.4; a.w.capture = 1.3; push(3, 'complement_turtle'); }
        }

        out.sort((p, q) => q.pri - p.pri);
        for (const o of out.slice(0, 3)) say(st, o.key, o.vars);
    };

    A.endComment = function (st) {
        const t = st.ally.trust;
        if (st.over === 'win') return line(st, t >= 50 ? 'end_win_high' : 'end_win_low');
        if (st.over === 'timeup') return line(st, 'end_timeup');
        return line(st, t >= 50 ? 'end_lose_high' : 'end_lose_low');
    };
})(window.G);
