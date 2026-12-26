# Incredible Smart Display Implementation Plan

この文書は、現行実装と今後の設計判断の基準をまとめた主要計画書です。常に現在の状態を記述します(判断の経緯は [ImplementationPlan_Addendum.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/ImplementationPlan_Addendum.md))。
Kiosk tablet は自宅 LAN 内のローカルサーバーから配信し、Fully Kiosk Browser でリビング常時表示する。GitHub Pages は公開デモとして残しているが廃止予定(Addendum §19)。
Repository と Pages デモが公開されており、LAN サーバーにも認証がないため、ブラウザへ配信されるコード、設定、JSON、画像はすべて公開可能なものとして扱います。

## 目的

Xiaomi Pad 6S Pro 12.4 inch を横置きで使い、天気、カレンダー、交通、ニュース、ペット写真を 1 画面で確認できるスマートディスプレイを作る。

現行 MVP は以下を重視する。

- 遠目で 3 秒以内に主要情報を把握できる。
- 1 つの Widget 障害で Dashboard 全体を壊さない。
- 外部データは Service 層で検証、正規化してから Widget に渡す。
- 秘密情報、個人 URL、個人カレンダー内容を frontend に置かない。
- Provider を差し替えても Widget と layout を書き換えずに済むようにする。

## 技術スタック

- React
- Vite
- TypeScript
- Tailwind CSS
- TanStack Query
- zod
- Vitest
- React Testing Library
- @testing-library/jest-dom
- lucide-react または既存の Material Symbol アイコン
- Node.js ローカルサーバー(依存なし、`server/local-server.mjs`)
- GitHub Pages(公開デモ、廃止予定)

## 現行 MVP 構成

現行の通常表示対象は以下。

- Header
- WeatherWidget
- CalendarWidget
- TrafficWidget
- NewsWidget
- PetPhotoWidget

StocksWidget は登録済みの拡張候補として維持するが、通常 MVP 画面では `enabled: false` とする。
QuickAreaWidget は初期 MVP の必須 Widget ではない。表示切替は Widget カードのタップで detail 表示へ入る方式を基本とする。

画面構成の目安:

- Header: 10%
- Weather / Calendar row: 42%
- Traffic / News / Pet Photo row: 48%

UI 方針:

- カード型 UI。日の出から日の入まではライトテーマ、日の入から日の出まではダークテーマにする(`app.colorScheme`、`src/utils/colorScheme.ts`)。日の出/日の入は設定した緯度経度から端末内で計算し、天気データには依存しない。タブレットの OS のダークモードには追従しない(Fully Kiosk の WebView がページに伝えないため。Addendum §23)。
- 色は `src/index.css` の意味ベースのトークン(`text-ink`、`bg-surface-sunken`、`text-ok` など)で指定し、Tailwind のパレット色を Widget に直書きしない。ダークはトークンの値だけを `:root[data-theme="dark"]` で上書きする。例外はカレンダーの分類色と、オーバーレイの半透明の黒。
- 対象端末は 3:2 の横置き。16:9 前提で横幅へ詰め込まない。
- スクロールなしで主要情報を確認できることを優先する。
- Touch target は実用上 44px 以上を目安にする。
- 長い文字列は `line-clamp` または `ellipsis` で崩れを防ぐ。
- EmptyState は Error 扱いしない。
- Stale 状態では前回データを残し、警告表示を併用する。

## 配信と個人情報の前提

配信経路は 2 つあり、frontend のビルドは同一。

| 経路 | 位置づけ | 到達範囲 | News / Traffic |
| --- | --- | --- | --- |
| ローカルサーバー(`npm run serve:local`) | Kiosk の主経路 | 自宅 LAN のみ、認証なし、HTTP | サーバー内ジョブで NHK RSS / ODPT から定期再生成 |
| GitHub Pages | 公開デモ、廃止予定 | インターネット全体、認証なし | Deploy 時に ITmedia / HN RSS と手動 JSON から生成 |

どちらの経路でも frontend はアクセス制限のない公開配信とみなす。LAN サーバーの脅威モデルと受け入れたリスクは Addendum §19 に記録する。

