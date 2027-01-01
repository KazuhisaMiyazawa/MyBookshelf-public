# MyBookshelf

日本十進分類法（NDC）で蔵書を整理するVueアプリです。管理版では書誌検索、登録、編集、読書メモの保存ができます。公開版では公開用に書き出した一覧を検索・閲覧できます。

管理版、GitHub Pagesの公開版、Piの運用スクリプトをこのリポジトリで管理します。[設計図](MyBookshelf-UML.md) に画面・API・データ構造・定期処理をまとめています。

## 読書状況

登録・編集画面で「積読」または「読了」を選択します。新規登録時と読書状況が未設定の本は積読です。管理版と公開版の一覧では、積読のタイトルを灰色、読了のタイトルを黒色で表示します。

## 蔵書を検索する

- 一覧にはタイトル・著者・出版日を1冊1行で表示します。並び順はNDC番号、著者の読み仮名、タイトルの順です。未分類の本は末尾に並びます。
- NDCツリーで分類を選ぶと、下位分類を展開して一覧を絞り込みます。ツリーの冊数は下位分類を含む総数です。「この番号のみ」を選ぶと、その番号に直接登録した本だけを表示します。
- 検索欄はタイトル・著者・ISBN・ASIN・分類番号・分類名の部分一致に対応します。一覧の分類見出しには、絞り込み後の冊数を表示します。

## 管理版で本を登録する

1. 「本を登録」を開き、「キーワード検索」にISBN、タイトル、著者名のいずれかを入力します。タイトルと著者を組み合わせる場合は `坊っちゃん 夏目` のようにスペースで区切ります。最後の語を著者、それ以前をタイトルとしてAND検索します。
2. 出版社・出版日・ISBNで版を確認し、候補を選びます。キーワード検索は1ページ20件までで、AND検索の一致件数はページ単位です。
3. 取得した書誌情報を確認し、NDC分類を選びます。紙の本・電子版・図書館貸出、評価、読書メモを設定して保存します。タイトルだけでも登録できます。入力済みのISBNは重複登録できません。

