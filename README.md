# 相棒と魔物の巣

NPC と協力している感じが味わえる、ブラウザで遊ぶゲーム。GitHub Pages で公開する。
NPCとプレイしているのに人とやっている感があるゲームを作りたい。
いままでプレイしたゲームの中では一番Civ6がNPC感が無かった（人間っぽかった）が、Civ6は好きではないし、ちょっとNPCが馬鹿な感じがする。

## 決まったこと

- ファンタジーの世界で、相棒の NPC と協力して魔物の本拠地を落とす、協力ターン制の戦略ゲーム
- 毎ターン相談してから、お互いに行動を決めて同時に動く
- 相棒はまず 1 人。NPC の頭脳はルールで作る（LLM は使わない）
- 1 回 5〜15 分。PC とスマホの両方で遊べる

詳しくは [docs/design.md](docs/design.md)。

## 遊び方

公開ページ: https://arata-a3.github.io/NpcCoopGame/

手元では `index.html` をブラウザで開く。

- 自分の兵を押して、光ったマスを押すと行き先が決まる。同じ兵をもう一度押すとその場に残る。
- 作る兵を選んで「行動を決定」。相棒のロゼッタと魔物も同時に動く。
- マスを長押し（PC は右クリック）か「合図」で、ロゼッタに頼みごとができる。提案には返事をする。
- 20 ターンのうちに魔物の巣の体力を 0 にすれば勝ち。どちらかの城が落ちたら負け。

## ファイル

- `js/data.js` 定数・マップ・兵の性能・相棒のセリフ
- `js/rules.js` ルール（移動・戦闘・収入・魔物の群れ）
- `js/ally.js` 相棒の頭脳
- `js/ui.js` 画面と操作、保存（localStorage のキー `npccoopgame`）
- `version.json` 版と変更の記録
- `sw.js` 電波がなくても遊べるように、ゲームのファイルを保存する（保存の名前は `npccoopgame-` で始める）
- `manifest.webmanifest`、`icon-192.png`、`icon-512.png`、`apple-touch-icon.png` ホーム画面に追加したときの名前とアイコン

## テスト

- `node tests/sw-check.js` サービスワーカーがファイルを保存し、電波なしで開き直しても遊べるかを確かめる
- `node tests/sim-node.js 30` 自動のプレイヤーで何試合も回し、勝ち負けや信頼の平均を出す
- `tests/ui-smoke.html` 画面を最後まで自動で遊び、例外・絵文字・括弧がないかを確かめる。
  `chrome --headless --allow-file-access-from-files --virtual-time-budget=120000 --dump-dom tests/ui-smoke.html`
