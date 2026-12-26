# Implementation Plan Addendum

この文書は [ImplementationPlan.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/ImplementationPlan.md) を補足する判断ログ(なぜ・いつ決めたか)です。現在の設計と方針は ImplementationPlan.md が持ちます。
現在の判断ではなくなった節は、冒頭に `Status (YYYY-MM-DD): Superseded` または `Retired` を付けて経緯として残します。
文書間の矛盾は文書のバグとして扱い、どちらかを黙って優先せず、ユーザーに確認してから同じ変更で直します(AGENTS.md)。

## 1. API migration review outcome

Mock から API へ移行する過程で、GitHub Pages frontend が private Google Calendar へ直接アクセスする設計は不適切だと判断した。

理由:

- GitHub Pages は公開静的配信であり、bundle、config、public asset、generated JSON は閲覧可能。
- `VITE_` environment variable は秘密情報ではなく公開値。
- Google Calendar private data は、event title、location、calendar name、calendar ID、参加者、予定の存在自体が個人情報になりうる。
- Fully Kiosk Browser は家庭内端末向けの表示手段であり、配信元 URL のアクセス制限を自動的に提供しない。
- Public Worker URL が private data を返すだけでは、frontend から直接呼ぶ場合と本質的な露出リスクが残る。

結論:

- 現行 frontend は public-safe data のみ扱う。
- Private data は、アクセス制限、最小化、cache、log、error message、端末紛失時の影響を検討してから導入する。
- Calendar は `localDate` を現行通常運用とし、private Google Calendar access は将来 phase に分離する。

## 2. Calendar privacy rollout

Calendar private data は以下の phase で導入判断する。

### Phase 1: local date only

- `dashboard.config.ts` の primary Calendar は `provider: "localDate"`。
- Network request を行わない。
- `CalendarData.items` は空配列でよい。
- Quick Look と Detail は今日、曜日、明日、週、月を表示する。
- Event 0 件は正常状態。Calendar Widget の EmptyState にはしない。
- Google Calendar API、private iCal URL、OAuth token、event title、location、calendar name は対象外。

### Phase 2: public-safe worker mock

**Status (2026-10-03): Superseded.** Cloudflare Worker 前提の段階だったため、LAN 配信への移行(§13、§19)と `workerJson` の削除(§20)で不要になった。以下は経緯として残す。

- Worker mock endpoint は `workerJson`、CORS、structured error、deploy routing の検証に限る。
- Payload は dummy event または minimized busy block のみ。
- Private Google Calendar access はまだ行わない。

### Phase 3: public-safe calendar-like data

- Holiday、手動 JSON、公開可能な予定、minimized busy block を `staticJson` で扱える。
- Private title、location、calendar name はまだ扱わない。

### Phase 4: private calendar candidate

2026-10-03 時点の前提: Kiosk は LAN 配信へ移行済みのため、下記のうち「家庭内 network からのみ到達できる local service」を軸に、ホームサーバー導入時に検討する(§19)。Cloudflare / IP allowlist 系の選択肢は §13 で不採用とした。

Private Google Calendar access は次のいずれかの access-control model が実機で成立した場合のみ検討する。

- Stable authenticated hosting。
- Home IP allowlisting with DDNS and kiosk-safe IPv4 operation。
- Cloudflare Access などの認証付き gateway。
- 家庭内 network からのみ到達できる local service。
- その他、公開 URL が private calendar data を返さない構成。

Worker secrets は OAuth credential、refresh token、calendar identifier を保持してよいが、frontend へ private data を返す endpoint はアクセス制限が必須。

### Phase 5: detailed private fields

Event title、location、calendar name、複数 calendar、rich week/month view は、privacy risk と kiosk operation risk を明示的に受け入れてから有効化する。
`予定あり` のような minimized display mode は残す。

## 3. Calendar UI direction

- Calendar の home quick-look と detail view は first-party app layout とする。
- Google Calendar iframe は短期検証または public-safe calendar の補助表示に限る。
- iframe は layout probe で検証しづらく、kiosk reliability の primary surface にしない。
- `week` と `month` は Calendar 内部 view mode とする。
- `calendar-week` と `calendar-month` を別 Widget、別 route、別 DisplayMode に分けない。
- Week は operational default。Month は selected-day rail を持ち、直近確認の用途を失わない。

## 4. Public data contracts

Frontend は WidgetData contract に正規化済みの public-safe payload だけを受け取る。

