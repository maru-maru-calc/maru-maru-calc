# まるまる電卓

**すうじをさわろう。**  
"まる"をさわって、動かして。式を見て、答えて。足し算から割り算、九九まで、数を見た目で感じる子ども向け計算あそびです。

[まるまる電卓をひらく](https://maru-maru-calc.github.io/)

![まるまる電卓。海の中で、まるが5つ入ったあわが、まるが8つ入ったうつわの上に浮かんでいる。](public/ogp/ja.jpg)

## まるまる電卓について

まるまる電卓は、答えだけを急がずに、数の変化をさわって発見するための計算あそびです。現在は、まるを動かして目標の数をつくる「まるまるモード」、式を見て数字で答える「でんたくモード」、筆算を順番に解く「筆算モード」の3つで遊べます。おとな向けの「パズル」もあります。

- まるをさわって、動かして、数を見た目で感じられます。
- 足し算、引き算、掛け算、割り算の4つのさわりかたで遊べます。
- でんたくモードでは、式を読んで答えたあとに、まるの動きで計算をたしかめられます。
- 九九は1の段から9の段まで、段ごとの練習とランダム練習に対応しています。
- まちがえた時も、まるの動きから何が起きたかを見つけられます。
- 親子であそぶなら、3歳ごろからを想定しています。
- Webで遊べるほか、将来的にアプリ版としての展開も見据えています。

## 遊び方

### まるまるモード

まると計算記号を組み合わせて、ステージごとの目標の数をつくります。足し算、引き算、掛け算、割り算、複数の記号を組み合わせた問題で遊べます。

### でんたくモード

画面に出た式を見て、数字キーで答えます。答えたあとに、まるが動いて計算の流れを見せます。九九、四則演算、複数の記号を使った問題に対応しています。

### 筆算モード

一の位、十の位のように、筆算の順番を見ながら答えます。最後に、まるの動きで計算をたしかめられます。

### パズル（おとな向け）

"あわ"を全部つかって、ぴったりの数をつくります。答えは1通りだけで、ことばはひとつも出てきません。100問と「1分チャレンジ」があります。

## 公開ページ

https://maru-maru-calc.github.io/

## 開発

このプロジェクトは Expo Router / React Native Web で作っています。

```bash
npm install
npm run web
```

主なコマンド:

```bash
npm run typecheck
npm run test
npm run e2e
npm run export:web
```

## GitHub Pages

`main` ブランチへpushすると、GitHub ActionsでWeb版をエクスポートしてGitHub Pagesへデプロイします。リポジトリの名前 `maru-maru-calc.github.io` が、そのまま公開のアドレスになっています。名前を変えるとアドレスも変わるので、変えないでください。

Web版はホーム画面に追加でき(`public/manifest.webmanifest`)、一度開けばオフラインでも遊べます。オフライン用のService Worker(`dist/sw.js`)は `scripts/service-worker.js` をもとに `npm run export:web` の最後で生成します。BGMは容量が大きいためオフライン保存の対象外で、オフライン時はBGMなしになります。

### アドレスと、検索・共有での見え方

Web版は1ページ構成(SPA)ですが、検索エンジンや SNS は、配信された HTML をそのまま(アプリを動かさずに)読みます。そこで `npm run export:web` の最後に、`scripts/write-pages.mjs` がページごとの HTML を書き出します。題名、説明、共有カードの言葉はすべて `src/site/pages.mjs` に書いてあり、アプリの中でページを移ったときも同じものが使われます(`src/site/page-head.ts`)。

| アドレス | 中身 |
| --- | --- |
| `/` | トップページ。見る人のブラウザの言語で出ます |
| `/ja` `/en` `/zh-hans` `/zh-hant` `/ko` `/de` | 言語ごとのトップページ。ページの下のリンクからも移れます。以前の `/?lang=en` もここへ案内します |
| `/play` | あそぶ画面(PC ではスマホの枠つき、スマホでは `/game` へ) |
| `/puzzle` | パズル。だれかが作ったパズルは `/puzzle?m=…` |
| `/p/46` | パズルの 46 番。SNS に貼ると、その問題の絵がカードに出ます |

- スマホの共有ボタンは、開いているアドレスではなく、ページの中の `rel="canonical"` のアドレスを送ります。ページを足すときは `src/site/pages.mjs` に書き足して、そのページのアドレスが入るようにしてください。
- ないアドレスには `404.html` が返り、アプリが「ページが見つかりません」を出します。`/EN` や `/puzzle.html` のような書き方のちがいだけなら、本来のページへ案内します。
- 検索エンジン向けの一覧は `dist/sitemap.xml` で、その場所を `dist/robots.txt` が教えます。
- 2026年の終わりまで、サイトは `/maru-maru-calc/` の下にありました。前に貼られたリンクが切れないように、`scripts/write-old-addresses.mjs` が前のアドレスすべてに、同じページへ案内するページを書き出します。`public/maru-maru-calc/` にあるのは、前のアドレスのためだけのファイルです(以前の共有カードの絵と、前のオフライン保存を片づける Service Worker)。

絵は、あらかじめ作ってリポジトリに入れてあります。**元になるものを変えたら、作り直してコミットしてください。**

```sh
npm run make:puzzle-cards   # パズルの内容やカードの描き方を変えたとき。public/ogp/puzzle-*.jpg(忘れると npm run test が落ちて知らせます)
npm run make:site-pictures  # タブのアイコン、iPhone のホーム画面のアイコン、トップページの共有カード。public/favicon.*、apple-touch-icon.png、ogp/<言語>.jpg
```

`make:site-pictures` のあとは、アイコンなら `scripts/write-pages.mjs` の `ICON_VERSION`、カードなら `src/site/pages.mjs` の `CARD_VERSION` を 1 つ上げます。ブラウザや SNS は、同じアドレスの絵を長く覚えているためです。Android などで使うアプリのアイコン(`public/icons/`)の元の絵は `assets/icon-marumaru.svg` です。

書き出した結果は、次で GitHub Pages と同じように配信して確かめられます。

```sh
npm run export:web
python3 scripts/serve-spa.py
```

## YouTube 向けビルド(パズルだけ)

大人用パズル(`/puzzle`)だけを、YouTube のゲーム(Playables)に載せられる形で書き出せます。

```sh
npm run export:youtube
```

`dist-youtube/` にできるのがアップロード用の一式です(`dist-youtube-raw/` は途中の出力)。

- 入口は `src/youtube/entry.tsx` です。ルーターも学習アプリも入りません。どちらのアプリを作るかは `metro.config.js` が、ファイルの場所の書き方は `app.config.js` が決めます
- セーブ・一時停止・音のオン/オフは YouTube の SDK に従います(`src/youtube/youtube-host.ts`)。ブラウザの保存領域は使いません
- `scripts/build-youtube.js` が、YouTube の決まり(SDK を最初に読む、パスは相対、ファイル名に使える文字、容量)を確かめ、破っていれば失敗します

## ライセンス

現時点ではライセンス未定です。無断での再配布や商用利用はしないでください。
