// Node で自動の対戦を回す: node tests/sim-node.js [試合数]
globalThis.window = globalThis;
const fs = require('fs');
const path = require('path');
for (const f of ['js/data.js', 'js/rules.js', 'js/ally.js', 'tests/bot.js']) eval(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const N = +process.argv[2] || 200;
for (const style of ['talk', 'silent', 'liar', 'random']) {
    const sum = { win: 0, lose: 0, turns: 0, hp: 0, reached: 0, trust: 0, combos: 0, kept: 0, broken: 0 };
    for (let g = 0; g < N; g++) {
        const st = G.newGame(1000 + g * 7, { games: 1, lastTrust: 50, lastResult: 'win' });
        let guard = 0;
        while (!st.over && guard++ < 200) {
            const p = G.botTurn(st, style);
            const pType = st.decks.p.hand[p].type;
            const r = G.playTurn(st, p, G.Ally.choose(st));
            G.Ally.afterTurn(st, r, pType);
            G.finishTurn(st);
        }
        if (!st.over) throw new Error('終わらない試合');
        sum[st.over]++; sum.turns += st.stats.turns; sum.hp += st.hp; sum.reached += st.mon.idx + 1; sum.trust += st.ally.trust;
        sum.combos += st.stats.combos; sum.kept += st.stats.kept; sum.broken += st.stats.broken;
    }
    for (const k of ['turns', 'hp', 'reached', 'trust', 'combos', 'kept', 'broken']) sum[k] = +(sum[k] / N).toFixed(1);
    sum.winRate = Math.round(sum.win / N * 100) + '%';
    console.log(style.padEnd(7), JSON.stringify(sum));
}
