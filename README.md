# IncredibleSmartDisplay

リビング据え置き用スマートディスプレイの自分用運用メモ。手順だけを書く。方針は `AGENTS.md` と `documents/ImplementationPlan.md`、全体像は `documents/SystemDesign.md` を参照。

配信経路:

- 主経路: 自宅 LAN 内のローカルサーバー(`npm run serve:local`)。タブレットはこれを表示する
- 公開デモ: GitHub Pages。廃止予定(条件と手順は `documents/ImplementationPlan_Addendum.md` §19)

## ブランチ運用

基本方針:

- `main`: 実機運用の基準。ローカルサーバーはここからビルドする。push すると GitHub Pages デモも deploy される
- `develop`: 次の公開候補。通常の作業結果を集約して検証する
- `feature/*`: 個別作業用。README、UI、CI、依存更新など目的ごとに分ける

反映順。PRは使わず、ローカルで検証してから fast-forward merge する。

```text
feature/* -> develop -> main -> ローカルサーバーで再ビルド(+ GitHub Pages デモ)
```

運用ルール:

- `main` へ入ると GitHub Pages deploy が走る
- `develop` と `feature/*` を push すると CI のみ走り、deploy はしない
- `main` へ入れる前に `build` / `test:run` / `lint` を通す
- `main` への反映は `git merge --ff-only develop` を基本にする
- `main` では直接作業しない。修正が必要なら `develop` に戻って直す
- UI変更、CI変更、依存更新、リファクタは別コミットにする
- `develop` と `main` の差分を大きくしすぎない

普段の作業開始:

```powershell
git switch develop
```

作業後に `develop` へ保存:

```powershell
git status
npm.cmd run build
npm.cmd run test:run
npm.cmd run lint
git add <changed-files>
git commit -m "<purpose>"
git push origin develop
```

公開する時:

```powershell
git switch develop
git status
npm.cmd run build
npm.cmd run test:run
npm.cmd run lint

git switch main
git pull --ff-only origin main
git merge --ff-only develop
git push origin main
git switch develop
```

`git merge --ff-only develop` が失敗した場合は、`main` と `develop` が分岐している。無理に merge commit を作らず、先に状況を確認する。

旧 `development` branch は使わない。`develop` 運用が安定した後で、必要なら GitHub 上とローカルから削除する。

## ユーザーがやる操作

`develop` に push した後:

1. GitHub の Actions タブを開く
2. `CI` workflow の結果を見る
3. `develop` の CI が成功していれば、次に公開してよい候補として扱う

公開したい時:

```powershell
git switch develop
git status
npm.cmd run build
npm.cmd run test:run
npm.cmd run lint

git switch main
git pull --ff-only origin main
git merge --ff-only develop
git push origin main
git switch develop
```

`git push origin main` 後:

1. サーバー PC で `main` を取得し、`npm.cmd run build` で `dist/` を作り直す。`dist/` だけの変更ならサーバーの再起動は不要。`server/` や `scripts/` を変えた場合はサーバーを再起動する
2. タブレット / Fully Kiosk Browser で再読み込みし、実機表示を確認する
3. GitHub の Actions タブで `Deploy Pages` workflow が成功していることを確認する(Pages デモを廃止するまで)

失敗時:

- `CI` が失敗したら `develop` のまま修正する
- `Deploy Pages` が失敗したら `main` に追加修正を重ねず、まず `develop` で原因を直す
- `git merge --ff-only develop` が失敗したら、`main` と `develop` が分岐しているので、無理に merge commit を作らず状況を確認する
- 公開後に表示が崩れたら、`develop` で修正して検証し、再度 `main` へ反映する

## 検証コマンド

Windows PowerShell では `npm.ps1` が実行ポリシーで止まることがあるため、`npm.cmd` を使う。

```powershell
npm.cmd run build
npm.cmd run test:run
npm.cmd run lint
```

coverage 確認:

```powershell
npm.cmd run test:coverage
```

## ローカルサーバー(主経路)

初回:

```powershell
npm.cmd ci
Copy-Item server/local.env.example server/local.env
# server/local.env に ODPT_CENTER_CONSUMER_KEY と ODPT_CHALLENGE_CONSUMER_KEY を記入する(commit しない)
```

ビルドと起動:

```powershell
npm.cmd run build        # VITE_BASE_PATH は設定しない(base は "/")
npm.cmd run serve:local  # http://<サーバーPCのLAN IP>:8080/ で待ち受け
```

- News は NHK RSS から 30 分ごと、Traffic は ODPT から 5 分ごとに `server/generated/data/` へ再生成される
- 生成ジョブの状態は `http://localhost:8080/healthz` の `lastSuccessAt` / `lastError` で確認する
- consumerKey が未設定の路線は `unknown`(取得失敗)と表示される
- 運行情報メールの受信(任意、`documents/ImplementationPlan_Addendum.md` §21): `server/local.env` に専用 Gmail アドレス(`MAIL_IMAP_USER`)とアプリパスワード(`MAIL_IMAP_PASSWORD`)を書くと、5 分ごとに受信して `server/generated/mail/raw/` に原文を保存する。今は保存だけで、画面の表示には使わない。アプリパスワードは Google アカウントの「2 段階認証プロセス」を有効にしてから「アプリ パスワード」で発行する
- `server/generated/mail/` には受信アドレスや配信停止用 URL などの個人情報が入る。commit したり、人に渡したりしない
- 保存したメールは取り込みから 1 日で自動削除される。運行情報メールは読み取り処理の確認用に 30 日残す。削除されるのは手元のファイルだけで、Gmail の受信箱は変わらない(`documents/ImplementationPlan_Addendum.md` §21)
- 受信したメールは毎回読み取り直され、結果が `server/generated/mail/events.json` と `parse-report.json`(メールごとの判定。ファイル名だけ)に出る。Yahoo!路線情報のメールは `TRAFFIC_MAIL_YAHOO_ENABLED=1` の時だけ読み取る
- ODPT とメールの食い違いは `server/generated/mail/shadow-log.jsonl` に記録される。画面の表示は ODPT のまま変わらない
- 自動起動: `server/autostart-smart-display-server.cmd` を Startup フォルダ(Win+R → `shell:startup`)へコピーする。やめる時はコピーを削除する
- サーバーは作業ディレクトリの `dist/` を配信する。`develop` や `feature/*` を checkout した状態で `build` すると、その内容がタブレットに出る。実機に出すビルドは `main` で作る
- Windows Defender Firewall で node.exe を許可する時は「プライベート ネットワーク」だけにする。ルーターのポート開放はしない(理由は Addendum §19)
- タブレットの Start URL が変わらないよう、ルーターの DHCP 予約でサーバー PC の LAN IP を固定する

## GitHub Pages(公開デモ、廃止予定)

`main` branch への push と手動実行で deploy される。タブレットの表示には使わない。

Workflow:

- `.github/workflows/deploy-pages.yml`
- `npm ci`
- `npm run generate-news`(ITmedia / Hacker News)と `npm run generate-traffic`(`data-sources/traffic.manual.json`)
- `npm run test:run`
- `npm run test:layout`
- `npm run build`(`VITE_BASE_PATH=/IncredibleSmartDisplay/`)
- GitHub Pages deploy

GitHub repository settings では Pages source を GitHub Actions にする。

## ローカル起動

```powershell
npm.cmd ci
npm.cmd run dev
```

Vite が表示する URL をブラウザで開く。

## ペット写真の更新

元写真は `private-pet-photos/` に置く。このディレクトリは公開用ではない。

公開用写真と manifest を作り直す:

```powershell
npm.cmd run prepare-pet-photos
```

出力先:

- `public/pets/*.jpg`
- `public/pets/manifest.json`

写真を追加・削除したら、manifest を作り直してから `build` / `test:run` / `lint` を確認する。

## 交通情報

対象路線は 都営三田線 / 東急目黒線 / JR山手線。ローカルサーバーが ODPT から 5 分ごとに取得するので手動更新はしない(仕組みは `documents/ImplementationPlan_Addendum.md` §17)。

- 路線を追加・変更する時は、`src/config/dashboard.config.ts` の `lines` と `scripts/odpt-traffic-source.mjs` の `LINE_SOURCES` の `id` を揃える
- 東急目黒線 / JR山手線は ODPT チャレンジ2026 のデータで、提供保証は 2027-03-12 まで。それ以降は `unknown` になる可能性がある
- `data-sources/traffic.manual.json` は Pages デモ専用のプレースホルダー(全路線 `unknown`)。タブレットの表示には使われない

