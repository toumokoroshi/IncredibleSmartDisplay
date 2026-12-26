# Incredible Smart Display システム設計書

作成日: 2026-10-03 / 対象コミット: `2d1875e`(main)

この文書は、プロジェクトの全体像・情報の流れ・責務境界・配信と運用を、初めて読む人にも分かる形でまとめた**上流設計資料**です。
個別の判断ログや詳細ルールは既存文書が正であり、この文書はそれらを俯瞰して結び付ける地図として使います。

| 文書 | 役割 |
| --- | --- |
| `AGENTS.md` | プロジェクトルールの入口(AI ツール共通) |
| `documents/ImplementationPlan.md` | 主要計画書。provider 方針、型、config、cache の基準 |
| `documents/ImplementationPlan_Addendum.md` | 判断ログと運用ルール(§17 ローカルサーバー試行、§13 認証付き hosting 候補 など) |
| `documents/ProjectCodingRules.md` | コーディング・テスト・Git ルール |
| `documents/api-calendar-worker-contract.md` | 将来の private Calendar API 契約(未実装) |
| `documents/kiosk-private-access-checklist.md` | private data 導入前チェックリスト(未使用) |
| **この文書** | 全体像・データフロー・配信構成の俯瞰 |

---

## 1. システムの目的と制約

### 1.1 目的

リビングに据え置いた横置きタブレット 1 台で、天気・カレンダー・交通(運行情報)・ニュース・ペット写真を **1 画面・スクロールなし** で表示する個人用スマートディスプレイ。

### 1.2 品質目標

| 目標 | 具体化 |
| --- | --- |
| 一瞥性 | 遠目から 3 秒以内に主要情報を把握できる |
| 無人運用 | 常時表示・自動復帰。操作は「カードをタップして詳細を見る」程度 |
| 障害局所化 | 1 Widget の障害で Dashboard 全体を壊さない |
| 劣化表示 | 取得失敗時は前回データを stale 表示で残す。Empty は Error 扱いしない |
| プライバシー | ブラウザへ届くものはすべて公開されうる前提で設計する |
| 低保守コスト | 単一メンテナ・個人運用。通知基盤や独自インフラを増やさない |

### 1.3 固定制約

| 項目 | 値 |
| --- | --- |
| 表示端末 | Xiaomi Pad 6S Pro 12.4 inch、横置き、3:2 |
| ブラウザ | Fully Kiosk Browser(Android) |
| 基準 viewport | `1524 x 1016` CSS px(Fully Kiosk の `Set initial scale for older websites: 200%` で到達) |
| 予備 viewport | `1219 x 812`(Fully Kiosk 既定値)、`1366 x 912` |
| 利用者 | 家庭内、メンテナ 1 人 |

---

## 2. システムコンテキスト

### 2.1 全体図

```mermaid
flowchart LR
  subgraph Home["自宅 LAN"]
    Tablet["タブレット<br/>Fully Kiosk Browser<br/>(SPA 実行)"]
    subgraph DevPC["ホームサーバー(Ubuntu の NUC、systemd)"]
      LS["server/local-server.mjs<br/>:8080"]
      Gen["News / Traffic 生成ジョブ<br/>(in-process interval)"]
      Env[("server/local.env<br/>ODPT consumerKey")]
      GenOut[("server/generated/data/<br/>news.json / traffic.json")]
      Dist[("dist/<br/>ビルド済み SPA + 写真")]
    end
  end

  subgraph Internet["インターネット"]
    OM["Open-Meteo API<br/>(鍵不要)"]
    NHK["NHK RSS<br/>(cat0 / cat5)"]
    ODPTc["api.odpt.org<br/>(Center: 都営三田線)"]
    ODPTx["api-challenge.odpt.org<br/>(Challenge2026: 東急目黒線 / JR山手線)"]
    subgraph GH["GitHub"]
      Repo["Repository"]
      Actions["GitHub Actions<br/>CI / Deploy Pages"]
      Pages["GitHub Pages<br/>(公開デモ / 予備)"]
      Feeds["ITmedia / Hacker News RSS"]
    end
  end

  Tablet -- "HTTP: SPA, /data/*.json, /pets/*" --> LS
  Tablet -- "HTTPS: 天気(ブラウザから直接)" --> OM
  LS --> Dist
  LS --> GenOut
  Gen --> GenOut
  Gen -- RSS --> NHK
  Gen -- "TrainInformation" --> ODPTc
  Gen -- "TrainInformation" --> ODPTx
  Env -. secret .-> Gen

  Repo --> Actions
  Actions -- "生成 + build" --> Pages
  Actions -- RSS --> Feeds
```

### 2.2 外部依存

