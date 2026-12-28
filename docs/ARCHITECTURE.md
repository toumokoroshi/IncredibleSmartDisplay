# ARCHITECTURE

## 全体像

```text
                       自宅 LAN
 ┌───────────────────────────────────────────────────────┐
 │  タブレット(Fully Kiosk Browser、React の SPA)         │
 │     │ HTTP: 画面、/data/*.json、/pets/*               │
 │     v                                                 │
 │  ホームサーバー  server/local-server.mjs(:8080)      │
 │     ├─ dist/                    ビルド済みの画面と写真 │
 │     ├─ server/generated/data/   生成した JSON          │
 │     └─ 定期ジョブ                                      │
 └────────│──────────────────────────────│───────────────┘
          v                              v
   NHK RSS、ODPT、Gmail(IMAP)     Open-Meteo(ブラウザから直接)
```

- サーバーは `/data/*` に、生成した JSON があればそれを、なければ `dist/` に同梱したものを返す。`public/data/` の JSON はこの控えである。
- HTML、`/data/*`、`manifest.json` は `no-store` で返す。

## データの流れと責務

```text
外部 API、生成 JSON、端末の日付 -> Service(検証と変換) -> WidgetData -> Widget(表示)
```

| 層 | 責務 | 持ち込まないもの |
| --- | --- | --- |
| Widget(`src/widgets/`) | WidgetData と状態の表示、操作の通知 | 取得元の名前、URL、外部の応答 |
| Hook(`src/hooks/`) | 取得の時期、cache、状態の判定 | 取得元や Widget ごとの分岐 |
| Service(`src/services/`) | 取得、タイムアウト、検証、変換、エラーの正規化 | 表示 |
| Registry / Definition | Widget の種類ごとの機能の宣言 | 表示の細部 |
| Config(`src/config/`) | 有効化、順序、取得元、更新間隔 | 秘密情報、配置 |
| generator、サーバー(`scripts/`、`server/`) | 外部 API の呼び出し、秘密情報の保持、JSON の生成 | 表示 |

- `staticJson` や `openMeteo` などの provider は、取り替えられる接続方法の名前である。共通の hook、レイアウト、`DisplayMode`、WidgetData の形を provider に合わせない。
- provider の変更は、Service、設定、テストで完結させる。Widget やレイアウトまで変わるなら、契約の設計を疑う。
- Widget 固有の違い(cache の期限、データの鮮度、空の判定、詳細の有無、日付が変わったときの再取得)は `WidgetDefinition` に置き、共通の層で種類ごとに分岐しない。
- 画面の操作はすべて `DashboardCommand` を通す。

## データの契約

- Widget の設定とデータの形は、`src/widgets/{name}/schema.ts` に zod schema で 1 度だけ書く。型は `z.infer` で導き、Service の検証と cache の復元にも同じ schema を使う。手書きの型ガードを並べない。
- サーバーが返す JSON は、契約どおりの WidgetData そのものとする。`{ "data": ... }` で包まない。schema を通した結果だけを使うので、契約にない項目は画面にも cache にも届かない。
- 失敗は `{ "error": { "code", "message", "retryable" } }` で返す。`code` は `WidgetErrorCode` の値に限る。
- generator は Node から TypeScript の schema を読めないため、独自に検証する。両者が合っていることは Service の contract test で確かめる。

## 取得元

| Widget | provider | 経路 |
| --- | --- | --- |
| 天気 | `openMeteo` | ブラウザから直接。鍵が要らない唯一の例外 |
| カレンダー | `localDate` | 通信しない。日付だけを使い、予定は常に 0 件 |
| 交通 | `staticJson` | サーバーが ODPT から生成 |
| ニュース | `staticJson` | サーバーが NHK RSS(主要、経済)から生成 |
| ペット写真 | `staticManifest` | `public/pets/manifest.json` |
| 株価 | `mock` | 無効。ほかの Widget に `mock` は置かず、テスト用データは `src/test/mocks/` に置く |