## Fully Kiosk Browser 推奨設定

初期運用は常時表示モードにする。画面焼け、発熱、電池劣化が気になったら motion / screen off 運用へ切り替える。

- Start URL: `http://<サーバーPCのLAN IP>:8080/`(ローカルサーバー。GitHub Pages の URL は使わない)
- Fullscreen Mode: ON
- Kiosk Mode: ON
- Screen Orientation: Landscape
- Keep Screen On: ON
- Autostart on Boot: ON
- JavaScript: ON
- Text Zoom / Page Zoom: 100%
- Set initial scale for older websites: 200%
- Pull to Refresh: OFF
- Pinch to Zoom: OFF
- Auto Reload on Internet Reconnect: ON
- Auto Reload on Screen On: OFFから開始
- Periodic / Idle Auto Reload: OFF
- Remote Admin: OFFから開始。必要になったら強いパスワードを設定して有効化する
- Motion Detection: OFFから開始
- Dark Mode: OFF(ダッシュボードは日の出/日の入で自分でテーマを切り替える。Fully の Dark Mode を有効にすると、ページの色が自動で反転されることがある)

リロード方針(理由は `documents/ImplementationPlan_Addendum.md` §14):

- app側: `dashboard.config.ts` の `autoReload` を使う
- Fully Kiosk側: network reconnect の再読み込みだけ使う
- Periodic reload は app側と重複するため使わない

Viewport 方針:

- この端末では Fully Kiosk Browser の default viewport は `1219 x 812` CSS px になる
- `Set initial scale for older websites: 200%` を設定すると `1524 x 1015` CSS px になり、想定する 3:2 レイアウト基準に合う
- 採用する確認基準は `1524 x 1016` CSS px 前後とする
- PCで確認する場合は Chrome DevTools の Responsive mode で `1524 x 1016` を指定する。DPR は完全一致しなくてよい
- 実機 viewport の確認には `http://<サーバーPCのLAN IP>:8080/debug-viewport.html` を使う

テーマ(ライト/ダーク):

- `dashboard.config.ts` の `app.colorScheme` で決める。`{ mode: "sunTimes", latitude, longitude }` で日の入から日の出までダーク。`{ mode: "light" }` / `{ mode: "dark" }` で固定
- 切り替えは 1 分ごとに確認するので、日の出/日の入の時刻から最大 1 分遅れる

実機確認(GitHub Pages 配信時の記録。ローカルサーバー経由でのレイアウトは同じビルドなので変わらない):

- GitHub Pages URL: `https://toumokoroshi.github.io/IncredibleSmartDisplay/`
- 確認日: 2026-05-22
- 確認端末: Xiaomi 12.4インチタブレット / 横置き
- 確認結果: GitHub Actions 正常、GitHub Pages 表示正常、`Set initial scale for older websites: 200%` でタブレット横置きレイアウト正常

## YouTube を見る時

Dashboard 常設表示を基本にしつつ、必要な時だけ YouTube を見る運用にする。

推奨:

- 通常時は Fully Kiosk Browser で Dashboard を表示する
- YouTube 視聴時は Kiosk Mode を一時解除して YouTube app を使う
- 視聴後は Fully Kiosk Browser に戻し、Start URL を再表示する

避けること:

- Dashboard の Start URL を YouTube に変えない
- Fully Kiosk の許可URLに YouTube を広く混ぜない
- Dashboard と YouTube を同じ kiosk session 内で頻繁に行き来する前提にしない

理由:

- YouTube はログイン、動画再生、画面回転、音量操作、広告、バックグラウンド復帰など、Dashboard 固定表示とは要求が違う
- Dashboard 用の Kiosk 設定を強くしすぎると YouTube が使いにくくなる
- YouTube に寄せると Dashboard の常時表示安定性が落ちる

必要なら後で Fully Kiosk の App Launcher か Android ホーム画面に YouTube を置く。ただし初期運用では、手動で Kiosk Mode を抜けて YouTube app を開く方式にする。

実機で文字切れ、カードのはみ出し、タップしづらさがあれば、まず `documents/*layout-preview.html` で比較してから app 側へ反映する。
