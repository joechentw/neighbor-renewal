/* 防災重建資訊站：前台程式
 * 一般使用不需要改這個檔案；社區資料請改 config.js，文字內容請改 content.js。 */
(function () {
  "use strict";

  const C = window.APP_CONFIG || {};
  const T = window.APP_CONTENT || {};
  const DEMO = !C.apiUrl;
  const DEADLINE = new Date(2029, 2, 28, 23, 59, 59); // 民國 118 年 3 月 28 日
  const CONSENT_VERSION = "2026-12";
  const LS_KEY = "nr_state_v1";
  const DEMO_KEY = "nr_demo_db";

  /* ---------- helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = () => $("#view");
  const WEEK = "日一二三四五六";

  function randomId() {
    const a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function sha256(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function fmtDate(d) {
    const dt = new Date(d);
    if (isNaN(dt)) return "";
    const hh = String(dt.getHours()).padStart(2, "0");
    const mm = String(dt.getMinutes()).padStart(2, "0");
    return `${dt.getMonth() + 1}月${dt.getDate()}日（${WEEK[dt.getDay()]}）${hh}:${mm}`;
  }
  function fmtDay(d) {
    const dt = new Date(d);
    return isNaN(dt) ? "" : `${dt.getFullYear()}/${dt.getMonth() + 1}/${dt.getDate()}`;
  }
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 2800);
  }

  /* ---------- local state ---------- */
  const state = (() => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } })();
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  if (!state.uid) { state.uid = "W" + randomId(); state.source = "網頁"; save(); }
  state.signups = state.signups || [];

  /* ---------- households ---------- */
  const UNITS = (() => {
    if (Array.isArray(C.units) && C.units.length) {
      return C.units.map((label) => {
        const m = String(label).match(/^(.+?棟)/);
        return { label: String(label), building: m ? m[1] : String(label).split(/\s+/)[0] };
      });
    }
    const out = [];
    (C.buildings || []).forEach((b) => {
      for (let f = 1; f <= b.floors; f++) {
        for (let u = 1; u <= b.unitsPerFloor; u++) {
          out.push({ building: b.name, label: `${b.name} ${f}樓` + (b.unitsPerFloor > 1 ? `之${u}` : "") });
        }
      }
    });
    return out;
  })();
  const BUILDINGS = [...new Set(UNITS.map((u) => u.building))];
  const TOTAL_HH = C.totalHouseholds || UNITS.length;

  function consentNeeded() {
    const n = C.totalOwners || 0;
    const RATIO = { "1/2": 0.5, "3/4": 0.75, "4/5": 0.8 };
    const label = RATIO[C.consentRule] ? C.consentRule : "4/5";
    return { n, need: Math.floor(n * RATIO[label]) + 1, label };
  }
  function daysLeft() {
    return Math.max(0, Math.ceil((DEADLINE - new Date()) / 86400000));
  }

  /* ---------- API（示範模式存在本機） ---------- */
  const api = {
    async get(action) {
      if (DEMO) return demoGet(action);
      const r = await fetch(`${C.apiUrl}?action=${encodeURIComponent(action)}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "server error");
      return j.data;
    },
    async post(payload) {
      if (DEMO) return demoPost(payload);
      const r = await fetch(C.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "server error");
      return j.data;
    }
  };

  function demoDb() { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch (e) { return {}; } }
  function demoSave(db) { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); }
  function demoEvents() {
    const at = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
    return [
      { id: "E1", title: "第一場說明會：防災型都更是什麼？（範例）", start: at(10, 14, 0), place: "社區中庭（範例）", desc: "說明本社區耐震評估結果與防災型都更的條件，現場開放提問。", open: true },
      { id: "E2", title: "一對一諮詢時段（範例）", start: at(17, 19, 30), place: "A棟一樓交誼廳（範例）", desc: "想私下了解自己家情況的鄰居，可以預約。", open: true }
    ];
  }
  const SEED_FAQ = [
    { q: "我們社區有好幾棟，可以一起申請嗎？", a: "可以。同一個更新單元裡有多棟建築時，經評估 ID 值小於 0.35 的建築物，獎勵會依各自的使用執照範圍分別計算，再合併加總。", date: "" },
    { q: "申請耐震評估需要全部住戶同意嗎？", a: "不用。依規定由建築物所有權人超過 1/2 同意（或由管委會依區分所有權人會議決議）就可以申請。我們社區已經完成評估。", date: "" }
  ];
  function demoGet(action) {
    if (action !== "public") return Promise.resolve({});
    const db = demoDb();
    const regs = Object.values(db.regs || {});
    const mine = new Set(regs.map((r) => r.unit));
    return new Promise((res) => setTimeout(() => res({
      reachedHouseholds: Math.min(TOTAL_HH, 17 + mine.size),
      registered: 21 + regs.length,
      events: demoEvents(),
      faq: SEED_FAQ.concat((db.questions || []).filter((q) => q.a).map((q) => ({ q: q.question, a: q.a, date: q.at })))
    }), 250));
  }
  function demoPost(p) {
    const db = demoDb();
    const now = new Date().toISOString();
    if (p.action === "register") { db.regs = db.regs || {}; db.regs[p.uid] = Object.assign({}, p, { at: now }); }
    if (p.action === "survey") { (db.surveys = db.surveys || []).push(Object.assign({}, p, { at: now })); }
    if (p.action === "vote") { (db.votes = db.votes || []).push(Object.assign({}, p, { at: now })); }
    if (p.action === "ask") { (db.questions = db.questions || []).push(Object.assign({}, p, { at: now })); }
    if (p.action === "signup") { (db.signups = db.signups || []).push(Object.assign({}, p, { at: now })); }
    if (p.action === "track") { (db.tracks = db.tracks || []).push(Object.assign({}, p, { at: now })); }
    demoSave(db);
    return new Promise((res) => setTimeout(() => res({ saved: true }), 350));
  }

  /* ---------- 公開資料 ---------- */
  let PUB = { reachedHouseholds: null, registered: null, events: [], faq: [] };
  let pubLoaded = false;
  function loadPublic() {
    return api.get("public").then((d) => {
      PUB = Object.assign(PUB, d || {});
      pubLoaded = true;
      const r = currentRoute().name;
      if (r === "home" || r === "events") route(true);
      if (r === "ask") fillFaq();
    }).catch((e) => { console.warn("public data", e); pubLoaded = true; });
  }

  /* ---------- 行為紀錄（登記後才送出） ---------- */
  function track(event, value) {
    if (state.reg) api.post({ action: "track", uid: state.uid, event, value: value == null ? "" : value }).catch(() => {});
  }
  function progressSnapshot() {
    return {
      learnMax: state.learnMax || 0,
      learnDone: !!state.learnDone,
      oursSeen: !!state.oursSeen,
      quizScore: state.quiz ? state.quiz.score : "",
      quizTotal: state.quiz ? state.quiz.total : ""
    };
  }

  /* ---------- LINE（LIFF） ---------- */
  async function initLiff() {
    if (!C.liffId) return;
    try {
      await loadScript("https://static.line-scdn.net/liff/edge/2/sdk.js");
      await window.liff.init({ liffId: C.liffId });
      if (!window.liff.isInClient() && !window.liff.isLoggedIn()) return; // 一般瀏覽器不強迫登入 LINE
      const prof = await window.liff.getProfile();
      const lineUid = "L" + (await sha256("nr:" + prof.userId)).slice(0, 24); // 只存雜湊，不存 LINE 名稱
      if (state.uid !== lineUid) {
        const prev = state.uid;
        state.uid = lineUid; state.source = "LINE"; save();
        if (state.reg) {
          api.post(Object.assign({ action: "register", uid: lineUid, prevUid: prev, source: "LINE", consentVersion: CONSENT_VERSION },
            state.reg, { progress: progressSnapshot() })).catch(() => {});
        }
      }
      state.source = "LINE"; save();
    } catch (e) {
      console.warn("LIFF 初始化失敗，改用一般網頁模式", e);
    }
  }

  /* ---------- 路由 ---------- */
  const routes = { home, learn, steps, ours, options, quiz, survey, events, ask, privacy };
  function currentRoute() {
    const h = location.hash.replace(/^#/, "") || "home";
    const [name, arg] = h.split("/");
    return { name: routes[name] ? name : "home", arg };
  }
  function route(keepScroll) {
    const { name, arg } = currentRoute();
    routes[name](arg);
    if (keepScroll !== true) { window.scrollTo(0, 0); view().focus({ preventScroll: true }); }
  }
  window.addEventListener("hashchange", () => route());

  const backLink = `<a class="back" href="#home">← 回首頁</a>`;

  /* ====================================================================
   * 首頁
   * ==================================================================== */
  function home() {
    const reg = state.reg;
    const org = C.organizer || {};
    const reached = PUB.reachedHouseholds;
    const pct = reached == null ? 0 : Math.round((reached / TOTAL_HH) * 100);
    const now = new Date();
    const next = (PUB.events || []).filter((e) => new Date(e.start) > now).sort((a, b) => new Date(a.start) - new Date(b.start))[0];

    const tiles = [
      { href: "#options", ico: "⚖️", t: "方案比較：你想怎麼做？", d: `重建、補強、裝電梯…${T.options.length} 種選擇的優缺點，選出你想要的`, done: !!state.vote, wide: true, hl: !state.vote },
      { href: "#steps", ico: "🪜", t: "推動步驟：會怎麼進行？", d: `從討論到搬回新家的 ${T.steps.length} 個步驟，每一步要做什麼`, done: false, wide: true },
      { href: "#learn/0", ico: "📖", t: "3 分鐘看懂", d: `${T.cards.length} 張圖卡，看懂防災型都更`, done: state.learnDone },
      { href: "#ours", ico: "🏢", t: "我們社區的狀況", d: "耐震評估結果與申請條件", done: state.oursSeen },
      { href: "#quiz", ico: "❓", t: "迷思破解", d: `${T.quiz.length} 題是非題，你答對幾題？`, done: !!state.quiz },
      { href: "#survey", ico: "💬", t: "說出你的想法", d: "2 分鐘問卷，不是同意書", done: !!state.survey },
      { href: "#events", ico: "📅", t: "說明會", d: "時間、地點與報名", done: state.signups.length > 0 },
      { href: "#ask", ico: "✉️", t: "匿名提問", d: "想問什麼都可以", done: false }
    ];

    view().innerHTML = `
      <section class="hero">
        <p class="eyebrow">${esc(C.communityName)}・鄰居一起來了解</p>
        <h1>我們的房子，<br>一起決定它的未來</h1>
        <p>用簡單的方式說明「防災型都更」和其他老屋改善方案，也想聽聽你的想法。</p>
        ${reg
          ? `<span class="hello">你好，${esc(reg.unit)}的${esc(reg.role)} 👋</span>`
          : `<button class="btn primary block" type="button" data-act="register">登記我家門牌，開始參與</button>
             <p class="muted" style="margin-top:8px">不用填姓名。不登記也可以先看說明。</p>`}
      </section>

      ${org.message && org.message.length ? `
      <section class="card">
        <h2>給鄰居的話</h2>
        ${org.message.map((p) => `<p>${esc(p)}</p>`).join("")}
        <p class="muted">${esc(org.name)}（${esc(org.role)}）<br><a href="#ours">為什麼土地分不開？</a></p>
      </section>` : ""}

      ${DEMO ? "" : `
      <section class="card">
        <div class="progress-head">
          <b>社區參與進度</b>
          <span class="num">${reached == null ? "—" : reached}<small> / ${TOTAL_HH} 戶</small></span>
        </div>
        <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <p class="muted" style="margin-top:8px">已經有 ${reached == null ? "—" : reached} 戶看過說明或留下想法。這裡只公開參與戶數，不公開任何人的立場。</p>
      </section>`}

      <nav class="tiles" aria-label="功能選單">
        ${tiles.map((x) => `
          <a class="tile${x.hl ? " hl" : ""}${x.wide ? " wide" : ""}" href="${x.href}">
            ${x.done ? `<span class="done" aria-label="已完成">✓</span>` : ""}
            <span class="ico" aria-hidden="true">${x.ico}</span>
            <span class="t">${x.t}</span>
            <span class="d">${x.d}</span>
          </a>`).join("")}
      </nav>

      ${next ? `
      <section class="card">
        <a class="event-mini" href="#events">
          <span class="datebox"><span class="m" style="display:block">${new Date(next.start).getMonth() + 1}月</span><span class="d" style="display:block">${new Date(next.start).getDate()}</span></span>
          <span><span class="muted">下一場活動</span><br><b>${esc(next.title)}</b><br><span class="muted">${fmtDate(next.start)}・${esc(next.place)}</span></span>
        </a>
      </section>` : ""}

      <section class="card deadline">
        <div class="days">${daysLeft()}<small>天</small></div>
        <div>距離防災型都更的申請期限<br><b>民國 118 年 3 月 28 日</b>還有 ${daysLeft()} 天</div>
      </section>
    `;
    bindRegisterButtons();
  }

  /* ====================================================================
   * 3 分鐘看懂
   * ==================================================================== */
  function learn(arg) {
    const cards = T.cards;
    const i = Math.min(Math.max(parseInt(arg, 10) || 0, 0), cards.length - 1);
    const c = cards[i];
    const last = i === cards.length - 1;

    if (i + 1 > (state.learnMax || 0)) { state.learnMax = i + 1; save(); }
    if (last && !state.learnDone) { state.learnDone = true; save(); track("learn_done", cards.length); }

    let extra = "";
    if (c.dynamic === "consent" && C.totalOwners) {
      const k = consentNeeded();
      extra = `<div class="extra">以我們社區 ${k.n} 位所有權人計算：超過 ${k.label} 就是至少 <span style="font-size:1.2em">${k.need}</span> 位同意，土地和建物面積也都要超過 ${k.label}。</div>`;
    }

    view().innerHTML = `
      ${backLink}
      <p class="eyebrow">3 分鐘看懂防災型都更</p>
      <article class="card lcard" id="lcard">
        <div class="ico" aria-hidden="true">${c.icon}</div>
        <h2>${c.title}</h2>
        <div class="body">${c.body.map((p) => `<p>${p}</p>`).join("")}</div>
        ${extra}
      </article>
      <div class="dots" aria-hidden="true">${cards.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>
      <div class="counter">第 ${i + 1} / ${cards.length} 張　・　可左右滑動</div>
      <div class="btn-row">
        <a class="btn ghost" href="#learn/${Math.max(0, i - 1)}" ${i === 0 ? 'aria-disabled="true" style="visibility:hidden"' : ""}>← 上一張</a>
        ${last
          ? `<a class="btn primary" href="#quiz">看完了！考考自己 →</a>`
          : `<a class="btn brand" href="#learn/${i + 1}">下一張 →</a>`}
      </div>
      ${last ? `<p class="muted" style="text-align:center;margin-top:14px">資料依據：臺北市防災型都市更新細部計畫（114.05.09 修訂版）、都市更新條例。詳見頁尾參考資料。</p>` : ""}
    `;

    // 左右滑動換頁
    const el = $("#lcard");
    let x0 = null;
    el.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener("touchend", (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) < 50) return;
      const n = dx < 0 ? i + 1 : i - 1;
      if (n >= 0 && n < cards.length) location.replace(`#learn/${n}`);
    });
  }

  /* ====================================================================
   * 我們社區的狀況
   * ==================================================================== */
  function steps() {
    const k = consentNeeded();
    const need = `${k.label}${k.n ? `（${k.n} 位所有權人中要有 ${k.need} 位），面積也要超過 ${k.label}` : ""}`;
    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">推動步驟：會怎麼進行？</h1>
      <p class="page-lead">以都市更新重建為例。同意的人數和面積要達到門檻，才會往下走，不需要全體同意。</p>
      <ol class="steps">
        ${T.steps.map((s, i) => {
          const now = i + 1 === T.stepNow;
          return `<li class="${now ? "now" : ""}"${now ? ` aria-current="step"` : ""}>
            <span class="no" aria-hidden="true">${i + 1}</span>
            <div class="card">
              ${now ? `<span class="badge ok">我們在這一步</span>` : ""}
              <h2>${esc(s.title)}</h2>
              <p>${esc(s.what)}</p>
              <p><b>你要做的：</b>${esc(s.you)}</p>
              ${s.sign ? `<p class="sign${s.signed ? " signed" : ""}">${s.signed ? "✍️ " : ""}${esc(s.sign.replace("{門檻}", need))}</p>` : ""}
            </div>
          </li>`;
        }).join("")}
      </ol>
      <section class="card">
        <h2>要多久？</h2>
        <p>從開始討論到搬回新家，通常要好幾年。最難預估的是凝聚共識的時間，所以現在沒辦法給確定的日期。</p>
        <p class="muted">補強、裝電梯等不拆房子的方案，步驟比較少，請看「方案比較」。</p>
      </section>
      <a class="btn primary block" href="#survey">說出我的想法 →</a>
      <a class="btn ghost block" href="#ask" style="margin-top:10px">我有問題想問</a>
    `;
  }

  /* ====================================================================
   * 我們社區
   * ==================================================================== */
  function ours() {
    if (!state.oursSeen) { state.oursSeen = true; save(); track("ours_seen"); }
    const a = C.assessment || {};
    const el = C.eligibility || {};
    const k = consentNeeded();

    const rows = (a.buildings || []).map((b) => {
      let badge = `<span class="badge wait">待說明會公布</span>`;
      let v = "—";
      if (typeof b.idValue === "number") {
        v = b.idValue.toFixed(2);
        badge = b.idValue < 0.35
          ? `<span class="badge warn">耐震能力不足</span>`
          : `<span class="badge ok">未低於 0.35</span>`;
      }
      return `<tr><td><b>${esc(b.name)}</b></td><td class="v">${v}</td><td>${badge}</td></tr>`;
    }).join("");

    const items = [
      ["renewal", "以都市更新方式重建"],
      ["siteArea", "可建築用地面積達 1,000㎡"],
      ["legal", "屬於合法建築物"],
      ["seismic", "耐震評估 ID 值小於 0.35"]
    ];
    const icon = { yes: "✓", no: "✕", pending: "…" };
    const word = { yes: "符合", no: "不符合", pending: "確認中" };

    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">我們社區的狀況</h1>
      <p class="page-lead">各棟的耐震評估結果，以及申請防災型都更的條件。</p>

      ${C.sharedLand && C.sharedLand.length ? `
      <section class="card">
        <h2>我們共有同一塊土地</h2>
        ${C.sharedLand.map((p) => `<p>${esc(p)}</p>`).join("")}
      </section>` : ""}

      <section class="card">
        <h2>耐震評估結果${a.type ? `（${esc(a.type)}）` : ""}</h2>
        ${(a.date || a.agency) ? `<p class="muted">${a.date ? `評估時間：${esc(a.date)}　` : ""}${a.agency ? `評估機構：${esc(a.agency)}` : ""}</p>` : ""}
        <table class="idtable">
          <thead><tr><th>棟別</th><th>ID 值</th><th>判讀</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="formula">
          <b>ID 值怎麼看？</b><br>
          ID 值 ＝ 建築物實際的耐震能力 ÷ 法規要求的耐震能力。<br>
          數字越小代表越不耐震；<b>小於 0.35</b> 就屬於防災型都更所說的「耐震能力不足」。
        </div>
        ${a.note ? `<p class="muted" style="margin-top:10px">${esc(a.note)}</p>` : ""}
      </section>

      <section class="card">
        <h2>申請條件，我們符合嗎？</h2>
        <p class="muted">四個條件缺一不可。</p>
        <ul class="checklist">
          ${items.map(([key, label]) => {
            const s = (el[key] && el[key].status) || "pending";
            return `<li>
              <span class="st ${s}" aria-label="${word[s]}">${icon[s]}</span>
              <span><span class="t">${label}</span>　<span class="badge ${s === "yes" ? "ok" : s === "no" ? "warn" : "wait"}">${word[s]}</span>
              ${el[key] && el[key].note ? `<br><span class="n">${esc(el[key].note)}</span>` : ""}</span>
            </li>`;
          }).join("")}
        </ul>
      </section>

      ${C.totalOwners ? `
      <section class="card">
        <h2>如果要推動，需要多少人同意？</h2>
        <p><span class="bignum">${k.need}</span> / ${k.n} 位所有權人</p>
        <p>依都市更新條例第 37 條，本社區適用「人數、面積都要超過 ${k.label}」的門檻。土地總面積和建物總樓地板面積也都要超過 ${k.label}；面積超過 9/10 同意時，人數不另計算。</p>
        <p class="notice info" style="margin:10px 0 0">這是將來簽正式同意書時才計算的門檻。現在的問卷只是了解大家的想法，不算同意。</p>
      </section>` : ""}

      <section class="card deadline">
        <div class="days">${daysLeft()}<small>天</small></div>
        <div>申請期限：<b>民國 118 年 3 月 28 日前</b><br><span class="muted">要在期限前把事業計畫送到市府</span></div>
      </section>

      <a class="btn primary block" href="#options">看完了，比較各種方案 →</a>
    `;
  }

  /* ====================================================================
   * 方案比較
   * ==================================================================== */
  const UNSURE = T.optionsUnsure;
  function optionConsent(o) {
    const n = C.totalOwners || 0;
    if (!n || o.ratio == null) return "";
    if (o.ratio === "config") { const k = consentNeeded(); return `以 ${n} 位所有權人計算，至少 ${k.need} 位`; }
    if (o.ratio === 1) return `以 ${n} 位所有權人計算，就是 ${n} 位都要同意`;
    return `以 ${n} 位所有權人計算，第一階段至少 ${Math.floor(n * o.ratio) + 1} 位`;
  }
  function options() {
    if (!state.optionsSeen) { state.optionsSeen = true; save(); track("options_seen"); }
    const opts = T.options;
    const v = state.vote || {};
    const accepted = v.accept || [];
    const mark = { yes: ["✓", "可以"], part: ["△", "部分"], no: ["✕", "不行"] };
    const cell = (k) => `<td class="q ${k}"><span aria-hidden="true">${mark[k][0]}</span><span class="sr">${mark[k][1]}</span></td>`;
    const ck = new Date(T.optionsChecked);

    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">方案比較：你想怎麼做？</h1>
      <p class="page-lead">老房子不是只有都更一條路。先看總表，再點開有興趣的方案，最後選出你想要的。</p>

      <section class="card">
        <h2>一張表看懂</h2>
        <div class="tablewrap"><table class="opttable">
          <thead><tr><th>方案</th><th>改善耐震</th><th>有電梯</th><th>不用搬家</th><th>同意</th></tr></thead>
          <tbody>${opts.map((o) => `<tr>
            <th scope="row">${esc(o.name)}</th>${cell(o.quick.quake)}${cell(o.quick.lift)}${cell(o.quick.stay)}<td>${esc(o.quick.consent)}</td></tr>`).join("")}</tbody>
        </table></div>
        <p class="muted" style="margin-top:8px">✓ 可以　△ 部分改善或受影響　✕ 不行</p>
      </section>

      <p class="eyebrow">每個方案的優缺點</p>
      ${opts.map((o) => {
        const need = optionConsent(o);
        return `<details class="card opt-card">
          <summary>
            <span class="ico" aria-hidden="true">${o.icon}</span>
            <span class="s"><span class="t">${esc(o.name)}</span> <span class="badge wait">${esc(o.kind)}</span><br><span class="d">${esc(o.brief)}</span></span>
            <span class="chev" aria-hidden="true">▾</span>
          </summary>
          <div class="pc pros"><b>優點</b><ul>${o.pros.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
          <div class="pc cons"><b>缺點與限制</b><ul>${o.cons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
          <dl class="facts">
            <dt>同意門檻</dt><dd>${esc(o.consent)}${need ? `<br><span class="muted">${need}</span>` : ""}</dd>
            <dt>搬家</dt><dd>${esc(o.move)}</dd>
            <dt>費用</dt><dd>${esc(o.cost)}</dd>
            <dt>期限</dt><dd>${esc(o.deadline)}</dd>
          </dl>
          <p class="notice info" style="margin:0"><b>對我們社區來說：</b>${esc(o.fit)}</p>
          ${o.sources.length ? `<p class="muted" style="margin:10px 0 0">資料來源：${o.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join("、")}</p>` : ""}
        </details>`;
      }).join("")}
      <p class="muted">以上內容查核於 ${ck.getFullYear() - 1911} 年 ${ck.getMonth() + 1} 月 ${ck.getDate()} 日。補助和法規會調整，實際以主管機關公告為準。</p>

      <form id="vt" class="card" style="margin-top:18px" novalidate>
        <h2>你比較想要哪個方案？</h2>
        ${state.vote ? `<p class="muted">你在 ${fmtDay(v.at)} 選過了，隨時可以更新。</p>` : ""}
        <p class="notice"><b>這不是投票表決，也不是同意書。</b>只是讓發起人知道大家的方向。個人的選擇不會公開，只會公布不具名的統計。</p>
        <fieldset class="field" style="border:0;padding:0">
          <legend class="label">最想要的方案<span class="req">*必填</span></legend>
          ${opts.map((o) => o.name).concat(UNSURE).map((n) => `<label class="opt"><input type="radio" name="vFirst" value="${esc(n)}" ${v.first === n ? "checked" : ""}><span>${esc(n)}</span></label>`).join("")}
        </fieldset>
        <fieldset class="field" style="border:0;padding:0">
          <legend class="label">其他也可以接受的方案（可複選）</legend>
          ${opts.map((o) => `<label class="opt"><input type="checkbox" name="vAccept" value="${esc(o.name)}" ${accepted.includes(o.name) ? "checked" : ""}><span>${esc(o.name)}</span></label>`).join("")}
        </fieldset>
        <div class="field"><label class="label" for="vWhy">為什麼這樣選？（選填）</label>
          <textarea id="vWhy" maxlength="500" placeholder="例如：家裡有長輩，希望盡快有電梯">${esc(v.reason || "")}</textarea></div>
        <div class="err" id="vErr" role="alert"></div>
        <button class="btn primary block" type="submit" id="vBtn">${state.vote ? "更新我的選擇" : "送出我的選擇"}</button>
      </form>
    `;

    // 已選為「最想要」的方案，不用再勾「也可以接受」
    const sync = () => {
      const f = ($("input[name=vFirst]:checked") || {}).value;
      $$("input[name=vAccept]").forEach((b) => {
        const same = b.value === f;
        if (same) b.checked = false;
        b.disabled = same;
        b.closest(".opt").classList.toggle("disabled", same);
      });
    };
    $("#vt").addEventListener("change", sync);
    sync();

    const send = async () => {
      const first = ($("input[name=vFirst]:checked") || {}).value;
      const accept = $$("input[name=vAccept]:checked").map((b) => b.value);
      const reason = $("#vWhy").value.trim();
      const btn = $("#vBtn");
      btn.disabled = true; btn.textContent = "送出中…";
      try {
        await api.post({ action: "vote", uid: state.uid, unit: state.reg.unit, building: state.reg.building, role: state.reg.role, first, accept, reason });
        state.vote = { at: Date.now(), first, accept, reason };
        save();
        view().innerHTML = `
          ${backLink}
          <section class="card thanks">
            <div class="ico">🙏</div>
            <h2>收到你的選擇了</h2>
            <p>最想要：<b>${esc(first)}</b></p>
            ${accept.length ? `<p class="muted">也可以接受：${accept.map(esc).join("、")}</p>` : ""}
            <p>不具名的統計結果會在說明會公布。想法改變了，隨時可以回來更新。</p>
          </section>
          ${state.survey ? `<a class="btn primary block" href="#events">看說明會時間 →</a>` : `<a class="btn primary block" href="#survey">再花 2 分鐘，說說你在意的事 →</a>`}`;
        window.scrollTo(0, 0);
      } catch (e) {
        btn.disabled = false; btn.textContent = "送出我的選擇";
        $("#vErr").textContent = "送出失敗，請檢查網路後再試一次。";
      }
    };
    $("#vt").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!$("input[name=vFirst]:checked")) {
        $("#vErr").textContent = "請先選一個最想要的方案，還沒想好可以選「還不確定」。";
        return;
      }
      $("#vErr").textContent = "";
      if (!state.reg) openRegister(send); else send();
    });
  }

  /* ====================================================================
   * 迷思破解
   * ==================================================================== */
  let QZ = null;
  function quiz() {
    QZ = { i: 0, score: 0, picked: null };
    renderQuiz();
  }
  function renderQuiz() {
    const qs = T.quiz;
    if (QZ.i >= qs.length) return renderQuizResult();
    const q = qs[QZ.i];
    const answered = QZ.picked !== null;
    const right = answered && QZ.picked === q.a;
    const cls = (val) => {
      if (!answered) return "";
      if (val === q.a) return "pick-right";
      if (val === QZ.picked) return "pick-wrong";
      return "";
    };

    view().innerHTML = `
      ${backLink}
      <p class="eyebrow">迷思破解・第 ${QZ.i + 1} / ${qs.length} 題</p>
      <div class="bar" style="margin-bottom:16px"><i style="width:${Math.round((QZ.i / qs.length) * 100)}%"></i></div>
      <section class="card">
        <p class="quiz-q">「${esc(q.q)}」</p>
        <div class="tf">
          <button type="button" data-v="true" class="${cls(true)}" ${answered ? "disabled" : ""}><span class="big">⭕</span>對</button>
          <button type="button" data-v="false" class="${cls(false)}" ${answered ? "disabled" : ""}><span class="big">❌</span>錯</button>
        </div>
        ${answered ? `
          <div class="verdict ${right ? "right" : "wrong"}">
            <h3>${right ? "答對了！" : "答錯了，沒關係"}　正解是「${q.a ? "對" : "錯"}」</h3>
            <p>${esc(q.explain)}</p>
          </div>
          <button class="btn brand block" type="button" id="qNext" style="margin-top:14px">${QZ.i + 1 < qs.length ? "下一題 →" : "看我的成績"}</button>
        ` : ""}
      </section>
    `;
    $$(".tf button", view()).forEach((b) => b.addEventListener("click", () => {
      QZ.picked = b.dataset.v === "true";
      if (QZ.picked === q.a) QZ.score++;
      renderQuiz();
    }));
    const nx = $("#qNext");
    if (nx) nx.addEventListener("click", () => { QZ.i++; QZ.picked = null; renderQuiz(); window.scrollTo(0, 0); });
  }
  function renderQuizResult() {
    const total = T.quiz.length;
    state.quiz = { score: QZ.score, total, at: Date.now() };
    save();
    track("quiz_done", `${QZ.score}/${total}`);
    const msg = QZ.score === total ? "全對！你比很多人都了解防災型都更。"
      : QZ.score >= total * 0.7 ? "很厲害！大部分的迷思你都看穿了。"
      : "很多人一開始都有這些誤解，看完解答就更清楚了。";
    view().innerHTML = `
      ${backLink}
      <section class="card score">
        <p class="eyebrow">你的成績</p>
        <div class="bignum">${QZ.score} / ${total}</div>
        <p style="margin-top:10px">${msg}</p>
      </section>
      <a class="btn primary block" href="#survey">說說我的想法 →</a>
      <div class="btn-row">
        <button class="btn ghost" type="button" id="qAgain">再玩一次</button>
        <a class="btn ghost" href="#learn/0">回去看圖卡</a>
      </div>
    `;
    $("#qAgain").addEventListener("click", quiz);
  }

  /* ====================================================================
   * 意向問卷
   * ==================================================================== */
  function survey(arg) {
    if (!state.reg) {
      view().innerHTML = `
        ${backLink}
        <h1 class="page-title">說出你的想法</h1>
        <section class="card">
          <p>填問卷前，請先登記你家的門牌和身分（不用填姓名），這樣發起人才知道各棟的想法。</p>
          <button class="btn primary block" type="button" data-act="register" data-then="survey">登記我家門牌</button>
        </section>`;
      bindRegisterButtons();
      return;
    }
    if (state.survey && arg !== "edit") {
      view().innerHTML = `
        ${backLink}
        <section class="card thanks">
          <div class="ico">🙏</div>
          <h2>謝謝你，想法已經收到了</h2>
          <p class="muted">最後一次填寫：${fmtDay(state.survey.at)}</p>
          <p>想法改變了隨時可以更新，發起人會看到最新的版本，也會看到大家想法的變化。</p>
        </section>
        <a class="btn ghost block" href="#survey/edit">更新我的想法</a>
        <div class="btn-row"><a class="btn primary" href="#events">看說明會時間 →</a></div>`;
      return;
    }

    const prev = (state.survey && state.survey.answers) || {};
    const field = (q) => {
      const name = `q_${q.id}`;
      const req = q.required ? `<span class="req">*必填</span>` : "";
      if (q.type === "text") {
        return `<div class="field"><label class="label" for="${name}">${esc(q.q)}${req}</label>
          <textarea id="${name}" name="${name}" maxlength="1000" placeholder="${esc(q.placeholder || "")}">${esc(prev[q.id] || "")}</textarea></div>`;
      }
      const multi = q.type === "multi";
      const picked = multi ? (prev[q.id] || []) : [prev[q.id]];
      return `<fieldset class="field" style="border:0;padding:0;margin:0 0 22px" data-q="${q.id}" data-max="${q.max || 0}">
        <legend class="label">${esc(q.q)}${req}</legend>
        ${q.options.map((o) => `
          <label class="opt"><input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${esc(o)}" ${picked.includes(o) ? "checked" : ""}><span>${esc(o)}</span></label>`).join("")}
      </fieldset>`;
    };

    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">說出你的想法</h1>
      <p class="page-lead">${esc(state.reg.unit)}・${esc(state.reg.role)}</p>
      <p class="notice"><b>這不是同意書。</b>這份問卷只是想了解大家的想法和擔心，不會產生任何法律效果。個人的回答不會公開。</p>
      <form id="sv" novalidate>
        ${T.survey.map(field).join("")}
        <div class="err" id="svErr" role="alert"></div>
        <button class="btn primary block" type="submit" id="svBtn">送出我的想法</button>
      </form>
    `;

    // 多選上限
    $$("fieldset[data-max]", view()).forEach((fs) => {
      const max = parseInt(fs.dataset.max, 10);
      if (!max) return;
      const sync = () => {
        const boxes = $$("input[type=checkbox]", fs);
        const n = boxes.filter((b) => b.checked).length;
        boxes.forEach((b) => { b.disabled = !b.checked && n >= max; b.closest(".opt").classList.toggle("disabled", b.disabled); });
      };
      fs.addEventListener("change", sync);
      sync();
    });

    $("#sv").addEventListener("submit", async (e) => {
      e.preventDefault();
      const answers = {};
      const missing = [];
      T.survey.forEach((q) => {
        const name = `q_${q.id}`;
        if (q.type === "text") answers[q.id] = ($(`#${name}`).value || "").trim();
        else if (q.type === "multi") answers[q.id] = $$(`input[name="${name}"]:checked`).map((i) => i.value);
        else { const c = $(`input[name="${name}"]:checked`); answers[q.id] = c ? c.value : ""; }
        const empty = Array.isArray(answers[q.id]) ? answers[q.id].length === 0 : !answers[q.id];
        if (q.required && empty) missing.push(q);
      });
      if (missing.length) {
        $("#svErr").textContent = `還有 ${missing.length} 題必填題沒有回答。`;
        const fs = $(`[data-q="${missing[0].id}"]`);
        if (fs) fs.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const btn = $("#svBtn");
      btn.disabled = true; btn.textContent = "送出中…";
      try {
        await api.post({ action: "survey", uid: state.uid, unit: state.reg.unit, building: state.reg.building, role: state.reg.role, answers });
        state.survey = { at: Date.now(), answers };
        save();
        location.hash = "#survey";
        route();
        toast("已送出，謝謝你！");
      } catch (err) {
        btn.disabled = false; btn.textContent = "送出我的想法";
        $("#svErr").textContent = "送出失敗，請檢查網路後再試一次。";
      }
    });
  }

  /* ====================================================================
   * 說明會
   * ==================================================================== */
  function events() {
    const now = new Date();
    const list = (PUB.events || []).slice().sort((a, b) => new Date(a.start) - new Date(b.start));
    const up = list.filter((e) => new Date(e.start) > now);
    const past = list.filter((e) => new Date(e.start) <= now);

    const card = (e, isPast) => {
      const signed = state.signups.includes(e.id);
      const d = new Date(e.start);
      return `<section class="card event">
        <div style="display:flex;gap:14px">
          <span class="datebox"><span class="m" style="display:block">${d.getMonth() + 1}月</span><span class="d" style="display:block">${d.getDate()}</span></span>
          <div style="flex:1;min-width:0">
            <h3>${esc(e.title)}</h3>
            <div class="meta"><span>🕑 ${fmtDate(e.start)}</span><span>📍 ${esc(e.place)}</span></div>
          </div>
        </div>
        ${e.desc ? `<p>${esc(e.desc)}</p>` : ""}
        ${isPast ? `<span class="tag" style="background:#eeeae2;color:var(--ink-2)">已結束</span>`
          : signed ? `<span class="tag">✓ 你已報名</span>`
          : e.open ? `<button class="btn brand block" type="button" data-signup="${esc(e.id)}">我要參加</button>`
          : `<span class="muted">尚未開放報名</span>`}
      </section>`;
    };

    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">說明會與諮詢</h1>
      <p class="page-lead">面對面最清楚。報名是為了準備座位和資料，臨時想來也歡迎。</p>
      ${!pubLoaded ? `<p class="muted">載入中…</p>` : up.length ? up.map((e) => card(e, false)).join("") : `<section class="card"><p>目前還沒有排定的活動，排定後會通知大家。</p></section>`}
      ${past.length ? `<p class="eyebrow" style="margin-top:20px">過去的活動</p>${past.reverse().map((e) => card(e, true)).join("")}` : ""}
    `;
    $$("[data-signup]", view()).forEach((b) => b.addEventListener("click", () => {
      const ev = list.find((x) => x.id === b.dataset.signup);
      if (!state.reg) openRegister(() => openSignup(ev));
      else openSignup(ev);
    }));
  }

  function openSignup(ev) {
    openSheet(`
      <h2>報名：${esc(ev.title)}</h2>
      <p class="muted">${fmtDate(ev.start)}・${esc(ev.place)}</p>
      <div class="two" style="margin-top:14px">
        <div class="field"><label class="label" for="suName">怎麼稱呼你（選填）</label><input type="text" id="suName" maxlength="20" placeholder="例如：王太太"></div>
        <div class="field"><label class="label" for="suCount">幾位參加</label>
          <select id="suCount">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n} 位</option>`).join("")}</select></div>
      </div>
      <div class="err" id="suErr" role="alert"></div>
      <div class="btn-row">
        <button class="btn ghost" type="button" data-close>取消</button>
        <button class="btn primary" type="button" id="suBtn">確認報名</button>
      </div>`);
    $("#suBtn").addEventListener("click", async () => {
      const btn = $("#suBtn");
      btn.disabled = true; btn.textContent = "送出中…";
      try {
        await api.post({
          action: "signup", uid: state.uid, eventId: ev.id, eventTitle: ev.title,
          unit: state.reg.unit, name: $("#suName").value.trim(), count: parseInt($("#suCount").value, 10)
        });
        state.signups.push(ev.id); save();
        closeSheet();
        route(true);
        toast("報名完成，當天見！");
      } catch (e) {
        btn.disabled = false; btn.textContent = "確認報名";
        $("#suErr").textContent = "送出失敗，請稍後再試。";
      }
    });
  }

  /* ====================================================================
   * 匿名提問
   * ==================================================================== */
  function ask() {
    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">匿名提問</h1>
      <p class="page-lead">不會記錄你是誰。發起人會整理常見的問題，把回答公布在下面。</p>
      <section class="card">
        <div class="field" style="margin-bottom:12px">
          <label class="label" for="askQ">你想問什麼？</label>
          <textarea id="askQ" maxlength="800" placeholder="例如：施工期間大概要搬出去多久？"></textarea>
        </div>
        ${BUILDINGS.length ? `<label class="opt"><input type="checkbox" id="askB"><span>附上我住哪一棟（方便回答，可以不勾）</span></label>
        <select id="askBSel" hidden style="margin-bottom:8px">${BUILDINGS.map((b) => `<option>${esc(b)}</option>`).join("")}</select>` : ""}
        <div class="err" id="askErr" role="alert"></div>
        <button class="btn primary block" type="button" id="askBtn" style="margin-top:8px">送出問題</button>
      </section>
      <section class="card faq">
        <h2>大家問過的問題</h2>
        <div id="faqList"><p class="muted">載入中…</p></div>
      </section>
    `;
    const cb = $("#askB");
    if (cb) {
      if (state.reg) $("#askBSel").value = state.reg.building;
      cb.addEventListener("change", () => { $("#askBSel").hidden = !cb.checked; });
    }
    $("#askBtn").addEventListener("click", async () => {
      const q = $("#askQ").value.trim();
      if (q.length < 4) { $("#askErr").textContent = "請多寫一點，讓發起人知道你想問什麼。"; return; }
      const btn = $("#askBtn");
      btn.disabled = true; btn.textContent = "送出中…";
      try {
        await api.post({ action: "ask", question: q, building: cb && cb.checked ? $("#askBSel").value : "" });
        $("#askQ").value = ""; $("#askErr").textContent = "";
        toast("問題已送出，會盡快整理回覆！");
      } catch (e) {
        $("#askErr").textContent = "送出失敗，請稍後再試。";
      }
      btn.disabled = false; btn.textContent = "送出問題";
    });
    fillFaq();
  }
  function fillFaq() {
    const box = $("#faqList");
    if (!box) return;
    if (!pubLoaded) return;
    const faq = PUB.faq || [];
    box.innerHTML = faq.length
      ? faq.map((f) => `<details><summary>${esc(f.q)}</summary><div class="a">${esc(f.a)}</div></details>`).join("")
      : `<p class="muted">還沒有公開的回答。</p>`;
  }

  /* ====================================================================
   * 個資告知
   * ==================================================================== */
  function privacyHTML() {
    const o = C.organizer || {};
    return `
      <p><b>誰蒐集：</b>${esc(o.name)}（${esc(o.role)}）</p>
      <p><b>為什麼蒐集：</b>了解本社區住戶對防災型都更的想法與疑問，安排說明會並回覆問題。</p>
      <p><b>蒐集什麼：</b>你選的棟別與戶別、身分、測驗與問卷回答、方案選擇、說明會報名的稱呼與人數。在 LINE 裡開啟時，另會保存一組經過加密處理的識別碼，用來避免重複登記；<b>不會取得你的 LINE 名稱、頭像或好友資料</b>。</p>
      <p><b>怎麼使用：</b>只有發起人能看到個別資料。對外（例如說明會）只公布不具名的統計，人數少於 5 人的分組不公布。<b>不會提供給建商、實施者或任何第三方</b>；將來如果需要，會另外徵求你的同意。</p>
      <p><b>保存多久：</b>社區決定是否推動後 1 年內刪除，或在你要求時刪除。</p>
      <p><b>你的權利：</b>可以隨時要求查詢、更正或刪除你的資料，請聯絡發起人：${esc(o.contact)}。</p>
      <p><b>不登記也沒關係：</b>所有說明內容都可以直接看，只有填問卷、選方案、報名說明會需要登記。</p>`;
  }
  function privacy() {
    view().innerHTML = `
      ${backLink}
      <h1 class="page-title">個人資料蒐集告知</h1>
      <section class="card">${privacyHTML()}</section>
      <section class="card">
        <h2>清除這支手機上的紀錄</h2>
        <p class="muted">只會清除這支手機記得的登記和進度。已經送出的資料如需刪除，請聯絡發起人。</p>
        <button class="btn ghost block" type="button" id="clearLocal">清除本機紀錄</button>
      </section>`;
    $("#clearLocal").addEventListener("click", () => {
      if (!confirm("確定要清除這支手機上的登記和進度嗎？")) return;
      localStorage.removeItem(LS_KEY);
      location.hash = "#home";
      location.reload();
    });
  }

  /* ====================================================================
   * 登記（底部彈出視窗）
   * ==================================================================== */
  function openSheet(html) {
    $("#sheetBody").innerHTML = html;
    $("#sheet").hidden = false;
    document.body.style.overflow = "hidden";
    $$("[data-close]", $("#sheet")).forEach((b) => b.addEventListener("click", closeSheet));
  }
  function closeSheet() {
    $("#sheet").hidden = true;
    document.body.style.overflow = "";
  }
  $("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });

  function bindRegisterButtons() {
    $$("[data-act=register]", view()).forEach((b) => b.addEventListener("click", () => {
      const then = b.dataset.then;
      openRegister(() => { if (then) { location.hash = "#" + then; } route(true); });
    }));
  }

  function openRegister(onDone) {
    const roles = T.roles || ["所有權人", "其他"];
    openSheet(`
      <h2 id="sheetTitle">登記我家</h2>
      <p class="muted">只要選門牌和身分，不用填姓名。</p>
      <div class="two" style="margin-top:14px">
        <div class="field"><label class="label" for="rgB">棟別</label>
          <select id="rgB">${BUILDINGS.map((b) => `<option>${esc(b)}</option>`).join("")}</select></div>
        <div class="field"><label class="label" for="rgU">樓層／戶別</label><select id="rgU"></select></div>
      </div>
      <fieldset class="field" style="border:0;padding:0">
        <legend class="label">你的身分</legend>
        ${roles.map((r, k) => `<label class="opt"><input type="radio" name="rgR" value="${esc(r)}" ${k === 0 ? "checked" : ""}><span>${esc(r)}</span></label>`).join("")}
      </fieldset>
      <label class="consent"><input type="checkbox" id="rgC">
        <span>我同意發起人用這些資料了解社區意見，統計結果只會不具名公布，不會提供給建商或其他人。</span></label>
      <details style="margin:10px 0 0;font-size:.85rem"><summary style="cursor:pointer;color:var(--brand)">看完整的個資告知</summary>
        <div style="margin-top:8px">${privacyHTML()}</div></details>
      <div class="err" id="rgErr" role="alert"></div>
      <div class="btn-row">
        <button class="btn ghost" type="button" data-close>先不用</button>
        <button class="btn primary" type="button" id="rgBtn">完成登記</button>
      </div>`);

    const fillUnits = () => {
      const b = $("#rgB").value;
      $("#rgU").innerHTML = UNITS.filter((u) => u.building === b)
        .map((u) => `<option value="${esc(u.label)}">${esc(u.label.replace(b, "").trim() || u.label)}</option>`).join("");
    };
    $("#rgB").addEventListener("change", fillUnits);
    fillUnits();

    $("#rgBtn").addEventListener("click", async () => {
      if (!$("#rgC").checked) { $("#rgErr").textContent = "請勾選同意，才能完成登記。"; return; }
      const reg = {
        building: $("#rgB").value,
        unit: $("#rgU").value,
        role: ($("input[name=rgR]:checked") || {}).value || "",
        at: Date.now()
      };
      const btn = $("#rgBtn");
      btn.disabled = true; btn.textContent = "登記中…";
      try {
        await api.post(Object.assign({ action: "register", uid: state.uid, source: state.source || "網頁", consentVersion: CONSENT_VERSION },
          reg, { progress: progressSnapshot() }));
        state.reg = reg; save();
        closeSheet();
        toast("登記完成，謝謝你！");
        if (onDone) onDone(); else route(true);
        loadPublic();
      } catch (e) {
        btn.disabled = false; btn.textContent = "完成登記";
        $("#rgErr").textContent = "登記失敗，請檢查網路後再試一次。";
      }
    });
  }

  /* ---------- 頁尾 ---------- */
  function renderFooter() {
    const o = C.organizer || {};
    $("#footer").innerHTML = `
      <div class="who">
        <b>發起人：${esc(o.name)}</b><br>${esc(o.role)}<br>
        <span>${esc(o.disclosure)}</span><br>
        聯絡方式：${esc(o.contact)}
        ${C.lineOaUrl ? `<br><a href="${esc(C.lineOaUrl)}">加入社區 LINE 官方帳號</a>` : ""}
      </div>
      <p>本網站由社區住戶自發製作，不是臺北市政府的官方網站。內容僅供了解，實際規定以主管機關公告為準。資料更新：${esc(C.updated)}</p>
      <b>參考資料</b>
      <ul>${(T.sources || []).map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join("")}</ul>
      <a href="#privacy">個人資料蒐集告知</a>`;
  }

  /* ---------- 字體大小 ---------- */
  const FONT_LABEL = ["標準", "大", "特大"];
  function applyFont() {
    const f = state.font || 0;
    document.documentElement.dataset.font = String(f);
    $("#fontLabel").textContent = FONT_LABEL[f];
  }
  $("#fontBtn").addEventListener("click", () => {
    state.font = ((state.font || 0) + 1) % 3;
    save(); applyFont();
  });

  /* ---------- 啟動 ---------- */
  async function init() {
    document.title = `${C.appTitle}｜${C.communityName}`;
    $("#brandCommunity").textContent = C.communityName || "";
    $("#brandTitle").textContent = C.appTitle || "";
    $("#demoBanner").hidden = !DEMO;
    applyFont();
    renderFooter();
    // 從 LINE 圖文選單帶入 ?p=survey 之類的參數
    const p = new URLSearchParams(location.search).get("p");
    if (p && !location.hash && routes[p.split("/")[0]]) history.replaceState(null, "", location.pathname + location.search + "#" + p);
    route();
    await initLiff();
    loadPublic();
  }
  init();
})();