必須ルール:

- API key、OAuth token、refresh token、Webhook URL、個人 iCal URL、個人カレンダー ID、家電操作 token をコード、設定、公開 JSON、テスト fixture に含めない。
- `VITE_` environment variable は frontend bundle に埋め込まれるため秘密情報を置かない。
- Widget は外部 API レスポンス、RSS、交通 API の生 payload、Google Calendar API payload を直接扱わない。
- 個人情報を含むデータは `localStorage` に保存しない。現行 cache は公開可能な WidgetData のみを対象にする。
- `console.warn`、Error message、UI diagnostics に秘密情報や個人 URL を出さない。
- 外部 API の secret(ODPT consumerKey など)は `server/local.env`(gitignored)にだけ置き、サーバー側の generator からのみ使う。
- private Google Calendar は初期運用対象外。導入する場合はアクセス制限と最小化表示の方針を別途合意してから実装する。

通常しない、または避ける実装:

- Frontend から Google Calendar API へ OAuth 認証付きで直接アクセスする。
- token 付き private iCal URL を frontend config や public JSON に置く。
- private calendar iframe を primary UI として埋め込む。
- サーバーの endpoint が private event title、location、calendar name を無制限に返す。
- RSS や交通 API の provider 固有 payload を Widget へ直接渡す。
- Secrets を `VITE_` に置いて「環境変数だから安全」と扱う。

将来の private data 配信:

- 以前の候補だった Cloudflare Access + 自宅 IPv4 allowlist 方式(Addendum §13)は、LAN 配信へ移行したため採用しない。
- Private Calendar は、ホームサーバー(LAN 内の Ubuntu の NUC、2026-10-10 導入、Addendum §24)上の LAN 内限定 endpoint を前提とした access-control model を決めてから検討する。それまでは対象外。
- その場合も OAuth credential、refresh token、calendar identifier などはサーバー側に置き、frontend へは正規化済みの最小化データだけを返す。
- [api-calendar-worker-contract.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/api-calendar-worker-contract.md) の busy block contract(`予定あり` のみ、cache しない)は最小化方針として引き継ぐ。[kiosk-private-access-checklist.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/kiosk-private-access-checklist.md) は Cloudflare 前提のため、LAN 版に改訂してから使う。

## データ提供元の方針

Provider は明示的に設定する。`mock` と real data を暗黙に混ぜない。

現行通常運用:

- Weather: `openMeteo`
- Calendar: `localDate`
- Traffic: `staticJson` from `/data/traffic.json`
- News: `staticJson` from `/data/news.json`
- PetPhoto: `staticManifest`
- Stocks: `mock`, disabled(Stocks にだけ残している。実データ源ができたら置き換える)

Provider の意味:

- `mock`: Stocks 専用の固定データ。他の Widget の固定データは provider ではなく `src/test/mocks` のテスト fixture として持つ。
- `localDate`: Calendar 専用。通信せず、今日、曜日、明日、週表示のための空 `CalendarData` を返す。
- `staticJson`: 配信元と同じ origin の `/data/*.json`(公開可能な正規化済み JSON)を読む。ローカルサーバーでは定期再生成された JSON、Pages ではビルド時に生成した JSON が返る。
- `staticManifest`: PetPhoto の公開 manifest を読む。
- `openMeteo`: Weather 用の公開 API。秘密情報を必要としない。

## 抽象境界の方針

`localDate`、`staticJson`、`staticManifest`、`openMeteo`、`mock` は現在の実装経路を表す provider 名であり、長期のアーキテクチャ境界ではない。
将来の拡張では provider 名へ直接依存せず、次の安定した抽象へ依存する。

- Widget は `WidgetData` contract にだけ依存する。
- Dashboard layout は `WidgetDefinition` と `DisplayMode` に依存し、provider 種別を知らない。
- Shared hooks は `WidgetService`、cache policy、query policy に依存し、Google Calendar、RSS、交通 API などの vendor を知らない。
- Service 層は provider adapter を選択してよいが、Widget へ渡す前に必ず `WidgetData` へ正規化する。
- 配信される JSON、テスト fixture はすべて同じ WidgetData contract(Widget ごとの zod schema)を満たす。
- Provider 固有の retry、throttle、認証、secret、vendor payload は frontend Widget contract の外側へ閉じ込める。