| 依存先 | 用途 | 呼び出し元 | 認証 | 備考 |
| --- | --- | --- | --- | --- |
| Open-Meteo | 天気 | **ブラウザ(タブレット)** | 不要 | 唯一の frontend 直接外部呼び出し |
| NHK RSS | ニュース(ローカル) | local-server | 不要 | 再配布ライセンス不明確のため **LAN 内表示限定** |
| ITmedia / Hacker News RSS | ニュース(Pages) | GitHub Actions | 不要 | Pages 公開ビルド用 |
| ODPT Center | 都営三田線の運行情報 | local-server | consumerKey | 恒久提供、CC BY |
| ODPT Challenge2026 | 東急目黒線 / JR山手線の運行情報 | local-server | 別 consumerKey | **2027-03-12 で提供保証終了**。恒久的な代替は未確定(Addendum §21) |
| GitHub Pages / Actions | 公開デモ配信、CI | - | GitHub | kiosk の主配信ではなくなった(2026-07-19〜) |

---

## 3. 配信構成(2 系統)

このプロジェクトには **同じ frontend ビルドを 2 通りの経路で配信する** 構成がある。frontend コードはどちらでも同一で、違いはビルド時の base path と `/data/*.json` の中身だけ。

```mermaid
flowchart TB
  Src["同一ソース(main)"]
  Src --> BA["npm run build<br/>(VITE_BASE_PATH 未設定 = '/')"]
  Src --> BB["GitHub Actions: deploy-pages.yml<br/>(VITE_BASE_PATH=/IncredibleSmartDisplay/)"]

  BA --> A["系統 A: ローカルサーバー(現行の kiosk 主経路)<br/>http://&lt;pc-ip&gt;:8080/<br/>News=NHK(5分/30分で再生成) / Traffic=ODPT live"]
  BB --> B["系統 B: GitHub Pages(公開デモ・予備)<br/>https://toumokoroshi.github.io/IncredibleSmartDisplay/<br/>News=ITmedia/HN(デプロイ時点) / Traffic=手動 JSON(unknown)"]
```

| 観点 | 系統 A: ローカルサーバー | 系統 B: GitHub Pages |
| --- | --- | --- |
| 位置づけ | kiosk の主経路(Addendum §17、§19) | 公開デモ。廃止予定(条件と手順は Addendum §19) |
| 到達範囲 | 自宅 LAN のみ | インターネット全体(認証なし) |
| News | NHK RSS、30 分ごとに再生成 | ITmedia / HN、push・手動デプロイ時のみ生成 |
| Traffic | ODPT live、5 分ごとに再生成 | `data-sources/traffic.manual.json`(3 路線とも `unknown`) |
| 鮮度更新 | サーバー内 interval ジョブ | なし(15 分 cron は 2026-07-19 廃止) |
| Secret | `server/local.env` に ODPT key | なし |
| HTTP キャッシュ | `/data/*`、`*.html`、`manifest.json` は `no-store`、他は `max-age=300` | GitHub Pages / CDN 既定 |

---

## 4. 論理アーキテクチャ

### 4.1 レイヤ構成

```mermaid
flowchart TB
  subgraph Config["Config 層"]
    DC["dashboard.config.ts<br/>(有効化・順序・provider・更新間隔)"]
    VC["validateConfig.ts<br/>(zod 検証・不正 Widget の隔離・警告)"]
  end
  subgraph Registry["Registry 層"]
    WR["widgetRegistry.ts<br/>type → WidgetDefinition"]
    WD["*.definition.ts<br/>settingsSchema / dataSchema / createService /<br/>isEmpty / cacheTtlHours / detailDisplayMode / refreshAtMidnight"]
    SC["widgets/{widget}/schema.ts<br/>settings と data の zod schema<br/>(型は z.infer で導出)"]
  end
  subgraph Shell["Shell / State 層"]
    App["App.tsx<br/>QueryClient + DashboardProvider"]
    Ctx["DashboardContext<br/>displayMode / executeCommand / headerStatus"]
    DS["DashboardShell<br/>可視 Widget 決定・ErrorBoundary・refresh hooks"]
  end
  subgraph Hook["Hook 層"]
    UWD["useWidgetData<br/>TanStack Query + localStorage cache + status 判定"]
    RT["useAutoReload / useMidnightRefresh /<br/>useOnlineRefresh / useDisplayModeHistory / useNow"]
  end
  subgraph Service["Service 層"]
    SV["services/{widget}/*Service.ts<br/>provider 分岐・検証・WidgetData への mapping"]
    JP["jsonProvider.ts<br/>staticJson transport<br/>timeout・cache buster・schema 検証・structured error"]
    AD["openMeteoAdapter.ts<br/>(vendor payload → WeatherData)"]
  end
  subgraph Widget["Widget 層(描画のみ)"]
    WF["WidgetFrame<br/>loading / error / empty / stale の共通枠"]
    WC["widgets/{widget}/*Widget.tsx<br/>quick-look / detail 表示"]
  end

  DC --> VC --> DS
  WR --> VC
  WD --> WR
  SC --> WD
  SC --> SV
  App --> Ctx --> DS
  DS --> UWD
  DS --> RT
  UWD --> SV
  SV --> JP
  SV --> AD
  UWD -- "WidgetData + status" --> WC
  WC --> WF
```

