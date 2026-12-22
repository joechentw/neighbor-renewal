/**
 * 防災重建資訊站：Google Apps Script 後端
 * 資料全部存在「這份 Google 試算表」裡，只有你看得到。
 *
 * 第一次使用：
 *   1. 在試算表選「擴充功能 → Apps Script」，把這個檔案的內容全部貼上、存檔
 *   2. 上方函式選單選 setup，按「執行」，依畫面授權
 *   3. 執行完到「執行紀錄」看管理密碼（ADMIN_KEY），抄下來，管理後台要用
 *   4. 「部署 → 新增部署作業 → 網頁應用程式」，執行身分選「我」，存取權選「所有人」
 *   5. 把部署得到的網址貼到 web/config.js 的 apiUrl
 */

const SHEETS = {
  regs:      { name: "住戶登記", headers: ["uid", "登記時間", "最後活動", "棟別", "戶別", "身分", "來源", "看到第幾張圖卡", "看完介紹", "看過社區狀況", "測驗成績", "問卷次數", "報名次數", "同意版本", "前一個uid"] },
  surveys:   { name: "問卷", headers: ["時間", "uid", "棟別", "戶別", "身分"] },
  votes:     { name: "方案意願", headers: ["時間", "uid", "棟別", "戶別", "身分", "最想要", "也可接受", "原因"] },
  questions: { name: "提問", headers: ["時間", "問題", "棟別", "回答", "公開"] },
  events:    { name: "說明會", headers: ["id", "名稱", "日期時間", "地點", "說明", "開放報名"] },
  signups:   { name: "報名", headers: ["時間", "uid", "說明會id", "說明會名稱", "戶別", "稱呼", "人數"] },
  logs:      { name: "行為紀錄", headers: ["時間", "uid", "事件", "內容"] }
};

/* ---------------- 第一次設定 ---------------- */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(function (k) { ensureSheet_(SHEETS[k]); });

  // 範例說明會（可直接改內容）
  const ev = ss.getSheetByName(SHEETS.events.name);
  if (ev.getLastRow() === 1) {
    const d = new Date(); d.setDate(d.getDate() + 14); d.setHours(14, 0, 0, 0);
    ev.appendRow(["E1", "第一場說明會：防災型都更是什麼？", d, "社區中庭", "說明本社區耐震評估結果與防災型都更的條件，現場開放提問。", "是"]);
    ev.getRange("C2:C").setNumberFormat("yyyy/mm/dd hh:mm");
  }

  // 預先放兩則已回答的常見問題
  const qs = ss.getSheetByName(SHEETS.questions.name);
  if (qs.getLastRow() === 1) {
    qs.appendRow([new Date(), "我們社區有好幾棟，可以一起申請嗎？", "",
      "可以。同一個更新單元裡有多棟建築時，經評估 ID 值小於 0.35 的建築物，獎勵會依各自的使用執照範圍分別計算，再合併加總。", "是"]);
    qs.appendRow([new Date(), "申請耐震評估需要全部住戶同意嗎？", "",
      "不用。依規定由建築物所有權人超過 1/2 同意（或由管委會依區分所有權人會議決議）就可以申請。我們社區已經完成評估。", "是"]);
  }

  // 刪掉預設的空白工作表
  const blank = ss.getSheetByName("工作表1") || ss.getSheetByName("Sheet1");
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);

  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty("ADMIN_KEY");
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
    props.setProperty("ADMIN_KEY", key);
  }
  Logger.log("設定完成。管理後台密碼（ADMIN_KEY）：" + key);
}

/** 想換管理密碼時執行這個 */
function resetAdminKey() {
  const key = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  PropertiesService.getScriptProperties().setProperty("ADMIN_KEY", key);
  Logger.log("新的管理後台密碼：" + key);
}