中間実装に引っ張られないための禁止事項:

- `staticJson` 専用 hook、provider 専用 layout、`mock` 専用 Widget 分岐を増やさない。
- まだ存在しない機能のための provider、config 項目、definition 項目を先回りして追加しない。機能とテストと一緒に追加する。
- Shared layer に Widget type や provider type の switch を安易に追加しない。必要な差分は `WidgetDefinition`、service adapter、settings schema へ寄せる。
- `calendar-google`、`traffic-api-x` のような vendor 名を Dashboard の type、DisplayMode、layout class の長期境界にしない。
- 一時的な provider の都合で WidgetData の形を歪めない。必要なら adapter を厚くして WidgetData contract を守る。

データの流れ:

```text
External API / generated JSON / localDate / manifest
  -> Service layer
  -> validation and mapping
  -> WidgetData
  -> Widget rendering
```

## Widget 別データ方針

### Weather

- `openMeteo` を主 provider とする。
- 秘密情報を必要とする天気 API は frontend から直接呼ばない。
- Open-Meteo 失敗時は cache があれば `stale`、cache がなければ `error`。

### Calendar

現行通常運用は `localDate`。

- `localDate` は network request を行わず、`items: []` を返す。
- イベント 0 件は Calendar の正常状態として扱う。Widget 全体の EmptyState にはしない。
- Quick Look と Detail は今日、曜日、明日、週、月の情報を表示し、private event がなくても役に立つ画面にする。
- Google Calendar iframe は短期検証または public-safe calendar の補助表示に限る。長期 primary UI にしない。
- `week` と `month` は Calendar 内部の view mode とし、`calendar-week` や `calendar-month` を別 Widget や別 Dashboard DisplayMode にしない。

Private Google Calendar の導入は段階制にする。

1. Phase 1: `localDate` のみ。private source へアクセスしない。
2. Phase 2: (旧: Cloudflare Worker mock での検証。LAN 配信への移行で不要になった)
3. Phase 3: holiday、手動 JSON、busy block など public-safe な calendar-like data を `staticJson` で扱う。
4. Phase 4: private Google Calendar を検討する。ホームサーバー上の LAN 内限定 endpoint を前提に、到達できる端末の範囲と受け入れるリスクを決めてから進める。
5. Phase 5: title、location、calendar name など詳細項目は、privacy risk と kiosk 運用 risk を明示的に受け入れてから有効化する。`予定あり` のような最小化表示は残す。

### News

- 現行通常運用は `staticJson`。
- `scripts/generate-news-json.mjs` が RSS を `NewsData` に正規化する。ローカルサーバーは NHK RSS から 30 分ごとに `server/generated/data/news.json` を生成し、Pages デモは deploy 時に ITmedia / Hacker News から `public/data/news.json` を生成する。
- NHK の見出しは LAN 内表示に限る。生成物を commit したり Pages へ deploy したりしない。
- Frontend は RSS、外部 API payload、provider 固有 payload を直接扱わない。
- 通常 CI は実 RSS へ通信しない。generator の parser と normalizer は fixture test で検証する。

### Traffic

- 現行通常運用は `staticJson`。
- ローカルサーバーは ODPT から 5 分ごとに `server/generated/data/traffic.json` を生成する(`scripts/generate-traffic-json-from-odpt.mjs`、Addendum §17)。対象は 都営三田線 / 東急目黒線 / JR山手線。
- 取得失敗や判定できない文言は、その路線だけ `unknown` にする。取得失敗を `normal` として表示しない。
- Pages デモは `data-sources/traffic.manual.json`(全路線 `unknown` のプレースホルダー)から `public/data/traffic.json` を生成する。
- 東急目黒線 / JR山手線は ODPT チャレンジ2026 のデータで、提供保証は 2027-03-12 まで。公式・恒久的・プログラムから読める代替は見つかっていない。当面は ODPT チャレンジの継続に頼り、予備として運行情報メールの受信を検討する(Addendum §21)。
- サーバーが返す JSON は `TrafficData` contract に正規化済みでなければならない。
- 交通 API の status code、provider 固有 status、throttling rule を frontend に漏らさない。