### 4.2 責務境界(最重要ルール)

**Widget は外部 API レスポンスを直接扱わない。** 外部データは必ず Service 層(またはサーバー側 generator)で `WidgetData` 契約へ正規化してから Widget に渡す。

| 層 | 責務 | 知ってはいけないこと |
| --- | --- | --- |
| Widget | WidgetData の描画、状態の見た目、ユーザー操作の通知 | provider 名、vendor payload、URL |
| Hook | 取得タイミング、cache 復元・保存、status 判定 | 特定 vendor、Widget 固有の描画 |
| Service | fetch、timeout、検証、mapping、error 正規化 | 描画 |
| Provider transport | `staticJson` の HTTP 処理と schema 検証 | Widget 固有のデータ意味 |
| Generator / Server | vendor API 呼び出し、secret 保持、正規化済み JSON 出力 | frontend の描画 |
| Config | 表示構成と公開可能な設定値 | secret、個人データ |

provider 名(`localDate` / `staticJson` / `staticManifest` / `openMeteo`、Stocks だけの `mock`)は**差し替え可能な adapter の選択肢**であり、長期のアーキテクチャ境界ではない。実際、系統 A への移行(2026-07)では frontend の変更はゼロで、サーバーが同じ `/data/*.json` URL へ別の中身を返すだけで済んだ。

### 4.3 WidgetDefinition(Widget 単位の機能境界)

```ts
type WidgetDefinition<TSettings, TData> = {
  type: WidgetType;                       // registry のキー
  component: ComponentType<WidgetProps>;  // 描画
  settingsSchema: ZodType<TSettings>;     // config の settings 検証
  createService?: () => WidgetService;    // データ取得
  cacheTtlHours: number;                  // localStorage cache の有効期限
  dataSchema: ZodType<TData>;             // data の contract(cache 復元時の検証にも使う)
  isEmpty: (data) => boolean;             // Empty 判定(Error とは別)
  detailDisplayMode?: DisplayMode;        // タップで入る詳細モード
  refreshAtMidnight?: boolean;            // 00:00 に再取得するか
};
```

Shared hook / layout に Widget type の switch を増やさず、Widget 固有の差分はここへ寄せるのが設計原則。

Contract(settings と data の形)は Widget ごとに `widgets/{name}/schema.ts` の zod schema として 1 回だけ書く。`types.ts` の型は `z.infer` で導出し、Service の payload 検証と cache 復元に同じ schema を使う。

---

## 5. 情報の流れ

### 5.1 Widget 別データパス(現行)

| Widget | provider | 取得経路 | 更新間隔(frontend) | cache TTL |
| --- | --- | --- | --- | --- |
| Weather | `openMeteo` | ブラウザ → Open-Meteo → `openMeteoAdapter` → `WeatherData` | 30 分 | 3h |
| Calendar | `localDate` | 通信なし。`{ items: [] }` を返し、日付・週・月表示のみ | 10 分 | 24h |
| Traffic | `staticJson` | ODPT → generator(サーバー) → `traffic.json` → `trafficService` | 5 分(cache buster 300s) | 1h |
| News | `staticJson` | RSS → generator(サーバー / Actions) → `news.json` → `newsService` | 30 分(cache buster 1800s) | 12h |
| PetPhoto | `staticManifest` | `/pets/manifest.json` → 半日ごとに hash で 1 枚選択 | 12 時間 | 24h |
| Stocks | `mock`(Stocks だけに残る固定データ) | 無効(`enabled: false`) | - | 12h |

### 5.2 サーバー側の生成パイプライン(系統 A)

```mermaid
flowchart LR
  subgraph News["news ジョブ(30 分ごと)"]
    N1["NHK RSS cat0 / cat5"] --> N2["generate-news-json.mjs<br/>parse → 正規化 → 重複除去<br/>→ 新しい順 → 上位 5 件"] --> N3[("generated/data/news.json")]
  end
  subgraph Traffic["traffic ジョブ(5 分ごと)"]
    T1["ODPT TrainInformation × 3 路線<br/>(Promise.all、路線ごとに try/catch)"] --> T2["odpt-traffic-source.mjs<br/>自由文 → status 分類"] --> T3["generate-traffic-json.mjs<br/>writeTrafficJson(契約検証)"] --> T4[("generated/data/traffic.json")]
  end
  N3 --> LS["local-server<br/>/data/* は generated を優先、<br/>無ければ dist/ 同梱版"]
  T4 --> LS
```

**ODPT の status 分類:** 事業者ごとに平常時の文言が違う自由文のため、路線ごとの平常パターン(例: 都営 `遅延はありません`、東急 `平常通り運転`、JR `^平常運転$`)に一致した場合だけ `normal` とする。それ以外はキーワードで `suspended`(見合わせ/運休)→ `partiallyDelayed`(一部+遅延等)→ `delayed`(遅延)→ `unknown` の順に分類する。**取得失敗を「平常運転」と表示しない**ことが最優先で、key 未設定・HTTP エラー・空応答はその路線だけ `unknown`(`取得失敗`)になる。遅延・見合わせ側のキーワードは実際の遅延文言で未検証の仮説。