書誌検索には[国立国会図書館サーチ](https://ndlsearch.ndl.go.jp/)を使います。ISBNで取得できない場合は[Open Library](https://openlibrary.org/)、次にISBN-10へ変換できる場合は国立国会図書館サーチの順で照会します。ASINは取得できた場合のみ反映します。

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

公開する12項目は `title`、`author`、`authorKana`、`isbn`、`asin`、`date`、`ndc`、`rating`、`ebook`、`paper`、`loan`、`isRead` です。

管理環境では `node export-books.mjs` の出力を一時ファイルに保存し、正常終了後に差分がある場合だけ `books.json` を更新します。過去の書誌情報はGit履歴に残ります。

## 公開データの並び順

`books.json` は登録順（SQLiteの `rowid` 昇順）で1冊ずつ改行します。2冊目以降は行頭にカンマを置くため、末尾に追加しても前の本の行は変わりません。画面ではNDC番号、著者の読み仮名（未入力時は著者名）、タイトルの順に並べ替えます。

## GitHub Pages

main へのプッシュで GitHub Actions が Node.js 24 上で `npm ci`、`npm test`、`npm run build:public` を順に実行します。公開項目と型を検査してから `dist-public/` だけを配信します。手動実行も可能です。

## Raspberry Piでの運用

### 配置

1. 開発機で `npm ci`、`npm test`、`npm run build:private` を実行します。Piの作業ディレクトリに `pi.conf.example`、`dist/`、`server.mjs`、`export-books.mjs`、`start.sh`、`node-run.sh`、`publish-github.sh`、`backup-dropbox.sh` を配置します。Pi上でnpmは不要です。
2. Pi上で `pi.conf.example` を `pi.conf` としてコピーし、所有者だけが読み書きできるようにします。シェルから読み込むファイルなので、信頼できる設定だけを記入します。秘密鍵とrcloneの認証情報は別に保管します。
3. `/bin/sh ./start.sh` で起動します。管理版の原本は同じディレクトリの `books.sqlite` です。HTTPの4173番で、指定したLANインターフェースのIPv4サブネットとIPv6リンクローカルからの接続を受け付けます。
4. 画面更新時は `dist/assets/` を先に転送し、続いて `dist/index.html` を置き換えます。サーバー変更時は再起動します。公開リポジトリへのプッシュだけではPiのコードは変わりません。

| pi.conf の設定 | 用途 |
|---|---|
| `NODE_RUNNER` | `node:sqlite` が使えるNode.jsか、引数をそのまま渡す起動スクリプトの絶対パス |
| `BOOKSHELF_LAN`、`BOOKSHELF_HOST` | 接続を許可するLANインターフェースと任意の追加ホスト名 |
| `PUBLISH_REPO`、`PUBLISH_KEY` | 公開リポジトリのSSH URLと書き込み用Deploy keyの秘密鍵パス。GitHubのホスト鍵は事前に確認してknown_hostsに登録 |
| `PUBLISH_NAME`、`PUBLISH_EMAIL` | 公開コミットの作成者名とメールアドレス |
| `BACKUP_REMOTE`、`RCLONE_BIN` | 認証済みのDropboxリモートの専用フォルダとrcloneの絶対パス |

### 定期実行

Linuxのユーザーcrontabの例です。時刻はPiのローカル時刻（日本時間）です。配置先に合わせてパスを変更してください。

```cron
* * * * * /bin/sh "$HOME/MyBookshelf/start.sh"
0 3 * * * /bin/bash "$HOME/MyBookshelf/backup-dropbox.sh" >> "$HOME/MyBookshelf/backup.log" 2>&1
15 3 * * * /bin/bash "$HOME/MyBookshelf/publish-github.sh" >> "$HOME/MyBookshelf/publish.log" 2>&1
```

- 毎分、`start.sh` が `flock` で二重起動を防いでサーバーを起動します。
- 03:00に `backup-dropbox.sh` がPython 3のSQLiteバックアップ機能で読書メモを含むDB全体を複製し、`books_YYYY-MM-DD.sqlite` として保存します。読み戻してバイト一致と整合性を検証し、もう1日分も検証してから直近2日分を残します。当日分は上書きしません。検証失敗時に古い世代は削除しません。
- 03:15に `publish-github.sh` が一時ディレクトリに公開リポジトリを取得し、差分があるときだけ `books.json` をプッシュします。手動更新も同じスクリプトを使います。

### 復元

Gitの公開データには読書メモがありません。Dropboxから復元する際は次の手順を使います。

1. Piの配置先で `. ./pi.conf` を実行し、 `"$RCLONE_BIN" lsf "${BACKUP_REMOTE}"` を実行し、復元する日付のファイル名を確認します。
2. `"$RCLONE_BIN" copyto "${BACKUP_REMOTE}/ファイル名" ~/MyBookshelf/backup/restore.sqlite --immutable` で取り出します。`ファイル名` は手順1の名前に置き換え、保存先には未使用のパスを指定します。
3. 復元用ファイルで `PRAGMA integrity_check` の結果が `ok` であることと、`SELECT COUNT(*) FROM books` の冊数を確認します。
4. Piの定期実行3件を一時停止し、実行中のバックアップと公開処理が終了してからサーバーを停止します。現在の `books.sqlite` と同名の付随ファイルを別ディレクトリに退避し、復元用ファイルを `~/MyBookshelf/books.sqlite` に配置します。
5. `/bin/sh ~/MyBookshelf/start.sh` で起動し、管理版の冊数と書籍の内容を確認してから定期実行を再開します。次回の公開処理で復元後の蔵書が公開版に反映されます。

## NDCデータの出典

日本図書館協会の[NDCデータ（NDC8版および9版）](https://www.jla.or.jp/committees/bunrui/ndc-data/)から、[ndc9.ttl](https://www.jla.or.jp/wp/wp-content/uploads/2025/06/ndc9.zip)（CC BY）の数字・小数点で表された12,180件を抽出して `ndc9.json` を作成しました。区切り記号を「・」に変更し、不使用の2番号は参照先を表示します。

[日本図書館協会のNDC第10版改訂箇所一覧（0類）](https://www.jla.or.jp/wp/wp-content/uploads/2025/06/NDC10_rev_list_0.pdf)をもとに、`ndc.ts` で「007.6079 情報処理技術者試験」を補っています。分類名が見つからない場合は、直近の上位分類と「名称未収録」を表示します。
