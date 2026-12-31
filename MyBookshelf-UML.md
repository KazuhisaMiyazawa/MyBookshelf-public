# MyBookshelf 設計図

蔵書の原本は自宅のRaspberry Piにある `books.sqlite` です。Piは毎日、日本時間の **03:00に読書メモを含むDB全体をDropboxへ保存**し、**03:15に公開用の12項目をGitHubへ送信**します。両処理は独立して動作します。操作・配置・復元手順は[README](README.md)を参照してください。

## 01　システム構成図

```mermaid
flowchart TB
 Home["自宅LANのブラウザ<br/>閲覧・登録・編集・削除"]
 subgraph Pi["Raspberry Pi 4"]
  Start["cron 毎分<br/>start.sh → node-run.sh"] -->|flock で二重起動を防止| S["server.mjs<br/>Node.js 22"]
  S -->|画面を読み込み| UI["dist/"]
  S <-->|蔵書の読み書き| DB[("books.sqlite")]
  DB -->|03:00 全項目| Backup["backup-dropbox.sh"]
  DB -->|03:15 公開項目のみ| Publish["publish-github.sh<br/>export-books.mjs"]
 end
 Home <-->|HTTP 4173| S
 S <-->|書誌検索| External["国立国会図書館サーチ<br/>Open Library"]
 Backup -->|rclone| Dropbox[("Dropbox<br/>直近2日分のSQLite")]
 Publish -->|SSH で books.json を更新| Repo["MyBookshelf-public<br/>main"]
 Repo --> Pages["GitHub Pages"]
 Pages -->|HTTPS| Reader["公開版のブラウザ<br/>閲覧・検索"]
```

## 02　画面のビルドと配信

自宅版はMacで、公開版はGitHub Actionsでビルドします。画面の配置と、Piが毎日行う蔵書データの更新は別の処理です。

```mermaid
flowchart TB
 subgraph Mac["Mac ・ MyBookshelf-public の作業コピー"]
  Shared["Shelf.vue・shelf.ts・ndc.ts・ndc9.json<br/>一覧・検索・NDCツリー・冊数集計"]
  Shared --> A["App.vue<br/>書誌検索・NdcPicker.vue・編集"]
  Shared --> P["Public.vue<br/>一覧・詳細表示"]
  A -->|npm run build:private| D["dist/"]
 end
 P -->|main にプッシュ| Repo["公開リポジトリ MyBookshelf-public"]
 D -->|転送| Pi["Pi の server.mjs"]
 Repo -->|main の更新| CI["GitHub Actions<br/>テスト・ビルド・JSON検査"]
 CI -->|dist-public/| Pages["GitHub Pages"]
 Pi -->|画面と /api/books| Home["自宅版"]
 Pages -->|画面と books.json| Public["公開版"]
```

両版ともブラウザでNDC番号、著者の読み仮名、タイトルの順に並べます。分類ツリーには下位分類を含む総冊数、一覧の分類見出しには絞り込み後の冊数を表示します。

## 03　書籍登録のシーケンス図

検索から保存までの流れです。手入力では検索を省略できます。NDLは国立国会図書館サーチです。ASINを取得できなくても保存できます。

```mermaid
sequenceDiagram
autonumber
actor U as 利用者
participant V as Vue 画面
participant S as server.mjs
participant N as NDL
participant O as Open Library
participant D as SQLite
opt 書誌検索を使う場合
U->>V: 検索語を入力
alt ISBN
 V->>S: GET /api/isbn
 S->>N: ISBN-13
 N-->>S: 検索結果
 S-->>V: XML を返す
 opt 取得失敗・該当なし
  V->>S: GET /api/isbn（source=ol）
  S->>O: ISBN で照会
  O-->>S: 検索結果
  S-->>V: JSON を返す
  opt 未取得かつ ISBN-10 に変換可能
   V->>S: ISBN-10 で再検索
   S->>N: ISBN-10
   N-->>S: 検索結果
   S-->>V: XML を返す
  end
 end
else 書名・著者
 V->>S: GET /api/search
 S->>N: 単語検索または書名・著者の AND 検索
 N-->>S: 検索結果
 S-->>V: XML を返す
 V->>V: 候補の絞り込み・並べ替え
end
V-->>U: 候補を一覧表示
U->>V: 版を選択
V->>V: 書誌情報を反映
opt NDL 候補で ISBN あり・ASIN 不明
 V->>S: 同じ ISBN で照会
 S->>O: 識別子の確認
 O-->>S: 書誌情報
 S-->>V: ASIN が確認できれば反映
end
end
U->>V: 書誌を確認し、必要に応じてNDCを選択
U->>V: 読書状況・評価・所蔵・メモを確認して保存
V->>S: POST /api/books
S->>D: UUID を付けて INSERT
alt 登録成功
 D-->>S: 完了
 S-->>V: 保存した Book
 V-->>U: 一覧と分類別の冊数を更新
else ISBN の重複
 D-->>S: 一意制約エラー
 S-->>V: HTTP 400
 V-->>U: 入力を残してエラー表示
end

```

自宅版の蔵書APIは `/api/books` です。一覧取得はGET、登録と編集はPOST、削除はDELETEです。POSTではIDが空なら新規登録、IDがあれば該当行を更新します。