### PetPhoto

- `staticManifest` で `public/pets/manifest.json` を読む。
- 公開 repository に置く写真は公開可能なものだけにする。
- private source directory は repository 外または ignore 対象にし、公開用に選別、圧縮した asset だけを commit する。

### Stocks

- 現行通常表示では disabled。
- 現在の provider は `mock` のみ。実データ化する場合はサーバー側 generator で `StocksData` を生成して `staticJson` で読み、market API key を frontend に置かない。

## サーバーが返す JSON の contract

サーバー(generator、ローカルサーバー、将来の endpoint)が返す JSON は、Widget ごとの contract に正規化済みであること。

- 成功 payload は Widget ごとの `CalendarData`、`NewsData`、`TrafficData`、`StocksData` などそのもの。generic `{ "data": ... }` で包まない。
- Frontend は contract の zod schema で検証し、parse 結果だけを使う。contract にない項目は捨てられ、Widget や cache に届かない。

失敗 payload:

```json
{
  "error": {
    "code": "API_RATE_LIMIT",
    "message": "Provider rate limited the request",
    "retryable": true
  }
}
```

Rules:

- `code` は `WidgetErrorCode` の値だけを使う。未知の code は HTTP status から正規化する。
- `message` は UI と log に出して安全な文言にする。
- OAuth token、private URL、API key、Webhook URL、provider 内部の throttling detail を含めない。
- Tests は fetch を mock し、real external API を呼ばない。

## 型と責務境界

主要共通型:

- `WidgetId`
- `WidgetType`
- `WidgetStatus`
- `WidgetConfig`
- `WidgetProps`
- `WidgetDataResult`
- `WidgetError`
- `WidgetService`
- `WidgetDefinition`
- `WidgetRegistry`
- `DisplayMode`
- `DashboardCommand`
- `HeaderStatus`

`WidgetStatus`:

```ts
type WidgetStatus = "idle" | "loading" | "success" | "error" | "stale" | "offline";
```

`WidgetErrorCode`:

```ts
type WidgetErrorCode =
  | "NETWORK_ERROR"
  | "CORS_ERROR"
  | "API_RATE_LIMIT"
  | "AUTH_ERROR"
  | "DATA_EMPTY"
  | "DATA_INVALID"
  | "TIMEOUT"
  | "UNKNOWN_ERROR";
```

Layer responsibilities:

- Widget layer: WidgetData の表示、loading/error/empty/stale の見た目、user action の通知。
- Service layer: fetch、timeout、schema validation、WidgetData への mapping、error normalization。
- Provider utility: `staticJson` の transport、cache buster、contract schema による検証、structured error の共通処理。
- Hook layer: TanStack Query、cache restore、stale 判定、refresh trigger。
- Registry layer: `WidgetType` と `WidgetDefinition` の解決、不明 type の fallback。
- Config layer: Dashboard 構成、Widget の有効化と順序、provider、更新間隔の定義。Widget の配置は Widget type ごとの CSS grid-area で決まる。

Widget は外部 API response や raw JSON を解釈しない。

## WidgetDefinition

現行の `WidgetDefinition` は Widget 固有の機能境界を持つ。

```ts
type WidgetDefinition<TSettings, TData> = {
  type: WidgetType;
  component: React.ComponentType<WidgetProps<TSettings, TData>>;
  settingsSchema: z.ZodType<TSettings>;
  createService?: () => WidgetService<TSettings, TData>;
  cacheTtlHours: number;
  dataSchema: z.ZodType<TData>;
  isEmpty: (data: TData) => boolean;
  detailDisplayMode?: DisplayMode;
  refreshAtMidnight?: boolean;
};
```

Widget 固有の cache TTL、empty 判定、detail 対応、日付跨ぎ再取得、settings / data schema はここに寄せる。