### 5.3 frontend の 1 回の取得サイクル

```mermaid
sequenceDiagram
  participant W as Widget
  participant H as useWidgetData
  participant LSt as localStorage
  participant Q as TanStack Query
  participant S as Service
  participant P as jsonProvider
  participant X as サーバー / 外部 API

  H->>LSt: readWidgetCache(widgetId)
  LSt-->>H: record(schemaVersion 一致 + dataSchema 通過時のみ採用)
  H->>Q: useQuery(queryKey=widgetId, refetchInterval)
  Q->>S: service.fetch(settings)
  S->>P: fetchStaticJson(url + ?v=bucket, schema)
  P->>X: GET(timeout 10s)
  alt 成功 + 契約検証 OK
    X-->>P: JSON
    P-->>S: TData(schema の parse 結果。contract 外の項目は捨てる)
    S-->>Q: 設定適用済み WidgetData(並べ替え・件数制限)
    Q-->>H: data
    H->>LSt: writeWidgetCache
  else HTTP / timeout / 検証 NG
    P-->>Q: WidgetError(code, message, retryable)
    Q->>Q: retryable なら最大 2 回再試行(1s, 2s, 上限 4s)
  end
  H-->>W: data(query.data ?? cache.data), status, error, isEmpty
  H->>H: reportWidgetState → Header 集計
```

### 5.4 Widget status の決定

`resolveWidgetStatus`(`src/utils/widgetStatus.ts`)の判定を状態として表すと次の通り。

```mermaid
stateDiagram-v2
  [*] --> loading: 初回取得中 かつ cache なし
  [*] --> success: cache あり(即表示)
  loading --> success: 取得成功
  loading --> error: 取得失敗(online)
  loading --> offline: 取得失敗(offline)
  success --> stale: 取得失敗 かつ cache あり
  success --> stale: cache 期限切れ かつ 取得中でない
  stale --> success: 再取得成功
  error --> success: 再取得成功
  offline --> success: online 復帰後の再取得成功
```

- `isEmpty` は status とは独立。`success` でも `items: []` なら EmptyState を出す(Calendar は常に `isEmpty=false`)。
- 設定エラー(`settingsError`)の Widget は取得せず、`DATA_INVALID` の error になる。有効な cache があれば stale で表示する。

### 5.5 再取得トリガー

| トリガー | 実装 | 対象 |
| --- | --- | --- |
| 定期 | `refetchInterval = refreshIntervalSec` | 全 Widget(0 なら無効) |
| 日付跨ぎ | `useMidnightRefresh`(00:00) | definition が `refreshAtMidnight: true` の Widget(Weather, Calendar) |
| ネットワーク復帰 | `useOnlineRefresh` | status が error / stale / offline の Widget |
| 手動 | Header の更新ボタン → `REFRESH_WIDGETS` | 表示中の Widget |
| アプリ全体再読込 | `useAutoReload`(`autoReload.intervalMinutes=360`) | ページ全体 |
| 静的 JSON の鮮度 | cache buster `?v=floor(now / interval)` | Traffic, News |

再取得しないもの: window focus、mount 時(`refetchOnMount: false`)、DisplayMode の切替。

### 5.6 表示モードと画面遷移

```mermaid
flowchart LR
  Home["home<br/>全 Widget の quick-look"] -- "カードをタップ<br/>SET_DISPLAY_MODE(detailDisplayMode)" --> Detail["detail<br/>該当 Widget のみ拡大表示"]
  Detail -- "Header の Home ボタン /<br/>Android back(history.back)" --> Home
```

- `DisplayMode` は `home` と各 Widget の detail(`weather` / `calendar` / `traffic` / `news` / `petPhoto` / `stocks`)。
- `useDisplayModeHistory` が detail に入るときだけ history entry を 1 つ積み、back で home に戻す。reload 後に古い detail state が残らないよう初期化する。
- Calendar の週 / 月は Calendar 内部の view mode であり、DisplayMode にしない。
- 操作はすべて `DashboardCommand`(`SET_DISPLAY_MODE` / `REFRESH_WIDGET` / `REFRESH_WIDGETS`)経由。音声や Webhook からの command は未実装で、実装する時に種類を追加する。

### 5.7 画面レイアウト

```text
+--------------------------------------------------------------+
| Header: 時計 / 日付 / 場所 / Online・最終更新・error・stale 件数 | ~10%
+------------------------------+-------------------------------+
| Weather                      | Calendar                      | ~42%
+--------------------+---------+----------+--------------------+
| Traffic            | News               | PetPhoto           | ~48%
+--------------------+--------------------+--------------------+
                 基準 viewport 1524 x 1016 CSS px
```

配置は `src/index.css` の Widget type ごとの `grid-area`(`.widget-weather { grid-area: weather }` など)で決まる。config には配置の項目はない。

