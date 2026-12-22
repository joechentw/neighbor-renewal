# 防災重建資訊站：上線步驟

給鄰居用手機了解臺北市防災型都更、填寫意向問卷、報名說明會、匿名提問的網站，另外有一個只有你能看的管理後台。

- 網站網址：https://joechentw.github.io/neighbor-renewal/
- 管理後台：https://joechentw.github.io/neighbor-renewal/admin.html
- 費用：全部使用免費方案（GitHub Pages、Google 試算表、LINE 官方帳號免費方案）
- 資料存放：你自己的 Google 試算表，只有你看得到（這個儲存庫只有網站程式，不含任何住戶資料）
- 開啟方式：LINE 圖文選單、QR Code 海報、直接分享網址都可以

---

## 檔案說明

| 檔案 | 用途 | 你需要改嗎？ |
|---|---|---|
| `web/config.js` | 社區名稱、發起人、戶別、耐震評估結果、同意門檻 | ★ 一定要改 |
| `web/content.js` | 介紹圖卡、是非題、問卷題目、參考資料 | 視需要改 |
| `web/index.html`、`app.js`、`style.css` | 鄰居看到的網站 | 不用 |
| `web/admin.html` | 你的管理後台 | 不用 |
| `apps-script/Code.gs` | 後端程式，貼到 Google 試算表 | 不用 |
| `line/richmenu.png` | LINE 圖文選單圖片（2500×1686，6 格） | 直接上傳 |
| `line/make_richmenu.py` | 想改圖文選單文字時重新產生圖片 | 視需要改 |
| `.github/workflows/pages.yml` | 推送後自動把 `web` 發布到 GitHub Pages | 不用 |

---

## 第 0 步：先在電腦上試用（示範模式）

`config.js` 的 `apiUrl` 留空白時是**示範模式**：資料只存在自己的瀏覽器裡，後台顯示模擬數字。在 `neighbor-renewal` 資料夾執行：

```powershell
python -m http.server 8765 --directory web
```

然後用瀏覽器打開 http://localhost:8765 （前台）和 http://localhost:8765/admin.html （後台）。

---

## 第 1 步：修改 `web/config.js`

用記事本或 VS Code 打開，把標 ★ 的地方改掉：

1. `communityName`：社區名稱
2. `organizer`：你的姓名、聯絡方式、利害關係說明（**請據實寫**，這是鄰居信任的基礎）
3. `buildings` 或 `units`：戶別清單。門牌不是「每層 2 戶」的話，直接在 `units` 列出每一戶
4. `assessment`：各棟的 ID 值。還不想公開就留 `null`，網站會顯示「待說明會公布」
5. `eligibility`：四項條件的目前狀態（`yes`、`no` 或 `pending`）
6. `consentRule`（都更條例第 37 條）：不在更新地區內、自行劃定更新單元填 `"4/5"`；在政府劃定的更新地區內填 `"3/4"`；屬於第 7 條迅行劃定的更新地區填 `"1/2"`

也請你以專業角度核對一次 `content.js` 的法規內容（依據是 114.05.09 修訂版細部計畫和 113.11.13 修正的都更條例）。

「方案比較」頁的六個方案在 `content.js` 的 `options`。補助金額和期限每年會重新公告，修改後請一起更新 `optionsChecked`（查核日期）。頁面連結是 `https://joechentw.github.io/neighbor-renewal/?p=options`，可以直接貼到 LINE 群組。

---

## 第 2 步：建立 Google 試算表後端（約 10 分鐘）

1. 到 Google 雲端硬碟新增一份試算表，例如命名為「○○社區防災重建資料」
2. 選單「擴充功能 → Apps Script」
3. 把 `apps-script/Code.gs` 的內容**全部**貼上，取代原本的程式，按存檔
4. 上方函式下拉選單選 `setup`，按「執行」
   - 第一次會要求授權。看到「Google 尚未驗證這個應用程式」時，按「進階 → 前往（不安全）」。這是你自己的程式，只存取這份試算表
5. 執行完，下方「執行紀錄」會顯示**管理後台密碼（ADMIN_KEY）**，請抄下來
6. 回到試算表，會看到 7 個工作表：住戶登記、問卷、方案意願、提問、說明會、報名、行為紀錄
7. 回到 Apps Script，按右上「部署 → 新增部署作業」
   - 類型：**網頁應用程式**
   - 執行身分：**我**
   - 誰可以存取：**所有人**
8. 按「部署」，複製「網頁應用程式網址」（`https://script.google.com/macros/s/…/exec`）
9. 貼到 `config.js` 的 `apiUrl`，例如：`apiUrl: "https://script.google.com/macros/s/AKfy…/exec",`
10. 測試：在瀏覽器打開「網址?action=public」，看到 `{"ok":true,...}` 就成功了

> **以後如果改了 Code.gs**：要到「部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選『新版本』→ 部署」，網址不會變。只改試算表內容則不需要重新部署。

---

## 第 3 步：網站發布（GitHub Pages，已設定好）

網站放在 GitHub Pages，網址是 **https://joechentw.github.io/neighbor-renewal/** （有 https，LINE 也需要 https）。

每次 `web` 資料夾有改動並推送到 `main`，GitHub 會自動重新發布，約 1 分鐘生效。最簡單的改法：

