# 接續紀錄（2026-12-28）

> 這個 repo 是公開的。不要把金鑰、密碼、住戶資料、未公開的試算寫進任何會提交的檔案。
> 試算草稿與詳細紀錄放在 `drafts/`，這是另一個私人 repo（git submodule），需要發起人的 GitHub 權限。抓下來後先讀 `drafts/HANDOFF.md`。

## 專案是什麼

給社區鄰居用手機或 LINE 了解防災型都更、填意向問卷、報名說明會、匿名提問的網站，另有管理後台。以繁體中文撰寫與溝通。

- 前台：https://joechentw.github.io/neighbor-renewal/
- 後台：https://joechentw.github.io/neighbor-renewal/admin.html
- 各檔案用途、部署與 LINE 設定步驟：見 `README.md`

## 目前做到哪裡

| 項目 | 狀態 |
|---|---|
| 網站 `web/` | 已上線。最近一次改版（2026-12-28）新增給鄰居的話、共有土地說明與推動步驟頁；走到下一步時改 `content.js` 的 `stepNow`。示範模式下不顯示參與戶數 |
| 後端 `apps-script/Code.gs` | 程式已寫好，尚未部署，沒有在真實的 Apps Script 環境測過 |
| LINE | 圖文選單圖片 `line/richmenu.png` 已做好；`config.js` 的 `liffId`、`lineOaUrl` 還是空的，尚未實測 |

`web/config.js` 的 `apiUrl` 是空的，所以網站仍是**示範模式**：填寫的內容只存在填寫者自己的瀏覽器，發起人收不到。

## 已決定的事

- 網站是純靜態的 HTML、CSS、JS，沒有框架，也不需要編譯
- 用 GitHub Pages 發布；資料存在發起人自己的 Google 試算表，經由 Apps Script 存取
- 管理密碼（ADMIN_KEY）由 `setup` 產生，只存在 Apps Script 的指令碼屬性，不寫進檔案
- 前台只公開參與戶數，不公開任何人或任何棟的立場
- 同意門檻在確認是否位於更新地區之前，先用最高的 4/5
- `drafts/` 的內容只提交到私人 repo，不放進這個公開 repo、不發布，除非發起人明確同意

## 還沒完成的事

1. 確認耐震評估的 ID 值，再決定是否填入 `config.js` 的 `assessment`
2. 部署 Apps Script（README 第 2 步），把網址填入 `apiUrl`，再完整測試前台與後台
3. 更新 `config.js` 的 `eligibility.siteArea`：面積條件已由發起人確認符合，網站仍顯示確認中
4. 向主管機關確認基地是否在更新地區內，必要時調整 `consentRule`
5. 設定 LINE 官方帳號與 LIFF（README 第 4 步）
6. 把範例說明會換成真實的時間地點
7. `content.js` 的 115 年度補助受理到 2026-12-31；116 年度公告後要重查，並更新 `optionsChecked`
8. 核對 `content.js` 流程圖卡的「核定後 1 年內申請建照」：都更條例第 83 條一般是事業計畫核定起 2 年內，要確認防災型是否另有規定
9. 走完 README 的「上線前檢查清單」

## 怎麼安裝和執行

需要 Git 和 Python 3，沒有其他套件要安裝。

```bash
git clone --recurse-submodules https://github.com/joechentw/neighbor-renewal.git
cd neighbor-renewal
git -C drafts switch main
python3 -m http.server 8765 --directory web
```

沒有私人 repo 權限時，拿掉 `--recurse-submodules`，並略過 `git -C drafts` 那行，網站一樣可以執行。

Windows 把 `python3` 換成 `python`。然後打開：

- 前台 http://localhost:8765
- 後台 http://localhost:8765/admin.html

只有要重新產生圖文選單圖片時，才需要 `pip install pillow`，再執行 `line/make_richmenu.py`。這支程式使用 Windows 內建的微軟正黑體，在 macOS 或 Linux 要先改字型路徑。

## 修改 drafts/

`drafts/` 要分開提交：先在 `drafts/` 裡 commit 並 push，再回到專案根目錄 `git add drafts`，commit 並 push。

## 發布

推送到 `main` 時，只要 `web/` 有改動，GitHub Actions 就會自動更新正式網站。只改 `HANDOFF.md` 或 `README.md` 不會重新發布。

修改 `apps-script/Code.gs` 不會自動生效，要自己貼到 Apps Script 並部署新版本。
