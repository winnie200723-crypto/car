# BusGuard TW

台灣大客車路段查詢與提醒示範網站。使用 Express、原生 JavaScript、Leaflet 與 OpenStreetMap，無需資料庫或地圖 API 金鑰。

## 專案結構

```text
├── data/routes.json       示範路段、規則、座標與通行證資料
├── public/
│   ├── index.html         頁面
│   ├── styles.css         響應式介面
│   ├── app.js             地圖、設定、模擬與通行證助手
│   ├── rules.js           建置產生的共用規則
│   └── vendor/            建置產生的 Leaflet 檔案
├── scripts/build.js       複製前端所需檔案
├── src/
│   ├── server.js          Express 與 JSON API
│   └── rules.js           車型、車齡、時間及距離判定
├── test/                  自動化測試
├── package.json
├── render.yaml
├── README.md
└── .gitignore
```

## 本機執行

安裝 Node.js 20 以上版本後，在專案根目錄執行。

```sh
npm install
npm run build
npm start
```

開啟 http://localhost:3000 。可使用 `PORT` 環境變數指定其他埠口。執行 `npm test` 可測試規則及 HTTP API。

## 使用方式

1. 設定車型、車齡與預計通行時間。設定會儲存於瀏覽器的 LocalStorage。
2. 搜尋路線或地名，或從下拉選單切換路段。地圖與清單會同步更新判定。
3. 點選「模擬行駛靠近禁行區」。距管制起點小於 1 公里時，若有禁行或通行許可提醒，畫面會顯示橫幅並高亮迴轉點。瀏覽器支援時可播放中文語音。
4. 開啟「通行證助手」查看申請資訊並複製摘要。剪貼簿無法使用時可手動複製。

地圖底圖需連線至 OpenStreetMap。語音效果取決於瀏覽器及裝置的語音支援。

## 資料與安全限制

`data/routes.json` 是依需求製作的示範資料。所有路線折線、迴轉點及行駛路徑皆為示意，並未經現地測量，無法用於導航或保證可安全迴轉。此網站不使用即時定位，也未同步最新公告。車型分類、管制條件與通行證期限均需向主管機關核實。示範的台 16、台 26 申請單位與期限尚待確認。所列 0800-231-035 為公路局路況服務專線，並非專案申請窗口。

公路局公開調查表另記載嘉 162 甲線碧湖至瑞峰段部分路段的乙類專案核准例外。此示範採一般禁行判定，未處理核准文件與例外時段。請參閱[公路局大客車禁行及行駛應特別注意路段及時段](https://www.thb.gov.tw/cp.aspx?n=294)及[政府資料開放平臺](https://data.gov.tw/dataset/6794)。實際行駛須遵守現場標誌、主管機關公告與指揮。

## API

| 路徑 | 回傳內容 |
| --- | --- |
| `GET /api/health` | 服務狀態 |
| `GET /api/routes` | 全部示範路段 |
| `GET /api/routes/:id` | 單一路段，找不到時回傳 404 |

目前由 `src/server.js` 的 repository 讀取 JSON。未來可將其替換為 PostgreSQL 查詢並維持 API 回傳格式。規則判定目前在瀏覽器執行。開放時段以台灣時間解讀，起訖分鐘皆包含在內。

## 推送至 GitHub

在 GitHub 建立空白儲存庫，於專案根目錄執行以下指令，並將網址換成自己的儲存庫網址。

```sh
git init
git add .
git commit -m "Initial BusGuard TW application"
git branch -M main
git remote add origin https://github.com/你的帳號/你的儲存庫.git
git push -u origin main
```

若已有 Git 儲存庫或 origin，請先確認現有設定並使用既有遠端。

## 部署至 Render

1. 將程式碼推送至 GitHub。
2. 在 Render 建立 Blueprint，連結儲存庫並使用根目錄的 `render.yaml`。
3. 也可建立 Web Service，選擇 Node，Build Command 設為 `npm install && npm run build`，Start Command 設為 `npm start`。
4. 使用 Node.js 22，健康檢查路徑設為 `/api/health`。Render 會提供 `PORT`。
5. 部署完成後開啟 Render 提供的網址，測試地圖、查詢與模擬提醒。