detail 表示では対象 Widget だけを残して拡大する。はみ出し検査用に measurement probe class(`widget-detail-root` などと Widget 別 class)を DOM に付与し、`scripts/layout-probe-check.mjs` が headless Chrome で `scrollHeight <= clientHeight + 1` などを検査する。

---

## 6. データ契約

### 6.1 Widget データ型(要約)

| 型 | 必須 | 主な任意項目 |
| --- | --- | --- |
| `WeatherData` | `locationName`, `currentTempC`, `conditionLabel`, `updatedAt` | 体感・最高最低・`displayCondition`・`hourlyForecast`・`dailyForecast`(UV・日の出入りを含む) |
| `CalendarData` | `items[]`(`id`, `title`, `startsAt`) | `endsAt`, `isAllDay`, `calendarName`, `location` |
| `TrafficData` | `updatedAt`, `lines[]`(`id`, `name`, `status`, `updatedAt`) | `generatedAt`, `operator`, `delayMinutes`, `statusText`, `detail`, `reason`, `recoveryEstimate`, `alternateTransport` |
| `NewsData` | `items[]`(`id`, `title`) | `generatedAt`, `summary`(最大 400 字), `category`, `priority`, `source`, `publishedAt` |
| `PetPhotoData` | `totalPhotos`, `selectedForPeriod` | `photo`(`id`, `src`, `favorite`) |

`TrafficLineStatus = "normal" | "delayed" | "partiallyDelayed" | "suspended" | "unknown"`。Traffic は Service 層で status の重い順 → config の `priority` 順に並べ、`maxItems` で切る。

### 6.2 エラー契約

```ts
type WidgetErrorCode =
  | "NETWORK_ERROR" | "CORS_ERROR" | "API_RATE_LIMIT" | "AUTH_ERROR"
  | "DATA_EMPTY" | "DATA_INVALID" | "TIMEOUT" | "UNKNOWN_ERROR";
```

| 事象 | 正規化結果 | retryable |
| --- | --- | --- |
| HTTP 401 / 403 | `AUTH_ERROR` | false |
| HTTP 429 | `API_RATE_LIMIT` | true |
| その他の HTTP エラー / 通信失敗 | `NETWORK_ERROR` | true |
| 10 秒超過 | `TIMEOUT` | false |
| JSON 解析失敗 / 契約検証 NG | `DATA_INVALID` | false |
| サーバーが `{ "error": { code, message, retryable } }` を返した場合 | その値を採用(code が既知の場合のみ) | payload に従う |

サーバーが返す成功 payload は Widget データ型そのもので、`{ data: ... }` で包まない。Frontend は schema の parse 結果だけを使うので、contract にない項目は Widget と cache に届かない。

### 6.3 localStorage cache

```ts
// key: widget-cache:{widgetId}
type WidgetCacheRecord<T> = { data: T; fetchedAt: string; expiresAt: string; schemaVersion: 1 };
```

- `schemaVersion` が違う、形が壊れている、`dataSchema` を通らない場合は復元しない。
- 期限切れでも取得失敗時の stale 表示には使う。
- 対象は public-safe な WidgetData だけ。Private data を扱う時は cache しない仕組みを、その機能と一緒に作る(`api-calendar-worker-contract.md`)。

---

## 7. 障害の局所化

```mermaid
flowchart TB
  E1["config の 1 Widget が不正<br/>(settings / 負の更新間隔)"] --> R1["該当 Widget のみ ErrorState(cache があれば stale)。他は表示継続"]
  E2["未登録の Widget type"] --> R2["UnknownWidget を表示"]
  E3["Widget の描画例外"] --> R3["Widget ごとの ErrorBoundary で遮断"]
  E4["取得失敗"] --> R4["cache があれば stale、なければ error / offline"]
  E5["ODPT 1 路線の失敗"] --> R5["その路線だけ unknown(取得失敗)"]
  E6["News 全フィード失敗"] --> R6["generator が例外 → 前回の news.json を配信し続ける<br/>/healthz の lastError に記録"]
  E7["Pages デプロイ失敗"] --> R7["前回成功した artifact が表示され続ける<br/>GitHub の失敗メール通知に依存"]
```

---

## 8. セキュリティ / プライバシー境界

### 8.1 信頼境界

```mermaid
flowchart LR
  subgraph Public["公開とみなす領域(ブラウザに届くもの全部)"]
    FE["frontend bundle / VITE_* 変数"]
    CFG["dashboard.config.ts"]
    PJ["public/data/*.json"]
    PA["public/pets/*.jpg / icons"]
    LSC["localStorage cache"]
  end
  subgraph ServerSide["サーバー側(secret を置いてよい)"]
    ENV["server/local.env(gitignored)"]
    GENJ["generator / local-server"]
  end
  subgraph LanOnly["LAN 内限定(公開禁止)"]
    NHKJ["server/generated/data/news.json(NHK)"]
  end
  ENV --> GENJ --> NHKJ
  GENJ -- "正規化済み・secret なしの JSON のみ" --> Public
```

