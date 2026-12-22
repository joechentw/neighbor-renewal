/* =====================================================================
 * 社區設定檔：上線前請把「★」標示的地方改成你們社區的實際資料
 * 改完存檔、重新上傳 web 資料夾即可，不需要懂程式。
 * ===================================================================== */
window.APP_CONFIG = {
  /* ★ 社區名稱與網站標題 */
  communityName: "信義吳興社區",
  appTitle: "防災重建資訊站",

  /* ★ 發起人資訊：公開身分與利害關係，鄰居才會信任 */
  organizer: {
    name: "Joe Chen",
    role: "本社區住戶・都市更新專業者",
    contact: "Line ID:j0982001515",
    disclosure: "我是本社區住戶，目前沒有和任何建商或實施者簽約，也不收取任何費用。這個網站只用來整理資訊、聽大家的想法。"
  },

  /* ★ 後端網址：部署 Google Apps Script 後貼上（見 README）
   *   留空白 = 示範模式，資料只存在自己的手機，方便先試用 */
  apiUrl: "",

  /* LINE 設定（選填）：有 LIFF ID 時，在 LINE 裡開啟會自動辨識身分，不必重複登記 */
  liffId: "",
  lineOaUrl: "",            // 例如 https://lin.ee/xxxx（官方帳號加好友連結）

  /* ★ 社區規模 */
  totalHouseholds: 40,
  totalOwners: 50,

  /* ★ 戶別清單：依實際門牌修改
   *   方法一：用 buildings 自動產生（棟 × 樓層 × 每層戶數）
   *   方法二：直接在 units 列出每一戶，例如 ["A棟 1樓", "A棟 2樓之1", ...]，有填 units 就以 units 為準 */
  buildings: [
    { name: "361巷6號", floors: 5, unitsPerFloor: 1 },
    { name: "361巷8號", floors: 5, unitsPerFloor: 1 },
    { name: "361巷10號", floors: 5, unitsPerFloor: 1 },
    { name: "361巷12號", floors: 5, unitsPerFloor: 1 },
    { name: "365巷5號", floors: 5, unitsPerFloor: 1 },
    { name: "365巷7號", floors: 5, unitsPerFloor: 1 },
    { name: "365巷9號", floors: 5, unitsPerFloor: 1 },
    { name: "365巷11號", floors: 5, unitsPerFloor: 1 }
  ],
  units: [],

  /* ★ 本社區耐震鑑定結果（ID 值 < 0.35 即屬防災型都更所稱「耐震能力不足」）
   *   idValue 填數字，例如 0.28；還不想公開就留 null，頁面會顯示「待說明會公布」 */
  assessment: {
    type: "初評",            // 初評 或 詳評
    date: "",                // 例如 "2026-10"
    agency: "",              // 評估機構，例如 "台北市結構工程工業技師公會"
    buildings: [
      { name: "361巷6號-12號", idValue: null },
      { name: "365巷5號-11號", idValue: null }
    ],
    note: "鑑定報告完整內容會在說明會上逐棟說明，也可以私訊發起人預約看報告。"
  },

  /* ★ 防災型都更四項條件，本社區目前狀態：yes = 符合、no = 不符合、pending = 確認中 */
  eligibility: {
    renewal:  { status: "pending", note: "要不要用都市更新方式重建，正是現在要大家一起討論的事。" },
    siteArea: { status: "pending", note: "四棟合併的可建築用地面積是否達 1,000㎡，發起人正在依地籍資料確認。" },
    legal:    { status: "pending", note: "需領有使用執照或合法建築物證明文件。" },
    seismic:  { status: "pending", note: "已完成結構安全性能評估，結果請看上方各棟 ID 值。" }
  },

  /* ★ 本社區適用的同意門檻（都市更新條例第 37 條）
   *   "4/5"：不在更新地區內，自行劃定更新單元（第 23 條）
   *   "3/4"：在政府劃定的更新地區內（第 22 條，第 7 條以外）
   *   "1/2"：在依第 7 條（迅行）劃定的更新地區內
   *   請查詢基地是否在公劃更新地區後選一個；還沒確認前先用最高的 4/5 */
  consentRule: "4/5",

  /* 頁面顯示的「資料更新日期」 */
  updated: "2026-12-15"
};
