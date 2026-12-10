// Node で自動の対戦を回す: node tests/sim-node.js [試合数]
globalThis.window = globalThis;
const fs = require('fs');
const path = require('path');
for (const f of ['js/data.js', 'js/rules.js', 'js/ally.js', 'tests/bot.js']) eval(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const N = +process.argv[2] || 30;
const styles = [
    { name: 'aggro-keep', aggro: true, keep: true, yes: true, pings: true },
    { name: 'turtle-keep', aggro: false, keep: true, yes: true, pings: false },
    { name: 'aggro-break', aggro: true, keep: false, yes: false, pings: true },
];
for (const style of styles) {
    const sum = { win: 0, lose: 0, timeup: 0, turns: 0, trust: 0, killsP: 0, killsA: 0, lostP: 0, lostA: 0, base: 0, pc: 0, ac: 0, mons: 0 };
    for (let g = 0; g < N; g++) {
        const st = G.newGame(1000 + g * 7, null);
        while (!st.over) { botTurn(st, style); G.runTurn(st); }
        sum[st.over]++; sum.turns += st.turn; sum.trust += st.ally.trust;
        sum.killsP += st.stats.kills.p; sum.killsA += st.stats.kills.a; sum.lostP += st.stats.lost.p; sum.lostA += st.stats.lost.a;
        sum.base += st.base.hp; sum.pc += st.castles.p.hp; sum.ac += st.castles.a.hp; sum.mons += G.alive(st).filter((u) => u.side === 'm').length;
    }
    for (const k of ['turns', 'trust', 'killsP', 'killsA', 'lostP', 'lostA', 'base', 'pc', 'ac', 'mons']) sum[k] = +(sum[k] / N).toFixed(1);
    console.log(style.name, JSON.stringify(sum));
}