/* ---------------- 網頁進入點 ---------------- */
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || "";
  try {
    if (action === "public") return json_({ ok: true, data: publicData_() });
    return json_({ ok: true, data: "防災重建資訊站後端運作中" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let p;
  try {
    p = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "bad request" });
  }
  try {
    if (p.action === "admin") return json_({ ok: true, data: adminData_(p.key) });

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      let data;
      switch (p.action) {
        case "register": data = register_(p); break;
        case "track":    data = track_(p); break;
        case "survey":   data = survey_(p); break;
        case "vote":     data = vote_(p); break;
        case "signup":   data = signup_(p); break;
        case "ask":      data = ask_(p); break;
        default: throw new Error("unknown action");
      }
      CacheService.getScriptCache().remove("public");
      return json_({ ok: true, data: data });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------------- 公開資料（只有統計，不含個人回答） ---------------- */
function publicData_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get("public");
  if (hit) return JSON.parse(hit);

  const regs = rows_(SHEETS.regs.name);
  const units = {};
  regs.forEach(function (r) { if (r["戶別"]) units[r["戶別"]] = true; });

  const events = rows_(SHEETS.events.name)
    .filter(function (r) { return r["id"] && r["名稱"] && r["日期時間"]; })
    .map(function (r) {
      return {
        id: String(r["id"]),
        title: String(r["名稱"]),
        start: toIso_(r["日期時間"]),
        place: String(r["地點"] || ""),
        desc: String(r["說明"] || ""),
        open: isYes_(r["開放報名"])
      };
    });

  const faq = rows_(SHEETS.questions.name)
    .filter(function (r) { return isYes_(r["公開"]) && r["回答"]; })
    .map(function (r) { return { q: String(r["問題"]), a: String(r["回答"]), date: toIso_(r["時間"]) }; });

  const data = { reachedHouseholds: Object.keys(units).length, registered: regs.length, events: events, faq: faq };
  cache.put("public", JSON.stringify(data), 60);
  return data;
}

/* ---------------- 寫入 ---------------- */
function register_(p) {
  const uid = checkUid_(p.uid);
  const sh = sheet_(SHEETS.regs.name);
  const now = new Date();
  const pr = p.progress || {};
  let row = findRow_(sh, uid);
  if (!row && p.prevUid) {
    row = findRow_(sh, checkUid_(p.prevUid));
    if (row) sh.getRange(row, col_(sh, "前一個uid")).setValue(p.prevUid);
  }
  const values = {
    "uid": uid,
    "最後活動": now,
    "棟別": clean_(p.building, 20),
    "戶別": clean_(p.unit, 40),
    "身分": clean_(p.role, 20),
    "來源": clean_(p.source, 10),
    "同意版本": clean_(p.consentVersion, 20)
  };
  if (pr.learnMax) values["看到第幾張圖卡"] = Number(pr.learnMax) || 0;
  if (pr.learnDone) values["看完介紹"] = "是";
  if (pr.oursSeen) values["看過社區狀況"] = "是";
  if (pr.quizTotal) values["測驗成績"] = clean_(pr.quizScore + "/" + pr.quizTotal, 10);

  if (row) {
    setFields_(sh, row, values);
  } else {
    values["登記時間"] = now;
    values["問卷次數"] = 0;
    values["報名次數"] = 0;
    appendObj_(sh, values);
  }
  log_(uid, "register", values["戶別"]);
  return { saved: true };
}

function track_(p) {
  const uid = checkUid_(p.uid);
  const sh = sheet_(SHEETS.regs.name);
  const row = findRow_(sh, uid);
  const v = clean_(p.value, 40);
  if (row) {
    const f = { "最後活動": new Date() };
    if (p.event === "learn_done") f["看完介紹"] = "是";
    if (p.event === "ours_seen") f["看過社區狀況"] = "是";
    if (p.event === "quiz_done") f["測驗成績"] = v;
    setFields_(sh, row, f);
  }
  log_(uid, clean_(p.event, 30), v);
  return { saved: true };
}

function survey_(p) {
  const uid = checkUid_(p.uid);
  const sh = sheet_(SHEETS.surveys.name);
  const obj = {
    "時間": new Date(),
    "uid": uid,
    "棟別": clean_(p.building, 20),
    "戶別": clean_(p.unit, 40),
    "身分": clean_(p.role, 20)
  };
  const ans = p.answers || {};
  Object.keys(ans).slice(0, 30).forEach(function (k) {
    const key = clean_(k, 30);
    if (!key) return;
    const val = Array.isArray(ans[k]) ? ans[k].map(function (x) { return clean_(x, 60); }).join("；") : clean_(ans[k], 1000);
    obj[key] = val;
  });
  appendObj_(sh, obj, true);
  bump_(uid, "問卷次數");
  log_(uid, "survey", obj["attitude"] || "");
  return { saved: true };
}

/** 方案比較頁的選擇；每次更新都新增一列，後台以每人最新一次為準 */
function vote_(p) {
  const uid = checkUid_(p.uid);
  const first = clean_(p.first, 60);
  if (!first) throw new Error("empty choice");
  const accept = (Array.isArray(p.accept) ? p.accept : []).slice(0, 20).map(function (x) { return clean_(x, 60); });
  ensureSheet_(SHEETS.votes);
  appendObj_(sheet_(SHEETS.votes.name), {
    "時間": new Date(),
    "uid": uid,
    "棟別": clean_(p.building, 20),
    "戶別": clean_(p.unit, 40),
    "身分": clean_(p.role, 20),
    "最想要": first,
    "也可接受": accept.join("；"),
    "原因": clean_(p.reason, 500)
  });
  log_(uid, "vote", first);
  return { saved: true };
}

function signup_(p) {
  const uid = checkUid_(p.uid);
  appendObj_(sheet_(SHEETS.signups.name), {
    "時間": new Date(),
    "uid": uid,
    "說明會id": clean_(p.eventId, 20),
    "說明會名稱": clean_(p.eventTitle, 80),
    "戶別": clean_(p.unit, 40),
    "稱呼": clean_(p.name, 20),
    "人數": Math.min(Math.max(parseInt(p.count, 10) || 1, 1), 10)
  });
  bump_(uid, "報名次數");
  log_(uid, "signup", clean_(p.eventId, 20));
  return { saved: true };
}

function ask_(p) {
  const q = clean_(p.question, 800);
  if (q.length < 2) throw new Error("empty question");
  appendObj_(sheet_(SHEETS.questions.name), {
    "時間": new Date(),
    "問題": q,
    "棟別": clean_(p.building, 20),
    "回答": "",
    "公開": ""
  });
  return { saved: true };
}

/* ---------------- 管理後台資料（需要密碼） ---------------- */
function adminData_(key) {
  const real = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if (!real || !key || String(key) !== real) {
    Utilities.sleep(800);
    throw new Error("密碼錯誤");
  }
  ensureSheet_(SHEETS.votes);
  const regs = rows_(SHEETS.regs.name);
  // 先用網頁、後來改用 LINE 登入的人會換 uid；把舊 uid 的紀錄算到同一人，避免重複計算
  const alias = {};
  regs.forEach(function (r) { if (r["前一個uid"]) alias[r["前一個uid"]] = r["uid"]; });
  const linked = function (name) {
    return rows_(name).map(function (r) { if (alias[r["uid"]]) r["uid"] = alias[r["uid"]]; return r; });
  };
  return {
    regs: regs,
    surveys: linked(SHEETS.surveys.name),
    votes: linked(SHEETS.votes.name),
    questions: rows_(SHEETS.questions.name),
    events: rows_(SHEETS.events.name),
    signups: linked(SHEETS.signups.name),
    spreadsheetUrl: SpreadsheetApp.getActive().getUrl()
  };
}

/* ---------------- 工具 ---------------- */
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error("找不到工作表「" + name + "」，請先執行 setup");
  return sh;
}
/** 工作表不存在就建立，並補上表頭 */
function ensureSheet_(def) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight("bold").setBackground("#e6f1ef");
    sh.setFrozenRows(1);
  }
}
function headers_(sh) {
  return sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
}
function col_(sh, header) {
  const i = headers_(sh).indexOf(header);
  if (i < 0) throw new Error("欄位不存在：" + header);
  return i + 1;
}
function rows_(name) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const h = headers_(sh);
  return sh.getRange(2, 1, last - 1, h.length).getValues().map(function (r) {
    const o = {};
    h.forEach(function (k, i) { o[k] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
    return o;
  });
}
function findRow_(sh, uid) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === uid) return i + 2;
  return 0;
}
function setFields_(sh, row, obj) {
  const h = headers_(sh);
  Object.keys(obj).forEach(function (k) {
    const i = h.indexOf(k);
    if (i >= 0) sh.getRange(row, i + 1).setValue(obj[k]);
  });
}
/** 依表頭寫入一列；addMissing 為 true 時，遇到新欄位會自動加在最右邊（問卷題目可自由增減） */
function appendObj_(sh, obj, addMissing) {
  let h = headers_(sh);
  if (addMissing) {
    const missing = Object.keys(obj).filter(function (k) { return h.indexOf(k) < 0; });
    if (missing.length) {
      sh.getRange(1, h.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold").setBackground("#e6f1ef");
      h = h.concat(missing);
    }
  }
  sh.appendRow(h.map(function (k) { return obj[k] === undefined ? "" : obj[k]; }));
}
function bump_(uid, field) {
  const sh = sheet_(SHEETS.regs.name);
  const row = findRow_(sh, uid);
  if (!row) return;
  const c = col_(sh, field);
  const cell = sh.getRange(row, c);
  cell.setValue((Number(cell.getValue()) || 0) + 1);
  sh.getRange(row, col_(sh, "最後活動")).setValue(new Date());
}
function log_(uid, event, value) {
  sheet_(SHEETS.logs.name).appendRow([new Date(), uid, event, value]);
}
function checkUid_(uid) {
  const s = String(uid || "");
  if (!/^[WL][0-9a-f]{24}$/.test(s)) throw new Error("bad uid");
  return s;
}
/** 清理輸入：限制長度，並避免以 = + - @ 開頭被試算表當成公式執行 */
function clean_(v, max) {
  let s = String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (s.length > max) s = s.slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function isYes_(v) {
  return v === true || /^(是|y|yes|true|v|✓|1)$/i.test(String(v).trim());
}
function toIso_(v) {
  if (v instanceof Date) return v.toISOString();
  const d = new Date(v);
  return isNaN(d) ? String(v || "") : d.toISOString();
}
