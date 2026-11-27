# Code Snippets

Standard Notes 用の、コードを保存するエディタプラグイン。1 つのノートに 1 つのコードを置く。

## 機能

- ハイライト: 選んだ言語でコードをハイライトする（CodeMirror 6。143 言語）。色は SN のテーマに合わせて変わる。
- 言語の選択: バーの右端の一覧で選ぶ。言語はノートごとに覚え、他の端末にも同期する。言語ごとのハイライトの処理は、初めて使うときに読み込む。
- 言語の自動推定: 言語を選んでいない（Plain text の）空のノートにコードを貼り付けると、言語を推して設定する。1 行目のシバン（`#!/usr/bin/env python3` など）があればそれで決め、なければ highlight.js の自動判定の候補を、CodeMirror のパーサーでエラーなく読めるかで確かめて選ぶ。確かでなければ Plain text のまま。言語を選んだノートでは推定しない。
- 全部コピー: バーの左端のボタンで、コードの全体をクリップボードに写す。ロック中もできる。
- 貼り付け: 全部コピーの隣のボタンで、クリップボードの内容をカーソルの位置に貼り付ける。使える環境は限られる（既知の制約）。
- エディタ: 行番号、括弧の対応の表示と自動で閉じる、字下げ（Tab / Shift+Tab）、折りたたみ。長い行は折り返さず、横にスクロールする。
- 検索・置換: Mod-F か、バーの検索のボタンで開く。画面の外の部分も探せる。
- バーのボタン: 全部コピー、貼り付け、元に戻す、やり直し、字下げ解除、字下げ（スマホのキーボードにない Ctrl+Z や Tab の代わり）、検索。
- 概要: バーの下の欄に書いた文を、ノート一覧に出す。概要が空なら、コードの先頭を 1 行にまとめて出す。
- ロックしたノートは読み取り専用になる（貼り付けも、言語と概要の変更もできない）。

## ノートの中身

- 本文（`text`）にはコードだけを置く。ほかのエディタで開いても、コードがそのまま読める。
- 言語は本文の外、ノートの `appData[<エディタの identifier>].language` に、言語の名前（`@codemirror/language-data` の `name`。例 `Python`）で置く。言語を選んでいないノートは Plain text になる。
- 概要も本文の外、同じ場所の `summary` に置く。ノート一覧の文（`preview_plain`）は、保存のたびに概要（なければコードの先頭）から作り直す。

## 既知の制約

- 改行は LF にそろえる。CRLF のノートは、全部コピーでは LF で写り、一度編集すると本文全体が LF で保存される（CodeMirror は改行の種類を 1 つにして持つ。CRLF に固定すると、LF の混じったノートが崩れる）。
- このプラグインの一覧にない言語名（新しい版で増えた言語など）が保存されたノートは Plain text と表示し、保存された名前は書き換えない。その状態で Plain text を選び直しても保存は変わらない。Plain text にするには、別の言語を選んでから Plain text に戻す。
- 貼り付けのボタンは、Web の Chrome / Edge、デスクトップ版、Android 版では出ない。SN がプラグインの iframe にクリップボードの読み取りを許していない（`allow="clipboard-read"` がない）ため、これらの環境では読めない。Firefox・Safari・iOS 版では出て、押すとブラウザの確認が出る（実機では未確認）。キーボードの Ctrl+V（⌘V）と長押しのメニューの貼り付けは、どの環境でも使える。
- 言語の自動推定で推せるのは、よく使う次の言語だけ（Python、JavaScript、TypeScript、Java、C#、C、C++、Go、Rust、Kotlin、PHP、Ruby、Shell、SQL、JSON、YAML、HTML、XML、CSS、Markdown）。間違えると保存されて同期されるので、迷ったら推さない作りにしている。自作の 190 件（コード 175 件、コードでない文 15 件）で測ると、正しく推したのが 131 件、推さなかったのが 52 件、間違えたのが 7 件だった。間違えたのは、Java を C#（2 件）、SQL を C、Markdown を Ruby、ログやスタックトレースなどのコードでない文を Shell・SQL・PHP（3 件）。C と C++ は同じハイライトなので、取り違えても見た目は変わらない。短いコードや 1 行だけのコードは、推さないことが多い。この数字は 3〜25 行ほどの短いコードでのもの。長いコードは先頭の 3,000 文字だけで推す。推さなかったり間違えたりしたら、言語の一覧で選ぶ。
- 言語の自動推定をするのは、空のノートに貼り付けたときだけ。手で Plain text を選んだノートと、言語を選んでいないノートを区別できないため（どちらも言語の値がない）、空でないノートで推すと、Plain text を選んだ後の貼り付けで言語が変わってしまう。
- 概要は SN の検索では見つからない。SN の検索はノートのタイトルと本文（`text`）だけを見る。
- 言語の保存が同期を経ても残ることは、実機の Standard Notes ではまだ確かめていない（SN のコードの読解と開発ハーネスでだけ確認）。

## 導入

**デスクトップ版かモバイル版で導入する。Web 版（app.standardnotes.com）からは導入できない。**
導入したプラグインはアカウントで同期されるので、そのあとは Web 版でも使える。

1. デスクトップ版かモバイル版で Preferences > Plugins > Install Custom Plugin を開く。
2. 公開先の `ext.json` の URL（例: `https://<user>.github.io/sn-code/ext.json`）を貼り、確認画面で Install する。
3. ノートのエディタ選択メニューから「Code Snippets」を選ぶ。

上の手順で "Error downloading package details" と表示されたら、2 で URL の代わりに公開先の `install-code.txt` の中身を貼る。
これは ext.json を data: URL にして base64 化したもので、ネットワーク越しに ext.json を取得しない。
Web 版で導入できない理由は [sn-markdown の README](https://github.com/yuzneri/sn-markdown#導入) と同じ。

## 開発

Node.js 22.12 以上が必要。

```sh
npm install
npm run dev      # http://localhost:5173/dev/harness.html を開く
npm test
npm run typecheck
```

`dev/harness.html` は Standard Notes の親アプリの代役で、プラグインを SN と同じ sandbox 属性の iframe で読み込む。
ノートの読み込みと保存、同期エコー、他端末からの本文と言語の変更、ロック、テーマを SN なしで確認できる。
`?src=<URL>` を付けると、ビルド済みのプラグインを読み込める（例: `npm run build && npx vite preview` のあと `?src=http://localhost:4173/index.html`）。

## ビルドと配布物

```sh
npm run build
PLUGIN_URL=https://<user>.github.io/<repo>/ npm run package
```

`dist/` に次のファイルができる。

| ファイル | 用途 |
|---|---|
| `index.html`, `assets/` | プラグイン本体（`url` で iframe に読み込まれる） |
| `ext.json` | マニフェスト |
| `latest.zip` | デスクトップ版がダウンロードしてローカルで配信する本体 |
| `install-code.txt` | ext.json を data: URL にして base64 化したもの |

main ブランチへの push で、`.github/workflows/deploy.yml` が GitHub Pages にデプロイする（リポジトリの Settings > Pages で Source を GitHub Actions にしておく）。

## ライセンス

MIT