### 8.2 ルール要約

- ブラウザへ届くコード・config・JSON・画像はすべて公開されうる。`VITE_` 変数は secret ではない。
- API key、token、private URL、private calendar ID、個人予定の内容を frontend・config・テスト・生成 JSON・ログ・スクリーンショットに置かない。
- ODPT consumerKey は `server/local.env` のみ。リクエスト URL(query に key を含む)はログにも生成 JSON にも出さない。
- NHK の見出しは LAN 内表示のみ。commit も Pages デプロイもしない(`server/generated/` は gitignored)。
- mock と実データを暗黙に混ぜない。provider は config で明示する。
- private Google Calendar は対象外。導入時は段階制(Phase 1〜5、Addendum §2)と busy block 契約(`予定あり` のみ、cache しない)に従う。

### 8.3 ローカルサーバーの露出面

| 項目 | 現状 |
| --- | --- |
| bind | `0.0.0.0:8080`(LAN 上の全端末から到達可能) |
| 認証 | なし |
| メソッド | GET / HEAD のみ(他は 405) |
| パス | `..` と NUL を拒否。`dist/` と `server/generated/data/` 配下だけを配信(受信メールを置く `server/generated/mail/` は配信しない) |
| `/healthz` | job ごとの最終成功 / 失敗時刻とエラーメッセージ(URL・key は含めない) |
| 通信 | 平文 HTTP(LAN 内前提) |

脅威モデル、受け入れたリスク、禁止事項(ポート開放しない等)は Addendum §19 を正とする。

---

## 9. ビルド・デプロイ・運用

### 9.1 ブランチと CI

```mermaid
flowchart LR
  F["feature/*"] -- "push" --> CI["CI(ci.yml)<br/>npm ci → build → test:run → test:layout → lint"]
  D["develop"] -- "push" --> CI
  F -- "ff merge" --> D -- "git merge --ff-only" --> M["main"]
  M -- "push" --> DP["Deploy Pages(deploy-pages.yml)<br/>npm ci → generate-news / generate-traffic →<br/>test:run → test:layout → build → Pages"]
```

- PR は使わず、ローカルで検証してから fast-forward merge する(README)。
- commit 前の必須検証: `npm run build` / `npm run test:run` / `npm run lint`。layout 変更時は `npm run test:layout` も実行する。
- テストは実 API を呼ばない。Vitest は `TZ=Asia/Tokyo` 固定。

### 9.2 系統 A: ローカルサーバーの起動手順(現行の kiosk 主経路)

ホームサーバー(LAN 内の Ubuntu の NUC)で `main` から動かす。OS の準備と systemd の登録を含む全手順は README。

```bash
# 初回のみ
npm ci
cp server/local.env.example server/local.env   # ODPT の 2 つの key を記入

# フロントのビルド(base path は '/'。VITE_BASE_PATH を設定しない)
npm run build

# サーバー起動(dist/ を配信し、News 30 分・Traffic 5 分ごとに再生成)。常時運用は systemd の smart-display サービス
npm run serve:local
# 動作確認: http://localhost:8080/healthz
```

| 環境変数 | 既定値 | 意味 |
| --- | --- | --- |
| `LOCAL_SERVER_HOST` / `LOCAL_SERVER_PORT` | `0.0.0.0` / `8080` | 待ち受け |
| `NEWS_REFRESH_MINUTES` / `TRAFFIC_REFRESH_MINUTES` | `30` / `5` | 再生成間隔 |
| `NEWS_FEEDS_JSON` | NHK cat0 + cat5 | フィード一覧(JSON 配列) |
| `NEWS_MAX_ITEMS` / `NEWS_TIMEOUT_MS` | `5` / `15000` | 件数・タイムアウト |
| `ODPT_CENTER_CONSUMER_KEY` / `ODPT_CHALLENGE_CONSUMER_KEY` | なし | 未設定の路線は `unknown` |
| `MAIL_IMAP_USER` / `MAIL_IMAP_PASSWORD` | なし | 運行情報メールの受信(Addendum §21)。両方あるときだけ有効。Gmail のアプリパスワードを使う |
| `MAIL_IMAP_HOST` / `MAIL_IMAP_PORT` / `MAIL_IMAP_MAILBOX` / `MAIL_REFRESH_MINUTES` | `imap.gmail.com` / `993` / `INBOX` / `5` | 受信先と間隔 |
| `TRAFFIC_MAIL_TTL_MINUTES` | `180`(仮) | メールで届いた遅延・見合わせを有効とみなす時間。過ぎると使わない |
| `TRAFFIC_MAIL_YAHOO_ENABLED` | なし(無効) | `1` で Yahoo!路線情報のメールも読み取る(Addendum §21) |
| `TRAFFIC_MAIL_RETENTION_HOURS` / `TRAFFIC_MAIL_SAMPLE_RETENTION_DAYS` / `TRAFFIC_MAIL_SHADOW_LOG_RETENTION_DAYS` | `24` / `30` / `90` | 手元に保存したメールとシャドーログの保持期間。Gmail は削除しない |

