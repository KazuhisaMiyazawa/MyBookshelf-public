# MyBookshelf

日本十進分類法（NDC）で蔵書を整理するVueアプリです。管理版では書誌検索、登録、編集、読書メモの保存ができます。公開版では公開用に書き出した一覧を検索・閲覧できます。

## 管理版をローカルで動かす

Node.js 24 と npm を使用します。

```sh
npm ci
npm test
npm run build
npm start
```

既定では http://127.0.0.1:4173/ で動作します。以下の環境変数を起動時に指定できます。

| 変数 | 用途 |
| --- | --- |
| PORT | 待ち受けポート |
| DB_FILE | SQLiteファイルのパス。既定はプロジェクト内の books.sqlite |
| BOOKSHELF_LAN | 信頼できるLANでのみ使用するネットワークインターフェース名。省略時はローカル限定 |
| BOOKSHELF_HOST | LAN使用時に追加で受け付けるホスト名（ポートを除く） |

管理版にはログイン機能がありません。接続できる人は編集や削除もできるため、インターネットに直接公開しないでください。

## 公開本棚

[本棚を開く](https://kazuhisamiyazawa.github.io/MyBookshelf-public/)

ルートの `books.json` は公開データです。全冊の書誌・評価・所蔵状況・読書状況を含みます。読書メモと内部IDは書き出しません。データベースやバックアップはコミットしないでください。

管理環境では `node export-books.mjs` の出力を一時ファイルに保存し、正常終了後に差分がある場合だけ `books.json` を更新します。過去の書誌情報はGit履歴に残ります。

## 公開データの並び順

`books.json` は登録順（SQLiteの `rowid` 昇順）で1冊ずつ改行します。2冊目以降は行頭にカンマを置くため、末尾に追加しても前の本の行は変わりません。画面ではNDC番号、著者の読み仮名（未入力時は著者名）、タイトルの順に並べ替えます。

## GitHub Pages

main へのプッシュで GitHub Actions が Node.js 24 上で `npm ci`、`npm test`、`npm run build:public` を順に実行します。公開項目と型を検査してから `dist-public/` だけを配信します。手動実行も可能です。

## NDCデータの出典

日本図書館協会の[NDCデータ（NDC8版および9版）](https://www.jla.or.jp/committees/bunrui/ndc-data/)から、[ndc9.ttl](https://www.jla.or.jp/wp/wp-content/uploads/2025/06/ndc9.zip)（CC BY）の数字・小数点で表された12,180件を抽出して `ndc9.json` を作成しました。区切り記号を「・」に変更し、不使用の2番号は参照先を表示します。第9版で名称が見つからない場合は、直近の上位分類と「名称未収録」を表示します。