1. 在 GitHub 網頁打開 `web/config.js`，按右上角鉛筆圖示編輯
2. 改完按「Commit changes」
3. 到儲存庫的「Actions」分頁看到綠色勾勾，就是發布完成

管理後台網址是 https://joechentw.github.io/neighbor-renewal/admin.html ，輸入第 2 步的密碼登入。不要把後台密碼給別人。

> 注意：這個儲存庫是公開的，`config.js` 裡的內容（發起人資訊、評估結果）任何人都看得到，但這些本來就會顯示在網站上。**不要把管理密碼寫進任何檔案**，它只存在 Apps Script 的指令碼屬性裡。

---

## 第 4 步：接上 LINE（建議）

### 4-1 LINE 官方帳號
1. 到 LINE Official Account Manager 建立官方帳號（免費方案，主動推播每月 200 則，回覆訊息不計費）
2. 在「加入好友的歡迎訊息」寫一段簡短說明，附上網站連結

### 4-2 LIFF（讓網站在 LINE 裡自動辨識身分，選填但建議）
1. 到 LINE Developers Console，用同一個 LINE 帳號登入
2. 建立 Provider，然後建立一個 **LINE Login** channel
3. channel 裡的「LIFF」分頁 → Add：
   - Size：**Full**
   - Endpoint URL：`https://joechentw.github.io/neighbor-renewal/`
   - Scopes：勾 **profile**
   - Bot link feature：**On (Normal)**，連結到你的官方帳號
4. 得到 LIFF ID（例如 `2001234567-AbCdEfGh`），填到 `config.js` 的 `liffId`，存檔推送後網站會自動更新
5. **把 LINE Login channel 狀態改成「Published」**，否則只有開發者自己能用

網站只會存一組經過雜湊的 LINE 識別碼，拿不到鄰居的 LINE 名稱、頭像或好友資料。

### 4-3 圖文選單
在 LINE Official Account Manager →「圖文選單」→ 建立：

- 版型：**大型、6 格**（3×2）
- 圖片：上傳 `line/richmenu.png`
- 每一格的動作選「連結」：

| 格子 | 有 LIFF 時的連結 | 沒有 LIFF 時的連結 |
|---|---|---|
| 1 3 分鐘看懂 | `https://liff.line.me/你的LIFF_ID?p=learn/0` | `https://joechentw.github.io/neighbor-renewal/?p=learn/0` |
| 2 我們社區 | `https://liff.line.me/你的LIFF_ID?p=ours` | `https://joechentw.github.io/neighbor-renewal/?p=ours` |
| 3 迷思破解 | `https://liff.line.me/你的LIFF_ID?p=quiz` | `https://joechentw.github.io/neighbor-renewal/?p=quiz` |
| 4 說出想法 | `https://liff.line.me/你的LIFF_ID?p=survey` | `https://joechentw.github.io/neighbor-renewal/?p=survey` |
| 5 說明會 | `https://liff.line.me/你的LIFF_ID?p=events` | `https://joechentw.github.io/neighbor-renewal/?p=events` |
| 6 匿名提問 | `https://liff.line.me/你的LIFF_ID?p=ask` | `https://joechentw.github.io/neighbor-renewal/?p=ask` |

### 4-4 宣傳
- LINE Official Account Manager 可以下載加好友的 QR Code，印成海報貼在各棟樓梯間、信箱
- 一戶有多位所有權人時，請**每位所有權人各自登記**，「願意的所有權人」人數才會準確

---

## 日常使用

| 要做的事 | 怎麼做 |
|---|---|
| 新增說明會 | 在「說明會」工作表新增一列：id（E2、E3…）、名稱、日期時間、地點、說明，「開放報名」填「是」，約 1 分鐘後網站就會出現 |
| 回覆提問 | 在「提問」工作表填寫「回答」，「公開」填「是」，回答就會出現在網站上 |
| 看統計 | 打開 `/admin.html`，可以切換「全部身分」或「只看所有權人」 |
| 找還沒接觸的住戶 | 後台「各戶參與狀況」下方有名單，可以安排拜訪或送紙本 |
| 說明會後追蹤效果 | 用 LINE 推播「想法改變了嗎？」並附上 `?p=survey/edit` 連結，後台「想法有沒有改變？」會統計變化 |
| 刪除某人資料 | 在試算表找到該 uid，刪除「住戶登記」「問卷」「報名」相關列 |

---

## 上線前檢查清單

- [ ] `config.js` 標 ★ 的地方都改好了，示範模式黃色橫幅已經消失
- [ ] 以專業角度核對過 `content.js` 的法規內容
- [ ] 用自己的手機從 LINE 走一次：登記 → 看圖卡 → 填問卷 → 報名 → 提問
- [ ] 後台看得到剛才的資料
- [ ] 刪掉試算表裡的測試資料
- [ ] 確認個資告知寫的保存期間、聯絡方式符合你的實際做法
- [ ] 範例說明會改成真的時間地點，或先把「開放報名」清空

## 隱私設計

- 前台只公開「參與戶數」，不公開任何人或任何棟的立場
- 後台「各戶參與狀況」只顯示有沒有參與，不顯示立場，可以直接投影給管委會看
- 對外公布統計時，人數少於 5 人的分組不要公布
- 匿名提問不記錄提問者身分
- 試算表會自動把「=」「+」「-」「@」開頭的輸入轉成純文字，防止公式注入