- 自動起動: `server/smart-display.service`(systemd unit の雛形)を `/etc/systemd/system/` に入れて `enable` する。`Restart=always` で、落ちた時と再起動後に自動で立ち上がる(Addendum §24)。
- frontend を変更したら `npm run build` をやり直す。サーバーは `dist/` を読むだけなので再起動は不要だが、タブレット側は再読込(6 時間ごとの autoReload か手動)まで旧ビルドのまま動く。
- `server/sleep-display-and-close-apps.ps1` は開発 PC 用の補助スクリプト(GUI アプリを閉じてディスプレイをスリープ)。サーバー本体とは独立。

### 9.3 系統 B: GitHub Pages

- `main` への push または手動 dispatch で `deploy-pages.yml` が動く。cron は廃止済み。
- `VITE_BASE_PATH=/IncredibleSmartDisplay/` でビルドし、`resolvePublicAssetPath` が asset / JSON パスに base を付ける。
- 生成 JSON は Actions の作業ディレクトリ内で作り、artifact にだけ含める(repository へ commit しない)。
- Repository settings の Pages source は GitHub Actions。

### 9.4 タブレット(Fully Kiosk Browser)

| 設定 | 値 |
| --- | --- |
| Start URL | 系統 A: `http://<pc-ip>:8080/`(系統 B: Pages URL) |
| Fullscreen / Kiosk Mode / Keep Screen On / Autostart on Boot | ON |
| Screen Orientation | Landscape |
| Set initial scale for older websites | 200%(→ 1524 x 1015 CSS px) |
| Pull to Refresh / Pinch to Zoom | OFF |
| Auto Reload on Internet Reconnect | ON |
| viewport 確認 | `/debug-viewport.html` |

### 9.5 定常運用作業

| 作業 | 手順 |
| --- | --- |
| ペット写真の更新 | `private-pet-photos/`(gitignored)に元写真 → `npm run prepare-pet-photos` → `public/pets/` と `manifest.json` を再生成 → 検証して commit。大量の写真は約 4 MiB ずつ分けて push |
| 生成ジョブの確認 | `/healthz` の `lastSuccessAt` / `lastError` |
| 路線の追加・変更 | `dashboard.config.ts` の `lines` と `scripts/odpt-traffic-source.mjs` の `LINE_SOURCES` を揃える |
| UI 変更 | `documents/` に比較 HTML preview → セルフレビュー → ユーザー承認 → 実装 → 1524 x 1016 で再確認 |

---

## 10. ディレクトリ構成

```text
src/
  app/App.tsx                 QueryClient と DashboardProvider の組み立て
  config/                     dashboard.config.ts(構成)/ validateConfig.ts(検証)
  registry/widgetRegistry.ts  type → WidgetDefinition
  layouts/DashboardShell.tsx  可視 Widget の決定、ErrorBoundary、refresh hooks
  contexts/DashboardContext   displayMode、command、header status 集計
  hooks/                      useWidgetData と各種 refresh / history / now
  services/{widget}/          provider 分岐・schema 検証・mapping
  services/jsonProvider.ts    staticJson transport(schema 検証、structured error)
  widgets/{widget}/           schema(contract)、definition、型、描画、表示用の純ロジック
  components/                 WidgetFrame、Card、状態表示、HeaderBar 等の共通 UI
  utils/                      cache、status、queryPolicy、date、layoutProbe 等
  test/mocks/                 テスト用の固定データ(fixture)
scripts/                      News / Traffic generator、ODPT source、写真準備、layout probe
server/                       local-server.mjs、systemd unit の雛形、local.env.example
data-sources/                 手動 Traffic ソース(Pages ビルド用)
public/                       data/*.json、pets/、icons/(自己ホスト)、debug-viewport.html
documents/                    計画書・判断ログ・契約・UI 比較 preview HTML
.github/workflows/            ci.yml、deploy-pages.yml
```

---

## 11. 拡張の手順

### 11.1 Widget を追加する

1. `src/widgets/{name}/`: `schema.ts`(settings / data の zod schema)、`types.ts`(`z.infer` で導出)、`{name}.definition.ts`、`{Name}Widget.tsx`、`index.ts`
2. `src/services/{name}/`: Service(`schema.ts` の schema で検証)。テスト用の固定データは `src/test/mocks/` に置く
3. `widgetRegistry.ts` に登録、`WidgetType` と(detail を持つなら)`DisplayMode` に追加
4. `dashboard.config.ts` に provider を明示し、`src/index.css` に Widget type の `grid-area` を追加
5. Service の contract test、Widget の描画テスト、detail を持つなら probe class と `layout-probe-check.mjs` の検査
6. 方針に影響するなら `ImplementationPlan.md` / Addendum を更新

### 11.2 provider を追加・移行する