Contract は Widget ごとに `widgets/{name}/schema.ts` の zod schema として 1 回だけ書く。`types.ts` の型は `z.infer` で導出し、Service の payload 検証と cache 復元の検証にも同じ schema を使う。手書きの型ガードを並行して書かない。
Shared hook や layout に Widget type switch を増やしすぎない。

## dashboard.config.ts 方針

`dashboard.config.ts` は表示構成と公開可能な provider 設定だけを持つ。

現行 config の要点:

- Weather: `provider: "openMeteo"`
- Calendar: `provider: "localDate"`
- Traffic: `provider: "staticJson"`, `url: "/data/traffic.json"`
- News: `provider: "staticJson"`, `url: "/data/news.json"`
- PetPhoto: `provider: "staticManifest"`
- Stocks: `enabled: false`, `provider: "mock"`

Config に入れてよいもの:

- 公開できる座標、公開 JSON path、表示件数、Widget 順序、表示名。
- 交通路線の表示用 ID、表示名、優先順位。
- cache buster interval など公開して問題ない運用値。

Config に入れてはいけないもの:

- OAuth credential、refresh token、API key。
- private iCal URL、tokenized URL。
- private calendar ID。
- Webhook URL。
- 個人予定の title、location、calendar name。
- 家電操作 token。

## Config validation

起動時に zod などで検証する。

- `widgets[].id` は一意。
- `enabled: true` の Widget は Registry で解決できる。
- `enabled: false` の Widget は描画対象から除外するが、設定の構文検証は行う。
- 不明 Widget type は UnknownWidget として扱い、Dashboard 全体を落とさない。
- 負の `refreshIntervalSec` と不正 settings は、該当 Widget のみ ErrorState(`DATA_INVALID`)とし、他 Widget に影響させない。有効な cache があれば stale 表示にする。値を黙って補正しない。
- Validation warning は秘密情報を含めず、`code`、`widgetId`、`field` を含む構造化 message を推奨する。

## データ取得と cache

TanStack Query の設定は Widget ごとにばらばらにせず、共通 policy に寄せる。

- `refetchOnWindowFocus: false`
- Retry は recoverable error のみ最大 2 回。
- Retry delay は指数 backoff を基本にする。
- Timeout は Service 層で 10 秒を基本にする。
- `refreshIntervalSec` が 0 の場合は自動更新しない。
- API 取得失敗時、前回データがあれば `stale` 表示にする。
- EmptyState は Error 扱いしない。
- Offline 復帰時は `error`、`stale`、`offline` の Widget を優先再取得する。
- 00:00 の日付跨ぎ時は `refreshAtMidnight: true` の Widget(現在は Calendar と Weather)を再取得する。

Cache record:

```ts
type WidgetCacheRecord<TData> = {
  data: TData;
  fetchedAt: ISODateTimeString;
  expiresAt: ISODateTimeString;
  schemaVersion: number;
};
```

Cache rules:

- key は `widget-cache:{widgetId}`。
- `schemaVersion` 不一致や、`dataSchema` を通らない data は復元しない。
- 期限切れでも、取得失敗時は `stale` 表示に使ってよい。
- private personal data を cache 対象にしない。

## DisplayMode と command

`DisplayMode` は Dashboard の表示切替を表す。

```ts
type DisplayMode =
  | "home"
  | "weather"
  | "calendar"
  | "news"
  | "stocks"
  | "traffic"
  | "petPhoto";
```

現行 MVP:

- `home` と各 Widget detail mode を state 切替で表示する。
- Widget カードのタップで `displayMode` を変更する。
- DisplayMode 変更だけでは原則再 fetch しない。
- Calendar の `week` と `month` は Calendar 内部 view mode とする。

Command:

```ts
type DashboardCommand =
  | { type: "SET_DISPLAY_MODE"; mode: DisplayMode }
  | { type: "REFRESH_WIDGET"; widgetId: WidgetId }
  | { type: "REFRESH_WIDGETS"; widgetIds: WidgetId[] };
```

Alexa/Webhook などの外部 command は未実装。実装する時に command の種類を追加する。公開 Webhook URL や認証 secret を frontend に置かない。

## Layout と実機基準