更新間隔と表示件数は `src/config/dashboard.config.ts` を見る。

### 交通

| 路線 | 提供元 | 期限 |
| --- | --- | --- |
| 都営三田線 | ODPT Center | 恒久 |
| 東急目黒線、JR 山手線 | ODPT チャレンジ 2026 | 2027-03-12 まで。代替は `BACKLOG.md` |

- ODPT の運行情報は事業者ごとに異なる自由文で、共通の状態コードがない。路線ごとの平常時の文言に一致したときだけ `normal` とし、それ以外は「見合わせ」「遅延」などの語で分類し、当たらなければ `unknown` とする。
- 鍵の未設定、通信エラー、空の応答は、その路線だけを `unknown` にする。
- 開発者登録だけを使い、コンテストには応募しない。応募にはアプリの公開が必要になる。
- 路線を変えるときは、`dashboard.config.ts` の `lines` と `scripts/odpt-traffic-source.mjs` の `LINE_SOURCES` の `id` を揃える。

### 運行情報メール(検証中、画面には出さない)

`trafficMail` ジョブが、受信、読み取り、保持期間を過ぎたファイルの削除を順に行う。交通のジョブが ODPT の結果とメールの結果を比べ、食い違いを `server/generated/mail/shadow-log.jsonl` に残す。

- 形式を読めない、送信元を確かめられない、分類できないメールからは、何も作らない。
- メールは異常時にしか届かないので、届かないことを平常の根拠にしない。復旧のメールも `normal` にはしない。
- 新しいメールが来ないまま有効期間を過ぎた遅延は使わない。
- ODPT の値を優先し、メールは ODPT が `unknown` の路線だけを補う。
- メールボックスは読むだけで、既読の印も変えない。削除するのは手元のファイルだけである。

## 失敗と再取得

| 起きたこと | 結果 |
| --- | --- |
| 取得の失敗 | cache があれば `stale`、なければ `error` か `offline` |
| 取得は成功したが、生成が止まっていてデータが古い | `stale`。期限は `WidgetDefinition` の `freshness` に置く |
| 1 つの Widget の設定が不正 | その Widget だけ `DATA_INVALID`。値を黙って補正しない |
| 未登録の種類、描画の例外 | その枠だけ `UnknownWidget` か ErrorBoundary の表示 |
| 生成の失敗 | 前回の JSON を配信し続け、`/healthz` に記録する |

- 再試行できる失敗だけを最大 2 回やり直す。タイムアウトは 10 秒。
- 再取得のきっかけは、一定間隔、日付の変わり目(`refreshAtMidnight`)、通信の復帰、更新ボタン。画面の切り替えとフォーカスでは取得しない。
- cache は `localStorage` の `widget-cache:{widgetId}` に置く。`schemaVersion` か schema に合わないものは復元しない。期限切れでも、取得に失敗したときの表示には使う。
- ページ全体は `app.autoReload` により 6 時間ごとに読み直し、新しいビルドを取り込む。Fully Kiosk の定期リロードは二重になるので使わない。読み直す瞬間にサーバーが止まっていると、自動では復帰しない。

## Widget を追加する

1. `src/widgets/{name}/` に schema、definition、表示を作る。
2. `src/services/{name}/` に Service を作る。
3. `widgetRegistry.ts` と `WidgetType` に登録する。詳細があれば `DisplayMode` にも加える。
4. `dashboard.config.ts` に provider を明示し、`src/index.css` に `grid-area` を加える。
5. Service の contract test、表示のテスト、詳細があればはみ出しの検査を加える。

## テスト

- 実際の外部 API を呼ばない。通信は mock し、generator は固定データで確かめる。
- 優先するのは、契約の検証、設定の検証、cache の復元と `stale` への切り替え、障害が広がらないこと。
- タイムゾーンは `Asia/Tokyo` に固定している。
