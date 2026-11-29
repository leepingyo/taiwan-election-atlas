# 2026-11-29 特殊情況與正式公告狀態

查核時間：2026-11-29 16:30（Asia/Taipei）。只採直接開啟並讀到正文的來源。

## 正式公告

本輪未取得115年地方選舉正式當選人公告文件。官方日程為12/4前審定、12/4公告，這是預定日，不能當成已公告。保留既有declarations狀態，不將開票完成或媒體宣布轉為法律正式公告。[官方南投縣選委會第402次會議紀錄，第2頁](https://web.cec.gov.tw/api/file/4532d80f-631d-4555-bbfc-3847a50be02a.pdf)

## 特殊情況

| 範圍 | 已確認階段 | 直接來源及時間 |
|---|---|---|
| 雲林縣長張嘉郡 | 已聲請並繳保證金；法院11/29查封638票匭，尚待開封查驗，並非驗票完成 | [中央社11/29 15:41、15:56更新](https://www.cna.com.tw/news/aloc/202611290104.aspx) |
| 花蓮縣長張峻 | 陣營已遞狀聲請查封及重新計票；選委會封存選票並待法院裁定配合，未確認裁准或驗票完成 | [中央社11/29 12:53、13:30更新](https://www.cna.com.tw/news/aipl/202611290077.aspx) |
| 斗六市長尹令瑛 | 已遞狀；地院庭長證實收到聲請，將分案審理後再啟動查封及查驗，未確認已查封或完成 | [聯合報原始報導／經濟日報11/29 13:01](https://money.udn.com/money/story/7307/9909007?from=edn_newestlist_rank) |
| 雲林第494雲林國小投開票所議員報表 | 選委會說明山地與平地原住民議員票數重複加總至一般縣議員報表，造成勾稽不符及登打延遲，已排除錯誤；未指向特定候選人席次變動 | [中央社11/29 08:19、10:48更新](https://www.cna.com.tw/news/aipl/202611290025.aspx) |

斗六陣營稱內部統計與中選會數字有差異，這是候選人質疑，不當成官方承認改票或法院已認定錯誤。新聞稱正式公告數據也不等同當選人法律公告。

## 女性保障與未確認

本輪未取得個別議員因女性保障而修正的中選會或地方選委會官方明確依據；councilAdjustments保留空陣列。不按性別、排名或一般規則自行推算。未取得驗票完成或判決改變結果的直接證據。未確認不代表沒有發生，僅表示此輪不加入資料。

## schema與變更

work/cloudflare/public/data/election-annotations.json保留schemaVersion:1、electionYear:2026、全部23筆既有declarations；新增4筆specialCases並更新checkedAt。每筆欄位為county、kind（mayor/council/townMayor）、可選district/name、type、note、sourceUrl、verifiedAt。type分別為recount_ballots_sealed、recount_application_filed、recount_application_received、polling_station_report_error_resolved。未改app、HTML、adapter，未部署。