- Primary viewport target は `1524 x 1016` CSS px。
- Fully Kiosk Browser では target device の viewport が想定より狭くなるため、実機では `debug-viewport.html` で確認する。
- `1219 x 812` と `1366 x 912` は fallback 確認対象にする。
- Detail layout は measurement probe class を持つ。

Shared probe classes:

- `widget-detail-root`
- `widget-detail-primary`
- `widget-detail-secondary`
- `widget-detail-list`
- `widget-scroll-region`

Widget-specific examples:

- `weather-detail-root`, `weather-detail-hourly`
- `calendar-detail-root`, `calendar-detail-week`, `calendar-detail-month`
- `traffic-detail-root`, `traffic-detail-lines`
- `news-detail-root`, `news-detail-list`
- `petPhoto-detail-root`, `petPhoto-detail-media`
- `stocks-detail-root`, `stocks-detail-list`

Browser layout automation が使える場合は `collectLayoutProbeResults` と `scripts/layout-probe-check.mjs` を使う。

## 配信と artifact 運用

ローカルサーバー(主経路):

- `npm run build`(`VITE_BASE_PATH` 未設定、base は `/`)で作った `dist/` を `npm run serve:local` で配信する。
- `/data/*.json` は `server/generated/data/` の再生成版を優先し、無ければ `dist/` 同梱版を返す。
- Generator が失敗した場合は前回生成した JSON を配信し続け、`/healthz` に最終成功時刻とエラーを記録する。
- `/data/*`、HTML、`manifest.json` は `no-store` で返す。新しいビルドは、アプリ側の全体リロード(`app.autoReload`、6 時間ごと)か手動の再読み込みでタブレットに反映される。Fully Kiosk の定期リロードは使わない(Addendum §14)。

GitHub Pages(公開デモ、廃止予定):

- `vite.config.ts` の `base` は `VITE_BASE_PATH` で repository 名配下にも対応する。
- 404 fallback が必要な routing を増やさない。
- `main` への push と手動実行でのみ deploy する。scheduled refresh は 2026-07-19 に廃止した。
- 生成 JSON は Actions の作業 directory 内で生成し、repository history へ commit しない。
- Generator 失敗または contract test 失敗時は deploy を失敗させ、前回成功した Pages artifact の表示継続に任せる。
- 廃止条件と手順は Addendum §19 に従う。

## テスト方針

テストは real external API を呼ばない。

優先対象:

- Config validation。
- Registry resolution。
- Service contract と provider validation。
- Static JSON malformed data。
- Structured error の正規化。
- Contract schema が範囲外の項目を捨てること。
- Cache restore、expiry、schemaVersion。
- Stale fallback。
- Header status aggregation。
- DisplayMode 切替。
- Layout probe class contract。

必須 verification:

```powershell
npm run build
npm run test:run
npm run lint
```

Dependency や lockfile を変更した場合は `package.json` と `package-lock.json` の同期を確認する。

## 完了条件

- `npm run build` が成功する。
- `npm run test:run` が成功する。
- `npm run lint` が成功する。
- 外部 API key なしでローカル起動できる。
- Enabled Widget が画面に表示される。
- Config validation が起動時に行われる。
- 不正 Widget type があっても Dashboard 全体が落ちない。
- Weather は `openMeteo` で表示できる。
- Calendar は `localDate` で private data なしに表示できる。
- News と Traffic は公開 `staticJson` で表示できる。
- PetPhoto は `staticManifest` で表示できる。
- Widget カードのタップで DisplayMode を切り替えられる。
- 各 Widget が Loading / Error / Empty / Stale 状態を表示できる。
- Header に Online / Offline、最終更新、errorCount、staleCount が表示される。

## 今後の優先順位

1. 現行 `localDate` Calendar を private data なしでも有用な画面として磨く。
2. News / Traffic の `staticJson` contract と generator test を維持する。
3. private Calendar は、ホームサーバー上の LAN 前提の access-control model が固まるまで実装しない。
4. Kiosk 実機 viewport と長時間運用の確認を増やす。
5. 将来の SmartHome / VoiceCommand は secret と command endpoint を frontend から分離して設計する。