Service の adapter、settings schema、contract test、config の変更で完結させる。Widget component や layout の書き換えが必要になる場合は、契約設計を見直すサインとして扱う。

### 11.3 private data(将来)

Cloudflare Access 方式(Addendum §13)は不採用になった。ホームサーバー(Addendum §24)上の「LAN 内限定 endpoint」を前提とした access-control model を決め、`api-calendar-worker-contract.md` と `kiosk-private-access-checklist.md` を改訂してから着手する。LAN 内限定であることだけでは private data を配信する理由にならない(Addendum §19)。

---

## 12. 既知のギャップと文書の不整合(2026-10-03 時点)

実装と文書を突き合わせて見つかった点。解消したものは「対応」列に記録する。

| # | 内容 | 根拠 | 対応 |
| --- | --- | --- | --- |
| 1 | README の Fully Kiosk Start URL が GitHub Pages のままで、系統 A の URL がない | `README.md`「Fully Kiosk Browser 推奨設定」 | 解消(2026-10-03) |
| 2 | README の「交通情報 JSON の手動運用」が旧 8 路線・手動更新前提のまま | `README.md`、Addendum §17 | 解消(2026-10-03) |
| 3 | 全体リロードの方針が食い違う。Addendum §14 は「アプリ側に実装せず Fully Kiosk の 04:00 hard reload」、README と config は「アプリ側 `autoReload`(6 時間)を使い Fully Kiosk の periodic reload は使わない」 | Addendum §14、`README.md`、`dashboard.config.ts` | 解消(2026-10-04、アプリ側 6 時間ごとに統一) |
| 4 | Traffic 手動ソースの鮮度警告(30 日閾値、`confirmedAt`)が文書にあるが未実装 | Addendum §6、`scripts/generate-traffic-json.mjs` | 文書から廃止(2026-10-03、Addendum §6) |
| 5 | `index.html` が `lang="en"` / `title="temp-scaffold"` のまま | Addendum §16 | 未対応 |
| 6 | `theme`(`mode: "dark"` など)、`layout`、`commands` の config 値がどこからも参照されていない。UI は常時ライトテーマ | `src/types/dashboard.ts`、`grep` 結果 | 解消(2026-10-03、Addendum §20) |
| 7 | `useMidnightRefresh` が `["weather", "calendar"]` を shared hook 内に直書きしている(「shared layer に Widget type switch を増やさない」に反する) | `src/hooks/useMidnightRefresh.ts` | 解消(2026-10-03、`refreshAtMidnight`) |
| 8 | データ契約が 2 か所に別々に書かれている(Service の手書き型ガードと definition の zod schema)。片方だけ更新されるとずれる | `calendarService.ts` と `calendar.definition.ts` など | 解消(2026-10-03、`widgets/{name}/schema.ts`) |
| 9 | Header の「最終更新」は frontend の取得成功時刻で、データ自体の鮮度(`generatedAt`)ではない。generator が止まって古い JSON を返し続けても `success` に見える | `useWidgetData.ts`、`headerStatus.ts` | 未対応 |
| 10 | ODPT Challenge2026 の提供保証が 2027-03-12 で終わり、東急目黒線と JR山手線は `unknown` になる見込み。以前の代替案(鉄道コム RSS)は提供されていなかった | Addendum §17、§21 | 調査済み・方針未決(2026-10-04、Addendum §21) |
| 11 | 系統 A は開発用 PC 上で動いており、PC のスリープ・再起動・Windows Update でサーバーが止まる。死活監視はない | `server/`、Addendum §17 | 一部解消(2026-10-10、Ubuntu PC へ移して systemd で自動再起動し、スリープを無効にした。死活監視はまだない。Addendum §24) |
| 12 | `public/pets/` に約 57 MB の JPEG が commit されており、系統 B で公開もされている | `public/pets/` | 未対応 |
| 13 | 旧 `development` branch がローカルと remote に残っている | `git branch -a` | 未対応 |
| 14 | AGENTS.md と ImplementationPlan.md が GitHub Pages 公開を前提にしたままで、LAN サーバーの脅威モデルがない | `AGENTS.md`、Addendum §13 | 解消(2026-10-03、Addendum §19) |
| 15 | 文書間で矛盾した時の優先ルール(「新しく具体的な方を優先」)が判断不能 | Addendum 冒頭 | 解消(2026-10-03、AGENTS.md の文書ごとの役割) |
| 16 | 設定エラーの Widget が ErrorState にならず、永久に loading 表示になる | `useWidgetData.ts` | 解消(2026-10-03、Addendum §20) |
| 17 | config の `area` と `fallbackArea` が配置に効いていない(配置は CSS の Widget type ごとの grid-area) | `index.css`、`DashboardShell.tsx` | 解消(2026-10-03、削除) |
| 18 | 存在しない Worker 向けの `workerJson` と、それ専用の `privateNoStore` が残っている | `jsonProvider.ts` ほか | 解消(2026-10-03、削除) |
