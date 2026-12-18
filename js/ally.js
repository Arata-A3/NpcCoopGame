'use strict';
// 相棒の頭脳（ルールで作る）
// 自分の手札と魔物の行動を見る → プレイヤーの出す札を読む → 札を決めて先に言う
// → 伝えられたら合わせる → 言ったことが守られたかを覚えて、信じる度合いを変える
(function (G) {
    const A = G.Ally = {};
    const T = G.TYPE;

    function fill(s, vars) {
        return s.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : ''));
    }
    function say(st, key, vars, extra) {
        const text = fill(G.pick(st, G.LINES[key]), vars);
        st.log.push(Object.assign({ turn: st.turn, who: 'ally', text }, extra || {}));
        return text;
    }
    function me(st, text) { st.log.push({ turn: st.turn, who: 'me', text }); }
    function sys(st, text) { st.log.push({ turn: st.turn, who: 'sys', text }); }
    function addTrust(st, d) { st.ally.trust = Math.max(0, Math.min(100, st.ally.trust + d)); }
    const myVars = (type) => ({ verb: T[type].verb, name: T[type].name });
    const pVars = (type) => ({ pplain: T[type].plain, pte: T[type].te, name: T[type].name });

    A.init = function (st, record) {
        const games = record && record.games ? record.games : 0;
        const lastTrust = games ? record.lastTrust : 50;
        st.ally = {
            trust: Math.round(50 + (lastTrust - 50) * 0.3),
            plan: null, guess: null, pending: null, propSeq: 0, lastProp: -9,
            model: { atk: 0, def: 0, heal: 0 }, firstGame: !games,
        };
        let key = 'open_first';
        if (games) {
            if (lastTrust < 30) key = 'open_cold';
            else if (record.lastResult === 'win') key = 'open_win';
            else if (lastTrust >= 50) key = 'open_loss';
            else key = 'open_normal';
        }
        say(st, key);
        say(st, 'mon_appear', { mon: st.mon.name });
    };

    // プレイヤーが出しそうな札の種類（見えないので、状況とこれまでの癖から読む）
    function predict(st) {
        const act = G.monAct(st);
        let prior = { atk: 0.45, def: 0.35, heal: 0.2 };
        if (act.kind === 'atk' && act.v >= 9) prior = { atk: 0.2, def: 0.65, heal: 0.15 };
        else if (act.kind === 'block') prior = { atk: 0.35, def: 0.15, heal: 0.5 };
        else if (act.kind === 'charge') prior = { atk: 0.7, def: 0.1, heal: 0.2 };
        if (st.hp <= st.maxHp * 0.4) prior = { atk: prior.atk * 0.6, def: prior.def * 0.8, heal: prior.heal + 0.3 };
        const m = st.ally.model, n = m.atk + m.def + m.heal;
        const out = {};
        let total = 0;
        for (const t of G.TYPES) { out[t] = prior[t] * 0.5 + ((m[t] + 1) / (n + 3)) * 0.5; total += out[t]; }
        for (const t of G.TYPES) out[t] /= total;
        return out;
    }

    // 結果の良さ。慎重なので、受ける傷を重く見る
    function score(st, r) {
        const wHeal = st.hp <= st.maxHp * 0.4 ? 1.1 : 0.6;
        return r.dealt + (r.killed ? 8 : 0) - r.taken * 1.3 + r.healed * wHeal - (r.hpAfter <= 0 ? 100 : 0);
    }
    function expect(st, card, dist) {
        let s = 0;
        for (const t of G.TYPES) if (dist[t]) s += dist[t] * score(st, G.outcome(st, { type: t, v: 4 }, card));
        return s;
    }
    function best(st, dist) {
        const hand = st.decks.a.hand;
        let bi = 0, bs = -Infinity;
        hand.forEach((c, i) => { const s = expect(st, c, dist); if (s > bs + 0.01) { bs = s; bi = i; } });
        return { idx: bi, type: hand[bi].type, s: bs };
    }
    const only = (type) => ({ [type]: 1 });

    // なぜそうするのかの一言
    function whyKey(st) {
        const act = G.monAct(st);
        if (st.mon.hp <= 6) return 'why_finish';
        if (st.hp <= st.maxHp * 0.4) return 'why_low';
        if (act.kind === 'atk' && act.v >= 9) return 'why_big';
        if (act.kind === 'charge') return 'why_charge';
        if (act.kind === 'block') return 'why_block';
        return null;
    }

    A.startTurn = function (st) {
        const a = st.ally;
        a.pending = null;
        if (a.firstGame && st.turn <= 3) say(st, 'tut_' + st.turn);
        const dist = predict(st);
        const plan = best(st, dist);
        a.plan = { idx: plan.idx, type: plan.type, open: true };
        // 種類ごとの一番良い札を比べ、差が小さければ迷っている
        const byType = {};
        st.decks.a.hand.forEach((c, i) => { const s = expect(st, c, dist); if (!byType[c.type] || s > byType[c.type]) byType[c.type] = s; });
        const ranked = Object.values(byType).sort((x, y) => y - x);
        const unsure = ranked.length > 1 && ranked[0] - ranked[1] < G.UNSURE && !(a.firstGame && st.turn === 1);
        const top = G.TYPES.reduce((x, y) => (dist[x] >= dist[y] ? x : y));
        a.guess = dist[top] >= 0.5 ? top : null;

        // 決めてもらえばもっと良くなるなら、持ちかける
        let prop = null;
        const canProp = !(a.firstGame && st.turn === 1) && st.turn - a.lastProp >= (a.trust >= 70 ? 1 : 2) && a.trust >= 25;
        if (canProp) {
            for (const t of G.TYPES) {
                const b = best(st, only(t));
                if (b.s - plan.s >= 2.5 && (!prop || b.s > prop.s)) prop = { type: t, idx: b.idx, my: b.type, s: b.s };
            }
        }
        const why = whyKey(st);
        const pre = why ? fill(G.pick(st, G.LINES[why]), {}) : '';
        if (prop) {
            a.lastProp = st.turn;
            a.plan = { idx: prop.idx, type: prop.my, open: true };
            a.pending = { id: ++a.propSeq, type: prop.type };
            const key = prop.type === prop.my ? 'prop_same' : 'prop_other';
            const text = pre + fill(G.pick(st, G.LINES[key]), Object.assign(myVars(prop.my), pVars(prop.type)));
            st.log.push({ turn: st.turn, who: 'ally', text, proposal: a.pending.id, options: [{ key: 'yes', label: T[prop.type].name + 'で了解' }, { key: 'no', label: 'ほかにする' }] });
            return;
        }
        if (unsure) {
            a.plan.open = false;
            st.log.push({ turn: st.turn, who: 'ally', text: pre + fill(G.pick(st, G.LINES.ask), {}) });
            return;
        }
        let text = pre + fill(G.pick(st, G.LINES['plan_' + plan.type]), {});
        if (a.guess && !(a.firstGame && st.turn <= 2) && G.rand(st) < 0.5) text += fill(G.pick(st, G.LINES.guess), pVars(a.guess));
        st.log.push({ turn: st.turn, who: 'ally', text });
    };

    // プレイヤーが「わたしは〇〇する」と伝えた
    A.onDeclare = function (st, type, agreed) {
        const a = st.ally;
        if (st.declared) return;
        st.declared = { type, agreed: !!agreed };
        if (!agreed) me(st, 'わたしは' + T[type].plain + '。');
        if (!agreed && a.trust < 30 && G.rand(st) < 0.6) {
            st.declared.doubted = true;
            say(st, 'react_doubt');
            return;
        }
        const before = { type: a.plan.type, open: a.plan.open };
        const b = best(st, only(type));
        a.plan = { idx: b.idx, type: b.type, open: true };
        a.guess = type;
        if (agreed) return;
        if (!before.open) say(st, b.type === type ? 'react_same' : 'react_decide', Object.assign(myVars(b.type), { name: T[type].name }));
        else if (b.type === type) say(st, 'react_same', Object.assign(myVars(b.type), { name: T[type].name }));
        else if (b.type !== before.type) say(st, 'react_switch', Object.assign(myVars(b.type), { name: T[type].name }));
        else say(st, 'react_keep', myVars(b.type));
    };

    // 持ちかけへの返事
    A.answer = function (st, key) {
        const a = st.ally, p = a.pending;
        if (!p) return;
        const entry = st.log.find((e) => e.proposal === p.id);
        if (entry) entry.answered = key;
        a.pending = null;
        if (key === 'yes') {
            me(st, T[p.type].name + 'で了解。');
            A.onDeclare(st, p.type, true);
            say(st, 'ans_yes');
        } else {
            me(st, 'ほかの札にする。');
            say(st, 'ans_no');
        }
    };

    A.choose = (st) => Math.min(st.ally.plan.idx, st.decks.a.hand.length - 1);

    // 出された札を見て、覚えて、反応する
    A.afterTurn = function (st, r, pType) {
        const a = st.ally, d = st.declared;
        a.model[pType]++;
        if (a.pending) {
            const entry = st.log.find((e) => e.proposal === a.pending.id);
            if (entry) entry.answered = 'none';
            a.pending = null;
        }
        const turn = st.turn;
        const said = [];
        if (d && !d.doubted) {
            if (pType === d.type) {
                addTrust(st, d.agreed ? 6 : 4);
                st.stats.kept++;
                if (!r.combo && G.rand(st) < 0.5) said.push(d.agreed ? 'res_keptAgree' : 'res_kept');
            } else {
                addTrust(st, d.agreed ? -12 : -10);
                st.stats.broken++;
                said.push(d.agreed ? 'res_brokenAgree' : 'res_broken');
            }
        } else if (d && d.doubted && pType === d.type) {
            addTrust(st, 3);
            st.stats.kept++;
        } else if (!d && a.guess && a.guess !== pType && r.taken > 0 && G.rand(st) < 0.5) said.push('res_guessWrong');
        if (r.combo) { addTrust(st, 2); said.unshift('res_combo'); }
        if (r.taken >= 6) said.push('res_hurt');
        else if (r.monAtk >= 6 && r.taken === 0 && G.rand(st) < 0.5) said.push('res_blocked');
        for (const key of said.slice(0, 2)) say(st, key, pVars(d ? d.type : pType));
        if (r.killed && !st.over) {
            say(st, 'mon_down', { mon: st.last.monName });
            sys(st, G.ALLY_NAME + 'と息を整えて、体力が ' + r.restHeal + ' 戻った。');
            say(st, 'mon_appear', { mon: st.mon.name });
        }
        for (const e of st.log) if (e.turn === turn && e.who === 'ally' && !e.answered && e.proposal) e.answered = 'none';
    };

    A.endComment = function (st) {
        const high = st.ally.trust >= 55;
        const key = st.over === 'win' ? (high ? 'end_win_high' : 'end_win_low') : (high ? 'end_lose_high' : 'end_lose_low');
        return fill(G.pick(st, G.LINES[key]), {});
    };
})(window.G);
