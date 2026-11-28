/* ProQatar for you: individual dashboard. Vanilla JS, hash routing. Everything is simulated; nothing leaves the browser. */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const I18 = window.PRO_I18N, DATA = window.PRO;
  const isAr = () => I18.lang === "ar";
  const L = (en, ar) => (isAr() ? ar : en);
  const N = (n) => I18.num(n), M = (n) => I18.money(n), D = (iso) => I18.date(iso);
  const IC = (n, s) => window.PRO_ICON(n, s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const P = (o) => I18.pick(o);
  const iso = DATA.iso, left = DATA.daysLeft;
  const SVC = (id) => DATA.services.find((s) => s.id === id);
  const PS = DATA.services.filter((s) => s.pe);
  const view = () => $("#view");

  I18.add({ en: { "p.skip": "Skip to content" }, ar: { "p.skip": "تخطّ إلى المحتوى" } });

  /* ---------- demo data (all made up) ---------- */
  const GOV = { "rp-renew": 300, "rp-new": 500, "family-visa": 500, "parents-visa": 600, "family-renew": 300, "visit-family": 200, "hc-new": 100, "hc-renew": 100, "medical-fit": 150, "attest-mofa": 150, translate: 0, poa: 100, "dl-renew": 250, "dl-new": 300, "veh-renew": 200, "veh-inspect": 50, fines: 0, courier: 0, typing: 0 };
  const govOf = (id) => (GOV[id] !== undefined ? GOV[id] : Math.round(((SVC(id) || {}).fee || 0) * 1.1 / 10) * 10); // sample, at cost
  const DELIVERY_FEE = 25;
  const ME = { id: "me", name: "Omar Khalil", ar: "عمر خليل", first: "Omar", arFirst: "عمر", phone: "5512 7741", email: "omar.khalil@example.com", qid: "29876543210", addr: { en: "Al Sadd, Doha", ar: "السد، الدوحة" }, hue: 340 };
  const FAM = [
    { id: "f1", name: "Nadia Khalil", ar: "نادية خليل", rel: { en: "Spouse", ar: "الزوجة" }, hue: 210, qid: "29912345678" },
    { id: "f2", name: "Adam Khalil", ar: "آدم خليل", rel: { en: "Son, 8", ar: "الابن، 8 سنوات" }, hue: 150, qid: "31567890123" },
    { id: "f3", name: "Lina Khalil", ar: "لينا خليل", rel: { en: "Daughter, 3", ar: "الابنة، 3 سنوات" }, hue: 30, qid: "32123456789" },
  ];
  const KIND = {
    qid: { en: "Residence permit (QID)", ar: "بطاقة الهوية (الإقامة)", icon: "id", svc: "rp-renew" },
    health: { en: "Health card", ar: "البطاقة الصحية", icon: "heart", svc: "hc-renew" },
    passport: { en: "Passport", ar: "جواز السفر", icon: "globe", svc: null },
    dl: { en: "Driving licence", ar: "رخصة القيادة", icon: "car", svc: "dl-renew" },
    istimara: { en: "Vehicle registration (Istimara)", ar: "استمارة المركبة", icon: "truck", svc: "veh-renew" },
  };
  const dc = (id, owner, kind, no, d) => ({ id, owner, kind, no, exp: iso(d) });
  const DOCS = [
    dc("d1", "me", "qid", "2987•••••10", 23), dc("d2", "me", "health", "H-4410928", 47), dc("d3", "me", "passport", "P•••4471", 410), dc("d4", "me", "dl", "DL-5530917", 9), dc("d5", "me", "istimara", "Plate 482 193", 342),
    dc("d6", "f1", "qid", "2991•••••78", 14), dc("d7", "f1", "health", "H-4410929", 88), dc("d8", "f1", "passport", "P•••8820", 520),
    dc("d9", "f2", "qid", "3156•••••23", 120), dc("d10", "f2", "health", "H-4410930", 5), dc("d11", "f2", "passport", "P•••1903", 800),
    dc("d12", "f3", "qid", "3212•••••89", 200), dc("d13", "f3", "health", "H-4410931", 200), dc("d14", "f3", "passport", "P•••2217", 61),
  ];
  const ap = (ref, svc, who, stage, status, opened, eta, by, extra) => Object.assign({ ref, svc, who, stage, status, opened: iso(-opened), eta: iso(eta), by, delivery: "door", paid: true, rating: 0 }, extra || {});
  const APPS = [
    ap("PQ-P-3104", "rp-renew", "f1", 4, "waiting", 4, 3, "o2", { note: { en: "Submitted. The authority is processing Nadia's renewal.", ar: "تم التقديم. الجهة تعالج تجديد إقامة نادية." } }),
    ap("PQ-P-3091", "hc-renew", "f2", 5, "ready", 5, 0, "o2", { courier: true }),
    ap("PQ-P-3077", "dl-renew", "me", 2, "needs-docs", 2, 5, "o2", { missing: ["eye"] }),
    ap("PQ-P-2980", "veh-renew", "me", 6, "done", 26, -22, "o2"),
    ap("PQ-P-2911", "attest-mofa", "me", 6, "done", 61, -54, "o3", { rating: 5 }),
  ];
  const PAST_PAY = [{ ref: "PQ-P-2840", svc: "rp-renew", when: iso(-210) }, { ref: "PQ-P-2802", svc: "hc-renew", when: iso(-232) }];
  const CHAT = [
    { f: "in", en: "Hello Omar, this is Omar from the ProQatar team. I'm handling your applications.", ar: "مرحباً عمر، أنا عمر حداد من فريق برو قطر. أتابع طلباتك.", t: "09:02" },
    { f: "in", en: "For your driving licence renewal we still need the eye test certificate. A photo from your phone is fine.", ar: "لتجديد رخصة القيادة ما زلنا بحاجة إلى شهادة فحص النظر. يكفي تصويرها من هاتفك.", t: "09:03" },
    { f: "out", x: "Thanks. I will send it today.", xa: "شكراً، سأرسلها اليوم.", t: "09:20" },
    { f: "in", en: "Great. Adam's health card is ready and will be delivered to your door today.", ar: "ممتاز. البطاقة الصحية لآدم جاهزة وستصل إلى بابك اليوم.", t: "09:41" },
  ];
  const S = { signed: false, notif: true, chat: CHAT.slice(), notifOn: { whatsapp: true, sms: true, email: false }, lead: { 90: true, 60: true, 30: true, 7: true }, radarWho: "me", remind: {}, newCount: 0, cardSaved: true };
  let W = null; // apply wizard state
  S.poa = { me: { date: iso(-90), until: iso(275) }, f1: { date: iso(-90), until: iso(275) } };

  /* ---------- helpers ---------- */
  const person = (id) => (id === "me" ? ME : FAM.find((f) => f.id === id) || ME);
  const pname = (p) => (isAr() ? p.ar : p.name);
  const initials = (p) => p.name.split(" ").map((x) => x[0]).join("").slice(0, 2);
  const avatar = (p, cls) => `<span class="avatar ${cls || ""}" style="--h:${p.hue}" aria-hidden="true">${isAr() ? p.ar.split(" ")[0][0] + (p.ar.split(" ")[1] || "")[0] : initials(p)}</span>`;
  const sname = (s) => (isAr() ? s.ar : s.en);
  const arSvc = (n) => (n === 1 ? "خدمة واحدة" : n === 2 ? "خدمتان" : n <= 10 ? N(n) + " خدمات" : N(n) + " خدمة");
  const arDays = (n) => (n === 1 ? "يوم" : n === 2 ? "يومان" : n >= 3 && n <= 10 ? N(n) + " أيام" : N(n) + " يوماً");
  const daysTxt = (d) => (d < 0 ? L(`Expired ${N(-d)} day${-d === 1 ? "" : "s"} ago`, `انتهت منذ ${arDays(-d)}`) : d === 0 ? L("Expires today", "تنتهي اليوم") : L(`${N(d)} day${d === 1 ? "" : "s"} left`, `متبقي ${arDays(d)}`));
  const urg = (d) => (d <= 7 ? { k: "bad", c: "u-bad" } : d <= 30 ? { k: "warn", c: "u-warn" } : d <= 90 ? { k: "info", c: "u-info" } : { k: "ok", c: "u-ok" });
  const urgLabel = (d) => ({ bad: d < 0 ? L("Expired", "منتهية") : L("Urgent", "عاجل"), warn: L("Soon", "قريباً"), info: L("Plan ahead", "خطّط مسبقاً"), ok: L("All good", "سليمة") }[urg(d).k]);
  const daysBadge = (d) => `<span class="days ${urg(d).c}"><b>${d < 0 ? "!" : N(d)}</b><span>${d < 0 ? L("expired", "منتهية") : d === 0 ? L("today", "اليوم") : L("days", "يوم")}</span></span>`;
  const activeFor = (doc) => APPS.find((a) => a.who === doc.owner && a.stage < 6 && KIND[doc.kind].svc === a.svc);
  const myDocs = (who) => DOCS.filter((d) => (who === "all" ? true : who === "me" ? d.owner === "me" : d.owner !== "me"));
  const statusChip = (st) => { const s = DATA.statuses[st]; return `<span class="chip ${s.tone}">${esc(P(s))}</span>`; };
  const ico = (name, tone, s) => `<span class="ico ${tone || ""}">${IC(name, s || 20)}</span>`;
  const idc = (kind) => `<span class="idc k-${kind}" aria-hidden="true">${IC(KIND[kind].icon, 18)}</span>`;
  const GOVV = ["rp-renew", "hc-renew", "dl-renew", "veh-renew", "attest-mofa", "hc-new", "rp-new"], GOVT = ["kahramaa", "practitioner", "edu-equiv", "parents-visa", "dl-convert", "domestic", "domestic-visa"];
  const govSt = (id) => (GOVV.includes(id) ? "v" : GOVT.includes(id) ? "t" : "i");
  const govTag = (st) => `<span class="gtag ${st}">${{ v: L("Verified", "موثّقة"), i: L("Indicative", "تقريبية"), t: L("To be confirmed", "قيد التأكيد") }[st]}</span>`;
  const worstSt = (ids) => (ids.some((i) => govSt(i) === "t") ? "t" : ids.some((i) => govSt(i) === "i") ? "i" : "v");
  const PACKS = [
    Object.assign({ main: "family-visa" }, DATA.bundles.find((b) => b.id === "family")),
    { id: "vehicle", main: "veh-renew", icon: "car", en: "Vehicle pack: fines, inspection and Istimara renewal", ar: "باقة المركبة: المخالفات والفحص وتجديد الاستمارة", items: ["fines", "veh-inspect", "veh-renew"], discount: 5, days: [2, 5] },
  ];
  const PACK = (id) => PACKS.find((b) => b.id === id);
  const titleOf = (a) => (a.pack ? P(PACK(a.pack)) : sname(SVC(a.svc)));
  const idsOf = (a) => (a.pack ? PACK(a.pack).items : [a.svc]);
  const docKeys = (ids) => { const k = []; ids.forEach((id) => (SVC(id).docs || []).forEach((d) => { if (!k.includes(d)) k.push(d); })); return k; };
  const dname = (k) => (DATA.docs[k] ? P(DATA.docs[k]) : k);
  const flowOf = (a) => DATA.flowFor(SVC(a.svc));
  const totalFor = (svcId, delivery, packId) => {
    const ids = packId ? PACK(packId).items : [svcId]; const lines = ids.map((id) => ({ id, fee: SVC(id).fee, gov: govOf(id) }));
    const fee = lines.reduce((n, l) => n + l.fee, 0), gov = lines.reduce((n, l) => n + l.gov, 0), disc = packId ? Math.round((fee * PACK(packId).discount) / 100) : 0;
    return { lines, fee, gov, disc, del: delivery === "door" ? DELIVERY_FEE : 0, get total() { return this.fee - this.disc + this.gov + this.del; } };
  };
  const typeOf = (a) => totalFor(a.svc, a.delivery, a.pack);
  const foot = () => `<footer class="foot"><div class="row">${IC("shield", 16)}<span>${L("Your documents are encrypted and only used for your applications.", "مستنداتك مشفّرة وتُستخدم لطلباتك فقط.")}</span></div>${esc(P(DATA.brand.disclaimer))}</footer>`;
  const stageDate = (a, i) => { const o = new Date(a.opened + "T00:00:00").getTime(), e = new Date(a.eta + "T00:00:00").getTime(); return new Date(o + Math.max(0, (e - o)) * ((i - 1) / 5)).toISOString().slice(0, 10); };
  const stageDesc = [null, L("We received your application and payment.", "استلمنا طلبك والدفعة."), L("Our officer checks every document.", "يراجع المعقّب كل مستند."), L("Submitted through authorised channels.", "قُدّم الطلب عبر القنوات المعتمدة."), L("The authority is processing your application.", "الجهة تعالج طلبك."), L("Approved. We are preparing delivery.", "تمت الموافقة. نجهّز التسليم."), L("Delivered to you. All done.", "تم التسليم إليك. اكتمل الطلب.")];
  const svcIcon = (s) => (DATA.categories.find((c) => c.id === s.cat) || {}).icon || "file";

  /* ---------- overlays ---------- */
  let SHEET = null;
  function openSheet(title, html, opts) {
    closeSheet(true);
    const layer = $("#layer"); const prev = document.activeElement;
    layer.innerHTML = `<div class="ov" data-ov><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="sheet-h"><h2>${esc(title)}</h2><button class="ibtn" data-act="close" aria-label="${L("Close", "إغلاق")}">${IC("x", 20)}</button></div><div class="sheet-b">${html}</div></div></div>`;
    SHEET = { prev, opts: opts || {} }; $("#app").setAttribute("inert", "");
    const f = $(".sheet [autofocus], .sheet-b input, .sheet-b button, .sheet-h button", layer); if (f) f.focus();
  }
  function closeSheet(silent) {
    if (!SHEET) return; $("#layer").innerHTML = ""; $("#app").removeAttribute("inert"); const p = SHEET.prev; const cb = SHEET.opts.onClose; SHEET = null;
    if (!silent) { if (p && p.focus && document.contains(p)) p.focus(); if (cb) cb(); }
  }
  document.addEventListener("keydown", (e) => {
    if (!SHEET) return;
    if (e.key === "Escape") { closeSheet(); return; }
    if (e.key === "Tab") {
    const f = $$('.sheet button:not([disabled]), .sheet input, .sheet select, .sheet textarea, .sheet a[href]').filter((x) => x.offsetParent !== null);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  function toast(msg) {
    const t = document.createElement("div"); t.className = "toast"; t.innerHTML = IC("check-circle", 20) + `<span>${esc(msg)}</span>`; $("#toasts").appendChild(t);
    setTimeout(() => t.classList.add("out"), 2800); setTimeout(() => t.remove(), 3150);
  }

  /* ---------- illustrations ---------- */
  const skyline = `<svg class="skyline" viewBox="0 0 400 60" preserveAspectRatio="xMidYMax slice" fill="currentColor" aria-hidden="true"><path d="M0 60V44h14V30h6v14h10V36h8v24h12V22l5-12 5 12v38h14V40h10V28h8v32h16V46h8V34h12v26h10V8l3-8 3 8v52h12V38h10v22h16V30h8v30h12V42h14V20h5v-8h2v8h5v40h12V44h12v16h14V36h10v24h14V48h10v12H0Z"/></svg>`;
  const logo = () => `<a class="logo" href="#/" aria-label="ProQatar"><span class="mk"><svg width="18" height="18" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 25V8h8a5.5 5.5 0 0 1 0 11h-5"/></svg></span><span>ProQatar<small>${L("for you", "لك")}</small></span></a>`;

  /* ---------- shell ---------- */
  const NAV = [
    { r: "/", k: "home", en: "Home", ar: "الرئيسية", i: "home" },
    { r: "/applications", k: "applications", en: "Applications", ar: "طلباتي", i: "file" },
    { r: "/apply", k: "apply", en: "Apply", ar: "تقديم طلب", i: "plus" },
    { r: "/requests", k: "requests", en: "Requested documents", ar: "المستندات المطلوبة", i: "upload", tab: { en: "Requests", ar: "المطلوب" } },
    { r: "/updates", k: "updates", en: "Government updates", ar: "التحديثات الحكومية", i: "flag", tab: { en: "Updates", ar: "التحديثات" } },
    { r: "/documents", k: "documents", en: "My documents", ar: "مستنداتي", i: "id" },
    { r: "/family", k: "family", en: "Family", ar: "العائلة", i: "users" },
    { r: "/payments", k: "payments", en: "Payments", ar: "المدفوعات", i: "receipt" },
    { r: "/messages", k: "messages", en: "Messages", ar: "الرسائل", i: "chat" },
    { r: "/profile", k: "profile", en: "Profile", ar: "حسابي", i: "user" },
  ];
  const MORE = ["updates", "documents", "family", "payments", "messages", "profile"];
  const badgeOf = (k) => (k === "requests" ? todoCount() : k === "updates" ? newUpdates() : 0);
  const tabs = () => {
    const t = (k) => NAV.find((n) => n.k === k);
    const a = (n, label) => { const c = badgeOf(n.k); return `<a href="#${n.r}" data-nav="${n.k}">${IC(n.i, 22)}<span>${esc(label || L(n.en, n.ar))}</span>${c ? `<i class="badge" aria-label="${L(c + " to do", c + " مطلوب")}">${N(c)}</i>` : ""}</a>`; };
    const mc = newUpdates();
    return `<nav class="tabbar" aria-label="${L("Main", "التنقل الرئيسي")}">${a(t("home"))}${a(t("applications"))}<a class="fab" href="#/apply" data-nav="apply" aria-label="${L("Apply for a service", "قدّم على خدمة")}"><span class="c">${IC("plus", 26)}</span><span class="l">${L("Apply", "تقديم")}</span></a>${a(t("requests"), L("Requests", "المطلوب"))}<button class="tb" data-act="more" data-nav="more" aria-haspopup="dialog">${IC("menu", 22)}<span>${L("More", "المزيد")}</span>${mc ? `<i class="badge dotb" aria-label="${L(mc + " new updates", mc + " تحديثات جديدة")}"></i>` : ""}</button></nav>`;
  };
  const rail = () => `<aside class="rail" aria-label="${L("Sidebar", "الشريط الجانبي")}">${logo()}<nav aria-label="${L("Main", "التنقل الرئيسي")}" style="display:grid;gap:4px">${NAV.map((n, i) => (i === 5 ? '<div class="sep"></div>' : "") + `<a class="nv" href="#${n.r}" data-nav="${n.k}">${IC(n.i, 20)}<span>${L(n.en, n.ar)}</span>${badgeOf(n.k) ? `<i class="badge">${N(badgeOf(n.k))}</i>` : ""}</a>`).join("")}</nav><div class="help"><b>${L("Need a hand?", "تحتاج مساعدة؟")}</b><span>${L("Chat with your PRO officer on WhatsApp.", "تحدّث مع معقّبك عبر واتساب.")}</span><button class="btn whatsapp sm" data-act="wa">${IC("whatsapp", 16)} ${L("WhatsApp us", "راسلنا واتساب")}</button></div></aside>`;
  function buildShell() {
    $("#app").className = "app";
    $("#app").innerHTML = `${rail()}<div class="col"><header class="top" id="top"></header><main id="view" class="view" tabindex="-1"></main></div>${tabs()}`;
  }
  const TITLES = { "": { en: "Home", ar: "الرئيسية" }, applications: { en: "My applications", ar: "طلباتي" }, apply: { en: "Apply", ar: "تقديم طلب" }, documents: { en: "My documents", ar: "مستنداتي" }, family: { en: "Family", ar: "العائلة" }, payments: { en: "Payments", ar: "المدفوعات" }, messages: { en: "Messages", ar: "الرسائل" }, profile: { en: "Profile and settings", ar: "الحساب والإعدادات" }, requests: { en: "Requested documents", ar: "المستندات المطلوبة" }, updates: { en: "Government updates", ar: "التحديثات الحكومية" } };
  function renderTop(seg) {
    const root = seg[0] || ""; const deep = seg.length > 1 || root === "apply"; const t = TITLES[root] || TITLES[""];
    const dark = (document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
    $("#top").innerHTML = `${deep ? `<button class="ibtn back m" data-act="back" aria-label="${L("Back", "رجوع")}"><span class="flip">${IC("chevron-right", 22)}</span></button>` : logo()}${deep ? `<div class="title">${esc(seg.length > 1 && root === "applications" ? L("Application", "الطلب") : L(t.en, t.ar))}</div>` : "<div class='grow'></div>"}<div class="tools"><button class="ibtn lang" data-act="lang" aria-label="Language">${isAr() ? "English" : "العربية"}</button><button class="ibtn" data-act="switch" aria-haspopup="dialog" aria-label="${L("Switch app", "تبديل التطبيق")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg></button><button class="ibtn" data-act="theme" aria-label="${L("Switch theme", "تبديل المظهر")}">${IC(dark ? "sun" : "moon", 20)}</button><button class="ibtn" data-act="bell" aria-label="${L("Notifications", "الإشعارات")}${S.notif ? L(" (new)", " (جديد)") : ""}">${IC("bell", 20)}${S.notif ? '<i class="dot"></i>' : ""}</button></div>`;
    $("#top .back .flip") && ($("#top .back .flip").style.transform = isAr() ? "none" : "scaleX(-1)");
  }
  function setActive(seg) {
    const root = seg[0] || "home"; const key = root === "" ? "home" : root; const more = MORE.includes(key);
    $$("[data-nav]").forEach((el) => { const k = el.getAttribute("data-nav"); const on = k === key || (k === "more" && more); if (el.tagName === "A") { on ? el.setAttribute("aria-current", "page") : el.removeAttribute("aria-current"); } else el.classList.toggle("on", on); });
  }

  /* ---------- router ---------- */
  function parse() { const h = location.hash.replace(/^#/, "") || "/"; const [path, qs] = h.split("?"); return { seg: path.split("/").filter(Boolean), q: new URLSearchParams(qs || "") }; }
  let rtimer = null, lastKey = "";
  function render(skeleton) {
    const { seg, q } = parse();
    if (seg[0] === "start" || (!S.signed && !location.hash)) { S.signed = false; renderStart(); return; }
    S.signed = true;
    if (!$("#view")) buildShell();
    renderTop(seg); setActive(seg);
    const key = seg.join("/"); const changed = key !== lastKey; document.title = L((TITLES[seg[0] || ""] || TITLES[""]).en, (TITLES[seg[0] || ""] || TITLES[""]).ar) + " · ProQatar";
    const go = () => { const v = view(); v.innerHTML = viewFor(seg, q); v.style.animation = "none"; void v.offsetWidth; v.style.animation = ""; bindView(seg); if (changed) v.focus({ preventScroll: true }); if (window.PRO_FILL_ICONS) window.PRO_FILL_ICONS(v); };
    clearTimeout(rtimer);
    if (skeleton !== false && key !== lastKey) { view().innerHTML = `<div class="stack" aria-busy="true" role="status" aria-label="${L("Loading", "جارٍ التحميل")}" style="margin-top:12px"><div class="sk" style="height:56px"></div><div class="sk" style="height:190px;border-radius:28px"></div><div class="sk" style="height:110px"></div><div class="sk" style="height:110px"></div></div>`; rtimer = setTimeout(go, 170); } else go();
    lastKey = key;
  }
  function viewFor(seg, q) {
    const r = seg[0] || "";
    if (r === "") return vHome();
    if (r === "applications") return seg[1] ? vAppDetail(seg[1]) : vApps();
    if (r === "apply") return vApply(seg[1], q);
    if (r === "documents") return vDocs();
    if (r === "family") return vFamily();
    if (r === "payments") return vPay();
    if (r === "messages") return vChat();
    if (r === "profile") return vProfile();
    if (r === "requests") return vRequests();
    if (r === "updates") return vUpdates();
    return `<div class="empty">${ico("search", "info", 28)}<h3>${L("We could not find that page", "لم نجد هذه الصفحة")}</h3><a class="btn primary" href="#/">${L("Back to home", "العودة للرئيسية")}</a></div>`;
  }
  function bindView(seg) {
    window.scrollTo(0, 0);
    const r = seg[0] || "";
    if (r === "messages") { const b = $(".chat-b"); if (b) b.scrollTop = b.scrollHeight; }
  }
  window.addEventListener("hashchange", () => { closeSheet(true); render(); });
  window.addEventListener("scroll", () => { const t = $("#top"); if (t) t.classList.toggle("scrolled", window.scrollY > 4); }, { passive: true });
  I18.onChange(() => { lastKey = ""; if (!window.__ready) return; closeSheet(true); $("#app").innerHTML = ""; render(false); });

  /* ---------- Home ---------- */
  function ring(d) {
    const R = 42, C = 2 * Math.PI * R, f = Math.max(0.06, 1 - Math.min(Math.max(d, 0), 90) / 90);
    return `<div class="ring" role="img" aria-label="${esc(daysTxt(d))}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" fill="none" style="stroke:var(--bg-2)" stroke-width="8"/><circle cx="50" cy="50" r="${R}" fill="none" style="stroke:var(--brand)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}"/></svg><div class="t"><b>${N(Math.max(d, 0))}</b><span>${L("days left", "يوماً متبقياً")}</span></div></div>`;
  }
  function appCard(a, cls) {
    const s = SVC(a.svc), p = person(a.who); const st = DATA.statuses[a.status]; const fl = flowOf(a);
    const mini = [1, 2, 3, 4, 5, 6].map((i) => `<i class="${i < a.stage || a.stage === 6 ? "d" : i === a.stage ? "n" : ""}"></i>`).join("");
    const eta = a.stage === 6 ? L("Completed " + D(a.eta), "اكتمل في " + D(a.eta)) : a.eta === iso(0) ? L("Arriving today", "يصل اليوم") : L("Expected " + D(a.eta), "المتوقع " + D(a.eta));
    return `<a class="acard ${cls || ""}" href="#/applications/${a.ref}" aria-label="${esc(titleOf(a))}, ${esc(P(st))}">
    <div class="row">${ico(a.pack ? PACK(a.pack).icon : svcIcon(s), st.tone === "ok" ? "ok" : st.tone === "warn" ? "warn" : "")}<div class="grow"><div class="t">${esc(titleOf(a))}</div><div class="who">${esc(pname(p))} · <span class="mono">${a.ref}</span></div></div></div>
    <div class="mini" role="img" aria-label="${L("Stage " + a.stage + " of 6: " + fl[a.stage - 1].en, "المرحلة " + N(a.stage) + " من 6: " + fl[a.stage - 1].ar)}">${mini}</div>
    <div class="meta"><span>${esc(P(fl[a.stage - 1]))}</span></div>
    <div class="meta">${statusChip(a.status)}<span class="small muted">${eta}</span></div></a>`;
  }
  function radar(who) {
    const docs = myDocs(who).sort((a, b) => left(a.exp) - left(b.exp));
    const R = 150, c = 170;
    const frac = (d) => { d = Math.max(d, 0); const pts = [[0, 0.1], [7, 0.2], [30, 0.45], [60, 0.68], [90, 0.86], [120, 1]]; if (d >= 120) return 1; for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) return pts[i - 1][1] + ((d - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])) * (pts[i][1] - pts[i - 1][1]); return 1; };
    const n = docs.length; const start = -Math.PI / 2 + 0.5;
    const rings = [7, 30, 60, 90].map((d) => `<circle class="rg" cx="${c}" cy="${c}" r="${(frac(d) * R).toFixed(1)}"/><text class="rz" x="${c}" y="${(c - frac(d) * R - 3).toFixed(1)}" text-anchor="middle">${N(d)} ${L("d", "ي")}</text>`).join("");
    const pts = docs.map((d, i) => ({ a: start + (i / n) * Math.PI * 2, r: Math.max(frac(left(d.exp)) * R, 40) }));
    for (let it = 0; it < 60; it++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (Math.hypot(Math.cos(pts[i].a) * pts[i].r - Math.cos(pts[j].a) * pts[j].r, Math.sin(pts[i].a) * pts[i].r - Math.sin(pts[j].a) * pts[j].r) < 38) { pts[j].a += 0.08; pts[j].r = Math.min(R - 16, pts[j].r + 1.2); } }
    const dots = docs.map((d, i) => {
    const dl = left(d.exp), u = urg(dl), x = c + Math.cos(pts[i].a) * pts[i].r, y = c + Math.sin(pts[i].a) * pts[i].r; const col = { bad: "var(--bad)", warn: "#c47a00", info: "var(--info)", ok: "var(--ok)" }[u.k];
    const p = person(d.owner);
    return `<g class="rdot" tabindex="0" role="button" data-act="rdot" data-id="${d.id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" aria-label="${esc(pname(p) + ": " + P(KIND[d.kind]) + ", " + daysTxt(dl))}"><circle r="22" fill="transparent"/>${u.k === "bad" ? `<circle class="pulse" r="14" fill="${col}" opacity=".5"/>` : ""}<circle class="b f" r="14" fill="${col}" stroke="var(--surface)" stroke-width="3"/><g style="color:#fff">${IC(KIND[d.kind].icon, 14).replace("<svg ", '<svg x="-7" y="-7" ')}</g></g>`;
    }).join("");
    return `<svg viewBox="0 0 340 340" role="group" aria-label="${L("Expiry Radar", "رادار الانتهاء")}"><defs><radialGradient id="rg1"><stop offset="0" stop-color="var(--bad)" stop-opacity=".16"/><stop offset="1" stop-color="var(--bad)" stop-opacity="0"/></radialGradient><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="var(--brand)" stop-opacity="0"/><stop offset="1" stop-color="var(--brand)" stop-opacity=".22"/></linearGradient></defs><circle cx="${c}" cy="${c}" r="${R}" fill="var(--surface-2)" stroke="var(--line)"/><circle cx="${c}" cy="${c}" r="${frac(30) * R}" fill="url(#rg1)"/>${rings}<path class="sweep" d="M170 170 L320 170 A150 150 0 0 0 ${(170 + 150 * Math.cos(-0.6)).toFixed(1)} ${(170 + 150 * Math.sin(-0.6)).toFixed(1)} Z" fill="url(#sw)"/><circle cx="${c}" cy="${c}" r="4" fill="var(--brand)"/>${dots}</svg>`;
  }
  function docRow(d, withOwner) {
    const dl = left(d.exp), u = urg(dl), p = person(d.owner), act = activeFor(d);
    const pct = Math.max(4, Math.min(100, 100 - (Math.min(Math.max(dl, 0), 365) / 365) * 100));
    return `<button class="drow ${u.c}" data-act="doc" data-id="${d.id}">${idc(d.kind)}<div class="grow"><div class="t">${esc(P(KIND[d.kind]))}</div><div class="s">${withOwner ? esc(pname(p)) + " · " : ""}${esc(daysTxt(dl))} · ${D(d.exp)}</div>${act ? `<div class="s" style="color:var(--info);font-weight:600">${L("Renewal in progress", "التجديد قيد التنفيذ")}</div>` : `<div class="bar-u"><i style="width:${pct}%"></i></div>`}</div>${daysBadge(dl)}</button>`;
  }
  function vHome() {
    const h = new Date().getHours(); const g = h < 12 ? L("Good morning", "صباح الخير") : h < 18 ? L("Good afternoon", "طاب يومك") : L("Good evening", "مساء الخير");
    const next = DOCS.filter((d) => !activeFor(d)).sort((a, b) => left(a.exp) - left(b.exp))[0]; const nd = left(next.exp); const np = person(next.owner);
    const ready = APPS.find((a) => a.courier && a.status === "ready");
    const active = APPS.filter((a) => a.stage < 6);
    const popular = ["rp-renew", "hc-renew", "dl-renew", "veh-renew", "family-visa", "attest-mofa"].map(SVC);
    return `<div class="greet"><div class="grow"><h1>${g}, ${isAr() ? ME.arFirst : ME.first}</h1><p>${new Date().toLocaleDateString(isAr() ? "ar-QA" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}</p></div><button class="avatar" style="--h:${ME.hue}" data-act="goto" data-to="/profile" aria-label="${L("Profile", "حسابي")}">${isAr() ? "عخ" : "OK"}</button></div>
    ${todoBanner()}${updBanner()}
    ${ready ? `<a class="banner ok" href="#/applications/${ready.ref}" style="color:inherit"><span class="ic">${IC("truck", 22)}</span><div class="grow"><b>${L("Out for delivery today", "في الطريق إليك اليوم")}</b><span>${esc(titleOf(ready))} · ${esc(pname(person(ready.who)))}</span></div><span class="flip">${IC("chevron-right", 20)}</span></a>` : ""}
    <section class="hero" aria-label="${L("Next renewal", "التجديد القادم")}">${skyline}<div class="hero-main">${ring(nd)}<div class="grow"><div class="eyebrow">${L("Next renewal", "التجديد القادم")}</div><h2>${esc(P(KIND[next.kind]))}${next.owner !== "me" ? " · " + esc(pname(np).split(" ")[0]) : ""}</h2><p>${L("Expires " + D(next.exp) + ". Renew now and we deliver it to your door.", "تنتهي في " + D(next.exp) + ". جدّد الآن ونوصلها إلى بابك.")}</p></div></div><div class="hero-actions"><button class="btn primary" data-act="renew" data-id="${next.id}">${L("Renew now", "جدّد الآن")} <span class="flip">${IC("arrow", 18)}</span></button><button class="btn ghost" data-act="remind" data-id="${next.id}">${IC("bell", 16)} ${L("Remind me", "ذكّرني")}</button></div></section>
    <div class="hgrid"><section class="sec sA" aria-labelledby="h-apps"><div class="sec-h"><h2 id="h-apps">${L("My applications", "طلباتي")}</h2><a href="#/applications">${L("See all", "عرض الكل")}</a></div>${active.length ? `<div class="apps">${active.map((a) => appCard(a)).join("")}</div>` : `<div class="card empty">${ico("check-circle", "ok", 28)}<h3>${L("All caught up", "لا توجد طلبات قيد التنفيذ")}</h3><p>${L("Nothing in progress. Start an application when you need one.", "لا شيء قيد التنفيذ. ابدأ طلباً عندما تحتاج.")}</p><a class="btn primary" href="#/apply">${L("Apply for a service", "قدّم على خدمة")}</a></div>`}</section>
    <section class="sec sR" aria-labelledby="h-rad"><div class="sec-h"><h2 id="h-rad">${L("My Expiry Radar", "رادار الانتهاء")}</h2><a href="#/documents">${L("All documents", "كل المستندات")}</a></div><div class="card radar-card" id="radar-card">${radarBlock()}</div></section>
    <section class="sec sQ" aria-labelledby="h-q"><div class="sec-h"><h2 id="h-q">${L("Apply in minutes", "قدّم خلال دقائق")}</h2><a href="#/apply">${L("All services", "كل الخدمات")}</a></div><div class="tiles">${popular.map((s) => `<a class="tile" href="#/apply/${s.id}">${ico(svcIcon(s))}<span>${esc(sname(s).replace(/ \(.*\)/, ""))}</span></a>`).join("")}</div></section>
    <section class="sec sJ" aria-labelledby="h-j"><div class="sec-h"><h2 id="h-j">${L("Your journey in Qatar", "رحلتك في قطر")}</h2><a href="#/apply">${L("All services", "كل الخدمات")}</a></div><div class="card pad" id="home-journey">${journeyBlock(false)}</div></section></div>${foot()}`;
  }
  function radarBlock() {
    const who = S.radarWho; const docs = myDocs(who).sort((a, b) => left(a.exp) - left(b.exp));
    return `<div class="seg" role="group" aria-label="${L("Whose documents", "مستندات من")}" style="margin-bottom:14px">${[["me", L("Me", "أنا")], ["family", L("Family", "العائلة")], ["all", L("All", "الكل")]].map(([k, l]) => `<button aria-pressed="${who === k}" data-act="rwho" data-v="${k}">${l}</button>`).join("")}</div><div class="radar-wrap"><div class="radar" id="radar">${radar(who)}</div><div><div class="legend"><span><i style="background:var(--bad)"></i>${L("7 days or less", "7 أيام أو أقل")}</span><span><i style="background:#c47a00"></i>${L("30 days", "30 يوماً")}</span><span><i style="background:var(--info)"></i>${L("90 days", "90 يوماً")}</span><span><i style="background:var(--ok)"></i>${L("Later", "لاحقاً")}</span></div><div style="margin-top:8px">${docs.slice(0, 5).map((d) => docRow(d, who !== "me")).join("")}</div></div></div>`;
  }

  /* ---------- Applications ---------- */
  function vApps() {
    const f = vApps.f || "all"; const list = APPS.filter((a) => (f === "all" ? true : f === "active" ? a.stage < 6 : a.stage === 6));
    return `<div class="page-h"><h1>${L("My applications", "طلباتي")}</h1><p>${L("Track every application, from your phone.", "تابع كل طلباتك من هاتفك.")}</p></div>
    <div class="seg" role="tablist" aria-label="${L("Filter", "تصفية")}">${[["all", L("All", "الكل"), APPS.length], ["active", L("Active", "قيد التنفيذ"), APPS.filter((a) => a.stage < 6).length], ["done", L("Completed", "مكتملة"), APPS.filter((a) => a.stage === 6).length]].map(([k, l, c]) => `<button role="tab" aria-selected="${f === k}" data-act="afilter" data-v="${k}">${l} (${N(c)})</button>`).join("")}</div>
    <div class="alist" style="margin-top:16px">${list.length ? list.map((a) => appCard(a)).join("") : `<div class="empty">${ico("file", "", 28)}<h3>${L("Nothing here yet", "لا يوجد شيء بعد")}</h3><a class="btn primary" href="#/apply">${L("Start an application", "ابدأ طلباً")}</a></div>`}</div>${foot()}`;
  }
  function deliveryCard(a) {
    const steps = [{ en: "Packed at our office", ar: "جُهّزت في مكتبنا", t: "08:10" }, { en: "Collected by courier", ar: "استلمها المندوب", t: "09:35" }, { en: "Out for delivery", ar: "في الطريق إليك", t: "11:20" }, { en: "Delivered", ar: "تم التسليم", t: "" }];
    const cur = a.stage === 6 ? 4 : 3;
    return `<section class="card deliv" aria-label="${L("Delivery", "التوصيل")}"><div class="map" role="img" aria-label="${L("Courier is on the way to your address", "المندوب في الطريق إلى عنوانك")}"><svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice"><rect class="block" x="20" y="14" width="90" height="46" rx="6"/><rect class="block" x="130" y="14" width="70" height="46" rx="6"/><rect class="block" x="230" y="84" width="80" height="50" rx="6"/><rect class="block" x="40" y="94" width="120" height="40" rx="6"/><rect class="block" x="320" y="18" width="60" height="60" rx="6"/><path class="road" d="M0 75H400M120 0V150M215 0V150M310 0V150"/><path class="route" id="rt" d="M40 118 L120 118 L120 75 L215 75 L215 48 L330 48"/><g transform="translate(40 118)"><circle r="7" fill="var(--maroon-700)" stroke="#fff" stroke-width="2.5"/></g><g transform="translate(330 48)"><path d="M0 14C-9 4-12-1-12-7a12 12 0 0 1 24 0c0 6-3 11-12 21Z" transform="translate(0 -14)" fill="var(--ok)" stroke="#fff" stroke-width="2"/><circle cy="-21" r="4" fill="#fff"/></g>${a.stage === 5 ? `<g class="van" style="offset-path:path('M40 118 L120 118 L120 75 L215 75 L215 48 L330 48')"><circle r="9" fill="var(--brand)" stroke="#fff" stroke-width="3"/></g>` : ""}</svg></div>
    <div style="padding:16px;display:grid;gap:14px"><div class="row"><div class="grow"><b>${a.stage === 6 ? L("Delivered", "تم التسليم") : L("Arriving today, 2 to 4 pm", "يصل اليوم، بين 2 و4 عصراً")}</b><div class="small muted">${a.delivery === "door" ? L("To your door, Al Sadd", "إلى باب منزلك، السد") : L("Pick up at our West Bay office", "استلام من مكتبنا في الخليج الغربي")} · ${L("Sample courier", "مندوب تجريبي")} <bdi dir="ltr">#DL-5521</bdi></div></div><button class="btn sm ghost" data-act="call">${IC("phone", 16)} ${L("Call", "اتصال")}</button></div>
    <ol class="tl" style="margin-top:2px">${steps.map((s, i) => `<li class="${i < cur - (a.stage === 6 ? 0 : 1) ? "d" : i === cur - 1 && a.stage !== 6 ? "n" : a.stage === 6 ? "d" : ""}"><span class="dot">${i < cur - 1 || a.stage === 6 ? IC("check", 14) : i + 1}</span><div><div class="tt">${L(s.en, s.ar)}</div><div class="ts">${i < cur ? s.t : L("Estimated 2 to 4 pm", "المتوقع 2 إلى 4 عصراً")}</div></div></li>`).join("")}</ol>
    ${a.stage === 5 ? `<div class="row" style="justify-content:space-between;padding:12px 14px;border-radius:12px;background:var(--bg-2)"><div><div class="small"><b>${L("Delivery code", "رمز الاستلام")}</b></div><div class="tiny muted">${L("Give it to the courier", "أعطه للمندوب عند الاستلام")}</div></div><div class="code"><b>4</b><b>8</b><b>2</b><b>1</b></div></div>` : ""}</div></section>`;
  }
  function vAppDetail(ref) {
    const a = APPS.find((x) => x.ref === ref); if (!a) return `<div class="empty">${ico("search", "info", 28)}<h3>${L("Application not found", "الطلب غير موجود")}</h3><a class="btn primary" href="#/applications">${L("Back", "رجوع")}</a></div>`;
    const s = SVC(a.svc), p = person(a.who), t = typeOf(a), st = DATA.statuses[a.status], o = DATA.officers.find((x) => x.id === a.by), fl = flowOf(a);
    const tl = fl.map((g, i) => { const n = i + 1; const cls = n < a.stage || a.stage === 6 ? "d" : n === a.stage ? "n" : ""; return `<li class="${cls}"><span class="dot">${cls === "d" ? IC("check", 14) : n}</span><div><div class="tt">${esc(P(g))}</div><div class="ts">${n <= a.stage ? D(stageDate(a, n)) + " · " + stageDesc[n] : L("Expected " + D(stageDate(a, n)), "المتوقع " + D(stageDate(a, n)))}</div></div></li>`; }).join("");
    const miss = a.missing || [];
    const keys = docKeys(idsOf(a));
    const pack = a.pack ? `<div class="card pad"><div class="sec-h" style="margin-bottom:8px"><h2 style="font-size:16px">${L("Included in this pack", "ما تتضمنه الباقة")}</h2><span class="chip gold">${L("One request, one invoice", "طلب واحد وفاتورة واحدة")}</span></div>${PACK(a.pack).items.map((id, i) => { const done = a.stage === 6 || i < a.stage - 2; const now = !done && i <= a.stage - 1; return `<div class="docrow">${ico(done ? "check-circle" : now ? "clock" : "file", done ? "ok" : now ? "info" : "", 18)}<div class="grow"><div class="t">${esc(sname(SVC(id)))}</div><div class="s">${esc(P(DATA.authorities[SVC(id).auth]))} · ${done ? L("Completed", "اكتمل") : now ? L("In progress", "قيد التنفيذ") : L("Next in line", "التالي")}</div></div><span class="small muted num">${M(SVC(id).fee)}</span></div>`; }).join("")}</div>` : "";
    const left1 = `<div class="card dhead"><div class="row">${ico(a.pack ? PACK(a.pack).icon : svcIcon(s), st.tone === "ok" ? "ok" : st.tone === "warn" ? "warn" : "", 22)}<div class="grow"><div class="ref">${a.ref}</div><h1>${esc(titleOf(a))}</h1></div></div><div class="row wrap">${statusChip(a.status)}<span class="chip plain">${esc(pname(p))}</span><span class="chip plain">${esc(P(DATA.authorities[s.auth]))}</span></div>
    <div class="eta"><div><span>${a.stage === 6 ? L("Completed", "اكتمل في") : L("Expected by", "المتوقع بحلول")}</span><b>${D(a.eta)}</b></div><div style="text-align:end"><span>${L("Stage", "المرحلة")}</span><b>${N(a.stage)} / ${N(6)}</b></div></div></div>
    ${miss.length ? `<div class="banner" style="margin:12px 0 0"><span class="ic">${IC("alert", 22)}</span><div class="grow"><b>${L("We need " + (miss.length > 1 ? N(miss.length) + " more documents" : "one more document"), miss.length > 1 ? "نحتاج " + N(miss.length) + " مستندات إضافية" : "نحتاج مستنداً إضافياً")}</b><span>${esc(miss.map(dname).join(", "))}</span></div></div><div class="card pad" id="missing-up"><div class="upl" id="upl-miss"><div class="row"><div class="grow"><div class="t">${esc(dname(miss[0]))}</div><div class="s">${L("Photo or PDF, clear and uncropped", "صورة أو PDF، واضحة وغير مقصوصة")}</div></div></div><button class="btn primary" data-act="upmiss" data-ref="${a.ref}">${IC("upload", 18)} ${L("Take photo or upload", "صوّر أو ارفع")}</button></div></div>` : ""}
    ${a.note ? `<div class="banner info" style="margin:12px 0 0"><span class="ic">${IC("clock", 22)}</span><div class="grow"><span>${esc(P(a.note))}</span></div></div>` : ""}
    <div class="card pad"><div class="sec-h" style="margin-bottom:14px"><h2 style="font-size:16px">${L("Progress", "التقدّم")}</h2><span class="tiny muted">${L("Steps for this service", "مراحل هذه الخدمة")}</span></div><ol class="tl">${tl}</ol></div>
    ${a.courier || (a.stage === 6 && a.delivery === "door") ? deliveryCard(a) : ""}`;
    const right = `${pack}<div class="card pad"><div class="sec-h" style="margin-bottom:6px"><h2 style="font-size:16px">${L("Fees", "الرسوم")}</h2><span class="chip ${a.paid ? "ok" : "warn"}">${a.paid ? L("Paid", "مدفوع") : L("Unpaid", "غير مدفوع")}</span></div>${feeBlock(t)}${a.paid ? `<button class="btn ghost block" style="margin-top:14px" data-act="receipt" data-ref="${a.ref}">${IC("receipt", 18)} ${L("View receipt", "عرض الإيصال")}</button>` : ""}<p class="tiny muted" style="margin-top:10px">${L("Sample fees, shown for design purposes.", "رسوم تجريبية لأغراض التصميم.")}</p></div>
    <div class="card pad"><div class="sec-h" style="margin-bottom:6px"><h2 style="font-size:16px">${L("Documents", "المستندات")}</h2></div>${keys.map((k) => { const m = miss.includes(k); return `<div class="docrow">${ico(m ? "alert" : "check-circle", m ? "warn" : "ok", 18)}<div class="grow"><div class="t">${esc(dname(k))}</div><div class="s">${m ? L("Waiting for you", "بانتظارك") : L("Received and checked", "تم الاستلام والمراجعة")}</div></div></div>`; }).join("")}</div>
    <div class="card pad"><div class="row">${avatar({ name: o.name, ar: o.ar, hue: o.hue })}<div class="grow"><div style="font-weight:650">${esc(isAr() ? o.ar : o.name)}</div><div class="small muted">${esc(P(o.role))}</div></div></div><div class="actions" style="margin-top:14px"><a class="btn soft" href="#/messages">${IC("chat", 18)} ${L("Chat", "محادثة")}</a><button class="btn whatsapp" data-act="wa">${IC("whatsapp", 18)} WhatsApp</button></div></div>
    ${a.stage === 6 ? `<div class="card pad"><h2 style="font-size:16px">${L("How did we do?", "كيف كانت تجربتك؟")}</h2><div class="stars" role="radiogroup" aria-label="${L("Rating", "التقييم")}" id="stars" style="margin-top:6px">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${a.rating === n}" class="${n <= a.rating ? "on" : ""}" data-act="rate" data-ref="${a.ref}" data-n="${n}" aria-label="${n}">${IC("star", 28)}</button>`).join("")}</div>${a.rating ? `<p class="small muted">${L("Thank you for your feedback.", "شكراً لملاحظاتك.")}</p>` : ""}</div>` : ""}`;
    return `<div class="dgrid"><div>${left1}</div><div>${right}</div></div>${foot()}`;
  }
  function feeBlock(t) {
    return `<div class="fee">${t.lines.length > 1 ? t.lines.map((l) => `<div class="r"><span>${esc(sname(SVC(l.id)))}<small>${L("Our fee", "رسومنا")} ${M(l.fee)} · ${L("Government (at cost)", "حكومية (بالتكلفة)")} ${M(l.gov)} ${govTag(govSt(l.id))}</small></span><b class="num">${M(l.fee + l.gov)}</b></div>`).join("") + (t.disc ? `<div class="r" style="color:var(--ok)"><span>${L("Pack discount (sample)", "خصم الباقة (تجريبي)")}</span><b class="num">- ${M(t.disc)}</b></div>` : "") : `<div class="r"><span>${L("Our fee", "رسوم خدمتنا")}</span><b class="num">${M(t.fee)}</b></div><div class="r"><span>${L("Government fee", "الرسوم الحكومية")}<small>${L("At cost, receipt attached", "بالتكلفة، مع الإيصال")} ${govTag(worstSt(t.lines.map((l) => l.id)))}</small></span><b class="num">${M(t.gov)}</b></div>`}${t.del ? `<div class="r"><span>${L("Delivery to your door", "التوصيل إلى بابك")}</span><b class="num">${M(t.del)}</b></div>` : ""}<div class="r tot"><span>${L("Total", "الإجمالي")}</span><span class="num">${M(t.total)}</span></div></div>`;
  }

  /* ---------- Apply wizard ---------- */
  const STEPS = [{ en: "Service", ar: "الخدمة" }, { en: "Your details", ar: "بياناتك" }, { en: "Documents", ar: "المستندات" }, { en: "Review", ar: "المراجعة" }, { en: "Pay", ar: "الدفع" }];
  const LIFE = [
    { id: "arrive", icon: "pin", en: "Arrive", ar: "الوصول", d: { en: "First weeks in Qatar", ar: "الأسابيع الأولى في قطر" }, items: ["medical-fit", "rp-new", "hc-new", "attest-mofa", "translate"] },
    { id: "settle", icon: "home", en: "Settle", ar: "الاستقرار", d: { en: "Home, car and licence", ar: "السكن والسيارة والرخصة" }, items: ["ejari", "kahramaa", "dl-convert", "dl-new", "veh-new"] },
    { id: "renew", icon: "refresh", en: "Renew", ar: "التجديد", d: { en: "Keep everything valid", ar: "أبقِ كل شيء ساري المفعول" }, items: ["rp-renew", "hc-renew", "dl-renew", "veh-renew", "rp-passport"] },
    { id: "family", icon: "users", en: "Family", ar: "العائلة", d: { en: "Bring and look after family", ar: "استقدام العائلة ورعايتها" }, items: ["family-visa", "family-renew", "parents-visa", "visit-family", "marriage", "birth", "domestic-visa"] },
    { id: "leave", icon: "flag", en: "Leave", ar: "المغادرة", d: { en: "Travel and moving on", ar: "السفر والانتقال" }, items: ["reentry", "exit-permit", "rp-cancel", "salary-cert", "good-conduct"] },
  ];
  S.favs = ["rp-renew", "hc-renew"]; S.br = { view: "browse", cat: "all", pop: false, fast: false, auth: "" }; S.phase = "renew";
  const LMAP = { arrive: "arrive", renew: "renew", family: "move", leave: "exit" };
  const phaseItems = (ph) => { const lc = DATA.lifecycles && DATA.lifecycles.employee.find((x) => x.id === LMAP[ph.id]); return [...new Set(ph.items.concat(lc ? lc.items.filter((id) => SVC(id) && SVC(id).pe) : []))]; };
  const fakeName = (d) => d.toLowerCase().replace(/[^a-z]+/g, "-").slice(0, 18) + "-" + (1000 + Math.floor(Math.random() * 8999)) + ".jpg";
  const wIds = () => (W.pack ? PACK(W.pack).items : [W.svc]);
  const wKeys = () => docKeys(wIds());
  const wTitle = () => (W.pack ? P(PACK(W.pack)) : sname(SVC(W.svc)));
  const needs = (kind) => wIds().some((id) => ({ plate: ["veh-renew", "veh-new", "veh-transfer", "veh-inspect", "fines"], sponsored: ["family-visa", "parents-visa", "family-renew", "domestic-visa", "visit-family"], docType: ["attest-mofa", "attest-embassy", "translate", "notarise"] }[kind] || []).includes(id));
  function newWizard(svcId, who, packId) {
    const p = person(who || "me");
    W = { step: svcId ? 1 : 0, svc: svcId || null, pack: packId || null, who: who || "me", f: { name: p.name, qid: p.qid, phone: ME.phone, plate: "", sponsored: "", rel: "spouse", docType: "birth" }, files: {}, ocr: null, delivery: "door", pay: "card", card: { num: "4242 4242 4242 4242", exp: "08/29", cvc: "" }, errs: {}, q: "", done: null, paying: false };
  }
  function vApply(svcId, q) {
    const forWho = q.get("for") || "me"; const isPack = svcId && svcId.indexOf("pack:") === 0; const id = isPack ? svcId.slice(5) : svcId;
    const key = isPack ? PACK(id) && PACK(id).main : id;
    if (svcId && (!W || W.done || (isPack ? W.pack !== id : W.svc !== id || W.pack) || (q.get("for") && W.who !== forWho))) newWizard(key, forWho, isPack ? id : null);
    else if (!svcId && (!W || W.done)) newWizard(null);
    return wizHTML();
  }
  function wizHTML() {
    if (W.done) return wizDone();
    const prog = ((W.step + 1) / 5) * 100;
    const head = `<div class="wiz-top"><div class="row"><span>${L("Step " + N(W.step + 1) + " of " + N(5), "الخطوة " + N(W.step + 1) + " من " + N(5))}</span><b style="color:var(--ink)">${L(STEPS[W.step].en, STEPS[W.step].ar)}</b></div><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog}"><i style="width:${prog}%"></i></div></div>`;
    const bodies = [wizService, wizDetails, wizDocs, wizReview, wizPay];
    const tot = W.step > 0 ? totalFor(W.svc, W.delivery, W.pack).total : 0;
    const foot2 = W.step === 0 ? "" : `<div class="wiz-foot"><button class="btn ghost" data-act="wback" style="flex:0 0 auto;min-width:96px">${L("Back", "رجوع")}</button><button class="btn primary" data-act="wnext" ${W.paying ? "disabled" : ""}>${W.step === 4 ? (W.paying ? L("Processing...", "جارٍ المعالجة...") : W.pay === "bank" ? L("I have transferred", "أتممت التحويل") : L("Pay " + M(tot), "ادفع " + M(tot))) : L("Continue", "متابعة")} ${W.step === 4 ? "" : `<span class="flip">${IC("arrow", 18)}</span>`}</button></div>`;
    return `<div id="wiz">${head}<div id="wiz-body">${bodies[W.step]()}</div>${foot2}</div>`;
  }

  /* browse: categories, search, filters, A to Z, favourites, journey, packs */
  const psCats = () => DATA.categories.map((c) => ({ c, n: PS.filter((s) => s.cat === c.id).length })).filter((x) => x.n);
  const matches = (s, q) => { if (!q) return true; const hay = (s.en + " " + s.ar + " " + s.auth + " " + s.id + " " + P(DATA.authorities[s.auth]) + " " + (s.docs || []).map(dname).join(" ")).toLowerCase(); return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w)); };
  const svcRow = (s) => {
    const fav = S.favs.includes(s.id);
    return `<div class="svcw"><button class="svc" data-act="pick" data-id="${s.id}">${ico(svcIcon(s))}<div class="grow"><div class="t">${esc(sname(s))}</div><div class="s">${esc(P(DATA.authorities[s.auth]))} · ${L(N(s.days[0]) + " to " + N(s.days[1]) + " days (indicative)", N(s.days[0]) + " إلى " + N(s.days[1]) + " أيام (تقريبي)")}</div></div><div class="price">${L("from", "من")}<b>${M(s.fee)}</b></div></button><button class="fav ${fav ? "on" : ""}" data-act="fav" data-id="${s.id}" aria-pressed="${fav}" aria-label="${L("Save to favourites", "حفظ في المفضلة")}: ${esc(sname(s))}">${IC("star", 20)}</button></div>`;
  };
  function packCard(b) {
    const t = DATA.bundleTotal(b); const g = b.items.reduce((n, id) => n + govOf(id), 0);
    return `<button class="pack" data-act="pickpack" data-id="${b.id}"><span class="ico gold">${IC(b.icon, 22)}</span><div class="grow"><div class="t">${esc(P(b))}</div><div class="est"><b class="num">${M(t.net + g)}</b><span class="muted">${L(N(b.items.length) + " services · one request · estimate", N(b.items.length) + " خدمات · طلب واحد · تقدير")}</span></div></div><span class="chip gold plain">${L("-" + N(b.discount) + "%", "خصم " + N(b.discount) + "٪")}</span></button>`;
  }
  const isDefault = () => { const b = S.br; return !(W.q || "").trim() && b.view === "browse" && b.cat === "all" && !b.pop && !b.fast && !b.auth; };
  const grouped = (list) => psCats().map(({ c }) => { const l = list.filter((s) => s.cat === c.id); return l.length ? `<h3 class="grp">${esc(P(c))}</h3><div class="svc-list">${l.map(svcRow).join("")}</div>` : ""; }).join("");
  function svcResults() {
    const b = S.br, q = (W.q || "").trim();
    let list = PS.filter((s) => matches(s, q) && (b.cat === "all" || s.cat === b.cat || b.view === "saved") && (!b.pop || s.popular) && (!b.fast || s.days[1] <= 3) && (!b.auth || s.auth === b.auth));
    if (b.view === "saved") list = list.filter((s) => S.favs.includes(s.id));
    if (isDefault()) {
    const recent = [...new Set(APPS.filter((a) => !a.pack).map((a) => a.svc))].slice(0, 1).map(SVC); const top = PS.filter((s) => s.popular && !recent.includes(s)).slice(0, 4);
    return `<h3 class="grp">${L("Packs: several services, one request", "باقات: عدة خدمات في طلب واحد")}</h3><div class="packs">${PACKS.map(packCard).join("")}</div><h3 class="grp">${L("Top picks", "الأكثر طلباً")}</h3><div class="svc-list">${recent.concat(top).map(svcRow).join("")}</div><h3 class="grp">${L("Browse by topic", "تصفّح حسب الموضوع")}</h3><div class="cgrid">${psCats().map(({ c, n }) => `<button class="cc" data-act="wcat" data-v="${c.id}">${ico(c.icon, "")}<b>${esc(P(c).split(" and ")[0].split(" و")[0])}</b><span>${L(N(n) + (n === 1 ? " service" : " services"), arSvc(n))}</span></button>`).join("")}</div><button class="btn ghost block" style="margin-top:16px" data-act="wall" aria-expanded="${!!b.all}">${b.all ? L("Hide the full list", "إخفاء القائمة الكاملة") : L("Show all " + N(PS.length) + " services", "عرض كل الخدمات (" + N(PS.length) + ")")}</button>${b.all ? grouped(list) : ""}`;
    }
    let out = "";
    if (b.view === "az") {
    list.sort((x, y) => sname(x).localeCompare(sname(y), isAr() ? "ar" : "en")); let cur = "";
    out = `<div class="svc-list">${list.map((s) => { const l = sname(s)[0].toUpperCase(); const h = l !== cur ? `<h3 class="grp az">${esc((cur = l))}</h3>` : ""; return h + svcRow(s); }).join("")}</div>`;
    } else out = `<div class="svc-list">${list.map(svcRow).join("")}</div>`;
    if (!list.length) out += b.view === "saved" ? `<div class="empty">${ico("star", "gold", 28)}<h3>${L("No favourites yet", "لا توجد مفضلة بعد")}</h3><p>${L("Tap the star on any service to keep it here.", "اضغط النجمة على أي خدمة لحفظها هنا.")}</p><button class="btn soft" data-act="wview" data-v="browse">${L("Browse services", "تصفّح الخدمات")}</button></div>` : `<div class="empty">${ico("search", "", 28)}<h3>${L("No service found", "لا توجد خدمة مطابقة")}</h3><p>${L("Try another word or clear the filters. We can also do it for you: ask on WhatsApp.", "جرّب كلمة أخرى أو أزل المرشحات. يمكننا أيضاً تنفيذها لك: اسألنا عبر واتساب.")}</p><div class="actions"><button class="btn ghost" data-act="wclear">${L("Clear filters", "إزالة المرشحات")}</button><button class="btn whatsapp" data-act="wa">${IC("whatsapp", 18)} WhatsApp</button></div></div>`;
    return `<div class="tiny muted" role="status" style="margin-top:14px">${L(N(list.length) + " of " + N(PS.length) + " services", N(list.length) + " من " + N(PS.length) + " خدمة")}</div>${out}`;
  }
  function suggest() {
    const out = [];
    DOCS.filter((d) => KIND[d.kind].svc && !activeFor(d) && left(d.exp) <= 90).sort((a, b) => left(a.exp) - left(b.exp)).forEach((d) => { if (out.length < 3 && !out.find((o) => o.id === KIND[d.kind].svc && o.who === d.owner)) out.push({ id: KIND[d.kind].svc, who: d.owner, why: L(P(KIND[d.kind]) + (d.owner === "me" ? "" : " (" + pname(person(d.owner)).split(" ")[0] + ")") + ": " + daysTxt(left(d.exp)), P(KIND[d.kind]) + (d.owner === "me" ? "" : " (" + pname(person(d.owner)).split(" ")[0] + ")") + ": " + daysTxt(left(d.exp))) }); });
    [["reentry", L("Travelling soon? Get your re-entry permit first", "تسافر قريباً؟ احصل على تصريح العودة أولاً")], ["ejari", L("Keep your tenancy contract registered", "أبقِ عقد الإيجار مسجّلاً")], ["poa", L("A power of attorney lets us act when you travel", "الوكالة تتيح لنا التصرف أثناء سفرك")]].forEach(([id, why]) => { if (out.length < 4) out.push({ id, who: "me", why }); });
    return out;
  }
  function journeyBlock(full) {
    const ph = LIFE.find((x) => x.id === S.phase) || LIFE[2];
    const sug = suggest();
    return `<div class="phases" role="group" aria-label="${L("Your journey in Qatar", "رحلتك في قطر")}">${LIFE.map((x, i) => `<button class="phase ${x.id === S.phase ? "on" : ""}" aria-pressed="${x.id === S.phase}" data-act="phase" data-id="${x.id}"><span class="n">${IC(x.icon, 18)}</span><b>${L(x.en, x.ar)}</b></button>`).join("")}</div>
    <p class="small muted" style="margin:10px 0 0">${L(ph.d.en, ph.d.ar)}</p>
    <h3 class="grp">${L("Next for you", "التالي لك")}</h3><div class="svc-list">${sug.slice(0, full ? 4 : 3).map((x) => `<div class="svcw"><button class="svc" data-act="pick" data-id="${x.id}" data-who="${x.who}">${ico(svcIcon(SVC(x.id)), "gold")}<div class="grow"><div class="t">${esc(sname(SVC(x.id)))}</div><div class="s">${esc(x.why)}</div></div><span class="flip">${IC("chevron-right", 18)}</span></button></div>`).join("")}</div>
    <h3 class="grp">${L("Services for this stage", "خدمات هذه المرحلة")}</h3>${full ? `<div class="svc-list">${phaseItems(ph).map((id) => svcRow(SVC(id))).join("")}</div>` : `<div class="jchips">${phaseItems(ph).slice(0, 8).map((id) => `<a class="cat" href="#/apply/${id}">${esc(sname(SVC(id)).replace(/ \(.*\)/, ""))}</a>`).join("")}</div>`}`;
  }
  function wizService() {
    const b = S.br; const cats = psCats(); const auths = [...new Set(PS.map((s) => s.auth))];
    const views = [["browse", L("Browse", "تصفّح")], ["az", L("A to Z", "أ إلى ي")], ["journey", L("My journey", "رحلتي")], ["saved", L("Saved", "المفضلة") + " (" + N(S.favs.length) + ")"]];
    return `<div class="page-h" style="margin-top:0"><h1>${L("What do you need?", "ما الذي تحتاجه؟")}</h1><p>${L(N(PS.length) + " services for individuals. We apply for you and keep you updated.", N(PS.length) + " خدمة للأفراد. نقدّم عنك ونوافيك بكل جديد.")}</p></div>
    <div class="search"><span aria-hidden="true">${IC("search", 18)}</span><input class="input" id="wq" type="search" value="${esc(W.q)}" placeholder="${L("Search: renew, visa, licence, Ejari...", "ابحث: تجديد، تأشيرة، رخصة، إيجاري...")}" aria-label="${L("Search services", "ابحث عن خدمة")}" autocomplete="off"></div>
    <div class="seg" role="tablist" aria-label="${L("View", "العرض")}" style="margin-top:12px">${views.map(([k, l]) => `<button role="tab" aria-selected="${b.view === k}" data-act="wview" data-v="${k}">${l}</button>`).join("")}</div>
    ${b.view === "journey" ? `<div id="svc-results" style="margin-top:14px">${journeyBlock(true)}</div>` : `${isDefault() ? "" : `<div class="cats" role="group" aria-label="${L("Categories", "الفئات")}"><button class="cat" aria-pressed="${b.cat === "all"}" data-act="wcat" data-v="all">${L("All", "الكل")} <i>${N(PS.length)}</i></button>${cats.map(({ c, n }) => `<button class="cat" aria-pressed="${b.cat === c.id}" data-act="wcat" data-v="${c.id}">${IC(c.icon, 16)} ${esc(P(c).split(" and ")[0].split(" و")[0])} <i>${N(n)}</i></button>`).join("")}</div>
    <div class="filters"><button class="cat" aria-pressed="${b.pop}" data-act="wfilter" data-k="pop">${L("Popular", "الأكثر طلباً")}</button><button class="cat" aria-pressed="${b.fast}" data-act="wfilter" data-k="fast">${L("3 days or less", "3 أيام أو أقل")}</button><select class="input sel" id="wauth" aria-label="${L("Authority", "الجهة")}"><option value="">${L("All authorities", "كل الجهات")}</option>${auths.map((a) => `<option value="${a}" ${b.auth === a ? "selected" : ""}>${a}</option>`).join("")}</select></div>`}
    <div id="svc-results">${svcResults()}</div>`}
    <p class="tiny muted" style="margin-top:16px">${L("Sample fees and indicative timing. Government fees are paid at cost, with receipts.", "رسوم تجريبية ومدد تقريبية. الرسوم الحكومية تُسدَّد بالتكلفة مع الإيصالات.")}</p>`;
  }
  const err = (k, msg) => `<span class="err" role="alert">${msg}</span>`;
  const fld = (k, label, inner, hint) => `<label class="field ${W.errs[k] ? "invalid" : ""}"><span>${label}</span>${inner}${hint ? `<span class="hint">${hint}</span>` : ""}${err(k, W.errs[k] || "")}</label>`;
  function wizDetails() {
    const f = W.f; const owners = [ME, ...FAM];
    let extra = "";
    if (needs("plate")) extra += fld("plate", L("Plate number", "رقم اللوحة"), `<input class="input" data-f="plate" value="${esc(f.plate)}" placeholder="482 193" inputmode="numeric" autocomplete="off">`);
    if (needs("sponsored")) extra += fld("sponsored", L("Name of the family member", "اسم فرد العائلة"), `<input class="input" data-f="sponsored" value="${esc(f.sponsored)}" autocomplete="off">`) + fld("rel", L("Relationship", "صلة القرابة"), `<select class="input" data-f="rel">${[["spouse", L("Spouse", "زوج / زوجة")], ["child", L("Child", "ابن / ابنة")], ["parent", L("Parent", "والد / والدة")], ["worker", L("Domestic worker", "عاملة منزلية")]].map(([v, l]) => `<option value="${v}" ${f.rel === v ? "selected" : ""}>${l}</option>`).join("")}</select>`);
    if (needs("docType")) extra += fld("docType", L("Which document?", "أي مستند؟"), `<select class="input" data-f="docType">${[["birth", L("Birth certificate", "شهادة ميلاد")], ["marriage", L("Marriage certificate", "عقد زواج")], ["degree", L("Degree certificate", "شهادة جامعية")], ["other", L("Other document", "مستند آخر")]].map(([v, l]) => `<option value="${v}" ${f.docType === v ? "selected" : ""}>${l}</option>`).join("")}</select>`);
    const scanning = W.ocr === "scanning", scanned = W.ocr === "done";
    return `<div class="page-h" style="margin-top:0"><h1>${esc(wTitle())}</h1><p>${L("A few details. Or scan your QID and we fill them in.", "بيانات قليلة. أو صوّر بطاقتك ونعبّئها عنك.")}</p></div>
    ${W.pack ? `<div class="banner info" style="margin-bottom:14px"><span class="ic">${IC("sparkle", 22)}</span><div class="grow"><b>${L(N(PACK(W.pack).items.length) + " services in one request", N(PACK(W.pack).items.length) + " خدمات في طلب واحد")}</b><span>${PACK(W.pack).items.map((id) => sname(SVC(id))).join(" · ")}</span></div></div>` : ""}
    <div class="upl ${scanned ? "done" : ""}" style="margin-bottom:16px">${scanning ? `<div class="scan" role="img" aria-label="${L("Reading your QID", "نقرأ بطاقتك")}"><div class="id"><b>QATAR ID</b><i style="width:70%"></i><i style="width:50%"></i><i style="width:60%"></i><div class="ph"></div></div></div><div class="small" role="status">${L("Reading your card...", "نقرأ بطاقتك...")}</div>` : `<div class="row">${ico(scanned ? "check-circle" : "sparkle", scanned ? "ok" : "gold")}<div class="grow"><div class="t">${scanned ? L("We read your QID", "قرأنا بطاقتك") : L("Scan your QID to fill this form", "صوّر بطاقتك لتعبئة النموذج")}</div><div class="s">${scanned ? L("Please check the details below.", "تحقق من البيانات أدناه.") : L("Take a photo, we read the name and number. Nothing is stored until you submit.", "صوّر البطاقة ونقرأ الاسم والرقم. لا يُحفظ شيء قبل الإرسال.")}</div></div></div>${scanned ? "" : `<button class="btn soft" data-act="ocr">${IC("upload", 18)} ${L("Scan my QID", "صوّر بطاقتي")}</button>`}`}</div>
    <form class="formgrid" id="detf" novalidate>${fld("who", L("This application is for", "الطلب لصالح"), `<select class="input" data-f="who">${owners.map((p) => `<option value="${p.id}" ${W.who === p.id ? "selected" : ""}>${esc(pname(p))}${p.id === "me" ? " (" + L("me", "أنا") + ")" : ""}</option>`).join("")}</select>`)}${fld("name", L("Full name as on the QID", "الاسم الكامل كما في البطاقة"), `<input class="input ${scanned ? "ocr-filled" : ""}" data-f="name" value="${esc(f.name)}" autocomplete="name">`)}${fld("qid", L("QID number", "رقم بطاقة الهوية"), `<input class="input ${scanned ? "ocr-filled" : ""}" data-f="qid" value="${esc(f.qid)}" inputmode="numeric" maxlength="11" autocomplete="off" dir="ltr" style="text-align:start">`, L("11 digits", "11 رقماً"))}${fld("phone", L("Mobile number (WhatsApp)", "رقم الجوال (واتساب)"), `<input class="input" data-f="phone" value="${esc(f.phone)}" inputmode="tel" autocomplete="tel" dir="ltr" style="text-align:start" placeholder="5512 7741">`, L("We send updates here", "نرسل التحديثات إلى هذا الرقم"))}${extra}</form>`;
  }
  function wizDocs() {
    const keys = wKeys();
    const rows = keys.map((k, i) => {
    const fl = W.files[i] || {}; const done = fl.state === "done"; const busy = fl.state === "up" || fl.state === "scan";
    return `<div class="upl ${done ? "done" : ""}"><div class="row">${ico(done ? "check-circle" : "file", done ? "ok" : "", 20)}<div class="grow"><div class="t">${esc(dname(k))}</div><div class="s">${done ? esc(fl.name) + " · " + L("clear and readable", "واضح ومقروء") : busy ? (fl.state === "up" ? L("Uploading", "جارٍ الرفع") + " " + N(fl.pct || 0) + "%" : L("Checking quality...", "نفحص الجودة...")) : L("Photo or PDF", "صورة أو PDF")}</div></div>${done ? `<button class="btn sm ghost" data-act="rmfile" data-i="${i}">${L("Replace", "استبدال")}</button>` : busy ? "" : `<button class="btn sm soft" data-act="upfile" data-i="${i}">${IC("upload", 16)} ${L("Upload", "ارفع")}</button>`}</div>${busy ? `<div class="prog"><i style="width:${fl.state === "scan" ? 100 : fl.pct || 0}%"></i></div>` : ""}</div>`;
    }).join("");
    const missing = keys.filter((d, i) => !(W.files[i] && W.files[i].state === "done")).length;
    return `<div class="page-h" style="margin-top:0"><h1>${L("Your documents", "مستنداتك")}</h1><p>${L("Required for " + wTitle() + ". Clear photos from your phone are fine.", "المطلوبة لـ" + wTitle() + ". تكفي صور واضحة من هاتفك.")}</p></div><div class="stack">${rows}</div>${missing ? `<div class="banner info" style="margin-top:14px"><span class="ic">${IC("clock", 22)}</span><div class="grow"><span>${L(N(missing) + " missing. You can continue and send them later on WhatsApp, but processing starts once we have everything.", "ينقص " + N(missing) + ". يمكنك المتابعة وإرسالها لاحقاً عبر واتساب، لكن المعالجة تبدأ عند اكتمال المستندات.")}</span></div></div>` : `<div class="banner ok" style="margin-top:14px"><span class="ic">${IC("check-circle", 22)}</span><div class="grow"><b>${L("All documents received", "استلمنا كل المستندات")}</b></div></div>`}`;
  }
  function wizReview() {
    const s = SVC(W.svc), t = totalFor(W.svc, W.delivery, W.pack), p = person(W.who); const days = W.pack ? PACK(W.pack).days : s.days;
    return `<div class="page-h" style="margin-top:0"><h1>${L("Review and delivery", "المراجعة والتوصيل")}</h1><p>${L("Check the fees. Government fees are charged at cost.", "راجع الرسوم. الرسوم الحكومية بالتكلفة الفعلية.")}</p></div>
    <div class="card pad"><div class="row">${ico(W.pack ? PACK(W.pack).icon : svcIcon(s))}<div class="grow"><b>${esc(wTitle())}</b><div class="small muted">${esc(pname(p))}${pname(p) === W.f.name ? "" : " · " + esc(W.f.name)}</div></div><button class="linkish" data-act="goto-step" data-s="1">${L("Edit", "تعديل")}</button></div></div>
    ${S.poa[W.who] ? `<div class="banner ok" style="margin:14px 0 0"><span class="ic">${IC("check-circle", 22)}</span><div class="grow"><b>${L("Authorisation signed", "التفويض موقّع")}</b><span>${L("Valid until " + D(S.poa[W.who].until), "سارٍ حتى " + D(S.poa[W.who].until))}</span></div></div>` : `<div class="banner" style="margin:14px 0 0"><span class="ic">${IC("file", 22)}</span><div class="grow"><b>${L("Your signature is needed", "نحتاج توقيعك")}</b><span>${L("Sign the digital power of attorney so we can apply for " + pname(p).split(" ")[0] + ".", "وقّع الوكالة الرقمية لنتمكن من التقديم لـ" + pname(p).split(" ")[0] + ".")}</span></div><button class="btn sm primary" data-act="sign" data-who="${W.who}">${L("Sign", "وقّع")}</button></div>`}
    <h2 style="font-size:16px;margin:22px 0 10px">${L("How do you want it?", "كيف تريد الاستلام؟")}</h2><div class="choice" role="radiogroup" aria-label="${L("Delivery", "التوصيل")}"><button class="opt" role="radio" aria-checked="${W.delivery === "door"}" data-act="deliv" data-v="door"><span class="rd"></span>${IC("truck", 22)}<div class="grow"><div class="t">${L("Deliver to my door", "توصيل إلى بابي")}</div><div class="s">${L("Al Sadd, Doha · 1 to 2 days after approval", "السد، الدوحة · خلال 1 إلى 2 يوم بعد الموافقة")}</div></div><b class="num">${M(DELIVERY_FEE)}</b></button><button class="opt" role="radio" aria-checked="${W.delivery === "pickup"}" data-act="deliv" data-v="pickup"><span class="rd"></span>${IC("pin", 22)}<div class="grow"><div class="t">${L("I will collect it", "سأستلمها بنفسي")}</div><div class="s">${L("ProQatar office, West Bay", "مكتب برو قطر، الخليج الغربي")}</div></div><b class="num">${M(0)}</b></button></div>
    <div class="card pad" style="margin-top:18px">${feeBlock(t)}</div><p class="tiny muted" style="margin-top:10px">${L("Sample fees and indicative timing: " + N(days[0]) + " to " + N(days[1]) + " days. We submit on your behalf through authorised channels.", "رسوم تجريبية ومدة تقريبية: " + N(days[0]) + " إلى " + N(days[1]) + " أيام. نقدّم الطلب نيابةً عنك عبر القنوات المعتمدة.")}</p>`;
  }
  function wizPay() {
    const t = totalFor(W.svc, W.delivery, W.pack);
    const opt = (v, ic, ti, su) => `<button class="opt" role="radio" aria-checked="${W.pay === v}" data-act="paym" data-v="${v}"><span class="rd"></span>${IC(ic, 22)}<div class="grow"><div class="t">${ti}</div><div class="s">${su}</div></div></button>`;
    return `<div class="page-h" style="margin-top:0"><h1>${L("Pay securely", "ادفع بأمان")}</h1><p>${L("Total to pay", "المبلغ المطلوب")}: <b class="num" style="color:var(--ink)">${M(t.total)}</b></p></div>
    <div class="choice" role="radiogroup" aria-label="${L("Payment method", "طريقة الدفع")}">${opt("card", "wallet", L("Bank card", "بطاقة مصرفية"), L("Visa ending 4242 (saved, sample)", "فيزا تنتهي بـ 4242 (محفوظة، تجريبية)"))}${opt("wallet", "phone", L("Mobile wallet", "المحفظة الرقمية"), L("Pay with your phone", "ادفع بهاتفك"))}${opt("bank", "building", L("Bank transfer", "تحويل بنكي"), L("We start when it arrives", "نبدأ عند وصول التحويل"))}</div>
    ${W.pay === "card" ? `<form class="formgrid" style="margin-top:16px" id="cardf" novalidate>${fld("cnum", L("Card number", "رقم البطاقة"), `<input class="input" data-c="num" value="${esc(W.card.num)}" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" dir="ltr" style="text-align:start">`)}<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${fld("cexp", L("Expiry", "الانتهاء"), `<input class="input" data-c="exp" value="${esc(W.card.exp)}" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" dir="ltr" style="text-align:start" maxlength="5">`)}${fld("ccvc", "CVC", `<input class="input" data-c="cvc" value="${esc(W.card.cvc)}" inputmode="numeric" autocomplete="cc-csc" placeholder="123" dir="ltr" style="text-align:start" maxlength="4">`)}</div></form>` : ""}
    ${W.pay === "bank" ? `<div class="paper" style="margin-top:16px"><div class="row"><span class="muted small grow">${L("Bank", "البنك")}</span><b>Sample Bank Qatar</b></div><div class="row"><span class="muted small grow">IBAN</span><b class="mono" dir="ltr">QA00 SMPL 0000 0000 0000 0000 0</b></div><div class="row"><span class="muted small grow">${L("Reference", "المرجع")}</span><b class="mono">PQ-P-NEW</b></div></div>` : ""}
    ${W.pay === "wallet" ? `<div class="banner info" style="margin-top:16px"><span class="ic">${IC("phone", 22)}</span><div class="grow"><span>${L("You will confirm the payment on your phone. Simulated in this design.", "ستؤكّد الدفع على هاتفك. محاكاة في هذا التصميم.")}</span></div></div>` : ""}
    <div class="row" style="margin-top:16px;color:var(--ink-3);font-size:12.5px">${IC("lock", 16)}<span>${L("Encrypted. Your card details are never stored by ProQatar in this demo.", "مشفّر. لا تُحفظ بيانات بطاقتك في هذا العرض.")}</span></div>`;
  }
  function wizDone() {
    const a = W.done, s = SVC(a.svc), fl = flowOf(a);
    return `<div class="card done-hero"><svg class="tick" viewBox="0 0 84 84" fill="none" stroke="var(--ok)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><circle cx="42" cy="42" r="37"/><path d="M26 43l11 11 21-23"/></svg><h1>${L("Application sent", "تم إرسال الطلب")}</h1><span class="ref mono">${a.ref}</span><p class="muted" style="max-width:34ch">${L("We received your payment and started the document check. We will update you on WhatsApp at every step.", "استلمنا دفعتك وبدأنا مراجعة المستندات. سنوافيك عبر واتساب في كل خطوة.")}</p></div>
    <div class="card pad" style="margin-top:12px"><div class="row">${ico(a.pack ? PACK(a.pack).icon : svcIcon(s))}<div class="grow"><b>${esc(titleOf(a))}</b><div class="small muted">${L("Expected by " + D(a.eta), "المتوقع بحلول " + D(a.eta))}</div></div></div><div class="mini" style="margin-top:14px">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i === 1 ? "n" : ""}"></i>`).join("")}</div><div class="small muted" style="margin-top:8px">${esc(P(fl[0]))} → ${esc(P(fl[5]))}</div></div>
    <div class="actions" style="margin-top:16px"><a class="btn primary lg" href="#/applications/${a.ref}">${L("Track this application", "تابع هذا الطلب")}</a><a class="btn ghost lg" href="#/">${L("Back to home", "العودة للرئيسية")}</a></div>${W.missingNote ? `<p class="small muted" style="margin-top:14px;text-align:center">${L("We will message you on WhatsApp for the missing documents.", "سنراسلك عبر واتساب بخصوص المستندات الناقصة.")}</p>` : ""}`;
  }
  function wizRefresh() { const v = view(); const sy = window.scrollY; v.innerHTML = wizHTML(); v.style.animation = "none"; window.scrollTo(0, sy); }
  function validateDetails() {
    const f = W.f, e = {}; if ((f.name || "").trim().length < 3) e.name = L("Enter your full name", "أدخل الاسم الكامل");
    if (!/^\d{11}$/.test(f.qid || "")) e.qid = L("The QID has 11 digits", "رقم الهوية يتكوّن من 11 رقماً");
    if (!/^\d{8}$/.test((f.phone || "").replace(/\s/g, ""))) e.phone = L("Enter an 8 digit Qatar mobile number", "أدخل رقم جوال قطري من 8 أرقام");
    if (needs("plate") && !/\d{3,}/.test(f.plate || "")) e.plate = L("Enter the plate number", "أدخل رقم اللوحة");
    if (needs("sponsored") && (f.sponsored || "").trim().length < 3) e.sponsored = L("Enter the name", "أدخل الاسم");
    W.errs = e; return !Object.keys(e).length;
  }
  function validateCard() {
    const c = W.card, e = {}; if (W.pay !== "card") return true;
    if (!/^\d{16}$/.test(c.num.replace(/\s/g, ""))) e.cnum = L("Enter the 16 digit card number", "أدخل رقم البطاقة (16 رقماً)");
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(c.exp)) e.cexp = L("Use MM/YY", "استخدم الشهر/السنة");
    if (!/^\d{3,4}$/.test(c.cvc)) e.ccvc = L("3 or 4 digits", "3 أو 4 أرقام");
    W.errs = e; return !Object.keys(e).length;
  }
  function runOcr() {
    W.ocr = "scanning"; wizRefresh();
    setTimeout(() => { if (!W) return; const p = person(W.who); W.f.name = p.name; W.f.qid = p.qid; W.ocr = "done"; wizRefresh(); toast(L("We read your QID. Please check the details.", "قرأنا بطاقتك. تحقق من البيانات.")); }, 1700);
  }
  function runUpload(i) {
    W.files[i] = { state: "up", pct: 0, name: fakeName(wKeys()[i]) };
    const tick = () => { const f = W.files[i]; if (!f || f.state !== "up") return; f.pct += 20 + Math.floor(Math.random() * 20); if (f.pct >= 100) { f.state = "scan"; f.pct = 100; refreshDocs(); setTimeout(() => { if (W.files[i]) { W.files[i].state = "done"; refreshDocs(); } }, 650); } else { refreshDocs(); setTimeout(tick, 220); } };
    refreshDocs(); setTimeout(tick, 220);
  }
  function refreshDocs() { if (W && W.step === 2 && $("#wiz-body")) { $("#wiz-body").innerHTML = wizDocs(); } }
  function finishPay() {
    W.paying = true; wizRefresh();
    setTimeout(() => {
    const s = SVC(W.svc); const ref = "PQ-P-" + (3105 + APPS.filter((a) => /^PQ-P-31/.test(a.ref)).length); const days = W.pack ? PACK(W.pack).days : s.days;
    const keys = wKeys(); const miss = keys.filter((d, i) => !(W.files[i] && W.files[i].state === "done"));
    const a = ap(ref, W.svc, W.who, 1, "in-progress", 0, Math.round((days[0] + days[1]) / 2) + 1, "o2", { delivery: W.delivery, pack: W.pack });
    if (miss.length) { a.status = "needs-docs"; a.missing = miss; }
    APPS.unshift(a); W.done = a; W.paying = false; W.missingNote = !!miss.length; wizRefresh(); window.scrollTo(0, 0); toast(L("Payment received. Thank you.", "تم استلام الدفعة. شكراً لك."));
    }, 1300);
  }

  /* ---------- Requested documents and government updates (sample data) ---------- */
  const rq = (id, key, st, req, due, ref, who, extra) => Object.assign({ id, key, st, req: iso(-req), due: iso(due), ref, who }, extra || {});
  const REQS = [
    rq("q1", "eye", "requested", 2, 3, "PQ-P-3077", "me", { for: { en: "Driving licence renewal", ar: "تجديد رخصة القيادة" } }),
    rq("q2", "photo", "requested", 1, 7, null, "me", { for: { en: "New photo standard for QID renewal", ar: "معيار الصورة الجديد لتجديد الهوية" } }),
    rq("q3", "marriage", "rejected", 5, 2, "PQ-P-3104", "f1", { for: { en: "Family residence file", ar: "ملف الإقامة العائلية" }, why: { en: "The attestation stamp is cut off at the bottom. Please photograph the whole page with all four corners visible.", ar: "ختم التصديق مقطوع من الأسفل. صوّر الصفحة كاملة بحيث تظهر الزوايا الأربع." } }),
    rq("q4", "qid", "review", 3, 4, "PQ-P-3104", "f1", { for: { en: "Residence renewal", ar: "تجديد الإقامة" }, up: iso(-1) }),
    rq("q5", "insurance", "approved", 28, -26, "PQ-P-2980", "me", { for: { en: "Vehicle registration renewal", ar: "تجديد استمارة المركبة" }, ok: iso(-25) }),
  ];
  const UPDS = [
    { id: "u1", a: "MOI", eff: 10, dl: 30, who: ["me", "f1", "f2", "f3"], q: "q2", read: false, t: { en: "New photo standard for residence permit renewals", ar: "معيار جديد للصورة في تجديد الإقامة" }, w: { en: "Photos must now be taken on a plain white background, without glasses. Older photos are no longer accepted when you renew.", ar: "يجب أن تُلتقط الصورة بخلفية بيضاء سادة وبدون نظارة. لم تعد الصور القديمة مقبولة عند التجديد." } },
    { id: "u2", a: "MOPH", eff: 5, dl: null, who: ["me", "f1", "f2", "f3"], q: null, read: false, t: { en: "Health card holders can book a free yearly check-up", ar: "حاملو البطاقة الصحية يحجزون فحصاً سنوياً مجانياً" }, w: { en: "Booking opens online for all card holders. No new document is needed.", ar: "يُفتح الحجز عبر الإنترنت لجميع حاملي البطاقة. لا حاجة إلى مستند جديد." } },
    { id: "u3", a: "MOI", eff: -3, dl: 9, who: ["me"], q: "q1", read: true, t: { en: "Driving licence: eye test certificate must be recent", ar: "رخصة القيادة: يجب أن تكون شهادة فحص النظر حديثة" }, w: { en: "When you renew, the eye test certificate must be dated within the last 6 months.", ar: "عند التجديد يجب ألا يتجاوز تاريخ شهادة فحص النظر 6 أشهر." } },
    { id: "u4", a: "MOFA", eff: 20, dl: null, who: ["me"], q: null, read: true, t: { en: "Attested certificates now carry a verification QR code", ar: "الشهادات المصدّقة تحمل الآن رمز QR للتحقق" }, w: { en: "Employers and authorities can check an attested certificate online. Keep the original with the code safe.", ar: "يمكن لجهات العمل والجهات الرسمية التحقق من الشهادة المصدّقة عبر الإنترنت. احتفظ بالأصل الذي عليه الرمز." } },
  ];
  const todoCount = () => REQS.filter((r) => r.st === "requested" || r.st === "rejected").length;
  const newUpdates = () => UPDS.filter((u) => !u.read).length;
  const RST = { requested: { en: "Requested", ar: "مطلوب", tone: "warn" }, uploaded: { en: "Uploaded", ar: "تم الرفع", tone: "info" }, review: { en: "Under review", ar: "قيد المراجعة", tone: "info" }, approved: { en: "Approved", ar: "تمت الموافقة", tone: "ok" }, rejected: { en: "Rejected", ar: "مرفوض", tone: "bad" } };
  const rstChip = (st) => `<span class="chip ${RST[st].tone}">${esc(P(RST[st]))}</span>`;
  const subnav = (k) => `<div class="seg subnav" role="navigation" aria-label="${L("Inbox", "الوارد")}"><a href="#/requests" ${k === "requests" ? 'aria-current="page"' : ""}>${L("Requested documents", "المستندات المطلوبة")}${todoCount() ? ` <i class="badge inl">${N(todoCount())}</i>` : ""}</a><a href="#/updates" ${k === "updates" ? 'aria-current="page"' : ""}>${L("Updates", "التحديثات")}${newUpdates() ? ` <i class="badge inl">${N(newUpdates())}</i>` : ""}</a></div>`;
  const dueChip = (iso2) => { const d = left(iso2), u = urg(d); return `<span class="chip ${u.k === "ok" ? "plain" : u.k}">${esc(d < 0 ? L("Overdue " + N(-d) + " d", "متأخر " + N(-d) + " ي") : d === 0 ? L("Due today", "يستحق اليوم") : L("Due in " + N(d) + (d === 1 ? " day" : " days"), "خلال " + arDays(d)))}</span>`; };
  function todoBanner() {
    const t = REQS.filter((r) => r.st === "requested" || r.st === "rejected").sort((a, b) => (a.due < b.due ? -1 : 1)); if (!t.length) return "";
    const f = t[0], rej = t.filter((r) => r.st === "rejected").length;
    return `<div class="banner" role="alert"><span class="ic">${IC("alert", 22)}</span><div class="grow"><b>${L("Action needed: " + N(t.length) + (t.length === 1 ? " document" : " documents") + " requested", "مطلوب إجراء: " + N(t.length) + " " + (t.length === 1 ? "مستند" : "مستندات") + " مطلوبة")}</b><span>${esc(dname(f.key))} · ${esc(d2(f.due))}${rej ? " · " + L(N(rej) + " rejected", N(rej) + " مرفوض") : ""}</span></div><a class="btn sm primary" href="#/requests">${L("Upload now", "ارفع الآن")}</a></div>`;
  }
  const d2 = (x) => { const d = left(x); return d < 0 ? L("overdue", "متأخر") : d === 0 ? L("due today", "يستحق اليوم") : L("due in " + N(d) + " d", "خلال " + arDays(d)); };
  function updBanner() {
    const n = UPDS.filter((u) => !u.read); if (!n.length) return "";
    return `<a class="banner info" href="#/updates" style="color:inherit"><span class="ic">${IC("flag", 22)}</span><div class="grow"><b>${L(N(n.length) + " new government " + (n.length === 1 ? "update" : "updates"), N(n.length) + " " + (n.length === 1 ? "تحديث حكومي جديد" : "تحديثات حكومية جديدة"))}</b><span>${esc(P(n[0].t))}</span></div><span class="flip">${IC("chevron-right", 20)}</span></a>`;
  }
  const HINT = () => L("Clear photo, all four corners visible. PDF, JPG or PNG, up to 10 MB.", "صورة واضحة تظهر فيها الزوايا الأربع. PDF أو JPG أو PNG بحد أقصى 10 ميغابايت.");
  function reqCard(r) {
    const p = person(r.who), todo = r.st === "requested" || r.st === "rejected";
    return `<article class="card rq" aria-label="${esc(dname(r.key))}"><div class="row">${ico(r.st === "approved" ? "check-circle" : r.st === "rejected" ? "alert" : "file", RST[r.st].tone === "info" ? "info" : RST[r.st].tone)}<div class="grow"><div class="t">${esc(dname(r.key))}</div><div class="s">${esc(P(r.for))} · ${esc(pname(p))}${r.ref ? " · " + r.ref : ""}</div></div>${rstChip(r.st)}</div>
      ${todo ? `<div class="row wrap" style="gap:8px">${dueChip(r.due)}<span class="small muted">${L("Requested " + D(r.req) + ", due " + D(r.due), "طُلب " + D(r.req) + "، الموعد " + D(r.due))}</span></div>` : ""}
      ${r.st === "rejected" ? `<div class="banner bad" style="margin:0"><span class="ic">${IC("alert", 20)}</span><div class="grow"><b>${L("Why it was rejected", "سبب الرفض")}</b><span>${esc(P(r.why))}</span></div></div>` : ""}
      ${todo ? `<p class="small muted">${HINT()}</p><div class="actions">${r.st === "rejected" ? `<button class="btn primary" data-act="pickfile" data-id="${r.id}">${IC("refresh", 18)} ${L("Re-upload", "أعد الرفع")}</button><button class="btn ghost" data-act="cam" data-id="${r.id}">${IC("upload", 18)} ${L("Take photo", "التقط صورة")}</button>` : `<button class="btn primary" data-act="cam" data-id="${r.id}">${IC("upload", 18)} ${L("Take photo", "التقط صورة")}</button><button class="btn ghost" data-act="pickfile" data-id="${r.id}">${IC("file", 18)} ${L("Choose file", "اختر ملفاً")}</button>`}</div>` : ""}
      ${r.st === "uploaded" || r.st === "review" ? `<div class="small muted">${r.st === "uploaded" ? L("Received. We will check it shortly.", "استلمنا المستند وسنراجعه قريباً.") : L("Our officer is checking it. Usually within one working day (goal).", "يراجعه المعقّب الآن. عادةً خلال يوم عمل (هدفنا).")}${r.up ? " · " + D(r.up) : ""}</div>` : ""}
      ${r.st === "approved" ? `<div class="small" style="color:var(--ok);font-weight:600">${L("Approved " + D(r.ok), "تمت الموافقة " + D(r.ok))}</div>` : ""}</article>`;
  }
  function vRequests() {
    const f = vRequests.f || "todo"; const by = { todo: (r) => r.st === "requested" || r.st === "rejected", prog: (r) => r.st === "uploaded" || r.st === "review", done: (r) => r.st === "approved" };
    const cnt = (k) => REQS.filter(by[k]).length; const list = REQS.filter(by[f]).sort((a, b) => (a.due < b.due ? -1 : 1));
    return `<div class="page-h"><h1>${L("Requested documents", "المستندات المطلوبة")}</h1><p>${L("Everything our team asked you for, in one place.", "كل ما طلبه فريقنا منك في مكان واحد.")}</p></div>${subnav("requests")}
    <div class="seg" role="tablist" aria-label="${L("Filter", "تصفية")}" style="margin-top:12px">${[["todo", L("To do", "المطلوب")], ["prog", L("In review", "قيد المراجعة")], ["done", L("Approved", "المعتمدة")]].map(([k, l]) => `<button role="tab" aria-selected="${f === k}" data-act="rqf" data-v="${k}">${l} (${N(cnt(k))})</button>`).join("")}</div>
    <div class="stack" style="margin-top:14px">${list.length ? list.map(reqCard).join("") : `<div class="empty card">${ico(f === "todo" ? "check-circle" : "file", "ok", 28)}<h3>${f === "todo" ? L("Nothing to upload", "لا شيء مطلوب منك") : L("Nothing here yet", "لا يوجد شيء بعد")}</h3><p>${f === "todo" ? L("You are all caught up. We will tell you when we need something.", "لا توجد طلبات حالياً. سنخبرك عند الحاجة لأي مستند.") : L("Documents will appear here as we review them.", "ستظهر المستندات هنا أثناء مراجعتها.")}</p></div>`}</div>
    <p class="tiny muted" style="margin-top:14px">${L("Sample requests for design purposes. Your files are encrypted and shared only with the authority handling your application.", "طلبات تجريبية لأغراض التصميم. ملفاتك مشفّرة ولا تُشارك إلا مع الجهة المعنية بطلبك.")}</p>${foot()}`;
  }
  function updCard(u) {
    const q = u.q && REQS.find((r) => r.id === u.q); const dlIso = u.dl === null ? null : iso(u.dl);
    return `<article class="card upd ${u.read ? "" : "new"}" aria-label="${esc(P(u.t))}"><div class="row wrap" style="gap:6px"><span class="chip gold plain">${u.a}</span><span class="small muted">${esc(P(DATA.authorities[u.a]))}</span><span class="grow"></span>${u.read ? "" : `<span class="chip info">${L("New", "جديد")}</span>`}<span class="chip plain">${L("Sample", "تجريبي")}</span></div>
      <h3>${esc(P(u.t))}</h3><div class="small muted" style="margin-top:-4px">${L("What changed", "ما الذي تغيّر")}</div><p>${esc(P(u.w))}</p>
      <dl class="facts"><div><dt>${L("Effective", "يسري من")}</dt><dd>${D(iso(u.eff))}</dd></div><div><dt>${L("Deadline", "الموعد النهائي")}</dt><dd>${dlIso ? D(dlIso) + " " + dueChip(dlIso) : L("None", "لا يوجد")}</dd></div><div><dt>${L("Affects", "يخصّ")}</dt><dd>${u.who.length > 2 ? L("You and family", "أنت وعائلتك") : u.who.map((w) => esc(pname(person(w)).split(" ")[0])).join(", ")}</dd></div></dl>
      <div class="actions">${q && (q.st === "requested" || q.st === "rejected") ? `<button class="btn primary" data-act="upnow" data-id="${q.id}" data-u="${u.id}">${IC("upload", 18)} ${L("Upload now", "ارفع الآن")}</button>` : q ? `<span class="row">${rstChip(q.st)}<span class="small muted">${L("Your document", "مستندك")}</span></span>` : u.read ? "" : `<button class="btn soft" data-act="uread" data-u="${u.id}">${IC("check", 18)} ${L("Got it", "علمت")}</button>`}<a class="btn ghost" href="#/messages">${IC("chat", 18)} ${L("Ask us", "اسألنا")}</a></div></article>`;
  }
  function vUpdates() {
    const f = vUpdates.f || "all"; const list = UPDS.filter((u) => f === "all" || (f === "action" ? u.q : !u.q));
    return `<div class="page-h"><h1>${L("Government updates", "التحديثات الحكومية")}</h1><p>${L("Changes from the authorities that affect you or your family.", "تغييرات من الجهات الحكومية تخصّك أو تخصّ عائلتك.")}</p></div>${subnav("updates")}
    <div class="seg" role="tablist" aria-label="${L("Filter", "تصفية")}" style="margin-top:12px">${[["all", L("All", "الكل")], ["action", L("Needs a document", "يحتاج مستنداً")], ["info", L("For information", "للعلم")]].map(([k, l]) => `<button role="tab" aria-selected="${f === k}" data-act="uf" data-v="${k}">${l}</button>`).join("")}</div>
    <div class="stack" style="margin-top:14px">${list.map(updCard).join("")}</div><p class="tiny muted" style="margin-top:14px">${L("Sample updates for design purposes, not real announcements. We summarise official notices and never replace them.", "تحديثات تجريبية لأغراض التصميم وليست إعلانات حقيقية. نلخّص الإعلانات الرسمية ولا نحلّ محلها.")}</p>${foot()}`;
  }
  /* upload by camera or file picker, with progress and a checking state */
  const UP = { target: null };
  function startPick(id, cam) { UP.target = id; const i = $(cam ? "#camIn" : "#fileIn"); if (!i) return; i.value = ""; i.click(); }
  function openUploadSheet(id) {
    const r = REQS.find((x) => x.id === id);
    openSheet(L("Upload document", "رفع المستند"), `<div class="row">${ico("file", "warn")}<div class="grow"><b>${esc(dname(r.key))}</b><div class="small muted">${esc(P(r.for))} · ${esc(d2(r.due))}</div></div></div><div class="hintbox">${IC("eye", 18)}<span>${HINT()}</span></div><div class="actions"><button class="btn primary" data-act="cam" data-id="${id}">${IC("upload", 18)} ${L("Take photo", "التقط صورة")}</button><button class="btn ghost" data-act="pickfile" data-id="${id}">${IC("file", 18)} ${L("Choose file", "اختر ملفاً")}</button></div><button class="linkish" data-act="sampleup" data-id="${id}">${L("No file handy? Use a sample file (demo)", "لا يوجد ملف؟ استخدم ملفاً تجريبياً (عرض)")}</button>`);
  }
  function gotFile(file) {
    const r = REQS.find((x) => x.id === UP.target); if (!r || !file) return;
    const okType = /^(application\/pdf|image\/jpeg|image\/png)$/.test(file.type) || /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!okType) { toast(L("Use a PDF, JPG or PNG file", "استخدم ملف PDF أو JPG أو PNG")); return; }
    if (file.size > 10 * 1024 * 1024) { toast(L("The file is larger than 10 MB", "حجم الملف أكبر من 10 ميغابايت")); return; }
    runReqUpload(r, file.name, file.size);
  }
  function runReqUpload(r, name, size) {
    openSheet(L("Uploading", "جارٍ الرفع"), `<div class="row">${ico("file", "info")}<div class="grow"><b>${esc(dname(r.key))}</b><div class="small muted" dir="auto" style="overflow-wrap:anywhere">${esc(name)}${size ? " · " + (size / 1024 < 1024 ? Math.max(1, Math.round(size / 1024)) + " KB" : (size / 1048576).toFixed(1) + " MB") : ""}</div></div></div><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="5"><i id="rup" style="width:5%"></i></div><div class="small" id="rupt" role="status" aria-live="polite">${L("Uploading", "جارٍ الرفع")} 5%</div>`);
    let pct = 5; const iv = setInterval(() => {
      pct = Math.min(100, pct + 17 + Math.floor(Math.random() * 14)); const b = $("#rup"), t = $("#rupt"); if (!b) { clearInterval(iv); return; }
      b.style.width = pct + "%"; b.parentNode.setAttribute("aria-valuenow", pct);
      if (pct < 100) { t.textContent = L("Uploading", "جارٍ الرفع") + " " + N(pct) + "%"; return; }
      clearInterval(iv); t.innerHTML = `<span class="spin dark"></span> ${L("Checking: sharpness, all four corners, readable text...", "نفحص: الوضوح والزوايا الأربع وقابلية القراءة...")}`;
      setTimeout(() => {
        r.st = "uploaded"; r.up = iso(0); const a = r.ref && APPS.find((x) => x.ref === r.ref); if (a && a.missing) { a.missing = a.missing.filter((k) => k !== r.key); if (!a.missing.length) { a.missing = null; a.status = "in-progress"; } }
        closeSheet(true); toast(L("Received. We are checking your document.", "استلمنا مستندك ونفحصه الآن.")); const u = UPDS.find((x) => x.q === r.id); if (u) u.read = true; render(false); refreshBadges();
        setTimeout(() => { if (r.st === "uploaded") { r.st = "review"; if (["requests", "updates"].includes(parse().seg[0])) render(false); } }, 3500);
      }, 1500);
    }, 260);
  }
  function refreshBadges() { const rl = $(".rail nav"), tb = $(".tabbar"); if (rl) rl.outerHTML = rail().match(/<nav[\s\S]*?<\/nav>/)[0]; if (tb) tb.outerHTML = tabs(); setActive(parse().seg); }

  /* ---------- Authorisation (digital power of attorney, e-sign) ---------- */
  const isMinor = (id) => id === "f2" || id === "f3";
  function poaBlock() {
    return `<section class="card pad poa" aria-labelledby="h-poa" style="margin-bottom:16px"><div class="row">${ico("file", "gold")}<div class="grow"><h2 id="h-poa" style="font-size:16px">${L("Authorisation to ProQatar", "التفويض لبرو قطر")}</h2><div class="small muted">${L("A digital power of attorney lets us apply and collect on your behalf. Sign once, valid for a year.", "وكالة رقمية تتيح لنا التقديم والاستلام نيابةً عنك. توقّع مرة واحدة وتسري سنة.")}</div></div></div>${[ME, ...FAM].map((p) => { const a = S.poa[p.id]; return `<div class="docrow">${avatar(p)}<div class="grow"><div class="t">${esc(pname(p))}</div><div class="s">${a ? L("Signed " + D(a.date) + (isMinor(p.id) ? " by guardian" : "") + " · valid until " + D(a.until), "وُقّعت " + D(a.date) + (isMinor(p.id) ? " من ولي الأمر" : "") + " · سارية حتى " + D(a.until)) : L("Needs your signature" + (isMinor(p.id) ? " as guardian" : ""), "تحتاج توقيعك" + (isMinor(p.id) ? " كوليّ أمر" : ""))}</div></div>${a ? `<span class="chip ok">${L("Signed", "موقّعة")}</span>` : `<button class="btn sm primary" data-act="sign" data-who="${p.id}">${IC("check", 16)} ${L("Sign", "وقّع")}</button>`}</div>`; }).join("")}</section>`;
  }
  function openSign(who) {
    const p = person(who);
    openSheet(L("Sign the authorisation", "توقيع التفويض"), `<p class="small muted" style="margin-top:-6px">${L("For " + p.name + (isMinor(who) ? " (you sign as guardian)" : ""), "لـ" + p.ar + (isMinor(who) ? " (توقّع كوليّ أمر)" : ""))}</p><ul class="ticks">${[L("Submit applications to the authorities on my behalf", "تقديم الطلبات إلى الجهات نيابةً عني"), L("Collect and deliver my cards and documents", "استلام وتسليم بطاقاتي ومستنداتي"), L("Pay government fees at cost, with receipts", "سداد الرسوم الحكومية بالتكلفة مع الإيصالات"), L("Valid for one year. You can revoke it any time.", "سارية سنة واحدة ويمكنك إلغاؤها في أي وقت.")].map((x) => `<li>${IC("check", 16)}<span>${x}</span></li>`).join("")}</ul><form id="signf" class="formgrid" novalidate data-who="${who}">${fldS("sname", L("Type your full name to sign", "اكتب اسمك الكامل للتوقيع"), `<input class="input" name="sname" autocomplete="name" autofocus>`)}<div class="sigprev" id="sigprev" aria-hidden="true" dir="auto">&nbsp;</div><label class="chk" data-k="sagree"><input type="checkbox" name="sagree"><span>${L("I authorise ProQatar to act on my behalf for the services I request.", "أفوّض برو قطر بالتصرف نيابةً عني في الخدمات التي أطلبها.")}</span><span class="err" role="alert"></span></label><button class="btn primary lg block" type="submit">${IC("lock", 18)} ${L("Sign electronically", "وقّع إلكترونياً")}</button><p class="tiny muted">${L("Demo e-signature for design purposes only.", "توقيع إلكتروني تجريبي لأغراض التصميم فقط.")}</p></form>`);
  }
  /* ---------- Documents ---------- */
  function docCard(d) {
    const dl = left(d.exp), u = urg(dl), p = person(d.owner), k = KIND[d.kind], act = activeFor(d); const rem = S.remind[d.id] || {};
    return `<article class="card dcard ${u.c}" aria-label="${esc(P(k))}"><div class="head">${idc(d.kind)}<div class="grow"><div class="t">${esc(P(k))}</div><div class="s">${d.owner !== "me" ? esc(pname(p)) + " · " : ""}<span class="mono" dir="ltr">${esc(d.no)}</span></div></div>${daysBadge(dl)}</div>
    <div class="row wrap" style="gap:8px"><span class="chip ${u.k}">${urgLabel(dl)}</span><span class="small muted">${esc(daysTxt(dl))} · ${L("expires", "تنتهي")} ${D(d.exp)}</span></div>
    <div><div class="small" style="font-weight:600;margin-bottom:6px">${L("Remind me before", "ذكّرني قبل")}</div><div class="lead">${[90, 60, 30, 7].map((n) => `<button aria-pressed="${rem[n] !== undefined ? rem[n] : S.lead[n]}" data-act="lead" data-id="${d.id}" data-n="${n}">${N(n)} ${L("days", "يوماً")}</button>`).join("")}</div></div>
    <div class="actions">${act ? `<a class="btn soft" href="#/applications/${act.ref}">${IC("clock", 18)} ${L("Track renewal", "تابع التجديد")}</a>` : k.svc ? `<button class="btn primary" data-act="renew" data-id="${d.id}">${IC("refresh", 18)} ${L("Renew now", "جدّد الآن")}</button>` : `<button class="btn primary" data-act="askpro" data-id="${d.id}">${IC("chat", 18)} ${L("Ask us to renew", "اطلب منا التجديد")}</button>`}<button class="btn ghost" data-act="updoc" data-id="${d.id}">${IC("upload", 18)} ${L("Upload copy", "ارفع نسخة")}</button></div></article>`;
  }
  function vDocs() {
    const f = vDocs.f || "me"; const docs = myDocs(f).sort((a, b) => left(a.exp) - left(b.exp));
    const soon = docs.filter((d) => left(d.exp) <= 30).length;
    return `<div class="page-h"><h1>${L("My documents", "مستنداتي")}</h1><p>${L("We watch every expiry and remind you on WhatsApp, SMS and e-mail.", "نراقب كل تاريخ انتهاء ونذكّرك عبر واتساب والرسائل والبريد.")}</p></div>
    <div class="seg" role="group" aria-label="${L("Whose documents", "مستندات من")}">${[["me", L("Mine", "مستنداتي")], ["family", L("Family", "العائلة")], ["all", L("All", "الكل")]].map(([k, l]) => `<button aria-pressed="${f === k}" data-act="dwho" data-v="${k}">${l}</button>`).join("")}</div>
    <div class="banner ${soon ? "" : "ok"}" style="margin:16px 0"><span class="ic">${IC(soon ? "alert" : "check-circle", 22)}</span><div class="grow"><b>${soon ? L(N(soon) + " expiring within 30 days", N(soon) + " تنتهي خلال 30 يوماً") : L("Nothing expires in the next 30 days", "لا شيء ينتهي خلال 30 يوماً")}</b><span>${L("Alerts at 90, 60, 30 and 7 days.", "تنبيهات قبل 90 و60 و30 و7 أيام.")}</span></div><button class="btn sm ghost" data-act="ics">${IC("calendar", 16)} ${L("Add to calendar", "أضف للتقويم")}</button></div>
    ${poaBlock()}${docs.map(docCard).join("")}${foot()}`;
  }

  /* ---------- Family ---------- */
  function vFamily() {
    return `<div class="page-h"><h1>${L("My family", "عائلتي")}</h1><p>${L("Keep everyone's documents in one place. Renew for the whole family together.", "مستندات الجميع في مكان واحد. جدّد لكل العائلة معاً.")}</p></div>
    ${[ME, ...FAM].map((p) => { const docs = DOCS.filter((d) => d.owner === p.id).sort((a, b) => left(a.exp) - left(b.exp)); const worst = left(docs[0].exp); return `<section class="card" style="margin-bottom:12px"><div class="member">${avatar(p)}<div class="grow"><div style="font-weight:700;font-size:16px">${esc(pname(p))}</div><div class="small muted">${p.id === "me" ? L("You", "أنت") : esc(P(p.rel))}</div></div><span class="chip ${urg(worst).k}">${urgLabel(worst)}</span></div><div class="mem-docs">${docs.map((d) => docRow(d, false)).join("")}</div>${p.id !== "me" ? `<div style="padding:4px 16px 16px"><a class="btn soft block" href="#/apply?for=${p.id}">${IC("plus", 18)} ${L("Apply for " + p.name.split(" ")[0], "قدّم طلباً لـ" + p.ar.split(" ")[0])}</a></div>` : ""}</section>`; }).join("")}
    <button class="btn primary lg block" data-act="addfam">${IC("plus", 20)} ${L("Add family member", "أضف فرداً من العائلة")}</button>
    <div class="card pad" style="margin-top:14px"><div class="row">${ico("users", "gold")}<div class="grow"><b>${L("Family residence visa", "تأشيرة إقامة عائلية")}</b><div class="small muted">${L("Bring your spouse or children to Qatar. We prepare the file.", "أحضر زوجتك أو أبناءك إلى قطر. نجهّز الملف.")}</div></div><a class="btn sm ghost" href="#/apply/family-visa">${L("Start", "ابدأ")}</a></div></div>${foot()}`;
  }
  function addFamily() {
    openSheet(L("Add family member", "إضافة فرد من العائلة"), `<div class="upl" id="fam-scan"><div class="row">${ico("sparkle", "gold")}<div class="grow"><div class="t">${L("Scan their QID", "صوّر بطاقته")}</div><div class="s">${L("We fill the name and number.", "نعبّئ الاسم والرقم تلقائياً.")}</div></div><button class="btn sm soft" type="button" data-act="famocr">${L("Scan", "صوّر")}</button></div></div><form class="formgrid" id="famf" novalidate>${fldS("fname", L("Full name", "الاسم الكامل"), `<input class="input" name="fname" autocomplete="off" autofocus>`)}${fldS("frel", L("Relationship", "صلة القرابة"), `<select class="input" name="frel"><option value="Spouse|الزوج / الزوجة">${L("Spouse", "زوج / زوجة")}</option><option value="Son|الابن">${L("Son", "ابن")}</option><option value="Daughter|الابنة">${L("Daughter", "ابنة")}</option><option value="Parent|الوالد / الوالدة">${L("Parent", "والد / والدة")}</option></select>`)}${fldS("fqid", L("QID number", "رقم بطاقة الهوية"), `<input class="input" name="fqid" inputmode="numeric" maxlength="11" dir="ltr" style="text-align:start">`, L("11 digits", "11 رقماً"))}${fldS("fexp", L("QID expiry date", "تاريخ انتهاء البطاقة"), `<input class="input" type="date" name="fexp">`)}<button class="btn primary lg block" type="submit">${L("Add member", "إضافة")}</button></form>`);
  }
  const fldS = (k, label, inner, hint) => `<label class="field" data-k="${k}"><span>${label}</span>${inner}${hint ? `<span class="hint">${hint}</span>` : ""}<span class="err" role="alert"></span></label>`;

  /* ---------- Payments ---------- */
  function receipts() {
    const r = APPS.filter((a) => a.paid).map((a) => ({ ref: a.ref, svc: a.svc, pack: a.pack, when: a.opened, who: a.who, del: a.delivery, a }));
    PAST_PAY.forEach((p) => r.push({ ref: p.ref, svc: p.svc, when: p.when, who: "me", del: "door" }));
    return r.sort((x, y) => (x.when < y.when ? 1 : -1));
  }
  const rno = (ref) => "RC-" + ref.replace(/\D/g, "").padStart(6, "0");
  function vPay() {
    const rs = receipts(); const tot = rs.reduce((n, r) => n + totalFor(r.svc, r.del, r.pack).total, 0), gov = rs.reduce((n, r) => n + totalFor(r.svc, r.del, r.pack).gov, 0);
    return `<div class="page-h"><h1>${L("Payments", "المدفوعات")}</h1><p>${L("Every fee with its receipt. Our fee and the government fee are always separate.", "كل رسم مع إيصاله. رسومنا والرسوم الحكومية منفصلتان دائماً.")}</p></div>
    <div class="pay-sum"><div class="card"><div class="l">${L("Paid this year", "المدفوع هذا العام")}</div><div class="v">${M(tot)}</div></div><div class="card"><div class="l">${L("Government fees at cost", "رسوم حكومية بالتكلفة")}</div><div class="v">${M(gov)}</div></div></div>
    <div class="sec-h" style="margin-top:24px"><h2>${L("Receipts", "الإيصالات")}</h2></div><div class="card menu">${rs.map((r) => { const t = totalFor(r.svc, r.del, r.pack); return `<button class="rcpt" data-act="receipt" data-ref="${r.ref}">${ico("receipt", "ok")}<div class="grow"><div class="t">${esc(r.pack ? P(PACK(r.pack)) : sname(SVC(r.svc)))}</div><div class="s">${esc(pname(person(r.who)))} · ${D(r.when)}</div></div><div><div class="amt">${M(t.total)}</div><div class="tiny muted" style="text-align:end">${L("Paid", "مدفوع")}</div></div></button>`; }).join("")}</div>
    <div class="sec-h" style="margin-top:24px"><h2>${L("Payment method", "طريقة الدفع")}</h2></div><div class="cardvis" aria-label="Visa 4242"><div class="row" style="justify-content:space-between"><b style="letter-spacing:.1em">VISA</b><span class="tiny" style="opacity:.7">${L("Sample card", "بطاقة تجريبية")}</span></div><div><div class="mono" style="font-size:19px;letter-spacing:.14em" dir="ltr">•••• •••• •••• 4242</div><div class="tiny" style="opacity:.75;margin-top:6px">OMAR KHALIL · 08/29</div></div></div>${foot()}`;
  }
  function openReceipt(ref) {
    const r = receipts().find((x) => x.ref === ref); if (!r) return; const t = totalFor(r.svc, r.del, r.pack), s = SVC(r.svc);
    openSheet(L("Receipt", "الإيصال"), `<div class="paper receipt"><div class="row"><b class="grow">${rno(ref)}</b><span class="chip ok">${L("Paid", "مدفوع")}</span></div><div class="row"><span class="grow muted">${L("Date", "التاريخ")}</span><span>${D(r.when)}</span></div><div class="row"><span class="grow muted">${L("Service", "الخدمة")}</span><span style="text-align:end">${esc(r.pack ? P(PACK(r.pack)) : sname(s))}</span></div><div class="row"><span class="grow muted">${L("For", "لـ")}</span><span>${esc(pname(person(r.who)))}</span></div><div class="divider" style="margin:4px 0"></div><div class="row"><span class="grow">${L("Our fee", "رسوم خدمتنا")}</span><span>${M(t.fee)}</span></div>${t.disc ? `<div class="row" style="color:var(--ok)"><span class="grow">${L("Pack discount (sample)", "خصم الباقة (تجريبي)")}</span><span>- ${M(t.disc)}</span></div>` : ""}<div class="row"><span class="grow">${L("Government fee (at cost)", "الرسوم الحكومية (بالتكلفة)")} ${govTag(worstSt(t.lines.map((l) => l.id)))}</span><span>${M(t.gov)}</span></div>${t.del ? `<div class="row"><span class="grow">${L("Delivery", "التوصيل")}</span><span>${M(t.del)}</span></div>` : ""}<div class="divider" style="margin:4px 0"></div><div class="row"><b class="grow">${L("Total", "الإجمالي")}</b><b>${M(t.total)}</b></div></div><div class="row" style="padding:12px 14px;border-radius:12px;background:var(--bg-2)">${IC("file", 20)}<div class="grow small"><b>${L("Government receipt", "إيصال الجهة الحكومية")}</b><div class="muted">${esc(P(DATA.authorities[s.auth]))} · ${r.a && r.a.stage < 3 ? L("Attached once submitted", "يُرفق بعد التقديم") : L("Attached", "مرفق")}</div></div></div><div class="actions"><button class="btn primary" data-act="dl" data-ref="${ref}">${IC("download", 18)} ${L("Download PDF", "تنزيل PDF")}</button><button class="btn ghost" data-act="close">${L("Close", "إغلاق")}</button></div><p class="tiny muted">${L("Sample receipt for design purposes.", "إيصال تجريبي لأغراض التصميم.")}</p>`);
  }

  /* ---------- Messages ---------- */
  function msgHTML(m) {
    const txt = m.x !== undefined ? (isAr() ? m.xa || m.x : m.x) : isAr() ? m.ar : m.en;
    return `<div class="msg ${m.f}">${m.att ? `<div class="att">${IC("file", 18)}<span>${esc(m.att)}</span></div>` : ""}${txt ? esc(txt) : ""}<small>${m.t}</small></div>`;
  }
  const hhmm = () => new Date().toTimeString().slice(0, 5);
  function vChat() {
    const o = DATA.officers.find((x) => x.id === "o2");
    return `<div class="chat" style="margin-top:8px"><div class="chat-h">${avatar({ name: o.name, ar: o.ar, hue: o.hue })}<div class="grow"><b>${esc(isAr() ? o.ar : o.name)}</b><div class="small" style="color:var(--ok)">${L("Online. Usually replies in minutes (goal)", "متصل. يردّ عادةً خلال دقائق (هدفنا)")}</div></div><button class="btn whatsapp sm" data-act="wa" aria-label="WhatsApp">${IC("whatsapp", 16)}</button></div><div class="chat-b" id="chatb" role="log" aria-live="polite"><div class="day">${L("Today", "اليوم")}</div>${S.chat.map(msgHTML).join("")}</div><div class="chat-f"><div class="qr">${[[L("Where is my application?", "أين وصل طلبي؟"), "status"], [L("When will it be delivered?", "متى يصل التسليم؟"), "deliver"], [L("Change delivery address", "تغيير عنوان التوصيل"), "addr"]].map(([l, k]) => `<button data-act="qr" data-k="${k}">${l}</button>`).join("")}</div><form id="chatf" class="row" autocomplete="off"><button class="ibtn" type="button" data-act="attach" aria-label="${L("Attach a photo", "إرفاق صورة")}">${IC("upload", 20)}</button><input class="input" id="chati" placeholder="${L("Write a message", "اكتب رسالة")}" aria-label="${L("Message", "رسالة")}"><button class="btn primary icon" type="submit" aria-label="${L("Send", "إرسال")}"><span class="flip">${IC("arrow", 18)}</span></button></form></div></div>`;
  }
  function sendMsg(m, reply) {
    S.chat.push(m); const b = $("#chatb"); if (!b) return; b.insertAdjacentHTML("beforeend", msgHTML(m)); b.scrollTop = b.scrollHeight;
    if (reply) {
    b.insertAdjacentHTML("beforeend", `<div class="typing" id="typing"><i></i><i></i><i></i></div>`); b.scrollTop = b.scrollHeight;
    setTimeout(() => { const t = $("#typing"); if (t) t.remove(); const r = { f: "in", t: hhmm(), en: reply[0], ar: reply[1] }; S.chat.push(r); const bb = $("#chatb"); if (bb) { bb.insertAdjacentHTML("beforeend", msgHTML(r)); bb.scrollTop = bb.scrollHeight; } }, 1300);
    }
  }
  const cannedFor = (txt) => {
    const t = txt.toLowerCase();
    if (/status|where|وين|أين|حالة|طلب/.test(t)) return ["Nadia's QID renewal is at the authority, expected in 3 days. Adam's health card is out for delivery today.", "تجديد إقامة نادية لدى الجهة والمتوقع بعد 3 أيام. البطاقة الصحية لآدم في الطريق إليك اليوم."];
    if (/deliver|توصيل|يصل|متى/.test(t)) return ["Adam's card arrives today between 2 and 4 pm. Please keep the delivery code ready.", "تصل بطاقة آدم اليوم بين 2 و4 عصراً. جهّز رمز الاستلام من فضلك."];
    if (/address|عنوان/.test(t)) return ["Sure. Send the new address or your location pin and I will update the courier.", "بالتأكيد. أرسل العنوان الجديد أو موقعك وسأبلّغ المندوب."];
    return ["Thanks, got it. I will check and come back to you shortly.", "شكراً، وصلتني رسالتك. سأتحقق وأعود إليك قريباً."];
  };

  /* ---------- Profile ---------- */
  function vProfile() {
    const th = document.documentElement.getAttribute("data-theme") || "auto";
    const row = (k, ic, ti, su) => `<div class="setrow">${ico(ic, "", 18)}<div class="grow"><div class="t">${ti}</div>${su ? `<div class="s">${su}</div>` : ""}</div><button class="sw" role="switch" aria-checked="${S.notifOn[k]}" aria-label="${ti}" data-act="chan" data-k="${k}"></button></div>`;
    return `<div class="page-h"><h1>${L("Profile and settings", "الحساب والإعدادات")}</h1></div>
    <section class="card prof">${avatar(ME, "lg")}<div class="grow"><div style="font-weight:750;font-size:19px">${esc(pname(ME))}</div><div class="small muted" dir="ltr" style="text-align:start">+974 ${ME.phone}</div><span class="chip ok" style="margin-top:6px">${L("Phone verified", "الجوال موثّق")}</span></div><button class="btn sm ghost" data-act="editprof">${L("Edit", "تعديل")}</button></section>
    <div class="sec-h" style="margin-top:24px"><h2>${L("Reminders", "التذكيرات")}</h2></div><div class="card menu">${row("whatsapp", "whatsapp", "WhatsApp", L("Status updates and expiry alerts", "تحديثات الحالة وتنبيهات الانتهاء"))}${row("sms", "phone", L("SMS", "رسائل SMS"), L("Backup if WhatsApp is unavailable", "احتياطي إن تعذّر واتساب"))}${row("email", "mail", L("E-mail", "البريد الإلكتروني"), esc(ME.email))}<div class="setrow" style="display:block"><div class="t" style="margin-bottom:8px">${L("Alert me before expiry", "نبّهني قبل الانتهاء")}</div><div class="lead">${[90, 60, 30, 7].map((n) => `<button aria-pressed="${S.lead[n]}" data-act="glead" data-n="${n}">${N(n)} ${L("days", "يوماً")}</button>`).join("")}</div></div></div>
    <div class="sec-h" style="margin-top:24px"><h2>${L("Appearance and language", "المظهر واللغة")}</h2></div><div class="card pad" style="display:grid;gap:14px"><div><div class="small" style="font-weight:600;margin-bottom:6px">${L("Language", "اللغة")}</div><div class="seg">${[["en", "English"], ["ar", "العربية"]].map(([k, l]) => `<button aria-pressed="${I18.lang === k}" data-act="setlang" data-v="${k}">${l}</button>`).join("")}</div><div class="chips" style="margin-top:10px"><span class="tiny muted">${L("Coming soon:", "قريباً:")}</span>${["हिन्दी", "اردو", "മലയാളം", "Tagalog", "বাংলা"].map((x) => `<span class="chip plain">${x}</span>`).join("")}</div></div><div><div class="small" style="font-weight:600;margin-bottom:6px">${L("Theme", "المظهر")}</div><div class="seg">${[["auto", L("Auto", "تلقائي")], ["light", L("Light", "فاتح")], ["dark", L("Dark", "داكن")]].map(([k, l]) => `<button aria-pressed="${th === k}" data-act="settheme" data-v="${k}">${l}</button>`).join("")}</div></div></div>
    <div class="sec-h" style="margin-top:24px"><h2>${L("Privacy and security", "الخصوصية والأمان")}</h2></div><div class="card pad" style="display:grid;gap:10px"><div class="row">${IC("lock", 20)}<div class="grow small">${L("Documents are encrypted and shared only with the authority handling your application. We follow Qatar's personal data protection rules to the best of our ability.", "المستندات مشفّرة ولا تُشارك إلا مع الجهة التي تعالج طلبك. نلتزم بقواعد حماية البيانات الشخصية في قطر قدر استطاعتنا.")}</div></div><div class="actions"><button class="btn ghost" data-act="dlmydata">${IC("download", 18)} ${L("Download my data", "تنزيل بياناتي")}</button><button class="btn ghost" data-act="signout">${L("Sign out", "تسجيل الخروج")}</button></div></div>${foot()}`;
  }
  function editProfile() {
    openSheet(L("Edit profile", "تعديل الحساب"), `<form class="formgrid" id="proff" novalidate>${fldS("pname", L("Full name", "الاسم الكامل"), `<input class="input" name="pname" value="${esc(ME.name)}" autofocus>`)}${fldS("pemail", L("E-mail", "البريد الإلكتروني"), `<input class="input" name="pemail" type="email" value="${esc(ME.email)}" dir="ltr" style="text-align:start">`)}${fldS("paddr", L("Delivery address", "عنوان التوصيل"), `<input class="input" name="paddr" value="${esc(P(ME.addr))}">`)}<button class="btn primary lg block" type="submit">${L("Save", "حفظ")}</button></form>`);
  }

  /* ---------- Start (signed out) ---------- */
  function renderStart(step) {
    step = step || "phone"; const a = $("#app"); a.className = "start";
    const card = step === "phone" ? `<h2>${L("Sign in or sign up", "تسجيل الدخول أو إنشاء حساب")}</h2><p class="small muted" style="margin-bottom:16px">${L("Enter your mobile number. We send a code on WhatsApp.", "أدخل رقم جوالك. نرسل لك رمزاً عبر واتساب.")}</p><form id="phf" class="stack" novalidate><label class="field"><span>${L("Mobile number", "رقم الجوال")}</span><div class="phone-f"><select class="input" aria-label="${L("Country code", "رمز الدولة")}"><option>+974 QA</option><option>+971 AE</option><option>+966 SA</option><option>+91 IN</option></select><input class="input" id="ph" inputmode="tel" autocomplete="tel" placeholder="5512 7741" value="5512 7741" autofocus></div><span class="err" role="alert" id="pherr" style="color:var(--bad);font-size:12.5px;font-weight:600"></span></label><button class="btn primary lg block" type="submit">${L("Send me a code", "أرسل لي الرمز")}</button></form><div class="divider"></div><div class="small muted" style="text-align:center">${L("This is a design sample. No real code is sent.", "هذا تصميم تجريبي. لا يُرسل رمز حقيقي.")}</div>` : `<h2>${L("Enter the code", "أدخل الرمز")}</h2><p class="small muted" style="margin-bottom:18px">${L("We sent a 4 digit code to +974 5512 7741 on WhatsApp.", "أرسلنا رمزاً من 4 أرقام إلى +974 5512 7741 عبر واتساب.")}</p><form id="otpf" class="stack" novalidate><div class="otp" role="group" aria-label="${L("Code", "الرمز")}">${[0, 1, 2, 3].map((i) => `<input inputmode="numeric" maxlength="1" aria-label="${i + 1}" data-i="${i}" ${i === 0 ? "autofocus" : ""}>`).join("")}</div><span class="err" role="alert" id="oerr" style="color:var(--bad);font-size:12.5px;font-weight:600;text-align:center"></span><button class="btn primary lg block" type="submit">${L("Continue", "متابعة")}</button><button class="linkish" type="button" data-act="fillotp">${L("Fill the sample code (1234)", "تعبئة الرمز التجريبي (1234)")}</button></form>`;
    a.innerHTML = `<section class="start-hero">${skyline}<div class="top-r">${logo()}<div class="row" style="gap:4px"><button class="ibtn lang" data-act="lang" style="width:auto">${isAr() ? "English" : "العربية"}</button></div></div><h1>${L("Your government services, one tap away.", "خدماتك الحكومية، بلمسة واحدة.")}</h1><p>${L("Renew your QID, health card and licence from your phone. We handle the queues. You follow every step.", "جدّد هويتك وبطاقتك الصحية ورخصتك من هاتفك. نحن نتولى المراجعات وأنت تتابع كل خطوة.")}</p></section><div class="start-side"><div class="start-in"><section class="card raised start-card">${card}</section><div class="feat">${[["clock", L("Track every step", "تابع كل خطوة"), L("A clear timeline and expected date.", "جدول واضح وتاريخ متوقع.")], ["bell", L("Never miss an expiry", "لا تفوّت أي تجديد"), L("Alerts at 90, 60, 30 and 7 days.", "تنبيهات قبل 90 و60 و30 و7 أيام.")], ["truck", L("Delivered to your door", "نوصلها إلى بابك"), L("Cards come to you, with a delivery code.", "تصلك البطاقات مع رمز استلام.")]].map(([i, t, s]) => `<div class="r">${ico(i, "")}<div><b>${t}</b><span>${s}</span></div></div>`).join("")}<p class="tiny muted">${esc(P(DATA.brand.disclaimer))}</p></div></div></div>`;
    if (step === "otp") { const first = $(".otp input"); first && first.focus(); } else { const ph = $("#ph"); ph && ph.focus({ preventScroll: true }); }
  }

  /* ---------- actions ---------- */
  const ACT = {
    close: () => closeSheet(),
    lang: () => I18.set(isAr() ? "en" : "ar"),
    theme: () => { const r = document.documentElement; const cur = r.getAttribute("data-theme"); const dark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; r.setAttribute("data-theme", dark ? "light" : "dark"); renderTop(parse().seg); },
    back: () => { const { seg } = parse(); if (seg[0] === "applications" && seg[1]) location.hash = "#/applications"; else if (history.length > 1) history.back(); else location.hash = "#/"; },
    goto: (el) => { location.hash = "#" + el.dataset.to; },
    "switch": () => openSheet(L("One account, every view", "حساب واحد، كل الواجهات"), `<p class="small muted" style="margin-top:-6px">${L("Demo: jump between the apps of the ProQatar suite.", "عرض تجريبي: تنقّل بين تطبيقات برو قطر.")}</p><div class="card menu" style="box-shadow:none">${[["client.html", "building", L("Company dashboard", "لوحة الشركة"), L("Employees, renewals, billing", "الموظفون والتجديدات والفواتير"), false], ["personal.html", "user", L("My personal dashboard", "لوحتي الشخصية"), L("You are here", "أنت هنا"), true], ["admin.html", "shield", L("Staff admin", "لوحة الموظفين"), L("Queues, ledger, clients", "الطلبات والحسابات والعملاء"), false], ["index.html", "globe", L("Public website", "الموقع العام"), L("Services and pricing", "الخدمات والأسعار"), false]].map(([h, i, t, sub, cur]) => `<a class="rcpt" href="${h}" ${cur ? 'aria-current="page"' : ""} style="text-decoration:none">${ico(i, cur ? "gold" : "", 20)}<div class="grow"><div class="t">${t}</div><div class="s">${sub}</div></div>${cur ? `<span class="chip ok">${L("Current", "الحالي")}</span>` : `<span class="flip">${IC("chevron-right", 18)}</span>`}</a>`).join("")}</div>`),
    wa: () => toast(L("Opening WhatsApp (simulated)", "فتح واتساب (محاكاة)")),
    call: () => toast(L("Calling the courier (simulated)", "الاتصال بالمندوب (محاكاة)")),
    bell: () => { S.notif = false; renderTop(parse().seg); const ns = [{ tone: "ok", en: "Adam's health card is out for delivery. Code: 4821", ar: "البطاقة الصحية لآدم في الطريق إليك. الرمز: 4821", w: L("11:20", "11:20") }, { tone: "warn", en: "Your driving licence needs the eye test certificate", ar: "رخصة القيادة تحتاج شهادة فحص النظر", w: L("Today", "اليوم") }, { tone: "bad", en: "Adam's health card expires in 5 days (new card on its way)", ar: "تنتهي البطاقة الصحية لآدم بعد 5 أيام (البطاقة الجديدة في الطريق)", w: L("Today", "اليوم") }, { tone: "info", en: "Nadia's renewal was submitted to the authority", ar: "تم تقديم طلب تجديد نادية للجهة", w: L("Yesterday", "أمس") }, { tone: "ok", en: "Receipt for your vehicle registration is ready", ar: "إيصال تجديد استمارة المركبة جاهز", w: L("22 days ago", "قبل 22 يوماً") }];
    openSheet(L("Notifications", "الإشعارات"), `<div class="nlist">${ns.map((n) => `<div class="nitem">${ico({ ok: "check-circle", warn: "alert", bad: "alert", info: "clock" }[n.tone], n.tone, 18)}<div class="grow"><div>${esc(isAr() ? n.ar : n.en)}</div><div class="w">${n.w}</div></div></div>`).join("")}</div>`); },
    more: () => openSheet(L("More", "المزيد"), `<div class="card menu" style="box-shadow:none">${NAV.filter((n) => MORE.includes(n.k)).map((n) => `<a class="rcpt" href="#${n.r}" data-act="close" style="text-decoration:none">${ico(n.i, "", 20)}<div class="grow"><div class="t">${L(n.en, n.ar)}</div></div>${badgeOf(n.k) ? `<i class="badge inl">${N(badgeOf(n.k))}</i>` : ""}<span class="flip">${IC("chevron-right", 18)}</span></a>`).join("")}</div><div class="row"><button class="btn whatsapp grow" data-act="wa">${IC("whatsapp", 18)} ${L("Chat on WhatsApp", "تحدّث عبر واتساب")}</button></div>`),
    afilter: (el) => { vApps.f = el.dataset.v; view().innerHTML = vApps(); },
    dwho: (el) => { vDocs.f = el.dataset.v; view().innerHTML = vDocs(); },
    rwho: (el) => { S.radarWho = el.dataset.v; $("#radar-card").innerHTML = radarBlock(); },
    rdot: (el) => { const d = DOCS.find((x) => x.id === el.dataset.id); openDoc(d); },
    doc: (el) => openDoc(DOCS.find((x) => x.id === el.dataset.id)),
    renew: (el) => { const d = DOCS.find((x) => x.id === el.dataset.id); const k = KIND[d.kind]; if (!k.svc) { ACT.askpro(el); return; } closeSheet(true); location.hash = "#/apply/" + k.svc + "?for=" + d.owner; },
    askpro: () => { closeSheet(true); location.hash = "#/messages"; setTimeout(() => { const i = $("#chati"); if (i) { i.value = L("Hello, please help me renew my passport.", "مرحباً، أحتاج مساعدة في تجديد جواز سفري."); } }, 400); },
    remind: (el) => { const d = DOCS.find((x) => x.id === el.dataset.id); toast(L("Done. We will remind you before " + P(KIND[d.kind]) + " expires.", "تم. سنذكّرك قبل انتهاء " + P(KIND[d.kind]) + ".")); },
    lead: (el) => { const id = el.dataset.id, n = el.dataset.n; S.remind[id] = S.remind[id] || {}; const cur = S.remind[id][n] !== undefined ? S.remind[id][n] : S.lead[n]; S.remind[id][n] = !cur; el.setAttribute("aria-pressed", !cur); toast(!cur ? L("Reminder on", "تم تفعيل التذكير") : L("Reminder off", "تم إيقاف التذكير")); },
    glead: (el) => { const n = el.dataset.n; S.lead[n] = !S.lead[n]; el.setAttribute("aria-pressed", S.lead[n]); },
    chan: (el) => { const k = el.dataset.k; S.notifOn[k] = !S.notifOn[k]; el.setAttribute("aria-checked", S.notifOn[k]); toast(S.notifOn[k] ? L("Channel on", "تم التفعيل") : L("Channel off", "تم الإيقاف")); },
    ics: () => {
    const rows = DOCS.map((d) => { const ds = d.exp.replace(/-/g, ""); return `BEGIN:VEVENT\r\nUID:${d.id}@proqatar.example\r\nDTSTAMP:${ds}T080000Z\r\nDTSTART;VALUE=DATE:${ds}\r\nSUMMARY:${P(KIND[d.kind])} (${person(d.owner).name}) expires\r\nEND:VEVENT`; }).join("\r\n");
    const blob = new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ProQatar//EN\r\n${rows}\r\nEND:VCALENDAR`], { type: "text/calendar" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "my-expiry-dates.ics"; document.body.appendChild(a); a.click(); a.remove(); toast(L("Calendar file downloaded", "تم تنزيل ملف التقويم"));
    },
    updoc: (el) => { const d = DOCS.find((x) => x.id === el.dataset.id); toast(L("Copy of " + P(KIND[d.kind]) + " uploaded (simulated)", "تم رفع نسخة من " + P(KIND[d.kind]) + " (محاكاة)")); },
    upmiss: (el) => { const q = REQS.find((x) => x.ref === el.dataset.ref && x.st === "requested"); if (q) { openUploadSheet(q.id); return; } const a = APPS.find((x) => x.ref === el.dataset.ref); const box = $("#upl-miss"); box.innerHTML = `<div class="row"><div class="grow"><div class="t">${esc(dname(a.missing[0]))}</div><div class="s">${L("Uploading", "جارٍ الرفع")}...</div></div></div><div class="prog"><i style="width:10%" id="pg"></i></div>`; let p = 10; const iv = setInterval(() => { p += 25; const g = $("#pg"); if (g) g.style.width = Math.min(p, 100) + "%"; if (p >= 100) { clearInterval(iv); a.missing = null; a.status = "in-progress"; a.stage = 3; toast(L("Received. We submit your application now.", "استلمنا المستند. سنقدّم طلبك الآن.")); render(false); } }, 260); },
    receipt: (el) => openReceipt(el.dataset.ref),
    dl: (el) => { const ref = el.dataset.ref; const blob = new Blob([`ProQatar sample receipt ${rno(ref)}\nNot a real receipt.`], { type: "text/plain" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = rno(ref) + ".txt"; document.body.appendChild(a); a.click(); a.remove(); toast(L("Receipt downloaded", "تم تنزيل الإيصال")); },
    rate: (el) => { const a = APPS.find((x) => x.ref === el.dataset.ref); a.rating = +el.dataset.n; toast(L("Thank you for rating us", "شكراً لتقييمك")); render(false); },
    addfam: addFamily,
    famocr: () => { const box = $("#fam-scan"); box.classList.add("scanning"); box.innerHTML = `<div class="scan"><div class="id"><b>QATAR ID</b><i style="width:70%"></i><i style="width:50%"></i><div class="ph"></div></div></div>`; setTimeout(() => { box.className = "upl done"; box.innerHTML = `<div class="row">${ico("check-circle", "ok")}<div class="grow"><div class="t">${L("We read the QID", "قرأنا البطاقة")}</div><div class="s">${L("Check the details below.", "تحقق من البيانات أدناه.")}</div></div></div>`; const f = $("#famf"); f.fname.value = "Sara Khalil"; f.fqid.value = "30811223344"; f.fexp.value = iso(260); f.fname.classList.add("ocr-filled"); f.fqid.classList.add("ocr-filled"); f.fexp.classList.add("ocr-filled"); }, 1600); },
    editprof: editProfile,
    setlang: (el) => I18.set(el.dataset.v),
    settheme: (el) => { const v = el.dataset.v; if (v === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", v); render(false); },
    dlmydata: () => toast(L("We will e-mail your data export within 24 hours (simulated)", "سنرسل نسخة بياناتك بالبريد خلال 24 ساعة (محاكاة)")),
    signout: () => { S.signed = false; location.hash = "#/start"; },
    qr: (el) => { const k = el.dataset.k; const txt = { status: L("Where is my application?", "أين وصل طلبي؟"), deliver: L("When will it be delivered?", "متى يصل التسليم؟"), addr: L("Change delivery address", "تغيير عنوان التوصيل") }[k]; sendMsg({ f: "out", x: txt, t: hhmm() }, cannedFor(txt + " " + k)); },
    attach: () => sendMsg({ f: "out", att: "eye-test-certificate.jpg", x: "", t: hhmm() }, ["Received the eye test certificate. I'm adding it to your driving licence application now.", "استلمت شهادة فحص النظر. أضفها الآن إلى طلب رخصة القيادة."]),
    fillotp: () => { $$(".otp input").forEach((x, i) => (x.value = "1234"[i])); },
    /* wizard */
    pick: (el) => { newWizard(el.dataset.id, el.dataset.who || "me"); history.replaceState(null, "", "#/apply/" + el.dataset.id); wizRefresh(); window.scrollTo(0, 0); },
    pickpack: (el) => { const b = PACK(el.dataset.id); newWizard(b.main, "me", b.id); history.replaceState(null, "", "#/apply/pack:" + b.id); wizRefresh(); window.scrollTo(0, 0); },
    fav: (el) => { const id = el.dataset.id; const i = S.favs.indexOf(id); if (i < 0) { S.favs.push(id); toast(L("Saved to favourites", "تم الحفظ في المفضلة")); } else S.favs.splice(i, 1); if (S.br.view === "saved") $("#svc-results").innerHTML = svcResults(); else el.classList.toggle("on", i < 0), el.setAttribute("aria-pressed", i < 0); const tab = $('[data-act="wview"][data-v="saved"]'); if (tab) tab.textContent = L("Saved", "المفضلة") + " (" + N(S.favs.length) + ")"; $$('.svcw .fav[data-id="' + id + '"]').forEach((b) => { b.classList.toggle("on", i < 0); b.setAttribute("aria-pressed", i < 0); }); },
    wview: (el) => { S.br.view = el.dataset.v; wizRefresh(); },
    wcat: (el) => { S.br.cat = el.dataset.v; wizRefresh(); },
    wfilter: (el) => { S.br[el.dataset.k] = !S.br[el.dataset.k]; wizRefresh(); },
    wclear: () => { S.br.cat = "all"; S.br.pop = S.br.fast = false; S.br.auth = ""; W.q = ""; wizRefresh(); },
    wall: () => { S.br.all = !S.br.all; $("#svc-results").innerHTML = svcResults(); },
    phase: (el) => { S.phase = el.dataset.id; const box = $("#svc-results"); if (box && S.br.view === "journey") box.innerHTML = journeyBlock(true); else { const h = $("#home-journey"); if (h) h.innerHTML = journeyBlock(false); } },
    wback: () => { if (W.step === 1) { W.svc = null; W.pack = null; W.step = 0; history.replaceState(null, "", "#/apply"); } else W.step--; wizRefresh(); window.scrollTo(0, 0); },
    sign: (el) => openSign(el.dataset.who),
    cam: (el) => startPick(el.dataset.id, true),
    pickfile: (el) => startPick(el.dataset.id, false),
    sampleup: (el) => { UP.target = el.dataset.id; runReqUpload(REQS.find((x) => x.id === el.dataset.id), "sample-scan.jpg", 412000); },
    upnow: (el) => { const u = UPDS.find((x) => x.id === el.dataset.u); if (u) { u.read = true; refreshBadges(); } openUploadSheet(el.dataset.id); },
    uread: (el) => { UPDS.find((x) => x.id === el.dataset.u).read = true; toast(L("Marked as read", "تم التعليم كمقروء")); render(false); refreshBadges(); },
    rqf: (el) => { vRequests.f = el.dataset.v; view().innerHTML = vRequests(); },
    uf: (el) => { vUpdates.f = el.dataset.v; view().innerHTML = vUpdates(); },
    wnext: () => {
    if (W.step === 3 && !S.poa[W.who]) { openSign(W.who); return; }
    if (W.step === 1 && !validateDetails()) { wizRefresh(); const e = $(".field.invalid .input"); if (e) e.focus(); return; }
    if (W.step === 4) { if (!validateCard()) { wizRefresh(); const e = $(".field.invalid .input"); if (e) e.focus(); return; } finishPay(); return; }
    W.step++; wizRefresh(); window.scrollTo(0, 0);
    },
    "goto-step": (el) => { W.step = +el.dataset.s; wizRefresh(); window.scrollTo(0, 0); },
    ocr: runOcr,
    upfile: (el) => runUpload(+el.dataset.i),
    rmfile: (el) => { delete W.files[+el.dataset.i]; refreshDocs(); },
    deliv: (el) => { W.delivery = el.dataset.v; wizRefresh(); },
    paym: (el) => { W.pay = el.dataset.v; W.errs = {}; wizRefresh(); },
  };
  function openDoc(d) {
    const dl = left(d.exp), u = urg(dl), k = KIND[d.kind], p = person(d.owner), act = activeFor(d);
    openSheet(P(k), `<div class="row">${idc(d.kind)}<div class="grow"><b>${esc(pname(p))}</b><div class="small muted mono" dir="ltr" style="text-align:start">${esc(d.no)}</div></div>${daysBadge(dl)}</div><div class="banner ${u.k === "ok" ? "ok" : u.k === "info" ? "info" : u.k === "bad" ? "bad" : ""}" style="margin:0"><span class="ic">${IC(u.k === "ok" ? "check-circle" : "alert", 22)}</span><div class="grow"><b>${esc(daysTxt(dl))}</b><span>${L("Expires", "تنتهي")} ${D(d.exp)}</span></div></div><div class="actions">${act ? `<a class="btn soft" href="#/applications/${act.ref}" data-act="close">${L("Track renewal", "تابع التجديد")}</a>` : `<button class="btn primary" data-act="renew" data-id="${d.id}">${IC("refresh", 18)} ${L("Renew now", "جدّد الآن")}</button>`}<button class="btn ghost" data-act="remind" data-id="${d.id}">${IC("bell", 18)} ${L("Remind me", "ذكّرني")}</button></div>`);
  }
  document.addEventListener("click", (e) => {
    if (e.target.matches("[data-ov]")) { closeSheet(); return; }
    const el = e.target.closest("[data-act]"); if (!el) return; const fn = ACT[el.dataset.act]; if (fn) { if (el.tagName === "A" && el.dataset.act !== "close") e.preventDefault(); fn(el, e); }
  });
  document.addEventListener("change", (e) => { if (e.target.id === "fileIn" || e.target.id === "camIn") { closeSheet(true); gotFile(e.target.files[0]); } });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "wq") { W.q = t.value; if (S.br.view === "journey" && t.value) S.br.view = "browse"; if (S.br.view !== "journey") { const r = $("#svc-results"); if (r) r.innerHTML = svcResults(); else { const pos = t.selectionStart; $("#wiz-body").innerHTML = wizService(); const n = $("#wq"); n.focus(); n.setSelectionRange(pos, pos); } } else { const pos = t.selectionStart; $("#wiz-body").innerHTML = wizService(); const n = $("#wq"); n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.name === "sname") { const pv = $("#sigprev"); if (pv) pv.textContent = t.value || "\u00a0"; return; }
    if (t.id === "wauth") { S.br.auth = t.value; $("#svc-results").innerHTML = svcResults(); return; }
    if (t.dataset.f && W) { W.f[t.dataset.f] = t.value; if (t.dataset.f === "who") { W.who = t.value; const p = person(W.who); W.f.name = p.name; W.f.qid = p.qid; W.ocr = null; wizRefresh(); } else if (W.errs[t.dataset.f]) { delete W.errs[t.dataset.f]; t.closest(".field").classList.remove("invalid"); } }
    if (t.dataset.c && W) { if (t.dataset.c === "num") { t.value = t.value.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim(); } if (t.dataset.c === "exp") { let v = t.value.replace(/\D/g, "").slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + "/" + v.slice(2); t.value = v; } W.card[t.dataset.c] = t.value; }
    if (t.closest(".otp")) { t.value = t.value.replace(/\D/g, ""); const i = +t.dataset.i; if (t.value && i < 3) $$(".otp input")[i + 1].focus(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && e.target.closest && e.target.closest(".otp") && !e.target.value) { const i = +e.target.dataset.i; if (i > 0) $$(".otp input")[i - 1].focus(); }
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".rdot")) { e.preventDefault(); ACT.rdot(e.target); }
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault(); const f = e.target;
    if (f.id === "phf") { const v = $("#ph").value.replace(/\s/g, ""); if (!/^\d{8}$/.test(v)) { $("#pherr").textContent = L("Enter an 8 digit Qatar mobile number", "أدخل رقم جوال قطري من 8 أرقام"); return; } const bt = $("button[type=submit]", f); bt.disabled = true; bt.innerHTML = `<span class="spin"></span> ${L("Sending...", "جارٍ الإرسال...")}`; setTimeout(() => renderStart("otp"), 650); }
    else if (f.id === "otpf") { const v = $$(".otp input").map((x) => x.value).join(""); if (v.length < 4) { $("#oerr").textContent = L("Enter the 4 digit code", "أدخل الرمز المكوّن من 4 أرقام"); return; } const bt = $("button[type=submit]", f); bt.disabled = true; bt.innerHTML = `<span class="spin"></span> ${L("Checking...", "جارٍ التحقق...")}`; setTimeout(() => { S.signed = true; location.hash = "#/"; toast(L("Welcome back, Omar", "أهلاً بعودتك يا عمر")); }, 600); }
    else if (f.id === "signf") {
    let ok = true; const set = (k, m) => { const fl = $(`[data-k="${k}"]`, f); fl.classList.toggle("invalid", !!m); $(".err", fl).textContent = m || ""; if (m) ok = false; };
    set("sname", f.sname.value.trim().length < 3 ? L("Type your full name", "اكتب اسمك الكامل") : ""); set("sagree", f.sagree.checked ? "" : L("Please tick to confirm", "يرجى وضع علامة للتأكيد")); if (!ok) { const bad = $(".invalid input", f); bad && bad.focus(); return; }
    S.poa[f.dataset.who] = { date: iso(0), until: iso(365) }; closeSheet(true); if (W && W.step === 3 && parse().seg[0] === "apply") wizRefresh(); else render(false); toast(L("Authorisation signed. Thank you.", "تم توقيع التفويض. شكراً لك."));
    } else if (f.id === "chatf") { const i = $("#chati"); const v = i.value.trim(); if (!v) return; i.value = ""; sendMsg({ f: "out", x: v, t: hhmm() }, cannedFor(v)); }
    else if (f.id === "famf") {
    let ok = true; const set = (k, m) => { const fl = $(`[data-k="${k}"]`, f); fl.classList.toggle("invalid", !!m); $(".err", fl).textContent = m || ""; if (m) ok = false; };
    set("fname", f.fname.value.trim().length < 3 ? L("Enter the full name", "أدخل الاسم الكامل") : ""); set("fqid", /^\d{11}$/.test(f.fqid.value) ? "" : L("The QID has 11 digits", "رقم الهوية يتكوّن من 11 رقماً")); set("fexp", f.fexp.value ? "" : L("Choose the expiry date", "اختر تاريخ الانتهاء")); if (!ok) { const bad = $(".invalid .input", f); bad && bad.focus(); return; }
    const [ren, rar] = f.frel.value.split("|"); const id = "f" + (FAM.length + 1); const nm = f.fname.value.trim(); FAM.push({ id, name: nm, ar: nm, rel: { en: ren, ar: rar }, hue: 280, qid: f.fqid.value }); DOCS.push(dc("d" + (DOCS.length + 1), id, "qid", f.fqid.value.slice(0, 4) + "•••••" + f.fqid.value.slice(-2), left(f.fexp.value))); DOCS[DOCS.length - 1].exp = f.fexp.value; closeSheet(true); render(false); toast(L(nm + " was added", "تمت إضافة " + nm));
    } else if (f.id === "proff") {
    let ok = true; const set = (k, m) => { const fl = $(`[data-k="${k}"]`, f); fl.classList.toggle("invalid", !!m); $(".err", fl).textContent = m || ""; if (m) ok = false; };
    set("pname", f.pname.value.trim().length < 3 ? L("Enter your name", "أدخل اسمك") : ""); set("pemail", /^\S+@\S+\.\S+$/.test(f.pemail.value) ? "" : L("Enter a valid e-mail", "أدخل بريداً إلكترونياً صحيحاً")); if (!ok) return;
    ME.name = f.pname.value.trim(); ME.ar = ME.name; ME.email = f.pemail.value; closeSheet(true); render(false); toast(L("Profile saved", "تم حفظ الحساب"));
    } else if (f.id === "detf" || f.id === "cardf") ACT.wnext();
  });

  /* ---------- boot ---------- */
  function boot() { window.__ready = true; render(false); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
