'use strict';
// ルール: 山札・魔物の行動・二人の札の同時解決
(function (G) {
    // 乱数（試合ごとに再現できるよう、状態に種を持つ）
    G.rand = function (st) {
        let t = (st.seed = (st.seed + 0x6D2B79F5) | 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    G.pick = (st, arr) => arr[Math.floor(G.rand(st) * arr.length)];
    function shuffle(st, arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(G.rand(st) * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function makeDeck(st, side) {
        const cards = G.DECK[side].map(([type, v]) => ({ id: st.nextId++, type, v }));
        return { draw: shuffle(st, cards), hand: [], disc: [] };
    }
    G.drawCard = function (st, side) {
        const d = st.decks[side];
        if (!d.draw.length) { d.draw = shuffle(st, d.disc); d.disc = []; }
        if (d.draw.length) d.hand.push(d.draw.pop());
    };

    function spawnMonster(st, idx) {
        const def = G.MONSTERS[idx];
        st.mon = { idx, key: def.key, name: def.name, hp: def.hp, max: def.hp, step: 0 };
    }
    // 魔物の今のターンの行動と、次のターンの行動
    G.monAct = function (st, ahead = 0) {
        const acts = G.MONSTERS[st.mon.idx].acts;
        const [kind, v] = acts[(st.mon.step + ahead) % acts.length];
        return { kind, v };
    };

    G.newGame = function (seed, record) {
        const st = {
            v: 2, seed: seed | 0, nextId: 1, turn: 1, over: null,
            hp: G.MAX_HP, maxHp: G.MAX_HP, mon: null,
            decks: {}, declared: null, last: null, log: [],
            stats: { turns: 0, combos: 0, kept: 0, broken: 0, dealt: 0, taken: 0 },
        };
        st.decks.p = makeDeck(st, 'p');
        st.decks.a = makeDeck(st, 'a');
        for (let i = 0; i < G.HAND; i++) { G.drawCard(st, 'p'); G.drawCard(st, 'a'); }
        spawnMonster(st, 0);
        G.Ally.init(st, record);
        G.Ally.startTurn(st);
        return st;
    };

    // 二人の札から結果を計算する（相棒の読みにも使うので、状態は変えない）
    G.outcome = function (st, pc, ac) {
        const act = G.monAct(st);
        const sum = { atk: 0, def: 0, heal: 0 };
        for (const c of [pc, ac]) if (c) sum[c.type] += c.v;
        const combo = pc && ac && pc.type === ac.type ? pc.type : null;
        if (combo) sum[combo] = Math.ceil(sum[combo] * G.COMBO);
        const block = act.kind === 'block' ? act.v : 0;
        const dealt = Math.max(0, sum.atk - block);
        const killed = dealt >= st.mon.hp;
        const monAtk = act.kind === 'atk' && !killed ? act.v : 0;
        const taken = Math.max(0, monAtk - sum.def);
        const after = st.hp - taken;
        const healed = after > 0 ? Math.min(sum.heal, st.maxHp - after) : 0;
        return { act, sum, combo, block, dealt, killed, monAtk, taken, healed, hpAfter: Math.max(0, after + healed) };
    };

    // 札を出してターンを解決する。pIdx・aIdx は手札の番号
    G.playTurn = function (st, pIdx, aIdx) {
        const pc = st.decks.p.hand[pIdx], ac = st.decks.a.hand[aIdx];
        const r = G.outcome(st, pc, ac);
        const monName = st.mon.name;
        st.mon.hp = Math.max(0, st.mon.hp - r.dealt);
        st.hp = r.hpAfter;
        st.stats.turns++;
        st.stats.dealt += r.dealt;
        st.stats.taken += r.taken;
        if (r.combo) st.stats.combos++;
        for (const [side, idx] of [['p', pIdx], ['a', aIdx]]) {
            const d = st.decks[side];
            d.disc.push(d.hand.splice(idx, 1)[0]);
            G.drawCard(st, side);
        }
        st.last = { turn: st.turn, p: pc, a: ac, r, monName };
        st.mon.step++;
        if (st.hp <= 0) st.over = 'lose';
        else if (r.killed) {
            if (st.mon.idx + 1 >= G.MONSTERS.length) st.over = 'win';
            else {
                st.hp = Math.min(st.maxHp, st.hp + G.WIN_HEAL);
                r.restHeal = G.WIN_HEAL;
                spawnMonster(st, st.mon.idx + 1);
            }
        }
        return r;
    };

    // 次のターンへ
    G.finishTurn = function (st) {
        if (st.over) return;
        st.turn++;
        st.declared = null;
        G.Ally.startTurn(st);
    };
})(window.G);
