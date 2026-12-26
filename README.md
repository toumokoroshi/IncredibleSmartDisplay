# IncredibleSmartDisplay

リビングに置く個人用スマートディスプレイ。ここには手順だけを書く。文書の構成と作業の進め方は `CLAUDE.md` を参照。

## 開発

開発 PC は Windows。PowerShell で `npm.ps1` が実行ポリシーに止められるときは `npm.cmd` を使う。

```powershell
npm.cmd ci
npm.cmd run dev
```

PR を出す前の検証:

```powershell
npm.cmd run build
npm.cmd run test:run
npm.cmd run lint
npm.cmd run test:layout   # 画面に影響する変更のとき。Chrome か Edge が要る
```

- 画面は Chrome DevTools の Responsive mode で `1524 x 1016` にして確認する。
- 依存を変えたら `package-lock.json` も同じ commit に含める。Windows の `npm ci` が通っても、任意の依存の違いにより CI(Ubuntu)で失敗することがある。
- `server/sleep-display-and-close-apps.ps1` は、開発 PC のアプリを閉じて画面を消す補助スクリプト。サーバーとは関係ない。

## ホームサーバー

LAN 内の Ubuntu の NUC で、`main` をそのまま動かす。以下は `ssh <user>@<サーバーのLAN IP>` で入って実行する。

### 初回

```bash
# Node.js 22。apt 標準の nodejs は古く、process.loadEnvFile(20.12 以上)がない
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git openssh-server
sudo timedatectl set-timezone Asia/Tokyo
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
# ufw を使っている場合
sudo ufw allow from <自宅LANのアドレス帯>/24 to any port 8080 proto tcp

git clone https://github.com/toumokoroshi/IncredibleSmartDisplay.git ~/IncredibleSmartDisplay
cd ~/IncredibleSmartDisplay
npm ci
cp server/local.env.example server/local.env
chmod 600 server/local.env   # この後、ファイル内の説明に従って鍵を記入する
npm run build
```

自動起動を登録する:

```bash
sed "s|__USER__|$USER|g; s|__REPO__|$PWD|g" server/smart-display.service \
  | sudo tee /etc/systemd/system/smart-display.service > /dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now smart-display
```

- `which node` が `/usr/bin/node` でなければ、登録した service の `ExecStart` を合わせる。
- ルーターの DHCP 予約で、サーバーの LAN IP を固定する。

### 更新

PR を `main` に取り込んだ後に行う。

```bash
cd ~/IncredibleSmartDisplay
git pull --ff-only origin main
npm ci                                # package-lock.json が変わったとき
npm run build
sudo systemctl restart smart-display  # server/ か scripts/ が変わったとき
```

タブレットには最大 6 時間で反映される。すぐに見たいときは Fully Kiosk Browser で読み込み直す。

### 状態の確認

| やりたいこと | 方法 |
| --- | --- |
| 生成ジョブの成否 | `http://<サーバーのLAN IP>:8080/healthz` の `lastSuccessAt` と `lastError` |
| サービスの状態 | `systemctl status smart-display` |
| ログ | `journalctl -u smart-display -f` |
| 再起動 | `sudo systemctl restart smart-display` |
| 手動での起動 | サービスを止めてから `npm run serve:local` |

### 設定

`server/local.env` に書く。ODPT とメールの項目は `server/local.env.example` に説明がある。ほかに次の項目を使える。

| 環境変数 | 既定値 | 意味 |
| --- | --- | --- |
| `LOCAL_SERVER_HOST` / `LOCAL_SERVER_PORT` | `0.0.0.0` / `8080` | 待ち受け |
| `NEWS_REFRESH_MINUTES` / `TRAFFIC_REFRESH_MINUTES` | `30` / `5` | 生成の間隔(分) |
| `NEWS_FEEDS_JSON` | NHK の主要と経済 | ニュースの取得元(JSON の配列) |
| `NEWS_MAX_ITEMS` / `NEWS_TIMEOUT_MS` | `5` / `15000` | 件数とタイムアウト |

### 運行情報メール

`MAIL_IMAP_USER` と `MAIL_IMAP_PASSWORD` を書くと受信が始まる。パスワードには、Google アカウントで 2 段階認証を有効にして発行したアプリパスワードを使う。

結果は `server/generated/mail/` に出る。

| ファイル | 内容 |
| --- | --- |
| `raw/` | 受信したメールの原文。1 日(運行情報は 30 日)で消える |
| `parse-report.json` | メールごとの判定 |
| `events.json` | 読み取った運行情報 |
| `shadow-log.jsonl` | ODPT との食い違い。90 日で消える |
| `state.json` | どこまで受信したかの記録 |

### サーバーの入れ替え

`server/local.env` と `server/generated/mail/state.json` を `scp` で移す。`mail/raw/` は移さない。受信が二重にならないよう、切り替えたらすぐに旧サーバーを止める。

## ペット写真の更新

1. 元の写真を `private-pet-photos/` に置く。
2. `npm.cmd run prepare-pet-photos` で `public/pets/` の写真と `manifest.json` を作り直す。
3. 枚数が多いときは、約 4 MiB ずつに分けて commit し、1 つずつ push する。まとめて送ると通信が切れて失敗することがある。

## Fully Kiosk Browser の設定

| 項目 | 値 |
| --- | --- |
| Start URL | `http://<サーバーのLAN IP>:8080/` |
| Fullscreen Mode / Kiosk Mode / Keep Screen On / Autostart on Boot / JavaScript | ON |
| Screen Orientation | Landscape |
| Text Zoom / Page Zoom | 100% |
| Set initial scale for older websites | 200% |
| Pull to Refresh / Pinch to Zoom | OFF |
| Auto Reload on Internet Reconnect | ON |
| Auto Reload on Screen On / Periodic、Idle Auto Reload | OFF |
| Dark Mode | OFF。有効にすると色が自動で反転することがある |
| Motion Detection | OFF。画面の焼けや発熱が気になったら見直す |
| Remote Admin | OFF。必要なら強いパスワードを付けて有効にする |

- 画面の大きさは `http://<サーバーのLAN IP>:8080/debug-viewport.html` で確認する。`1524 x 1015` 前後なら正しい。
- 明るさのテーマは `src/config/dashboard.config.ts` の `app.colorScheme` で変える。
