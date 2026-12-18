'use strict';
// プレイヤー役のボット。相棒の言った予定を見て札を選ぶ
// style: talk 伝えて守る / silent 何も言わない / liar 伝えて半分は破る / random でたらめに出す
(function (G) {
    function score(st, r) {
        return r.dealt + (r.killed ? 8 : 0) - r.taken * 1.3 + r.healed * (st.hp <= 12 ? 1.1 : 0.6) - (r.hpAfter <= 0 ? 100 : 0);
    }
    // 相棒の予定の種類（値は見えないので 4 とみなす）に対して一番良い札
    function bestFor(st, allyType) {
        const hand = st.decks.p.hand;
        let bi = 0, bs = -Infinity;
        hand.forEach((c, i) => { const s = score(st, G.outcome(st, c, { type: allyType, v: 4 })); if (s > bs) { bs = s; bi = i; } });
        return bi;
    }
    G.botTurn = function (st, style) {
        const a = st.ally, hand = st.decks.p.hand;
        if (style === 'random') return Math.floor(G.rand(st) * hand.length);
        if (a.pending) {
            const has = hand.some((c) => c.type === a.pending.type);
            if (style === 'silent') { /* 返事をしない */ } else G.Ally.answer(st, has ? 'yes' : 'no');
        }
        let idx;
        if (st.declared) idx = hand.findIndex((c) => c.type === st.declared.type);
        else if (style === 'talk') {
            // 二人の組み合わせで一番良いものを考えて、自分の札を伝える
            let bs = -Infinity;
            hand.forEach((c, i) => {
                for (const t of G.TYPES) { const s = score(st, G.outcome(st, c, { type: t, v: 4 })); if (s > bs) { bs = s; idx = i; } }
            });
            G.Ally.onDeclare(st, hand[idx].type, false);
        } else {
            // 相棒が予定を言っていなければ、攻めると見込む
            idx = bestFor(st, a.plan.open ? a.plan.type : 'atk');
            if (style !== 'silent') {
                G.Ally.onDeclare(st, hand[idx].type, false);
                idx = bestFor(st, a.plan.type);
                if (hand[idx].type !== st.declared.type) idx = hand.findIndex((c) => c.type === st.declared.type);
            }
        }
        if (style === 'liar' && st.declared && G.rand(st) < 0.5) {
            const other = hand.findIndex((c) => c.type !== st.declared.type);
            if (other >= 0) idx = other;
        }
        return idx;
    };
})(window.G);
