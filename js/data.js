'use strict';
// ゲームの定数・マップ・兵の性能・相棒のセリフ
window.G = window.G || {};
(function (G) {
    G.APP_VERSION = '0.1';
    G.SAVE_KEY = 'npccoopgame';
    G.W = 9;
    G.H = 10;
    G.MAX_TURN = 20;
    G.CASTLE_HP = 20;
    G.BASE_HP = 16;
    G.BASE_ATK = 3;
    G.VISION = 2;
    G.TILE_INCOME = 2;
    G.MAX_UNITS = 6;
    G.CASTLE_HEAL = 3;
    G.WAVE_EVERY = 4;

    // M: 山 / F: 森 / v: 村 / g: 鉱山 / P: 自分の城 / A: 相棒の城 / B: 魔物の巣
    G.MAP_ROWS = [
        'MF.....FM',
        'F...B...F',
        '..g...g..',
        '.F.....F.',
        'v..F.F..v',
        '..F...F..',
        'M...v...M',
        '.g.F.F.g.',
        '..P...A..',
        'F.......F',
    ];

    G.UNITS = {
        sword: { name: '剣士', hp: 10, atk: 4, def: 1, mv: 1, rng: 1, cost: { food: 3, gold: 0 }, note: '硬くて前に立てる' },
        archer: { name: '弓兵', hp: 6, atk: 3, def: 0, mv: 1, rng: 2, cost: { food: 2, gold: 2 }, note: '2 マス先まで攻撃できる' },
        cav: { name: '騎兵', hp: 8, atk: 4, def: 0, mv: 2, rng: 1, cost: { food: 2, gold: 3 }, note: '2 マス動ける' },
        goblin: { name: 'ゴブリン', hp: 5, atk: 2, def: 0, mv: 1, rng: 1 },
        orc: { name: 'オーク', hp: 9, atk: 3, def: 1, mv: 1, rng: 1 },
        troll: { name: 'トロル', hp: 14, atk: 4, def: 1, mv: 1, rng: 1 },
    };
    G.BUILDABLE = ['sword', 'archer', 'cav'];

    G.ALLY_NAME = 'エルク';

    // 相棒のセリフ。{place} {n} {kind} {res} を置き換える
    G.LINES = {
        open_first: ['はじめまして。騎士のエルクだ。一緒に魔物の巣を落とそう。困ったら合図して。'],
        open_win: ['また組めて嬉しい。前回みたいにいこう。', 'また君とか。心強いよ。'],
        open_loss: ['前回は悔しかったね。今度こそ巣を落とそう。'],
        open_cold: ['……今回は、ちゃんと約束を守ってくれるよね？'],
        open_normal: ['また会ったね。今回もよろしく。'],

        intent_capture: ['{place}を取りに行く。', '{place}をもらっておくね。', 'まずは{place}を押さえる。'],
        intent_defend: ['城に魔物が近づいてる。守りを固める。', '{place}の魔物を止めに行く。'],
        intent_help: ['{place}に手を貸しに行く。', 'そっちを手伝う。{place}に向かう。'],
        intent_helpPromise: ['約束どおり、{place}に向かう。'],
        intent_stage: ['攻める準備をする。{place}に集まるね。', '約束の攻撃に向けて、{place}で待つ。'],
        intent_attack: ['魔物の巣を攻める。', '今がチャンスだと思う。巣を叩きに行く。'],
        intent_attackJoint: ['約束の時だ。巣を攻めよう！', '行こう、一緒に巣を落とす！'],
        intent_guard: ['しばらく城のまわりを見張る。', 'いったん様子を見る。'],
        intent_retreat: ['兵が傷ついた。いったん城に下げる。'],

        complement_aggro: ['君が前に出てくれてるから、私は後ろを固めるよ。'],
        complement_turtle: ['君が守りを固めてくれるなら、私が前に出る。'],

        ping_help_ok: ['わかった、{place}に向かう。', '任せて。{place}に行く。'],
        ping_help_far: ['了解。少し遠いから、着くまで{n}ターンかかる。'],
        ping_help_busy: ['ごめん、城に魔物が来てて今は動けない。', '今は自分の城で手一杯なんだ。少し待って。'],
        ping_help_trust: ['……前も約束を守ってくれなかったよね。今回は自分の城を優先する。'],
        ping_help_nounit: ['送れる兵がいないんだ。次に作ったら向かう。'],
        ping_mine: ['助かる。じゃあ{place}は君に任せる。', '了解。そっちは任せた。'],
        ping_danger: ['ありがとう、気をつける。', '了解。{place}には気をつける。'],
        ping_attack_ok: ['乗った。{n}ターン後に巣を攻めよう。'],
        ping_attack_counter: ['今は数が足りない。{n}ターン後でどう？'],
        ping_attack_dup: ['うん、もう約束してるよね。あと{n}ターンだ。'],

        prop_joint: ['そろそろ攻めどきだと思う。{n}ターン後に、一緒に巣を攻めない？'],
        prop_cover: ['これから前に出るから、{place}を少し見ててくれない？'],
        prop_coverVillage: ['{place}に魔物が向かってる。君の方が近いから、頼める？'],
        prop_resource: ['{res}が足りなくて兵が作れない。{n}つ分けてくれない？'],
        prop_offerHelp: ['そっちの城、大丈夫？手を貸そうか？'],

        ans_joint_yes: ['よし、決まり。{n}ターン後に巣の前で会おう。'],
        ans_joint_no: ['わかった。準備ができたら言って。'],
        ans_cover_yes: ['ありがとう、安心して前に出られる。'],
        ans_cover_no: ['そっか、じゃあ自分で何とかする。', '了解。無理はしないで。'],
        ans_res_yes: ['ありがとう、助かる！すぐ兵を作る。'],
        ans_res_no: ['わかった。何とかやりくりする。'],
        ans_offer_yes: ['すぐ向かう。もう少し耐えて。'],
        ans_offer_no: ['了解。危なくなったら呼んで。'],
        ans_counter_no: ['了解。じゃあ、またの機会に。'],
        no_reply: ['返事がなかったから、今回はなしで動くね。'],

        kept_cover: ['{place}、ちゃんと見ててくれたね。ありがとう。'],
        broken_cover: ['{place}、任せたのに誰もいなかった……。'],
        kept_joint: ['来てくれた！このまま押し切ろう。', '息ぴったりだね。'],
        broken_joint: ['……来なかったね。一人で巣の前に立つのは怖かったよ。'],
        late_joint: ['ごめん、約束の場所に間に合わなかった。'],
        help_arrived: ['着いた。ここは任せて。'],
        help_late: ['ごめん、{place}に間に合わなかった。'],
        thanks: ['助かった、ありがとう！', 'いい援護だった。'],
        lost_unit: ['ごめん、{kind}がやられた。'],
        lesson_alone: ['一人で前に出すぎた。次からは二人で動く。'],
        lesson_castle: ['城を空けすぎた。次からは誰か残しておく。'],
        captured: ['{place}を取った。', '{place}、確保。'],
        castle_hit: ['城が攻撃されてる！'],
        report: ['{place}に魔物が{n}体いる。そっちに向かってるかも。', '{place}で魔物を{n}体見た。気をつけて。'],
        base_low: ['巣がだいぶ弱ってる。あと少しだ！'],
        gift_thanks: ['いいの？ありがとう。大事に使う。'],
        gift_needed: ['ちょうど困ってたんだ。ありがとう！'],
        req_give: ['いいよ。{res}を{n}つ渡す。'],
        req_no: ['ごめん、今はこっちも余裕がない。'],
        req_cold: ['……今はちょっと渡せない。'],

        end_win_high: ['やったね！君とならまた組みたい。'],
        end_win_low: ['勝てた。……でも、次はもう少し息を合わせたいな。'],
        end_lose_high: ['負けちゃったけど、君と戦えてよかった。次こそ。'],
        end_lose_low: ['……次は、もう少し頼ってほしいな。'],
        end_timeup: ['時間切れか。あと少しだったのに。'],
    };

    G.RES_NAME = { food: '食料', gold: '金' };

    G.moodLabel = function (trust) {
        if (trust >= 80) return 'とても良い';
        if (trust >= 60) return '良い';
        if (trust >= 40) return 'ふつう';
        if (trust >= 20) return 'ぎこちない';
        return '冷えている';
    };
})(window.G);
