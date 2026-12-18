'use strict';
// 画面: 魔物・場・手札の表示、伝える・札を出す操作、ターンの進行、保存
(function (G) {
    const T = G.TYPE;
    const $ = (id) => document.getElementById(id);
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 80) : ms));

    // ---- アイコン ----
    const ICON_PATHS = {
        menu: 'M4 6h16M4 12h16M4 18h16',
        check: 'M5 12l5 5 9-10',
        sword: 'M14 4h6v6L9 21l-3-3zM5 14l5 5M3 21l3-3',
        shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
        heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
        bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
        skull: 'M12 3c-4.5 0-8 3-8 7.5 0 2.5 1.2 4 3 5V19h10v-3.5c1.8-1 3-2.5 3-5C20 6 16.5 3 12 3zM9 11h.01M15 11h.01M10 19v2M14 19v2',
        dots: 'M6 12h.01M12 12h.01M18 12h.01',
    };
    function icon(name, cls) {
        return '<svg class="icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON_PATHS[name] + '"/></svg>';
    }
    const TYPE_ICON = { atk: 'sword', def: 'shield', heal: 'heart' };
    const PORTRAIT = '<svg viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" fill="#f3d9b5"/>'
        + '<path d="M8 56c2-10 10-14 20-14s18 4 20 14z" fill="#b87420"/>'
        + '<circle cx="28" cy="28" r="12" fill="#f6c99a"/>'
        + '<path d="M15 27c0-9 6-15 13-15s13 6 13 15h-4v-4H19v4z" fill="#8c95a6"/>'
        + '<path d="M28 9v6" stroke="#e08a1e" stroke-width="3" stroke-linecap="round"/>'
        + '<circle cx="24" cy="30" r="1.6" fill="#333"/><circle cx="32" cy="30" r="1.6" fill="#333"/>'
        + '<path d="M24.5 35c2 1.5 5 1.5 7 0" stroke="#7a4a30" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

    // 魔物の絵（図形で描く）
    function monsterSvg(key) {
        const eyes = (y, c) => '<circle cx="38" cy="' + y + '" r="4" fill="' + c + '"/><circle cx="58" cy="' + y + '" r="4" fill="' + c + '"/>';
        const body = {
            goblin: '<path d="M14 40l14 6M82 40l-14 6" stroke="#5f9a3c" stroke-width="7" stroke-linecap="round"/>'
                + '<ellipse cx="48" cy="56" rx="26" ry="24" fill="#7cbf4f"/>' + eyes(52, '#ffe14a')
                + '<path d="M38 66q10 6 20 0" stroke="#2e4a1e" stroke-width="3" fill="none" stroke-linecap="round"/>',
            orc: '<rect x="18" y="26" width="60" height="58" rx="22" fill="#4f7d3a"/>' + eyes(50, '#ff6a3a')
                + '<path d="M34 42l10 4M62 42l-10 4" stroke="#1e2e14" stroke-width="4" stroke-linecap="round"/>'
                + '<path d="M36 70l4-10M60 70l-4-10" stroke="#f4ecd8" stroke-width="5" stroke-linecap="round"/>',
            troll: '<ellipse cx="48" cy="58" rx="36" ry="30" fill="#8a8f98"/><ellipse cx="48" cy="34" rx="20" ry="14" fill="#9ca1aa"/>' + eyes(34, '#2b2b2b')
                + '<path d="M34 68q14 -8 28 0" stroke="#4a4d54" stroke-width="4" fill="none" stroke-linecap="round"/>',
            lord: '<path d="M24 30L16 8l20 14M72 30l8-22-20 14" fill="#d8cfe8"/>'
                + '<path d="M16 88c0-30 14-60 32-60s32 30 32 60z" fill="#6a3d9a"/>' + eyes(52, '#ff4a6a')
                + '<path d="M36 70h24" stroke="#2a1440" stroke-width="4" stroke-linecap="round"/>',
        }[key];
        return '<svg viewBox="0 0 96 96" aria-hidden="true">' + body + '</svg>';
    }

    // ---- 保存 ----
    const KEY = G.SAVE_KEY;
    const SAVE_VERSION = 2;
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
            out.saveVersion = SAVE_VERSION;
            out.record = Object.assign(defaults().record, s.record || {});
            out.settings = Object.assign(defaults().settings, s.settings || {});
            // 前の盤面の遊び方のデータは使えないので、新しく始める
            if (out.game && (out.game.v !== 2 || !out.game.ally || !out.game.decks || !out.game.mon)) out.game = null;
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
    const ui = { sel: null, busy: false, lastLogLen: 0, restartArmed: false };

    // ---- 明るさ ----
    function applyTheme() {
        let t = data.settings.theme;
        if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        document.documentElement.dataset.theme = t;
        document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === data.settings.theme));
    }
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function cardHtml(c, tag, attrs) {
        return '<' + tag + ' class="card ' + c.type + '"' + (attrs || '') + '>' + icon(TYPE_ICON[c.type]) + '<b>' + c.v + '</b><span>' + T[c.type].name + '</span></' + tag + '>';
    }

    // 魔物の行動の札と説明
    function actLabel(act) {
        if (act.kind === 'atk') return { cls: 'atk' + (act.v >= 15 ? ' big' : ''), html: icon(act.v >= 15 ? 'bolt' : 'sword') + (act.v >= 15 ? '大技 ' : '攻撃 ') + act.v };
        if (act.kind === 'block') return { cls: 'block', html: icon('shield') + '守り ' + act.v };
        return { cls: 'charge', html: icon('bolt') + '力をためる' };
    }
    function actText(act) {
        if (act.kind === 'atk') return '二人に ' + act.v + ' の攻撃をしてくる。守りの札で減らせる。';
        if (act.kind === 'block') return 'こちらの攻撃を ' + act.v + ' 減らす。攻撃は来ない。';
        return '攻撃は来ない。次のターンに大技が来る。';
    }

    // ---- 表示 ----
    function renderHud() {
        $('hudHp').innerHTML = icon('heart') + '二人の体力 ' + st.hp + '/' + st.maxHp;
        $('hudHp').classList.toggle('warn', st.hp <= st.maxHp * 0.3);
        $('hudStage').innerHTML = icon('skull') + '魔物 ' + (st.mon.idx + 1) + '/' + G.MONSTERS.length;
    }
    let shownMon = null;
    function renderMonster() {
        const m = st.mon;
        if (shownMon !== m.key) {
            $('monPic').innerHTML = monsterSvg(m.key);
            if (shownMon !== null) { $('monPic').classList.remove('appear'); void $('monPic').offsetWidth; $('monPic').classList.add('appear'); }
            shownMon = m.key;
        }
        $('monName').textContent = m.name;
        $('monHpText').textContent = '体力 ' + m.hp + '/' + m.max;
        $('monHpFill').style.width = (m.hp / m.max * 100) + '%';
        if (st.over) { $('monAct').innerHTML = ''; $('monNext').textContent = ''; return; }
        const act = G.monAct(st), lab = actLabel(act);
        $('monAct').innerHTML = '<span class="act ' + lab.cls + '">' + lab.html + '</span><span>' + actText(act) + '</span>';
        const nx = G.monAct(st, 1);
        $('monNext').textContent = '次のターン: ' + (nx.kind === 'atk' ? (nx.v >= 15 ? '大技 ' : '攻撃 ') + nx.v : nx.kind === 'block' ? '守り ' + nx.v : '力をためる');
    }
    function renderAlly() {
        const a = st.ally;
        $('allyName').textContent = G.ALLY_NAME;
        $('mood').textContent = '気分 ' + G.moodLabel(a.trust);
        $('moodFill').style.width = a.trust + '%';
        if (st.over) $('allyPlan').innerHTML = '';
        else if (a.plan && a.plan.open) $('allyPlan').innerHTML = '出す予定 <span class="tag ' + a.plan.type + '">' + icon(TYPE_ICON[a.plan.type]) + T[a.plan.type].name + '</span>';
        else $('allyPlan').innerHTML = '出す予定 <span class="tag unsure">' + icon('dots') + '迷っている</span>';
        $('allyHand').innerHTML = st.decks.a.hand.map(() => '<i></i>').join('');
        $('allyHand').title = G.ALLY_NAME + 'の手札。中身は見えない';
    }
    function renderChat() {
        const box = $('chat');
        const pend = st.ally.pending;
        let s = '', lastTurn = null;
        for (const e of st.log) {
            if (e.turn !== lastTurn) { s += '<div class="turnSep">ターン ' + e.turn + '</div>'; lastTurn = e.turn; }
            s += '<div class="msg ' + e.who + (e.turn < st.turn - 1 ? ' old' : '') + '">' + esc(e.text);
            if (e.proposal) {
                if (pend && pend.id === e.proposal && !e.answered && !st.over) {
                    const lacks = !st.decks.p.hand.some((c) => c.type === pend.type);
                    s += '<div class="opts">' + e.options.map((o) => {
                        const off = ui.busy || (o.key === 'yes' && lacks);
                        return '<button type="button" data-ans="' + o.key + '" class="' + (o.key === 'yes' ? 'yes' : '') + '"' + (off ? ' disabled' : '') + (o.key === 'yes' && lacks ? ' title="この種類の札を持っていない"' : '') + '>' + esc(o.label) + '</button>';
                    }).join('') + '</div>';
                    if (lacks) s += '<div class="answered">' + T[pend.type].name + 'の札が手札にない</div>';
                } else if (e.answered === 'none') s += '<div class="answered">返事をしなかった</div>';
            }
            s += '</div>';
        }
        box.innerHTML = s;
        if (st.log.length !== ui.lastLogLen) { box.scrollTop = box.scrollHeight; ui.lastLogLen = st.log.length; }
    }
    function resultHtml(r, last) {
        const parts = [];
        const combo = r.combo ? '<span class="combo">連携 2倍</span>' : '';
        if (r.sum.atk) parts.push(!r.block ? last.monName + 'に ' + r.dealt + ' の傷。' : r.dealt ? '攻撃 ' + r.sum.atk + ' のうち ' + r.block + ' を防がれ、' + last.monName + 'に ' + r.dealt + ' の傷。' : '攻撃 ' + r.sum.atk + ' はすべて防がれた。');
        else if (r.block) parts.push(last.monName + 'は守りを固めた。');
        if (r.killed) parts.push(last.monName + 'を倒した。');
        if (r.monAtk) {
            const by = last.monName + 'の攻撃 ' + r.monAtk;
            parts.push(!r.sum.def ? by + ' を受けて、体力が ' + r.taken + ' 減った。' : r.taken ? by + ' のうち ' + r.sum.def + ' を防いで、' + r.taken + ' 減った。' : by + ' を守りきった。');
        }
        if (r.healed) parts.push('体力が ' + r.healed + ' 戻った。');
        if (r.act.kind === 'charge' && !r.killed) parts.push(last.monName + 'は力をためている。');
        return combo + parts.join('');
    }
    function renderField() {
        const f = $('field'), last = st.last;
        if (!last) {
            f.classList.add('empty');
            $('slotP').innerHTML = ''; $('slotA').innerHTML = '';
            $('fieldResult').textContent = '札を出すと、ここに二人の札と結果が並ぶ。';
            return;
        }
        f.classList.remove('empty');
        $('slotP').innerHTML = cardHtml(last.p, 'div') + '<span>あなた</span>';
        $('slotA').innerHTML = cardHtml(last.a, 'div') + '<span>' + G.ALLY_NAME + '</span>';
        $('fieldResult').innerHTML = resultHtml(last.r, last);
    }
    function renderHand() {
        const hand = st.decks.p.hand, d = st.declared;
        if (ui.sel !== null && ui.sel >= hand.length) ui.sel = null;
        $('hand').innerHTML = hand.map((c, i) => cardHtml(c, 'button', ' type="button" data-idx="' + i + '"' + (ui.busy || st.over ? ' disabled' : '')
            + ' aria-pressed="' + (ui.sel === i) + '"').replace('class="card ' + c.type + '"', 'class="card ' + c.type + (ui.sel === i ? ' sel' : '') + (d && d.type === c.type ? ' promised' : '') + '"')).join('');
        const has = new Set(hand.map((c) => c.type));
        document.querySelectorAll('#declare button').forEach((b) => {
            const t = b.dataset.declare;
            b.classList.toggle('on', !!d && d.type === t);
            b.disabled = ui.busy || !!st.over || !!d || !has.has(t);
            b.title = !has.has(t) ? 'この種類の札を持っていない' : '';
        });
        $('btnPlay').disabled = ui.busy || !!st.over || ui.sel === null;
    }
    function render() {
        renderHud(); renderMonster(); renderAlly(); renderChat(); renderField(); renderHand(); renderTip();
    }

    // 手札の下の案内。選んだ札を出すとどうなりそうかを、ことばで出す
    function renderTip() {
        const el = $('tip');
        if (st.over) { el.textContent = 'ゲームは終わった。メニューから最初からやり直せる。'; return; }
        if (ui.busy) { el.textContent = ''; return; }
        const a = st.ally, d = st.declared;
        if (ui.sel === null) {
            if (a.pending) el.textContent = G.ALLY_NAME + 'から誘いが来ている。返事をしてから札を選ぼう。';
            else if (a.plan && !a.plan.open && !d) el.textContent = G.ALLY_NAME + 'は迷っている。上の伝えるボタンで札の種類を教えると、合わせてくれる。';
            else el.textContent = '手札から 1 枚選ぼう。';
            return;
        }
        const c = st.decks.p.hand[ui.sel];
        let s = T[c.type].name + ' ' + c.v + '。';
        if (a.plan && a.plan.open) s += c.type === a.plan.type ? G.ALLY_NAME + 'も' + T[c.type].name + 'の予定なので、連携で 2 倍になる。' : G.ALLY_NAME + 'は' + T[a.plan.type].name + 'の予定。';
        else s += G.ALLY_NAME + 'が何を出すかは分からない。';
        if (d && !d.doubted && d.type !== c.type) s = '<span class="warn">' + T[d.type].plain + 'と伝えたのに、違う札を出そうとしている。' + G.ALLY_NAME + 'の信頼が下がる。</span>';
        el.innerHTML = s;
    }

    // ---- 操作 ----
    function selectCard(i) {
        if (ui.busy || st.over) return;
        ui.sel = ui.sel === i ? null : i;
        renderHand(); renderTip();
    }
    function declare(type) {
        if (ui.busy || st.over || st.declared) return;
        if (!st.decks.p.hand.some((c) => c.type === type)) return;
        G.Ally.onDeclare(st, type, false);
        if (ui.sel === null || st.decks.p.hand[ui.sel].type !== type) ui.sel = st.decks.p.hand.findIndex((c) => c.type === type);
        render(); save();
    }
    function answer(key) {
        if (ui.busy || !st.ally.pending) return;
        const type = st.ally.pending.type;
        G.Ally.answer(st, key);
        if (key === 'yes') { const i = st.decks.p.hand.findIndex((c) => c.type === type); if (i >= 0) ui.sel = i; }
        render(); save();
    }

    function floatOn(parent, text, cls) {
        const el = document.createElement('div');
        el.className = 'float' + (cls ? ' ' + cls : '');
        el.textContent = text;
        parent.appendChild(el);
        setTimeout(() => el.remove(), 1100);
    }
    function flash(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

    async function play() {
        if (ui.busy || st.over || ui.sel === null) return;
        ui.busy = true;
        const pIdx = ui.sel;
        const pType = st.decks.p.hand[pIdx].type;
        ui.sel = null;
        const aIdx = G.Ally.choose(st);
        const monKey = st.mon.key, monMax = st.mon.max;
        const r = G.playTurn(st, pIdx, aIdx);
        // 場に二人の札を出す
        renderField(); renderHand(); renderAlly(); renderChat(); renderTip();
        for (const id of ['slotP', 'slotA']) flash($(id), 'flip');
        $('fieldResult').style.visibility = 'hidden';
        await wait(500);
        $('fieldResult').style.visibility = '';
        if (r.dealt) {
            floatOn($('monFx'), '-' + r.dealt + (r.combo === 'atk' ? ' 連携' : ''), r.combo === 'atk' ? '' : 'small');
            flash($('monPic'), 'hit');
            const hp = r.killed ? 0 : st.mon.hp;
            $('monHpFill').style.width = (hp / monMax * 100) + '%';
            $('monHpText').textContent = '体力 ' + hp + '/' + monMax;
        }
        if (r.taken) { flash($('hudHp'), 'hurt'); floatOn($('monFx'), '二人に -' + r.taken, 'hurt small'); }
        if (r.healed) floatOn($('monFx'), '体力 +' + r.healed, 'heal small');
        $('hudHp').innerHTML = icon('heart') + '二人の体力 ' + (r.hpAfter) + '/' + st.maxHp;
        await wait(r.killed ? 900 : 600);
        if (monKey !== st.mon.key) shownMon = monKey;
        G.Ally.afterTurn(st, r, pType);
        G.finishTurn(st);
        ui.busy = false;
        if (st.over) finishGame();
        save();
        render();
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
        const won = st.over === 'win';
        $('endTitle').textContent = won ? '巣を落とした' : '力尽きた';
        $('endComment').textContent = st.endComment || '';
        const beaten = won ? G.MONSTERS.length : st.mon.idx;
        $('endStats').innerHTML = [
            '倒した魔物 ' + beaten + '/' + G.MONSTERS.length,
            'かかったターン ' + st.stats.turns,
            '連携した回数 ' + st.stats.combos,
            '伝えたとおりに出した回数 ' + st.stats.kept + '、違う札を出した回数 ' + st.stats.broken,
            G.ALLY_NAME + 'の気分 ' + G.moodLabel(st.ally.trust),
        ].map((t) => '<li>' + esc(t) + '</li>').join('');
        openDialog('dlgEnd');
    }

    function newGame() {
        st = G.newGame((Date.now() ^ (Math.random() * 1e9)) | 0, data.record);
        ui.sel = null; ui.lastLogLen = 0; ui.busy = false;
        save();
        render();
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
        applyTheme();

        $('hand').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-idx]');
            if (b && !b.disabled) selectCard(+b.dataset.idx);
        });
        $('declare').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-declare]');
            if (b && !b.disabled) declare(b.dataset.declare);
        });
        $('chat').addEventListener('click', (e) => {
            const b = e.target.closest('button[data-ans]');
            if (b && !b.disabled) answer(b.dataset.ans);
        });
        $('btnPlay').addEventListener('click', play);
        // キーボード: 1〜3 で札を選び、Enter で出す
        document.addEventListener('keydown', (e) => {
            if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
            const n = Number(e.key);
            if (n >= 1 && n <= st.decks.p.hand.length) { selectCard(n - 1); e.preventDefault(); }
            else if (e.key === 'Enter' && ui.sel !== null && !e.target.closest('button')) { play(); e.preventDefault(); }
        });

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
        } else render();
    }
    // テストから使う
    G.UI = { get st() { return st; }, render, play, selectCard, declare, answer, newGame };
    init();
})(window.G);
