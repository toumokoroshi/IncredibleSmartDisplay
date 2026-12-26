# BACKLOG

進行中の作業と、分かっているが直していない問題を書く。終わったら消す。

## 期限のある作業

### 東急目黒線と JR 山手線の情報源

ODPT チャレンジ 2026 の提供は **2027-03-12** まで。公式で、恒久的で、プログラムから読める代替は見つかっていない。次年度のチャレンジに期待しながら、空白期間に備えて運行情報メールを予備にする。

| 期限 | 作業 |
| --- | --- |
| 2027-01 末 | 実際の遅延、見合わせ、復旧のメールで読み取りを確定する。期限までに目黒線のメールが届かなければ、扱いをユーザーが決める |
| 2027-02 | 画面への反映を有効にする。新しい表示が要るなら `DESIGN.md` の手順で承認を得る |
| 2027-03-12 まで | 次年度のチャレンジの発表を確認し、続くなら登録と鍵の更新をする |

2026-10-09 時点で分かっていること:

- 東急線運行情報メールは登録案内しか届いておらず、運行情報の書式は未確認。本文の読み取りは仮の規則である。
- Yahoo!路線情報のメールは 1 通だけ確認した。対象外の路線(愛知環状鉄道線)だったので、登録した路線が正しいかを確認する。読み取りは `TRAFFIC_MAIL_YAHOO_ENABLED=1` のときだけ動く。
- 読み取りを確定したら、`TRAFFIC_MAIL_SAMPLE_RETENTION_DAYS` を 1 に下げる。
- 有効期間(`TRAFFIC_MAIL_TTL_MINUTES`、180 分)は仮の値である。

ODPT 側の「遅延」「見合わせ」の分類も、実際の障害時の文言では確かめていない。

検討して外した候補: 鉄道コムの RSS(提供なし)、公式サイトの自動取得(規約と誤表示の危険)、X の API(有料)、NAVITIME などの商用 API(法人契約のみ)。

## GitHub Pages の後片付け

配信はホームサーバーに一本化し、deploy の workflow は削除した。残りは次のとおり。

- GitHub の Settings → Pages で公開を止める(ユーザーの作業)。
- Pages 専用だったものを整理する: `data-sources/traffic.manual.json`、`npm run generate-traffic`、`npm run generate-news` の既定フィード(ITmedia、Hacker News)、`VITE_BASE_PATH`。`writeTrafficJson` は ODPT の生成でも使うので残す。

## 未対応の問題

- 生成が止まって古い JSON を返し続けても、画面では正常に見える。ヘッダーの更新時刻は取得に成功した時刻で、データの新しさ(`generatedAt`)ではない。`PRODUCT.md` の「嘘をつかない」に反するので優先する。
- サーバーの死活監視がない。気づく手段は画面と `/healthz` だけである。
- `index.html` が `lang="en"`、`title="temp-scaffold"` のまま。
- `LoadingState`、`ErrorState`、`EmptyState`、`StaleBadge` の文言と、`dashboard.config.ts` の Widget の見出しに英語が残っている。
- はみ出しの検査がニュースの詳細を対象にしていない。
- `public/pets/` に約 57 MB の写真が commit されている。
- 使わなくなったブランチ(`develop`、`development`、取り込み済みの `feature/*`)がローカルと GitHub に残っている。
