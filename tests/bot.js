'use strict';
const U = G.UNITS;
// 簡単なプレイヤー役のボットで何試合も回し、例外・勝率・相棒の発言を集める
window.botTurn = function botTurn(st, style) {
    const a = st.ally;
    if (a.pending) G.Ally.answer(st, style.yes ? 'yes' : (G.rand(st) < 0.5 ? 'yes' : 'no'));
    const vis = G.vision(st, 'p');
    const mons = G.alive(st).filter((u) => u.side === 'm' && vis.has(G.k(u.x, u.y)));
    const joint = a.promises.find((p) => p.type === 'joint' && p.status === 'active');
    const goal = (joint && joint.turn - st.turn <= 2 && style.keep) || (style.aggro && st.turn >= 6) || (!style.aggro && st.turn >= 11) ? st.base : null;
    const taken = new Set();
    for (const u of G.alive(st).filter((x) => x.side === 'p')) {
        const T = U[u.kind];
        const inRange = mons.some((m) => G.dist(m, u) <= T.rng);
        if ((inRange && !goal) || u.hp <= 3 && G.isCastle(st, u.x, u.y)) { st.orders[u.id] = []; taken.add(G.k(u.x, u.y)); continue; }
        let target = G.minBy(mons.filter((m) => G.dist(m, u) <= (goal ? 1 : 4)), (m) => G.dist(m, u));
        if (u.hp <= 3) target = st.castles.p;
        else if (!target) target = goal || G.minBy(mons, (m) => G.dist(m, st.castles.p)) || { x: 2, y: 5 };
        const rng = target === st.castles.p ? 0 : T.rng;
        const blocked = new Set(mons.map((m) => G.k(m.x, m.y)));
        const full = G.bfs(st, u, 'p', blocked, (x, y) => G.dist({ x, y }, target) <= Math.max(rng, 0) && !taken.has(G.k(x, y))) || [];
        const reach = G.reach(st, u);
        let path = full.slice(0, T.mv);
        while (path.length && (!reach.has(G.k(path[path.length - 1].x, path[path.length - 1].y)) || taken.has(G.k(path[path.length - 1].x, path[path.length - 1].y)))) path.pop();
        st.orders[u.id] = path;
        const e = path.length ? path[path.length - 1] : u;
        taken.add(G.k(e.x, e.y));
    }
    const r = st.res.p;
    for (const k of ['cav', 'archer', 'sword']) {
        if (r.food >= U[k].cost.food && r.gold >= U[k].cost.gold) { st.build.p = k; break; }
    }
    if (style.pings && st.turn === 4) G.Ally.onPing(st, 'help', 3, 6);
    if (style.pings && st.turn === 6) G.Ally.onPing(st, 'attack', st.base.x, st.base.y);
}