Provider names are adapter choices, not architecture boundaries.
`staticJson` should remain a thin transport over the WidgetData contract (since 2026-10-03 it validates with the widget's zod schema, §20). If a future implementation needs GitHub Actions artifacts, Cloudflare Workers, home LAN services, authenticated hosting, or another source, add or replace adapters without changing Widget rendering contracts, Dashboard display modes, or shared query/cache hooks.

Design rules:

- Depend on `WidgetData`, `WidgetService`, `WidgetDefinition`, and provider-neutral utilities.
- Treat `localDate`, `staticJson`, `staticManifest`, `openMeteo`, and Stocks' `mock` as replaceable adapters.
- Keep vendor-specific fields and response shapes outside WidgetData.
- Prefer a new adapter or mapper over leaking a temporary source shape into components.
- When a temporary helper starts to carry reusable behavior, rename or split it into a provider-neutral utility before other widgets depend on it.
- A provider migration should be mostly service tests plus config changes. It should not require Dashboard layout or Widget component rewrites unless the product surface itself changes.

### Static JSON

`staticJson` は GitHub Pages で公開してよい JSON を読む provider。

Rules:

- API key、private URL、token、認証付き feed、private event を含めない。
- JSON は Widget ごとの data contract に合わせる。
- Frontend service は JSON を再検証し、malformed data を `DATA_INVALID` として扱う。
- `generatedAt` を持てる Widget は artifact freshness の表示や test に利用する。
- Static JSON は public cache される前提で設計する。

### Worker JSON

**Status (2026-10-03): Retired.** `workerJson` transport は実在しない Cloudflare Worker 用で、一度も使われないまま削除した(§20)。Structured error の形はサーバーが返す JSON 全般の contract として ImplementationPlan.md に残る。以下は経緯として残す。

`workerJson` は live endpoint 用の薄い transport。

Rules:

- Success payload は正規化済み WidgetData。
- Failure payload は structured error。
- Frontend は Worker 内部の Google Calendar、RSS、交通 API、market API などを知らない。
- Worker error message は secret、private URL、token、provider 内部 detail を含めない。
- `workerJson` endpoint が private data を返す場合は access control が必須。

Structured error:

```json
{
  "error": {
    "code": "API_RATE_LIMIT",
    "message": "Provider rate limited the request",
    "retryable": true
  }
}
```

`code` は frontend の `WidgetErrorCode` に合わせる。

## 5. News operation

現行の News real-data path:

```text
Public RSS or public API
  -> scripts/generate-news-json.mjs
  -> normalized NewsData
  -> public/data/news.json
  -> frontend staticJson provider
  -> NewsWidget
```

Rules:

- Frontend は RSS を直接 fetch しない。
- Generator は secret、API key、private feed を前提にしない。
- `NEWS_FEEDS_JSON`、`NEWS_MAX_ITEMS`、`NEWS_OUTPUT_PATH`、`NEWS_TIMEOUT_MS` で運用時に調整する。
- Generated JSON は新しい記事順に並べる。
- Contract tests は shape、item count、date validity、descending date order、unique ids、placeholder text absence を確認する。
- 通常 CI は real RSS へ通信しない。Parser と normalizer は fixture test で検証する。

## 6. Traffic operation

現行の Traffic real-data path:

```text
data-sources/traffic.manual.json
  -> scripts/generate-traffic-json.mjs
  -> normalized TrafficData
  -> public/data/traffic.json
  -> frontend staticJson provider
  -> TrafficWidget
```

`TrafficData` minimum contract:

```json
{
  "generatedAt": "2026-05-30T03:30:00.000Z",
  "updatedAt": "2026-05-30T12:30:00+09:00",
  "lines": [
    {
      "id": "jr-yamanote",
      "name": "山手線",
      "operator": "JR東日本",
      "status": "normal",
      "updatedAt": "2026-05-30T12:29:00+09:00"
    }
  ]
}
```

Rules:

- `lines[].status` は `"normal" | "delayed" | "partiallyDelayed" | "suspended" | "unknown"`。
- Manual source は対象路線を原則削除せず、未確認は `unknown` とする。
- External traffic API や Worker 化は次 phase。Frontend の通常 provider は `staticJson` のまま。
- 取得方式を変える場合も、サーバーが返す payload は `TrafficData`。
- Frontend は provider-specific status code や provider payload を受け取らない。

### Manual data staleness detection

**Status (2026-10-03): Retired.** 実装されないまま、Kiosk の Traffic は ODPT の自動取得(§17)へ移った。`data-sources/traffic.manual.json` は Pages デモ用の全路線 `unknown` プレースホルダーだけになり、30 日警告を出す意味がなくなったため廃止する。配信中の JSON 自体が古くなる問題(generator が止まっても画面上は正常に見える)は別課題として扱う。以下は経緯として残す。

`data-sources/traffic.manual.json` は人手更新前提のため、構文的に正しいまま内容だけ古くなっても generator と deploy は正常終了してしまう。「壊れていない」と「新しい」を区別して検知する。

Rules:

- `scripts/generate-traffic-json.mjs` は全 `lines[].updatedAt` のうち最も古いものを閾値(目安 30 日)と比較する。閾値を超えた場合、deploy は失敗させず warning のみ出す。deploy を失敗させると前回成功 artifact がさらに古いまま残り続け逆効果になるため。
- Per-line `updatedAt` だけでは「人間が実際に中身を見直したか」までは保証できない。ファイル全体に対する `confirmedAt` のような人手更新フィールドを設け、これが閾値を超えた場合も同様に warning を出す運用を検討する。
- Warning は当面 GitHub Actions のログ出力に留め、Header UI への反映は過剰反応を避けるため見送る。

## 7. Artifact-only refresh

**Status (2026-07-19): retired.** The kiosk tablet is now served by the local server (§17), which regenerates
News/Traffic in-process. The deploy workflow's 15-minute cron trigger was removed; push/manual deploys remain for an
optional public demo build. Unpublish the Pages site (Settings → Pages) once the local server has proven stable
(retirement criteria and steps: §19).
The rules below are kept for reference while Pages remains available as a fallback.

News と Traffic の scheduled refresh は、当面 Pages artifact 生成時に JSON を生成する方式を優先する。

Rules:

- Deploy workflow は push、manual dispatch、scheduled run で実行できる。
- Scheduled run は 15 分ごとを目標にできるが、外部 feed の負荷と鮮度要件を見て調整する。
- Artifact-only 運用では repository history へ generated JSON commit を積まない。
- Each run は fresh checkout から始まるため、News と Traffic は同じ run で毎回生成する。
- Generator 失敗または contract test 失敗時は deploy を失敗させる。
- 前回成功した Pages artifact が表示継続することを運用上の fallback とする。

### Failure visibility

前回成功 artifact の表示継続は、失敗が起きても kiosk 画面上は何も変わらないことを意味する。そのため人間が失敗に気づく手段を別途明記する。

Rules:

- 新しい通知インフラ(Slack/Discord webhook など)は作らない。GitHub の標準機能である workflow failure の email 通知に依存する。運用側で repository の notification 設定が有効になっていることを前提とする。
- 通知が来た際の一次対応は、generator のログを確認し、外部 feed 側の変更や manual data の記法ミスを疑うことから始める。
- 連続失敗が続く場合、原因が外部要因(feed 仕様変更など)か内部要因(manual json の記法ミス)かをまず切り分ける。

## 8. Cache and personal data

Current cache は public-safe WidgetData のみを対象にする。

Rules:

- Private personal data を `localStorage` に保存しない。
- Cache key は `widget-cache:{widgetId}`。
- `schemaVersion` 不一致、malformed data、contract mismatch は復元しない。
- サーバーが返す JSON は contract schema で検証し、parse 結果だけを cache 候補にする。
- Future private calendar では cache 無効、短 TTL、busy block のみなど、別 policy を設ける。

## 9. Logging and diagnostics

Logs は公開されうる前提で扱う。

禁止:

- API key、token、private URL、private iCal URL、Webhook URL。
- Google Calendar event title、location、calendar name。
- Worker 内部 provider error payload の丸出し。
- Request header や Authorization header。

推奨:

- `code`, `widgetId`, `field`, `provider`, `retryable` のような構造化された公開安全な情報。
- URL は必要なら origin や provider name までに抑える。
- Validation error は field 名中心にし、入力値全文を出さない。

## 10. Layout probes

Detail layout work は measurement probe class を維持する。

Shared classes:

- `widget-detail-root`
- `widget-detail-primary`
- `widget-detail-secondary`
- `widget-detail-list`
- `widget-scroll-region`

Widget-specific classes:

- `weather-detail-root`, `weather-detail-top`, `weather-detail-now`, `weather-detail-daily`, `weather-detail-note`, `weather-detail-hourly`
- `calendar-detail-root`, `calendar-detail-next`, `calendar-detail-summary`, `calendar-detail-week`, `calendar-detail-month`, `calendar-detail-selected-day`
- `traffic-detail-root`, `traffic-detail-summary`, `traffic-detail-impact`, `traffic-detail-lines`
- `news-detail-root`, `news-detail-featured`, `news-detail-list`
- `petPhoto-detail-root`, `petPhoto-detail-media`
- `stocks-detail-root`, `stocks-detail-list`

Primary viewport is `1524 x 1016` CSS px.
Pass criteria:

- Important non-scroll regions have `scrollHeight <= clientHeight + 1`.
- Important child bounds remain inside parent card.
- Horizontal overflow exists only in regions marked as scroll regions.

Use `collectLayoutProbeResults` from `src/utils/layoutProbe.ts` when browser automation is available.

## 11. UI change comparison previews

Any UI change — widget layout, global styles (colors, borders, typography, spacing tokens), or shared components — requires a comparison/debug HTML preview in `documents/`, a self-review against the change's goal, and user review before applying the app change.
The preview should show the target 3:2 viewport and the expected quick-look or detail layout variants where applicable.
This before/after HTML preview practice is not limited to Weather or to widget layout; it applies whenever a change reshapes spacing, adds/removes content blocks, or changes color/contrast/typography tokens, since it lets the user sign off on the visual direction before code changes land.

### Measure real dimensions before mocking flexible-space layouts

A static comparison HTML can be wrong even after the user approves it, if its assumed dimensions don't match the live app. This happened once: a Calendar quick-look mock assumed an 780px card height and used a 5-row month grid; the real card was only 456px tall (358px flex body), leaving about 115px for that grid row, which made the real implementation's grid cells collapse to ~10px and overlap illegibly. The mock still "looked right" in isolation because it was never checked against a measured value.

Rules:

- Before building a comparison HTML for a layout change, distinguish whether the change is (a) restyling content inside an already fixed-size box (e.g. swapping a color, capping an item count) or (b) adding/resizing content inside a `flex: 1` / CSS grid `fr` region where the available space depends on sibling elements.
- For (a), an approximate mock is fine; the exact pixel dimensions rarely change the outcome.
- For (b), measure the real widget card and its existing sibling elements in the running dev server first (e.g. `getBoundingClientRect()` via Playwright at the target kiosk viewport `1524 x 1016`), and hardcode those measured values into the mock's CSS instead of guessing a round number.
- After the user approves a comparison HTML for a case (b) change and the app change is implemented, always re-screenshot the real app at the target viewport to confirm the approved design actually fits, and adjust the implementation (not just the mock) if it doesn't.

## 12. Test strategy

Do not call real external API in unit or integration tests.

Required coverage focus:

- Service contract validation for `staticJson` (via the widget's zod schema).
- Structured error normalization.
- Malformed generated JSON rejection.
- Calendar `localDate` behavior with empty event list.
- Calendar `week` / `month` internal view behavior.
- Cache restore, expiry, schemaVersion mismatch.
- Header error and stale counts.
- DisplayMode change without unintended refetch.
- Layout probe class contract.

## 13. Authenticated kiosk hosting candidate

**Status (2026-10-03): Superseded.** Kiosk の配信を自宅 LAN 内のローカルサーバーへ移した(§17、§19)ため、Cloudflare Access、自宅 IPv4 `/32` allowlist、動的 IP updater、CGNAT 確認、kiosk 専用 SSID を前提とするこの方式は採用しない。Private Calendar はホームサーバー導入時に LAN 内限定の前提で改めて検討する。以下は検討の経緯として残す。

Private Google Calendar、位置情報、家庭内 API など個人情報を含む data source を扱う場合、Cloudflare Pages / Workers / Access は候補にできる。
ただし、Fully Kiosk Browser の無人運用では browser cookie の長期維持を前提にしない。Cloudflare Access の browser session だけに依存する構成は、session expiration、IdP 再認証、Android WebView cookie 消失、Google login の WebView 制限で停止する可能性がある。

### Recommended access model

現時点の推奨候補は、外部利用者には Cloudflare Access login を要求し、家庭内 kiosk には自宅回線の source IP 条件で bypass する構成。

```text
Kiosk tablet on home Wi-Fi
  -> home router global IPv4
  -> Cloudflare Access Bypass policy
  -> Cloudflare Pages / Worker
  -> normalized WidgetData

External browser
  -> Cloudflare Access Allow policy
  -> Cloudflare Pages / Worker
  -> normalized WidgetData
```

Rules:

- Access policy の bypass 条件は原則として自宅グローバル IPv4 の `/32` を使う。
- Dynamic IPv4 の場合は Cloudflare Zero Trust IP list などを API で自動更新する。Cloudflare API token は家庭内 server、router、NAS など server-side boundary に置き、frontend、public JSON、`VITE_`、screenshot、logs には置かない。
- Bypass は identity check と Access request logging を回避するため、自宅グローバル IP 配下の端末が private dashboard に到達できる risk を accepted risk として扱う。
- Worker / Pages Function は secret を保持してよいが、response は WidgetData contract に正規化し、error は structured public-safe error にする。
- Private calendar は最初は busy block または `予定あり` 程度の minimized data を返す。Event title、location、calendar name は別 decision として扱う。
- `localStorage` cache は private WidgetData に使わない。必要な場合は no-store、短 TTL、memory-only など private 専用 policy を定義する。
- Cloudflare Access service token を Fully Kiosk、frontend code、public config、tablet-local file に保存する設計は原則採用しない。採用する場合は端末上の長寿命 secret として明示的な risk acceptance と documentation update が必要。

### Initial private calendar contract

Private Calendar の初期表示は busy block のみとする。予定の多い/少ないの集計表示、event title、location、calendarName は扱わない。

Rules:

- Worker response は [api-calendar-worker-contract.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/api-calendar-worker-contract.md) に従う。
- `title` は固定表示ラベル `予定あり` のみ。
- `location` と `calendarName` は response に含めない。
- Busy block も private data と扱い、`localStorage` cache に保存しない。
- Private fetch 失敗時は stale private data を表示しない。
- 通常 `dashboard.config.ts` は `localDate` のままにし、Cloudflare Access と home IP bypass が検証されるまで private provider を本番有効化しない。
- Kiosk readiness は [kiosk-private-access-checklist.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/kiosk-private-access-checklist.md) で確認する。

### IPv4 / IPv6 decision

Home IP bypass では IPv4 と IPv6 の違いを明示的に扱う。

- IPv4 は通常、自宅 router の global IPv4 1 個を `/32` として allowlist できる。
- IPv6 は端末ごとに global IPv6 address を持つことがあり、Cloudflare から見る source IP が端末ごとに異なる。
- IPv6 address は privacy extension などで変わることがあるため、tablet の単一 `/128` を長期 allowlist する方針は安定しない可能性が高い。
- IPv6 を許可する場合は自宅 LAN prefix の `/64` または ISP delegated prefix の `/56` などを allowlist する可能性があるが、その範囲内の複数端末を trust することになる。
- Kiosk 無人運用では、まず kiosk traffic を IPv4 に寄せ、自宅 IPv4 `/32` bypass で検証する。

### CGNAT precondition check

自宅 IPv4 `/32` allowlist は、その IPv4 が自宅回線専有であることが前提。CGNAT (Carrier-Grade NAT) 配下では同じ IPv4 を他契約者と共有するため、`/32` allowlist が意図しない他者を通す、または安定した単一 IPv4 自体を得られない可能性がある。Phase 4 (private calendar 有効化) に進む前に、必ず以下を確認する。

- Router 管理画面で WAN 側 IPv4 を確認し、`100.64.0.0/10` (RFC 6598 の CGNAT 予約レンジ) に該当しないか確認する。該当する場合は CGNAT 配下と判断する。
- 契約 ISP のプラン種別を確認する。IPoE 系 (v6プラス、transix、OCN バーチャルコネクトなど DS-Lite/MAP-E 方式) は IPv4 部分が CGNAT 共有である前提で扱う。PPPoE (IPv4 単独契約) は専有 IPv4 の可能性が高いが、契約内容で個別確認する。
- Cloudflare Access のアクセスログに記録される source IP と、Router 管理画面上の WAN IP が一致するか照合する。

Decision:

- CGNAT でないと確認できた場合のみ、`/32` allowlist による home IP bypass (Phase 4) に進んでよい。
- CGNAT 配下と判明した場合、IP allowlist にはよらず、kiosk tablet と home 側との間に WireGuard または Tailscale などのトンネルを構成し、端末単位の trust に切り替える方式を優先候補とする。IP ではなく端末証明書/鍵ベースの trust になるため CGNAT の影響を受けない。
- ISP の固定 IPv4 オプション契約への切り替えも代替候補として残すが、追加費用が発生するため優先度は下げる。

### Home IP transition window

自宅回線の WAN IPv4 は DHCP 更新やルーター再起動で変わることがある。IP 変更から server-side updater が Cloudflare allowlist を更新し終えるまでの間、次の 2 つの window が生じる。

- 新 IP がまだ allowlist に追加されていない window: kiosk が一時的に private data にアクセスできなくなる。可用性の問題に留まり、セキュリティ上のリスクではない。既存方針(private fetch 失敗時は stale private data を表示しない)と矛盾しないため、fail closed で構わない。
- 旧 IP がまだ allowlist に残っている window: 自宅が旧 IP を手放した後、その IP が別契約者に再割当てされた場合、その別契約者が一時的に private dashboard へ到達できてしまう可能性がある。これは可用性ではなくセキュリティ上の露出であり、優先して縮小すべき window。

Rules:

- Updater は新 IP の追加と旧 IP の削除を同一実行内で行い、「削除」を「追加」より低優先度にしない。
- Updater の実行間隔(検知から allowlist 反映までの許容時間)を明示的な数値で運用する。目安は 15 分以内。
- Updater が連続して失敗した場合に気づける手段(ログ確認や通知)を用意する。無人で数日気づかれない状態を避ける。
- この window は「home IP bypass 自体を accepted risk として扱う」という既存方針の一部として扱うが、境界時間を明示しないまま放置しない。

### Kiosk IPv4 operation options

方針 A: kiosk 用 hostname / Cloudflare-side control。

- Cloudflare 側で完結させたい場合に検討する。
- Cloudflare IPv6 Compatibility は zone-level setting として扱い、同一 zone 内の特定 hostname だけ IPv4-only にできる前提を置かない。
- 同一 zone 全体の IPv6 を off にするか、kiosk 用に別 domain / separate zone を用意して IPv6 off とする。
- Cloudflare Pages custom domain は Pages dashboard で関連付ける。DNS CNAME だけを直接追加する運用を前提にしない。
- 通常利用 hostname と kiosk hostname を分ける場合でも、private data response の最小化と Worker-side validation は維持する。

方針 B: kiosk 専用 SSID / router-side IPv4-only network。

- Router が SSID ごとの IPv6 disable、VLAN、guest network isolation を提供する場合の第一候補。
- `Home` SSID は IPv4 + IPv6 の通常運用を維持し、`Kiosk` SSID だけ IPv4-only にできる。
- 可能なら kiosk SSID は LAN client isolation を有効にし、internet egress のみ許可する。
- Cloudflare Access から見る source IPv4 は同じ自宅回線配下の端末で共有されるため、この方針だけでは kiosk tablet だけを厳密には識別しない。

Decision guide:

- Router が kiosk 専用 SSID で IPv4-only と client isolation を安定提供できるなら、方針 B を優先する。
- Router が対応しない、または家庭内 network を複雑にしたくない場合は、方針 A の separate domain / separate zone を検討する。
- 同一 zone の特定 subdomain だけ IPv4-only にできる前提で設計しない。
- どちらの方針でも、最終的な security boundary は `home global IPv4 is trusted` であり、kiosk tablet 個体の厳密認証ではない。
- 実装前に tablet 実機で `test-ipv6.com`、target hostname の DNS `A` / `AAAA`、Cloudflare Access logs の source IP を確認する。

## 14. Kiosk app-shell refresh

### Decision (2026-10-04): app-side 6-hour reload

ページ全体のリロードはアプリ側で行う。

- `useAutoReload` が `dashboard.config.ts` の `app.autoReload`(現在 `intervalMinutes: 360`)に従い、ページ読み込みから 6 時間ごとに `window.location.reload()` する。
- Fully Kiosk Browser の Scheduled reload / Periodic reload は使わない。アプリ側と二重にリロードしないため。Fully Kiosk 側は `Auto Reload on Internet Reconnect` だけを使う。
- Version 検知(version.json polling など)は引き続き実装しない。

理由:

- 下の旧方針が Fully Kiosk の hard reload を選んだのは、GitHub Pages / CDN が古い `index.html` を返す問題への対策だった。ローカルサーバー(§17、§19)は `index.html`、`/data/*`、`manifest.json` を `no-store` で返すので、通常のリロードで最新のビルドを取得できる。
- 設定が repository の config にあり、テスト(`useRefreshTriggers.test.tsx`)と履歴で管理できる。Fully Kiosk の設定はタブレットの中にしかなく、見落としやすい。

受け入れる点:

- リロード時刻は固定ではない(ページを読み込んでから 6 時間後)。Detail 表示中でもリロードされて home に戻る。
- リロードの瞬間にサーバーが止まっていると読み込みに失敗し、アプリのタイマーも動かないため自動では復帰しない(Fully Kiosk の旧方針でも同じ)。サーバー復旧後に手動で再読み込みする。

### Superseded plan (Fully Kiosk 04:00 hard reload)

**Status (2026-10-04): Superseded** by the decision above. 以下は GitHub Pages 配信時の検討として残す。

Fully Kiosk Browser は同一タブを常時表示し続けるため、GitHub Pages へ新しい build を deploy しても、起動中の SPA はメモリ上の旧 JS/HTML を使い続け、`dashboard.config.ts` や schemaVersion の変更が反映されない。

Rules:

- App 側にバージョン検知や自動更新の仕組み(version.json polling など)は実装しない。deploy 頻度が低い個人運用では過剰な複雑化になるため。
- 代わりに Fully Kiosk Browser のネイティブ機能 (Scheduled reload / restart) で、1 日 1 回のフルリロードを運用設定する。
- リロード時刻は視聴の妨げにならない深夜帯とし、日付跨ぎの再取得ロジック (23:59-00:00 の Calendar / Weather 再取得) を避けた時間、目安として `04:00 JST` を推奨する。
- 将来 deploy 頻度が上がり日次リロードでは更新反映が遅すぎると判断した場合のみ、軽量な version.json polling によるアプリ内リロード検知を追加検討する。それまでは実装しない。

Reload そのものがキャッシュ済みの古い資産を再表示するだけでは意味がないため、ブラウザ/CDN キャッシュ層も合わせて扱う。

- Fully Kiosk Browser の Scheduled reload は、通常のページ内 reload ではなく、ブラウザキャッシュを無視する hard reload (cache-clear を伴う reload、または reload 前に app cache / WebView cache をクリアする設定) を使う。
- GitHub Pages の配信は `index.html` を短い cache lifetime で返す前提を置かず、hard reload によって cache 有無に関わらず最新の `index.html` を確実に取得できる状態を維持する。
- Vite の hashed asset (`*.[hash].js` など) は長期 cache されてよい。`index.html` が新しい hash を指す限り、hard reload で自動的に新しい asset に切り替わる。
- Hard reload を運用しても、GitHub Pages 側 CDN のエッジキャッシュ TTL が残っている間は最新 build を取得できない可能性がある。deploy 直後すぐには反映されないことを許容し、日次リロードのタイミングで十分反映されていることを前提にする。

## 15. Documentation maintenance

When implementation decisions change, update documents in the same change.

Update [ImplementationPlan.md](/c:/WORKSPACE/IncredibleSmartDisplay/documents/ImplementationPlan.md) when:

- Widget provider policy changes.
- Data source or privacy boundary changes.
- Dashboard config semantics change.
- A new public JSON or Worker contract is introduced.
- A temporary MVP path becomes a stable extension point.

Update this addendum when:

- A risk decision or rollout phase changes.
- An operational workflow changes.
- A rejected design becomes acceptable, or an accepted design is later rejected.

Avoid leaving obsolete guidance such as "Calendar/News/Traffic are mock" when the implementation has moved to `localDate` or `staticJson`.

## 16. Deferred behavior-changing items from the dedupe/cleanup refactor

`documents/RefactoringPlan.md` (2026-07-05, branch `feature/refactor-dedupe`) scoped its refactor to behavior-unchanged
cleanup only. The following items would change runtime behavior and were deliberately left out of that refactor;
they should be picked up as separate, explicitly-scoped changes.

### Meteocons CDN dependency (resolved)

`WeatherWidget.tsx` used to resolve weather icons from `https://unpkg.com/@meteocons/svg@0.1.0/flat` at runtime. The
meteocons SVGs (flat style, MIT-licensed, see `public/icons/meteocons/README.md`) are now self-hosted under
`public/icons/meteocons/` using the same approach as the Material Symbols icons, and `meteoconsBaseUrl` resolves the
local path via `resolvePublicAssetPath`. No runtime CDN dependency remains for weather icons.

### Calendar "now" is fixed at mount time (resolved)

`CalendarWidget.tsx` previously computed `now` with `useMemo(() => new Date(), [])`, so relative labels ("あと15分",
"今日", day/week/month highlighting) froze at whatever time the widget first mounted. A `useNow` hook
(`src/hooks/useNow.ts`) now polls `Date.now()` on a configurable interval (default once a minute) and `CalendarWidget`
uses it instead, keeping these labels current without forcing a full widget remount.

### `index.html` leftover scaffold values

`index.html` still has `lang="en"` and `title="temp-scaffold"`. The app is Japanese-first and no longer a scaffold;
these should be updated (e.g. `lang="ja"` and a real title) in a small, standalone UI/content commit.

### Static JSON generation is GitHub Actions-only (resolved)

Resolved by the local server trial (§17), which regenerates News and Traffic in-process. Original note kept below.

News and Traffic JSON (`public/data/news.json`, `public/data/traffic.json`) are currently generated by GitHub Actions
cron as part of `deploy-pages.yml` (see section 7, "Artifact-only refresh"). A local-server migration needs an
equivalent local cron/scheduled-task setup to regenerate these files on the same cadence, since there will be no
GitHub Actions runner producing them anymore.

### Pre-existing `test:layout` script gap (resolved)

`npm run test:layout` used to fail on the calendar detail check: `scripts/layout-probe-check.mjs` clicked a button by
its English text `"Month"` to switch the calendar to month view, but the button label was localized to `"月"` in an
earlier commit ("Localize calendar widget to Japanese"). The script's button-text selector now matches `"月"`, and the
calendar detail secondary (month view) probe passes in CI.

## 17. Local server trial (2026-07-18)

Update (2026-10-10): the server no longer runs on the development Windows PC. It was moved, without code
changes, to the home server (a LAN Ubuntu NUC) under systemd (§24). The architecture below is unchanged.

A trial of local-server delivery runs on the development Windows PC before buying the planned home server
(used x86 mini PC, see the home-server plan discussed 2026-07-04). Goal: experience the operational feel of
server-hosted data (always-on host, periodic regeneration, failure modes) with zero hardware cost, while writing
only code that carries over to the future mini PC unchanged.

### Architecture

`server/local-server.mjs` (run with `npm run serve:local`, after `npm run build`) is a dependency-free Node HTTP
server that:

- serves the static `dist/` build (SPA fallback for extension-less paths),
- overlays `/data/news.json` and `/data/traffic.json` with freshly generated files from `server/generated/data/`
  (gitignored), falling back to the copies bundled in `dist/`,
- runs the existing generators (`scripts/generate-news-json.mjs`, `scripts/generate-traffic-json.mjs`) as in-process
  interval jobs (news 30 min, traffic 5 min; override via `NEWS_REFRESH_MINUTES` / `TRAFFIC_REFRESH_MINUTES`),
- exposes `/healthz` with per-job last-success/last-error timestamps.

The frontend is unchanged: widgets keep `provider: "staticJson"` with the same relative `/data/...` URLs, which the
local server answers with regenerated content. Tablet access uses `http://<pc-ip>:8080/` on the LAN. GitHub Pages
deployment stays frozen on its existing GitHub Actions flow (ITmedia/Hacker News feeds); do not point the Pages
build at the local feeds.

### News feeds and licensing boundary

The local server defaults to NHK RSS (cat0 主要 + cat5 経済). NHK headlines are for LAN-only display: the generated
`news.json` must never be committed or deployed to GitHub Pages (public redistribution of NHK headlines is not
clearly licensed). `NEWS_FEEDS_JSON` overrides the feed list.

### Traffic: ODPT fetcher (implemented 2026-07-31)

Required lines: 都営三田線 / 東急目黒線 / JR山手線 (`dashboard.config.ts` line ids `toei-mita` / `tokyu-meguro` /
`jr-east-yamanote`). Source survey (2026-07-18) and live verification (2026-07-31):

- 都営三田線: ODPT Center, permanent, CC BY. Reachable via the JSON `odpt:TrainInformation` endpoint on
  `api.odpt.org` with a Center consumerKey.
- 東急目黒線, JR山手線: ODPT チャレンジ2026 limited — data guaranteed only until the challenge ends 2027-03-12; past
  challenges did terminate their APIs (2022 precedent). These are reachable via the same JSON
  `odpt:TrainInformation` vocab, but on a separate host `api-challenge.odpt.org` with a separate
  Challenge2026 consumerKey (registered at challenge2026.odpt.org, developer registration only — do NOT enter the
  contest, entry requires public release of the app which conflicts with the privacy policy). JR-East's realtime
  data is also published as a GTFS-RT protobuf feed (`jreis_odpt_train_alert`), but the JSON endpoint covers what
  this project needs, so no protobuf parsing was implemented.
- No individual-accessible commercial API exists (NAVITIME/駅すぱあと restrict 運行情報 to corporate plans).
- Fallback per line: 鉄道コム運行情報RSS (official aggregate feed); scraping official sites was evaluated and rejected
  (terms risk, maintenance cost, and silent-failure mode where a broken scraper renders as 平常運転).
  **(2026-10-04) The 鉄道コム RSS fallback no longer holds**: 鉄道コム's 運行情報 page is now only a list of links to
  operator sites and no RSS was found. See §21 for the re-survey of long-term sources.

ODPT has no shared status enum across operators: `odpt:trainInformationText` is free Japanese (and sometimes
English) text, and each operator's "normal operation" wording differs (e.g. Toei: `現在、１５分以上の遅延はありません。`;
Tokyu: `〜線は、平常通り運転しています。`; JR-East: `平常運転` / `Service on schedule`). `scripts/odpt-traffic-source.mjs`
matches per-line normal-text patterns captured from live responses on 2026-07-31; anything that doesn't match is
classified by keyword (`見合わせ`/`運休` → suspended, `遅延` → delayed, otherwise → unknown) rather than defaulting to
normal. Those delay/suspension keyword patterns are an unverified hypothesis — no real incident was observed during
implementation — and should be revisited once a real delay is seen.

The traffic job in `server/local-server.mjs` calls `scripts/generate-traffic-json-from-odpt.mjs`
(`fetchOdptTrafficSource` + the shared `writeTrafficJson` writer), fetching all 3 lines with `Promise.all` and
per-line try/catch: a missing consumerKey, HTTP error, empty response, or malformed record surfaces that one line
as `status: "unknown"` with a Japanese `detail`, without failing the other lines or leaving stale data in place.
`server/local.env` (gitignored, copy from `server/local.env.example`) holds `ODPT_CENTER_CONSUMER_KEY` and
`ODPT_CHALLENGE_CONSUMER_KEY`; `local-server.mjs` loads it via `process.loadEnvFile` if present, else falls back to
already-exported shell env vars. Request URLs (which carry `acl:consumerKey` as a query parameter) are never logged
or included in generated JSON, per the no-secrets-in-logs rule in AGENTS.md.

`data-sources/traffic.manual.json` (consumed by the unrelated GitHub Pages demo build via `npm run generate-traffic`,
which is not wired to ODPT) was updated to the same 3 line ids as unknown/placeholder entries so that build doesn't
regress to an empty traffic widget after the `dashboard.config.ts` line-id change.

## 18. News detail full-summary overlay (2026-07-19)

The news detail screen truncated summaries twice: the generator clamped `summary` to 180 chars, and the UI used
`line-clamp-4` (featured) / one-line `truncate` (headline list). Tapping any article in the detail screen now opens
an in-widget overlay showing the title and full summary (backdrop tap, close button, and a 20-second auto-close for
the always-on display). Alternatives evaluated and rejected: navigating to the original article URL (leaves the
kiosk dashboard; Fully Kiosk return-path and whitelist issues), iframe embedding (blocked by news sites'
`X-Frame-Options`/CSP), and in-place accordion expansion (breaks the fixed no-scroll grid). Preview:
`documents/news-detail-summary-expand-comparison.html`.

Supporting change: the generator summary clamp was relaxed to 400 chars (`SUMMARY_MAX_CHARS` in
`scripts/generate-news-json.mjs`) so the overlay has meaningful content; the summary is still bounded because RSS
descriptions are the only body text available (full-article scraping was rejected for licensing and fragility).
The overlay's scrollable summary region carries `widget-scroll-region` so layout probes treat it as an explicitly
scrollable area. `NewsItem` and the service contract are unchanged.

## 19. Delivery premise change: LAN primary, Pages demo (2026-10-03)

### Decision

- Kiosk の主配信経路はローカルサーバー(§17)とする。2026-10-10 に開発用 Windows PC からホームサーバー(LAN 内の Ubuntu の NUC)へ同じコードのまま移した(§24)。
- GitHub Pages は公開デモとして残すが、廃止予定とする。Pages でしか動かない機能は追加しない。
- 「ブラウザへ届くものはすべて公開されうる」という原則は維持する。Repository と Pages デモが公開されており、LAN サーバーにも認証がないため。
- Cloudflare Access / 自宅 IP allowlist 方式(§13)は不採用とした。Private Calendar はホームサーバー(2026-10-10 導入、§24)上で、LAN 内限定の前提で改めて決める。

### LAN server threat model

現状の露出面:

| 項目 | 現状 |
| --- | --- |
| 待ち受け | `0.0.0.0:8080`。自宅 LAN 上の全端末から到達できる |
| 認証 | なし |
| 通信 | 平文 HTTP |
| メソッド | GET / HEAD のみ(他は 405) |
| 配信対象 | `dist/` と `server/generated/data/` 配下だけ。`..` と NUL を含むパスは拒否 |
| `/healthz` | job ごとの最終成功 / 失敗時刻とエラーメッセージ。URL と consumerKey は含めない |
| Secret | `server/local.env`(配信対象外、gitignored)。ODPT へのリクエスト URL はログに出さない |

守るもの:

- ODPT consumerKey(サーバー内のみ。配信対象ディレクトリに置かない)。
- NHK 見出し(再配布ライセンスが不明確。LAN 外へ出さない)。
- 将来の private data(現時点では配信していない)。

受け入れたリスク:

- 自宅 LAN に接続した端末(家族・来客の端末を含む)は、認証なしでダッシュボードと `/healthz` を見られる。現在の配信内容はすべて公開可能なデータなので受け入れる。
- 平文 HTTP のため LAN 内で通信内容を盗聴されうる。同じ理由で受け入れる。

やってはいけないこと:

- ルーターのポート開放、UPnP、トンネル(Cloudflare Tunnel など)でローカルサーバーをインターネットへ公開する。公開すると NHK 見出しの LAN 内限定が崩れる。
- `server/local.env` や secret を含むファイルを `dist/`、`public/`、`server/generated/` に置く。
- 配信対象ディレクトリを repository root などへ広げる。
- このリスク評価のまま private data(カレンダーの予定など)を配信する。LAN 内限定であることは private data を配信してよい理由にならない。導入する場合は、到達できる端末の範囲(来客用 SSID の分離など)と受け入れるリスクを決め、この節を更新してから行う。

運用上の注意:

- サーバー PC でファイアウォール(ufw)を使う場合は、8080 の受信を自宅 LAN のアドレス帯からだけ許可する。
- タブレットの Start URL が変わらないよう、ルーターの DHCP 予約などでサーバー PC の LAN IP を固定する。実際の IP アドレスは文書に書かない。

### GitHub Pages retirement

廃止条件(両方を満たした時点で廃止する):

1. Fully Kiosk Browser の Start URL がローカルサーバーの LAN URL になっている。
2. ローカルサーバー経由の Kiosk 表示が、連続 30 日間、手動復旧なしで続いている(サーバー PC の再起動後の自動起動を含む)。30 日はホームサーバーへ切り替えた日から数える(§24)。

廃止まで:

- Pages の deploy(`main` への push 時)が通る状態を維持する。`data-sources/traffic.manual.json` と ITmedia / HN の既定フィードは Pages デモ専用として残す。

廃止手順:

1. Repository の Settings → Pages で unpublish する。
2. `.github/workflows/deploy-pages.yml` を削除する。CI(`ci.yml`)は残す。
3. Pages 専用になったもの(`data-sources/traffic.manual.json`、`npm run generate-traffic`、`DEFAULT_NEWS_FEEDS` の ITmedia / HN)を整理する。`writeTrafficJson` は ODPT generator が使うので残す。
4. README、ImplementationPlan.md、この節を更新する。

注意: Pages を unpublish しても、repository に commit 済みのペット写真は公開 repository の履歴に残る。

## 20. Thin abstractions refactor (2026-10-03)

### Why

抽象化の仕組み(provider、config 項目、WidgetDefinition の項目)が規模に対して厚い一方で、ルール違反(shared hook への Widget type 直書き、同じ contract の多重定義)が残っていた。仕組みを薄くし、残したルールを確実に守れる状態にする。

### Decisions

- 使われていなかった config(`theme`、`layout`、`commands`、`app.name/locale/timezone`、`widgets[].size`、`area`)、`DashboardArea`、DisplayMode の `smartHome` / `system`、`TRIGGER_ACTION` を削除した。Widget の配置は Widget type ごとの CSS grid-area で決まり、`area` は効いていなかった。
- 日付跨ぎの再取得対象は `WidgetDefinition.refreshAtMidnight` で宣言する。Shared hook は Widget ID だけを受け取る。
- `workerJson` transport と `privateNoStore` cache policy を削除した。Private data を cache しない要件は `api-calendar-worker-contract.md` に残し、private Calendar 実装時にテスト付きで作り直す。
- Weather / Calendar / News / Traffic の `mock` provider を削除し、固定データは `src/test/mocks` のテスト fixture にした。Stocks は disabled で実データ源がないため、`mock` を唯一の provider として残す。
- Contract は Widget ごとに `widgets/{name}/schema.ts` の zod schema で 1 回だけ書く。型は `z.infer` で導出し、Service の payload 検証と cache 復元に同じ schema を使う。手書きの型ガードと `validationGuards.ts` は削除した。
- `jsonProvider` は schema の parse 結果を返す。Contract にない項目は Widget と localStorage に届かない(挙動の変更点)。
- `WidgetDefinition` から `fallbackArea`、`defaultRefreshIntervalSec`、`validateData`、`getCachePolicy` を削除し、`dataSchema` と `refreshAtMidnight` を加えた。負の `refreshIntervalSec` は値を補正せず、その Widget だけ設定エラーにする。

### Bug found during the refactor

設定エラー(`settingsError`)の Widget は query が無効になるため pending のまま残り、ImplementationPlan の「該当 Widget のみ ErrorState」に反して永久に loading 表示になっていた。`DATA_INVALID` の error(有効な cache があれば stale)として扱うよう修正した。

### Not changed

- Generator(`scripts/*.mjs`)は Node から TS の schema を import できないため、独自の検証を残す。生成 JSON が frontend の schema を通ることは `newsService.test.ts` と `trafficService.test.ts` の contract test が確認する。
- Config の zod 検証、Widget ごとの ErrorBoundary、cache と stale 表示、layout probe は維持した。

## 21. Long-term traffic sources for 東急目黒線 / JR山手線 (2026-10-04)

**Status (2026-10-08): option B in progress.** 方針を「A を続けながら B を予備として用意する」に決めた。受信先は専用の Gmail(IMAP、アプリパスワード)。進め方は「受信と原文保存 → 状態管理と ODPT との統合 → 仮の読み取り(シャドーモード) → 実物で確定」。2026-10-04 時点の調査結果は以下のとおり。 東急目黒線と JR山手線のデータ(ODPT チャレンジ2026 限定、2027-03-12 まで)の恒久的な代替を調べた。都営三田線は ODPT Center の恒久データなので対象外。

### Finding

「公式」「恒久的」「プログラムから読める」をすべて満たす情報源は、2026-10-04 時点で見つからなかった。

| 候補 | 判定 | 根拠 |
| --- | --- | --- |
| ODPT Center(恒久枠) | 不可 | `ckan.odpt.org` の東急・JR東日本のデータセットは運行情報を含めてすべて「チャレンジ2026限定」 |
| 鉄道コム 運行情報 RSS | 不可 | 運行情報ページは各社公式サイトへのリンク集のみで、RSS は見つからない(§17 の代替は成り立たない) |
| 鉄道遅延情報の json(rti-giken) | 不可 | URL が 404。提供終了 |
| 公式サイトの自動取得 | 不可 | `traininfo.tokyu.co.jp/robots.txt` が `Disallow: /`。JR東日本は自動アクセスに Access Denied を返す。§17 の不採用理由(規約、保守、壊れた時に平常運転と表示する危険)も変わらない |
| X 公式アカウント | 不可 | X API が有料 |
| 商用 API(NAVITIME、ジョルダン等) | 不可 | 法人契約のみ(§17) |
| 都営三田線の情報からの推定 | 部分的 | 目黒線と直通・一部区間を共有するが、目黒線単体の状況は分からない |

### Options

A. ODPT チャレンジの継続に頼る(コード変更なし)

- 東急・JR東日本のデータはチャレンジ2025・2026 と続けて提供されたが、毎回「その年限定」。2027 年度の開催は 2026-10-04 時点で未発表。
- 続く場合も年度間に空白期間がある(チャレンジ2026 の開始は 2026-07-01)。毎年の開発者登録と consumerKey の更新が必要。
- 現在の fetcher は取得できない路線を `unknown` にするので、空白期間に平常運転と誤表示することはない。

B. 公式・個人向けの運行情報メールを受信して読む(恒久的に使える唯一の候補)

- 東急: 公式「東急線運行情報メール」(無料、15 分以上の遅れ・運転見合わせで配信)。目黒線を個別に選べるかは登録画面で要確認。
- JR山手線: JR東日本公式のメール配信は見つからない(公式はアプリと LINE が中心)。Yahoo!路線情報の運行情報メール(最大 10 路線)が候補。公式ではない。利用規約上、自分宛てのメールをプログラムで読むことに問題がないかを実装前に確認する。
- 構成案: 専用アドレスで受信し、サーバーが IMAP などで定期的に読んで TrafficData に変換する。メールの認証情報は `server/local.env` に置く。
- 弱点: メールは遅延時にしか来ないので、メールがないことを平常運転の確認とは扱えない(表示は「遅延情報なし」)。復旧メールの有無は未確認で、取りこぼしに備えて一定時間で `unknown` に戻す仕組みが要る。書式が変わると読めなくなるので、読めない時は `unknown` にする。

### Recommendation

A を続けながら、2027-03-12 までに B を予備として用意する。山手線と目黒線は必須路線のため、年度間の空白期間を `unknown` のまま放置しない。

### Next steps

1. ユーザーが専用アドレスで東急線運行情報メールと Yahoo!路線情報の運行情報メールに登録し、実際のメール(遅延、運転見合わせ、復旧)を保存する。(2026-10-08 登録済み。書式と復旧メールの有無は未確認)
2. 実物の書式と復旧メールの有無を確認してから B を設計する。設計時に Yahoo の利用規約を確認する。
3. チャレンジ2027 の発表を確認し、A の空白期間の長さを見積もる。

### Implementation plan for option B (2026-10-08)

実物のメールを見る前に実装を進めるため、書式に依存しない部分を先に作り、書式に依存する部分は安全側に倒す。

- 受信と原文保存、状態管理(遅延の発生・復旧・有効期限)、ODPT との統合ルールは書式に依存しないので先に作る。本文の読み取りは仮版にし、実物で確定させる。
- 受信したメールはすべて原文で保存し、サンプルを自動で集める。原文は受信アドレスや配信停止用 URL を含む個人情報として扱い、commit もログ出力もしない。テストに使う時は伏せ字にした写しを作る。
- 読み取り結果は、ODPT が使える 2027-03-12 まではシャドーモード(表示に使わずログで ODPT と突き合わせる)で検証する。
- 安全側の規則: 送信元が既知のアドレスでないメールは無視する。読めないメールは状態に反映しない。メールから `normal` は作らない(出すのは遅延、見合わせ、復旧だけ)。分類キーワードは ODPT と同じにする。最後のメールから一定時間たった遅延情報は `unknown` に戻す(時間は設定可能、実物を見て決める)。
- 統合: ODPT の情報が新しいうちは ODPT を優先し、メールは ODPT が `unknown` の路線にだけ使う。
- 東急(公式)を先に進める。Yahoo のメールは利用規約を確認するまでシャドーモードのまま。
- 期限: 2027-01 末までに実物で読み取りを確定し、2027-02 に表示を有効にする。それまでに目黒線の遅延メールが届かなければ、その時点で扱いを決める。
- 「遅延情報なし(メール監視中)」のような新しい表示が必要になった時は UI 変更として preview HTML でユーザー確認を取る。

### Stage 1: mail collection (2026-10-08)

- `scripts/traffic-mail-collector.mjs` が IMAP(`imapflow`、ログ出力は無効)で受信箱を読み、新しいメールを `server/generated/mail/raw/{uidValidity}-{uid}.eml` と、送信元・件名・受信時刻を書いた `.json` に保存する。処理済みの位置は `server/generated/mail/state.json` に UID で記録し、UIDVALIDITY が変わったら最初から読み直す。既読フラグなどメールボックスの状態は変えない。
- ローカルサーバーは `MAIL_IMAP_USER` と `MAIL_IMAP_PASSWORD` が両方設定されている時だけ、`trafficMail` ジョブとして 5 分ごとに実行する。`/healthz` に結果が出る。
- エラーはサーバー応答の文面を含めず、「IMAP authentication failed」か「IMAP collection failed (コード)」にして、アカウント名やパスワードがログと `/healthz` に出ないようにした。
- この段階ではメールを解釈せず、画面の表示も変わらない。

### Stage 2: mail state and ODPT merge rule (2026-10-08)

- `scripts/traffic-mail-state.mjs` は、第 3 段階の読み取り処理が `server/generated/mail/events.json` に書くイベント(路線 ID、`delayed` / `partiallyDelayed` / `suspended` / `recovered`、受信時刻、送信元、任意の文言)を入力にする。形の合わないイベントは捨てる。
- 路線ごとに最新のイベントから状態を決める。`recovered` は「解消」で、`normal` にはしない。異常のイベントは、最後のメールから `TRAFFIC_MAIL_TTL_MINUTES`(仮に 180 分)を過ぎると「期限切れ」として扱い、使わない。
- 統合ルール(`mergeMailIntoTrafficLines`): ODPT が `unknown` 以外を返した路線は ODPT をそのまま使う。ODPT が `unknown` の路線だけ、有効な異常イベントがあればメールの状態に置き換える。表示を有効にする段階で使う。
- シャドー比較: ローカルサーバーの traffic ジョブが ODPT の生成後に ODPT とメールの状態を比べ、食い違いを `server/generated/mail/shadow-log.jsonl` に追記する。記録するのは路線 ID、種類(`mailFillsUnknown`、`mailIncidentOdptNormal`、`odptIncidentNoMail`、`statusMismatch`)、双方の状態と受信時刻だけで、メールの文言は書かない。配信する `traffic.json` は ODPT だけのまま。比較が失敗しても traffic ジョブは失敗させない。
- イベントを書く読み取り処理はまだないので、この段階では比較も何も起きない。

### Stage 3: provisional parser (2026-10-09)

実物の観察(2026-10-09 時点、受信 25 通):

- 東急線運行情報メール: 届いたのは登録案内と登録完了の 2 通だけで、運行情報メールはまだない。送信元 `train@traininformation.tokyu.co.jp`、`text/plain`、ISO-2022-JP、quoted-printable。Gmail の Authentication-Results で DKIM pass。登録内容は目黒線、全曜日、始発から終電まで全時間帯。
- Yahoo!路線情報: 運行情報メールを 1 通受信(愛知環状鉄道線。登録路線がユーザーの意図と違う可能性があり確認中)。送信元 `alerts-transit@mail.yahoo.co.jp`、`text/plain`、UTF-8、base64、DKIM pass。本文は「路線名：○○」、状況の文、「（○月○日○時○分現在）」の順。データ提供はレスキューナウ。Yahoo!路線情報の運行情報の提供基準は首都圏 JR 線 15 分、その他 30 分以上の遅延。

実装(`scripts/traffic-mail-parser.mjs`):

- 依存を増やさない最小の MIME 解読。単一パートの `text/plain`(UTF-8 / ISO-2022-JP / Shift_JIS、7bit / 8bit / base64 / quoted-printable)だけを読み、それ以外は `unsupportedFormat` としてイベントを作らない。
- 送信元は、From のアドレスと、一番上の Authentication-Results(Gmail が受信時に付ける)の `dkim=pass header.i=@<送信元ドメイン>` の両方で確認する。下の方の Authentication-Results は送信者が書けるので見ない。
- 東急は件名に「会員登録」「登録・変更」などを含むメールを運行情報として扱わない。本文は実物がまだないので、設定した路線名を含み、分類できる最初の段落を使う仮の規則。
- Yahoo は「路線名：」の行と、「現在」の行までの文を使う(実物 1 通に基づく)。路線名は `山手線`、`東急目黒線` をダッシュボードの路線 ID に対応させ、それ以外は `unmappedLine` として無視する。
- 分類(仮): 「平常通り / 平常運転 / ほぼ平常」→ 復旧。「運転再開」で遅れの言葉がなければ復旧。「見合わせ / 運休 / 運転を中止」→ 見合わせ(「再開」を含む場合は除く)。「遅れ / 遅延 / ダイヤが乱れ」→ 遅延(「一部」を含めば一部遅延)。どれにも当たらなければイベントを作らない。ODPT 側は「遅延」しか見ないが、メールは「遅れ」と書くため、メール用に別の規則にした。
- メール受信ジョブの後に、保存済みの全メールからイベントを作り直し、`server/generated/mail/events.json` に書く。各メールの判定結果はファイル名だけを `parse-report.json` に記録する(本文は書かない)。
- 受信済みの実物 25 通で試した結果は、東急の登録メール 2 通が「運行情報ではない」、Yahoo の愛知環状鉄道線が「対象外の路線」、残りは無関係の送信元で、誤ったイベントは 0 件。

Yahoo の利用条件:

- 検索結果の要約に「Yahoo!路線情報から提供されているデータおよび画面の無断転載、複写、電子媒体等への保存や加工は禁じられています」という一文があったが、2026-10-09 時点でヘルプと運行情報ページからは原文を確認できなかった。東急の利用規約は私的使用目的なら可。
- このため Yahoo のメールは `TRAFFIC_MAIL_YAHOO_ENABLED=1` を設定した時だけ読み取る(既定は無効)。ユーザーが Yahoo の利用規約を確認してから判断する。受信箱から原文を保存する処理(第 1 段階)は Yahoo のメールも対象のまま。
- Decision (2026-10-09): ユーザーの判断で Yahoo の読み取りを有効にした(稼働中のローカルサーバーの `server/local.env` に `TRAFFIC_MAIL_YAHOO_ENABLED=1`)。コードの既定値は無効のまま。

### Local retention of stored mails (2026-10-10)

ユーザーの提案(取り込んだメールを 1 日で削除)を評価したうえで、次のように決めた。

- 削除するのは手元のファイル(`server/generated/mail/raw/` の `.eml` と `.json`)だけ。Gmail の受信箱と `state.json` には触らないので、削除したメールを再取得することはない。受信処理は読むだけのまま。
- 保持期間は取り込んだ時刻(`fetchedAt`、2026-10-10 から記録)から数える。サーバーが止まっていて後からまとめて取り込んだメールも、取り込み後に期間いっぱい残る。`fetchedAt` がない古いメールは記録ファイルの更新時刻で代用する。
- 通常は 1 日(`TRAFFIC_MAIL_RETENTION_HOURS`、既定 24)。
- 運行情報メール(読み取り結果が「イベント」「分類できない」「形式に対応しない」「対象外の路線」のもの)は、読み取りの確定までサンプルとして 30 日残す(`TRAFFIC_MAIL_SAMPLE_RETENTION_DAYS`、既定 30)。登録メール、送信元の確認に失敗したメール、無関係な送信元は 1 日。読み取りを確定したら(目標 2027-01 末)この値を 1 に下げる。
- 保持期間は `TRAFFIC_MAIL_TTL_MINUTES` より短くならないように補正する(有効な遅延情報のもとになったメールを先に消さないため)。
- シャドーログは 90 日分だけ残す(`TRAFFIC_MAIL_SHADOW_LOG_RETENTION_DAYS`)。
- 処理の順序は、受信、読み取り(イベントの作り直し)、削除。同じ定期処理の中で行う。
- 実データの写しで試した結果: 25 通のうち、取り込みから 1 日を過ぎた 24 通(Google の通知、Yahoo のアカウントメール、東急の登録メール 2 通)が削除対象で、Yahoo の運行情報メール 1 通がサンプルとして残る。東急の登録メールで分かった文字コードなどの事実は、この節とテストの fixture に記録済み。

## 22. Weather icon rendering cost and visibility (2026-10-10)

### Finding

天気詳細の時間別スクロールが、速くフリックすると追従しなかった。CPU 6 倍スロットリングで rAF のフレーム間隔を測って原因を切り分けた。

- 主因: 時間別テーブルに Meteocons の `<img>` が約 50 個並び、21 種中 20 種が SMIL アニメーション付きで常に動いていた。各アイコンには `drop-shadow`、過去列には `grayscale` の filter も掛かっていた。スクロール層の中身が毎フレーム描き直されていた。
- 副因: `.widget-card`・header・status-pill の `backdrop-filter: blur(18px)`。背景が不透明か単色なので見た目の効果はなかった。

| 条件(ms) | 待機時 avg / p95 | スクロール時 avg / p95 |
|---|---|---|
| 変更前 | 12.0 / 27.8 | 19.9 / 27.8 |
| 変更後 | 5.6 / 5.7 | 9.0〜9.7 / 11.2〜16.7 |

あわせて、白い雲(`#F3F7FE`)と霧の線(`#E2E8F0`)がカード内の背景(`#f8fafc`)と同化して見づらいという指摘があった。

### Decision

- アニメーションするのは「現在」の大アイコン 1 つだけ(ユーザー判断)。日別・次の時間帯・時間別は静止版を使う。
- アイコンは `public/icons/meteocons/` の原本から `scripts/build-meteocons.mjs` で 2 種類を生成してコミットする。アプリは原本を直接参照しない。
  - `animated/`: コントラスト修正のみ。
  - `static/`: さらにアニメーションを除き、余白を削る(viewBox `14 14 100 100`。絵は全種 16〜112 に収まるので欠けず、同じ表示サイズで約 1.28 倍になる)。最初は透明でアニメーションで現れる雨粒・雪の粒は、すべて表示した状態にする。
- コントラスト修正: 白い雲と灰色の雲に約 1.5px の輪郭線(`#8796AD`、`vector-effect: non-scaling-stroke` で表示サイズに依存しない)、霧の線を `#94A3B8` に、日の出/日の入の地平線と「N/A」(`#202939`)を `#64748B` にする。ライトとダークの両方の背景で読める色を選んだ。
- `drop-shadow` は「現在」の大アイコンだけに残す。過去列は opacity だけで薄くする。
- `backdrop-filter` は撤去した。
- `.weather-hourly-scroll` に `overscroll-behavior-x: contain` と `touch-action: pan-x` を付けた。
- 比較プレビュー: `documents/weather-static-icon-preview.html`。

## 23. Dark theme switched by sunrise and sunset (2026-10-10)

### Finding

タブレットのダークモードに表示を合わせたいという要望を受け、まず `prefers-color-scheme` で OS の設定に追従する案を検討した。`/debug-viewport.html` に `prefers-color-scheme` の値を表示して実機で確認したところ、Fully Kiosk の Dark Mode を Auto にしても Force Dark Mode ON にしても、ページはダークにならなかった。

調べて分かったこと:

- Android WebView は `prefers-color-scheme` を OS の設定ではなく、ブラウザアプリ自身のテーマ(`isLightTheme`)から決める。標準の設定では、ページが `<meta name="color-scheme" content="light dark">` でダーク対応を宣言しない限り、ダーク判定をページに伝えない([Android Developers: Darken web content in WebView](https://developer.android.com/guide/webapps/dark-theme))。
- 宣言のないページには、代わりに WebView が色を自動反転することがある。反転中も `prefers-color-scheme: dark` は false のまま。
- Fully の公式マニュアルには、Dark Mode の各選択肢がページにどう効くかは書かれていない。ページから OS のダーク状態を読む JavaScript API もない。
- 他のコミュニティ(SharpTools、simon42)では、Fully の Dark Mode によるアイコン色の反転や、ライトに戻らない不具合が報告されている。

最初の実機確認は、確認ページ側に meta の宣言がなかった(CSS で `color-scheme: light` を指定していた)ので、OS の設定が伝わらないことの決定的な証拠ではない。確認ページは宣言を追加済み。

### Decision

- ユーザー判断で、OS の設定ではなく、日の出と日の入で切り替える(日の入から日の出までダーク)。切り替えは時刻ちょうど(薄明の前後にずらさない)。
- 日の出/日の入は `app.colorScheme` の緯度経度から、端末内で日の出方程式により計算する(誤差は 1〜2 分)。天気データの取得に失敗してもテーマは切り替わる。
- `main.tsx` で最初の描画の前にテーマを決め、夜に読み込んだときにライトが一瞬表示されないようにする。以後は `useColorScheme` が 1 分ごとに `<html data-theme>` を更新する。React の再描画は起きない。
- `index.html` に `<meta name="color-scheme" content="light dark">` を置き、WebView の自動反転を止める。Fully の Dark Mode は OFF を推奨する(README)。
- 色は意味ベースのトークンにまとめ、ダークではトークンの値だけを上書きする(ImplementationPlan の UI 方針)。配色と、ついでに直したライト表示の変更点は `documents/theme-light-dark-comparison.html` でユーザー承認済み。

## 24. Home server introduced; local server moved onto it (2026-10-10)

### Decision

- 中古の Intel NUC(x86)に Ubuntu を入れ、本番のホームサーバーとした。2026-07-04 に検討したホームサーバー計画(中古 x86 ミニ PC、Debian/Ubuntu)の機材にあたる。
- ローカルサーバー(§17)の動作場所を、開発用 Windows PC からホームサーバーへ移した。コードは変更していない。§17 の「ミニ PC へそのまま移せるコードだけを書く」という方針どおり、Node 標準機能だけで動き、パスの扱いも OS に依存していなかったため。
- 自動起動は Windows の Startup フォルダ用 `server/autostart-smart-display-server.cmd` をやめ、systemd に替えた。unit の雛形 `server/smart-display.service` を repository に置き、ユーザー名とパスはインストール時に埋める(repository には実際のユーザー名や IP を書かない)。`Restart=always` で、落ちた時と再起動後に自動で立ち上がる。
- サーバー PC はスリープを無効にし(`sleep.target` などを mask)、タイムゾーンを `Asia/Tokyo` にする。手順は README。
- Node.js は 22 系を NodeSource から入れる。Ubuntu の apt 標準の nodejs では、`local-server.mjs` が使う `process.loadEnvFile`(Node 20.12 以上)が無い。
- 依存の更新(`npm audit fix` を含む)はサーバー PC では行わない。サーバー PC は `main` をそのまま動かす場所とし、依存の更新は開発 PC で検証してから `main` に入れる。2026-10-10 時点の `npm audit` の指摘はすべて開発用の依存で、`npm audit --omit=dev` は 0 件だった。
- 移行時に引き継ぐのは `server/local.env` と `server/generated/mail/state.json`(IMAP の受信位置)だけ。`server/generated/mail/raw/` は個人情報を含み、保持期間で消えるものなので移さない。
- GitHub Pages を廃止する条件(§19)の「連続 30 日間」は、ホームサーバーへ切り替えた日から数え直す。Windows PC での実績は、サーバー PC の再起動や Windows Update への耐性の確認にならないため。

### Not changed

- 脅威モデル(§19)は変わらない。待ち受け、認証なし、配信対象、secret の扱いは同じ。
- ホームサーバーが入ったので、Private Calendar(§19、ImplementationPlan.md)は検討できる状態になった。ただし実装の条件は変わらない。LAN 内限定の access-control model を決め、§19 の脅威モデルと `api-calendar-worker-contract.md` / `kiosk-private-access-checklist.md` を改訂し、ユーザーが承認するまでは対象外。
- ホームサーバー計画の Pi-hole と Home Assistant は、この repository の外で扱う。まだ入れていない。入れる時は、同じ機材で動くこのサーバーのポート(8080)とぶつからないようにする。
- 死活監視はまだない(SystemDesign.md §12 #11)。