## 04　書籍の型と保存形式

`Book` は自宅版の書籍、`Hit` は書誌検索の候補です。図の継承矢印は型の構造上の関係を表します。`BooksRow`、`Category`、`PublicRecord` はそれぞれSQLiteの行、NDC辞書の項目、公開JSONの1冊分を表す図上の名前です。

```mermaid
classDiagram
direction LR
class Hit {
 <<TypeScript>>
 +string title
 +string author
 +string authorKana
 +string isbn
 +string asin
 +string date
 +string ndc
 +string publisher
}
class ShelfBook {
 <<TypeScript>>
 +string id
 +string title
 +string author
 +string authorKana
 +string isbn
 +string asin
 +string date
 +string ndc
 +number rating
 +boolean ebook
 +boolean paper
 +boolean loan
 +boolean isRead
}
class Book {
 <<TypeScript>>
 +string memo
}
class PublicRecord {
 <<JSON>>
 +string title
 +string author
 +string authorKana
 +string isbn
 +string asin
 +string date
 +string ndc
 +number rating
 +boolean ebook
 +boolean paper
 +boolean loan
 +boolean isRead
}
class BooksRow {
 <<SQLite>>
 +TEXT id
 +TEXT data
}
class Category {
 <<Dictionary>>
 +string code
 +string name
}
ShelfBook <|-- Book : 共通項目にメモを追加
Book ..> PublicRecord : 公開する12項目を抽出
PublicRecord ..> ShelfBook : ブラウザで一時IDを付与
Hit ..> Book : 候補から転記
BooksRow "1" *-- "1" Book : data に JSON で格納
ShelfBook "0..*" --> "0..1" Category : ndc で名称を参照

```

SQLiteの `books.id` は主キーで、`books.data` にはIDと読書メモを含む書籍全体をJSON文字列で保存します。空でないISBNは一意です。出版社は検索候補にのみ含まれます。

## 05　GitHub Pagesへの公開

`publish-github.sh` は公開リポジトリ専用のDeploy key（秘密鍵のパスは `pi.conf` の `PUBLISH_KEY`）を使います。公開版はPiに接続しません。

```mermaid
sequenceDiagram
 participant C as Piのcron
 participant P as publish-github.sh
 participant E as export-books.mjs
 participant D as SQLite
 participant G as MyBookshelf-public
 participant H as GitHub Pages
 actor R as 閲覧者
 C->>P: 毎日 03:15
 P->>P: flockで実行権を取得
 P->>E: Node.jsで実行
 E->>D: 読み取り専用で全件取得
 D-->>E: 書籍データ
 E->>E: 公開12項目を抽出し型と値を検査
 alt 検査成功
  E-->>P: 一時ファイルにJSONを出力
  P->>G: mainを一時ディレクトリに取得
  G-->>P: 最新の公開ファイル
  P->>P: books.jsonを置換して差分を確認
  alt 変更あり
   P->>G: books.jsonだけをコミットしてプッシュ
   G->>H: Actionsで検証・ビルドした画面とJSONを配信
  else 変更なし
   P->>P: unchangedを記録
  end
 else 検査失敗
  E-->>P: エラー終了
  P->>P: プッシュせず終了
 end
 R->>H: 公開本棚を開く
 H-->>R: HTML・JavaScript・CSS
 R->>H: GET books.json
 H-->>R: 読書メモと内部IDを除いた蔵書
```

公開済みの情報は、本を削除した後も公開リポジトリのGit履歴に残ります。

## 06　Dropboxへのバックアップ

`backup-dropbox.sh` はPython 3のSQLiteバックアップ機能で稼働中のDBを複製します。保存先は `${BACKUP_REMOTE}/books_YYYY-MM-DD.sqlite` です。

```mermaid
sequenceDiagram
 participant C as Piのcron
 participant B as backup-dropbox.sh
 participant D as SQLite
 participant R as Dropbox（rclone経由）
 C->>B: 毎日 03:00
 B->>B: flockで実行権を取得
 B->>D: 読み取り専用で開き、一時DBに複製
 D-->>B: 読書メモを含む全データ
 B->>B: integrity_checkと冊数確認
 B->>R: 保存済みの日付を取得
 opt 当日分がない
  B->>R: 上書き禁止で当日分を保存
 end
 B->>R: 当日分を読み戻す
 R-->>B: SQLiteファイル
 B->>B: バイト一致・整合性・冊数を検証
 alt 3日分以上あり、当日分の検証に成功
  B->>R: 2番目に新しい日付のDBを読み戻す
  R-->>B: SQLiteファイル
  B->>B: 整合性と冊数を確認
  opt 検証成功
   B->>R: 3番目以降の古い日付のDBを削除
  end
 else 2日分以下、または当日分の検証に失敗
  B->>B: 保存済みの世代を維持
 end
```

同日中に蔵書が変わって再実行すると、保存済みの当日分との照合に失敗します。取得・検証に失敗した場合は古い世代を削除しません。実行結果はPiの `~/MyBookshelf/backup.log`、公開処理の結果は `~/MyBookshelf/publish.log` に記録します。
