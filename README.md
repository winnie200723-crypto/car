# BusGuard TW

全台大客車路段查詢與提醒示範網站。Express 提供 API 與靜態頁面，Leaflet 顯示 OpenStreetMap，Tailwind CDN 提供前端樣式工具。

## 目錄

```text
├── 省道大客車禁行路段調查表1120330-修.csv
├── 縣鄉道等禁行路段1150213.csv
├── data/
│   ├── official_geometry.json    公路局 KML 衍生圖資
│   ├── routes_normalized.json    建置產生的路段資料
│   └── uturn_spots.json          示範路段與迴轉點核實狀態
├── scripts/
│   ├── buildData.js             CSV 解析與建置
│   └── importKml.js             公路局 KML 匯入工具
├── public/
│   ├── index.html
│   ├── app.js
│   ├── rules.js
│   ├── styles.css
│   └── vendor/                  建置產生的 Leaflet
├── test/                       自動化測試
├── server.js
├── package.json
├── render.yaml
└── .gitignore
```

## 本機執行

安裝 Node.js 20 以上版本後執行。

```sh
npm install
npm run build
npm start
```

開啟 http://localhost:3000 。測試使用 `npm test`。

## Render 部署

將專案推送到 GitHub，於 Render 建立 Web Service 並連結儲存庫。選擇 Node、根目錄留空，Build Command 設為 `npm install && npm run build`，Start Command 設為 `npm start`。健康檢查路徑為 `/api/health`。也可使用根目錄的 `render.yaml` 建立 Blueprint。

## 資料與使用限制

兩份 CSV 共 806 筆，保留來源中的重複列及完整管制文字。規則由文字解析，複雜例外、方向、日期或核准條件須人工核對。綠燈僅代表示範規則未發現禁行條件，無法保證合法通行。

圖資來自[公路局禁行路段圖資](https://www.thb.gov.tw/cp.aspx?n=294)（115.12.03 KML）。建置以縣市、路名及起迄地名或樁號配對。線形可能僅涵蓋部分區間。未配對者使用固定縣市中心偏移，僅供清單定位。模擬進場線及迴轉點為示意，尚未核實現場可迴轉性。未提供經核實的替代道路，請勿據此導航。

API 提供 `GET /api/health`、`GET /api/routes`、`GET /api/routes/:id`、`GET /api/uturn-spots`。路段列表支援 `county`、`source`、`q` 查詢參數。

地圖底圖與 Tailwind CDN 需要網路。語音提醒取決於瀏覽器支援。資料應定期與[公路局最新公告](https://www.thb.gov.tw/cp.aspx?n=294)核對。
