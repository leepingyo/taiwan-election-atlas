# Cloudflare免費額度稽核與設計審查（2026-11-29）

結論：將選舉資料改為真正不觸發Worker的Pages靜態快照，可移除主要100,000次/日瓶頸。訪客計數仍可能耗盡動態與D1額度，應可獨立停用並保留核心選舉頁。以下是設計審查，沒有修改app、HTML或Worker，也未部署。

## 官方額度

| 項目 | Free額度／條件 |
|---|---|
| Pages靜態資產請求 | 免費且不限量，條件是不觸發Functions |
| Pages Functions與Workers | 共用帳戶100,000次/日，UTC 00:00重置（臺灣08:00） |
| Pages建置 | 500次/月，Free同時1個build |
| Pages檔案 | 每站20,000個，單一資產25 MiB |
| D1每日用量 | 帳戶5,000,000 rows read、100,000 rows written，UTC 00:00重置 |
| D1儲存 | Free單DB 500MB、帳戶合計5GB，最多10 DB |

來源：[Pages Functions計費](https://developers.cloudflare.com/pages/functions/pricing/)、[Pages限制](https://developers.cloudflare.com/pages/platform/limits/)、[Workers限制](https://developers.cloudflare.com/workers/platform/limits/)、[D1計費](https://developers.cloudflare.com/d1/platform/pricing/)、[D1限制](https://developers.cloudflare.com/d1/platform/limits/)。檢查時文件為現行官方版本。25 MiB應保留正確單位，不寫成25 MB精確等值。

## 已提供用量的解讀

本次root提供D1 info：size 1,613,824 bytes（約1.54 MiB）；最近24小時rowsRead 59,158、rowsWritten 58,367、readQueries 30,231、writeQueries 38,367。這不是獨立查詢的UTC本日帳戶用量，不能從100,000扣58,367便宣稱今天仍可寫41,633。rowsWritten相當於每日免費額度的58.367%，僅可作量級比較；query次數也不等於row計費。索引、trigger、UPDATE及DELETE均可能增加rows；須讀D1回傳meta或帳戶Metrics核對。[D1計費定義](https://developers.cloudflare.com/d1/platform/pricing/)

root提供9個靜態檔共約14MB、最大約6MB，均遠低於檔案數及單檔上限；總檔案14MB不能當成D1儲存，也不是Pages全站總容量上限。未另外重測打包後尺寸。

## 舊輪詢成本

以下忽略首次載入、重試及其他API，假設每30秒完整輪詢一次，100,000額度全部尚未使用且無其他專案流量。

| 檢視 | 每人每小時請求 | 1000人同時使用速率 | 理想耗盡時間 |
|---|---:|---:|---:|
| 全國主資料與公投，共2次/輪 | 240 | 240,000/小時 | 約25分鐘 |
| 縣市主資料、公投、mayorByTown、council、townMayor，共5次/輪 | 600 | 600,000/小時 | 約10分鐘 |

真實剩餘額度較少時更快。Worker內caches.default命中仍先執行Worker，仍計動態request；它主要省來源抓取與D1，不是把請求變成免費靜態。官方區分Cache API與免執行Worker的Workers Caching，不能把二者混稱。[Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)

## 方案審查與必要邊界

1. /api/live2026必須在_routes.json不invoke Worker，只保留/api/visitors；可用_redirects同站相對URL的200 proxy對應快照。不能只改Worker內return env.ASSETS.fetch，因為那仍已invoke。_redirects不套用Functions處理的request；官方支援同站200 proxy，但不按query參數分流。因此如舊前端用scope/county等query，需確認同一合併快照包含所有所需範圍且parser相容，避免每種query重複抓6MB或拿錯資料。[routing](https://developers.cloudflare.com/pages/functions/routing/)、[redirects](https://developers.cloudflare.com/pages/configuration/redirects/)
2. 每30秒檢查published快照只是瀏覽器查看已發布資料，不代表每30秒重新抓中選會或重新發布。應顯示快照資料時間、保留上次有效資料；小manifest有更新再抓大JSON可省網路。若每30秒觸發Pages build，單日2880次，顯著超過500次/月。需另外核實發布管道，不可把client輪詢頻率等同資料更新頻率。
3. /api/visitors GET以300秒Cache API減少D1讀取；Cache API按資料中心分開，非全世界每300秒只查一次，冷啟動及併發miss仍會多讀。瀏覽器local15分鐘可少發request，但使用者清除儲存、多分頁、新ID及機器人可繞過，不能當作服務端限流。GET的Worker用量仍存在；POST也仍計request。
4. 每UTC日最多5000新ID，按約4 rows/ID估約20,000寫入，提供預留空間但非精確保證。每日限額必須服務端原子條件判定，避免先SELECT再INSERT併發突破；日bucket、trigger、索引及計數更新實際成本須用meta量測。重複ID應不增加計數；封頂後不要每次仍寫拒絕紀錄、刷新counter或無界清理。既有歷史ID累積還需儲存及清理策略，DELETE也耗rows written。
5. 上限只保護本站新增訪客寫入，不能保護其他DB、其他Worker、惡意request或所有D1讀取；5000上限不是100k/day Worker request上限。counter失效或quota errors必須局部降級，核心快照不依賴D1。靜態路由正確隔離後，counter停用不應拖垮選舉內容。

帳戶內所有專案共用相關Workers/D1額度，尚未盤點其他專案與UTC本日剩餘額度，不能保證「永不超額」或「永不暫停」。Free觸及D1每日上限會回傳錯誤；不要自動升級付費、不要換多帳號規避。保留免費方案並接受計數降級，定期查看帳戶用量，才是此設計的實際承諾。[D1超限行為](https://developers.cloudflare.com/d1/platform/pricing/)

## 已實作與部署驗證項目

本次公開資產16檔、14,727,221bytes（約14MiB），最大HTML約6.05MB，遠低於20,000檔／單檔25MiB。D1原始查核約1.61MB，近24小時讀59,158列、寫58,367列，不等於UTC本日餘額。新增budget schema後約1.63MB，原計數及去重ID全部保留。

/api/live2026 已從Functions invocation routes移除，以200靜態rewrite提供完整已發布JSON；包含441結果、368地區小計及第22公投。前端每30秒只讀一次合併公開feed，保留背景頁暫停；『每30秒檢查已發布資料』不是每30秒重新部署，也不是每位讀者直接輪詢中選會。之後官方資料有修正，應一次集中核對再發布快照，不能啟用每30秒Pages build。

訪客服務獨立保留Functions路由：GET有300秒邊緣快取；瀏覽器保留15分鐘真實計數快取及永久登記標記。每UTC日新增匿名ID上限5,000，由D1 BEFORE INSERT trigger原子限制；達上限不寫新ID、不假增總數，舊ID不重複計數。AFTER INSERT記錄daily budget；約20,001列／日寫入為依現有表與索引估算，並非帳戶總用量保證。每UTC午夜（臺灣08:00）自動重開。若counter遭額度或網路錯誤，讀公開的最後真實計數快照，標示最近統計，不阻擋核心選舉頁。

新建檔案：public/_routes.json、_redirects、_headers、data/cec-public-feed-2026.json、data/visitors.json、schema/visitor-budget.sql（repo）。本機src在work/visitor-counter-server.js、work/visitor-counter-client.js、work/build-public-feed.mjs。舊verify-official-feed.mjs因會覆寫quota-safe worker/routes已停用。

測試：原子上限與併發邊界、永久去重、UTC重開、GET cache不讀D1、15分鐘不發請求、429/503靜態備援、全部368小計與81候選人全縣市合計守恆、公投票數、嵌入版及正式公告區分。
