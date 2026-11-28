/* ProQatar public website. Vanilla JS. Everything is rendered from PRO.* (data.js + catalog.js) and re-rendered on language change.
   All prices are SAMPLE / INDICATIVE. Nothing is submitted anywhere: forms validate and show a toast. */
(function () {
  "use strict";
  const P = window.PRO, I = window.PRO_I18N, ICON = window.PRO_ICON;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const isAr = () => I.lang === "ar";
  const L = (en, ar) => (isAr() ? ar : en);
  const pk = I.pick, N = I.num, M = I.money;
  const ic = (n, s) => ICON(n, s || 18);
  const arrow = (s) => '<span class="flip">' + ic("arrow", s || 16) + "</span>";
  const chev = () => '<span class="flip">' + ic("chevron-right", 16) + "</span>";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const WA = "https://wa.me/" + String(P.brand.whatsapp).replace(/\D/g, "");
  const LOGO = '<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#6a0f2c"/><path d="M11 30V19a9 9 0 0 1 18 0v11" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><path d="M15.6 21.4l3.3 3.3 5.7-6.2" fill="none" stroke="#c9a24b" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="6.4" r="1.7" fill="#e5cf93"/></svg>';

  /* ---------- catalogue helpers ---------- */
  const SHORT = {
    company: ["Company formation", "تأسيس الشركات"], licences: ["Licences and permits", "التراخيص والتصاريح"], tax: ["Tax and finance", "الضرائب والمالية"],
    labour: ["Labour and hiring", "العمل والتوظيف"], residence: ["Residence and visas", "الإقامة والتأشيرات"], health: ["Health and medical", "الصحة والفحوص"],
    documents: ["Documents and legal", "المستندات والقانونية"], vehicles: ["Driving and vehicles", "القيادة والمركبات"], property: ["Property and utilities", "العقارات والخدمات"], support: ["PRO support", "الدعم والامتثال"],
  };
  const catName = (id) => L(SHORT[id][0], SHORT[id][1]);
  const GOVK = { company: 1.6, licences: 1.8, tax: 0.3, labour: 1.0, residence: 0.9, health: 0.6, documents: 0.5, vehicles: 0.8, property: 0.5, support: 0 };
  // sample government fee estimate (always charged at cost in real life)
  const gov = (s) => (s.auth === "PRO" ? 0 : Math.round((s.fee * (GOVK[s.cat] || 0.5)) / 10) * 10);
  const EMP = new Set(["work-visa", "contract-auth", "contract-amend", "transfer", "noc", "cancel-wp", "eosb", "absconding", "recruit", "labour-case", "salary-cert"]);
  const MON = new Set(["annual-pro", "doc-control", "on-site"]);
  const unitOf = (s) => (s.cat === "vehicles" && s.co && (s.id.indexOf("veh-") === 0 || s.id === "fines" || s.id === "fleet-renew") ? "veh" : MON.has(s.id) ? "mo" : s.cat === "residence" || s.cat === "health" || EMP.has(s.id) ? "emp" : "one");
  const BUNIT = { hire: "emp", "renew-emp": "emp", exit: "emp", fleet: "veh" };
  const unitLbl = (u) => ({ emp: L("per employee", "لكل موظف"), veh: L("per vehicle", "لكل مركبة"), mo: L("per month", "شهرياً"), one: L("one-off", "مرة واحدة") }[u]);
  // government fee status note: reads s.govStatus / s.govFeeStatus / s.feeStatus when the catalogue provides it, otherwise "indicative"
  const FS = { verified: ["Verified", "موثّقة"], indicative: ["Indicative", "إرشادية"], tbc: ["To be confirmed", "قيد التأكيد"] };
  const feeSt = (s) => { if (s.auth === "PRO") return "verified"; const v = String(s.govStatus || s.govFeeStatus || s.feeStatus || "indicative").toLowerCase(); return v.indexOf("verif") === 0 ? "verified" : v.indexOf("tbc") === 0 || v.indexOf("confirm") > -1 ? "tbc" : "indicative"; };
  const stChip = (k) => '<span class="fs fs-' + k + '">' + L(FS[k][0], FS[k][1]) + "</span>";
  const aggSt = (list) => (list.some((k) => k === "tbc") ? "tbc" : list.length && list.every((k) => k === "verified") ? "verified" : "indicative");
  const svcName = (s) => (isAr() ? s.ar : s.en);
  const authName = (c) => pk(P.authorities[c]) || c;
  const authLabel = (c) => (c === "PRO" ? "ProQatar" : c);
  function dayWord(n) { return n === 1 ? "يوم" : n === 2 ? "يومان" : n <= 10 ? "أيام" : "يوماً"; }
  function durTxt(s) {
    const a = s.days[0], b = s.days[1];
    if (!b) return L("Ongoing service", "خدمة مستمرة");
    if (a === b) return a === 1 ? L("1 working day", "يوم عمل واحد") : L(a + " working days", N(a) + " أيام عمل");
    return L(a + " to " + b + " working days", N(a) + " إلى " + N(b) + " يوم عمل");
  }
  const durShort = (s) => (!s.days[1] ? L("Ongoing", "مستمر") : s.days[0] === s.days[1] ? L(s.days[0] + " d", N(s.days[0]) + " يوم") : L(s.days[0] + "-" + s.days[1] + " d", N(s.days[0]) + " إلى " + N(s.days[1]) + " يوم"));
  const catIcon = (id) => (P.categories.find((c) => c.id === id) || {}).icon || "file";
  const svc = (id) => P.serviceById(id);
  const authChip = (c) => '<span class="chip auth plain" title="' + esc(authName(c)) + '">' + esc(authLabel(c)) + "</span>";

  /* ---------- state ---------- */
  const PAGE = window.innerWidth < 700 ? 9 : 24;
  const S = { q: "", cat: "all", aud: "all", auth: "all", dur: "all", pop: false, fav: false, sort: "pop", view: "cards", limit: window.innerWidth < 700 ? 9 : 24, open: new Set(), favs: new Set(), recent: [] };
  const cart = { svc: [], bun: [], emp: 12, veh: 6 };
  const B = { sel: "launch" };
  const J = { kind: "company", step: 0 };
  const PL = { annual: false };
  const TOUR = { tab: "company" };
  const TRACK = { ref: "", res: null };
  const PART = { n: 8 };

  /* ---------- tiny UI infra: toast, dialog ---------- */
  function toast(msg, tone) {
    const el = document.createElement("div");
    el.className = "toast " + (tone || "ok");
    el.innerHTML = ic(tone === "bad" ? "alert" : "check-circle", 18) + "<span>" + esc(msg) + "</span>";
    $("#toasts").appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 250); }, 3600);
  }
  let dlg = null;
  function openDialog(html, label, cls) {
    closeDialog(true);
    const wrap = document.createElement("div");
    wrap.className = "dlg-bg " + (cls || "");
    wrap.innerHTML = '<div class="dlg" role="dialog" aria-modal="true" aria-label="' + esc(label) + '" tabindex="-1">' + html + "</div>";
    document.body.appendChild(wrap);
    document.body.classList.add("lock");
    const d = $(".dlg", wrap);
    dlg = { wrap, prev: document.activeElement };
    requestAnimationFrame(() => wrap.classList.add("on"));
    (d.querySelector("[autofocus]") || d).focus();
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) closeDialog(); });
    return d;
  }
  function closeDialog(quiet) {
    if (!dlg) return;
    const { wrap, prev } = dlg; dlg = null;
    wrap.remove(); document.body.classList.remove("lock");
    if (!quiet && prev && prev.focus && document.contains(prev)) prev.focus();
  }
  function trap(e) {
    if (!dlg || e.key !== "Tab") return;
    const f = $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', dlg.wrap).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg.wrap.firstChild.firstChild)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- theme ---------- */
  function initTheme() {
    let t = null;
    try { t = localStorage.getItem("pro-theme"); } catch (e) { /* ignore */ }
    if (t !== "dark" && t !== "light") t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
  }
  function toggleTheme() {
    const t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("pro-theme", t); } catch (e) { /* ignore */ }
    $$("[data-act=theme]").forEach((b) => b.setAttribute("aria-pressed", String(t === "dark")));
  }
  const themeBtn = (extra) => '<button class="btn ghost icon ' + (extra || "") + '" type="button" data-act="theme" aria-label="' + L("Toggle dark mode", "تبديل الوضع الداكن") + '" aria-pressed="' + (document.documentElement.getAttribute("data-theme") === "dark") + '"><span class="ico-moon">' + ic("moon", 18) + '</span><span class="ico-sun">' + ic("sun", 18) + "</span></button>";
  const langBtn = (extra) => '<button class="btn ghost ' + (extra || "") + '" type="button" data-act="lang" aria-label="' + L("Switch to Arabic", "التبديل إلى الإنجليزية") + '">' + ic("globe", 16) + "<span>" + (isAr() ? "English" : "العربية") + "</span></button>";

  /* ---------- header ---------- */
  const NAV = [["services", "Services", "الخدمات"], ["updates", "Updates", "المستجدات"], ["estimator", "Estimator", "حاسبة التكلفة"], ["platform", "Platform", "المنصة"], ["plans", "Plans", "الخطط"], ["track", "Track", "تتبّع"]];
  const NAV_ALL = NAV.concat([["bundles", "Packs", "الباقات"], ["journeys", "Journeys", "رحلة الطلبات"], ["radar", "Expiry Radar", "رادار الانتهاء"], ["faq", "FAQ", "الأسئلة الشائعة"], ["contact", "Contact", "تواصل معنا"]]);
  const DOORS = () => [
    { href: "client.html", ico: "building", t: L("Company dashboard", "لوحة الشركة"), d: L("Employees, renewals, billing, team", "الموظفون والتجديدات والفواتير والفريق") },
    { href: "personal.html", ico: "user", t: L("My applications", "طلباتي"), d: L("For individuals and families", "للأفراد والعائلات") },
    { href: "admin.html", ico: "lock", t: L("Staff sign in", "دخول الموظفين"), d: L("ProQatar team only", "لفريق برو قطر فقط") },
  ];
  function renderHeader() {
    $("#hdr").innerHTML = '<div class="wrap hdr"><a class="logo" href="#top" aria-label="ProQatar">' + LOGO + '<span class="logo-word">Pro<b>Qatar</b></span></a>' +
      '<nav class="nav" aria-label="' + L("Main", "الرئيسية") + '">' + NAV.map((n) => '<a href="#' + n[0] + '" data-nav="' + n[0] + '">' + L(n[1], n[2]) + "</a>").join("") + "</nav>" +
      '<div class="hdr-actions">' + themeBtn("hide-s") + langBtn("hide-s") +
      '<div class="signin"><button class="btn ghost" type="button" data-act="signin" aria-haspopup="true" aria-expanded="false" id="siBtn"><span class="si-i">' + ic("user", 18) + '</span><span class="si-t">' + L("Sign in", "تسجيل الدخول") + '</span><span class="si-c">' + ic("chevron-down", 16) + "</span>" + "</button>" +
      '<div class="menu" id="siMenu" role="menu" hidden>' + DOORS().map((d) => '<a role="menuitem" href="' + d.href + '">' + ic(d.ico, 18) + "<span><b>" + d.t + "</b><small>" + d.d + "</small></span></a>").join("") + "</div></div>" +
      '<button class="btn primary hide-xs" type="button" data-act="quote">' + L("Get a quote", "اطلب عرض سعر") + "</button>" +
      '<button class="btn ghost icon burger" type="button" data-act="drawer" aria-label="' + L("Open menu", "فتح القائمة") + '">' + ic("menu", 20) + "</button></div></div>";
  }
  function openDrawer() {
    const d = openDialog('<div class="row between"><span class="logo-word">Pro<b>Qatar</b></span><button class="btn ghost icon" type="button" data-act="closedlg" aria-label="' + L("Close", "إغلاق") + '" autofocus>' + ic("x", 20) + "</button></div>" +
      '<nav class="drawer-nav" aria-label="' + L("Mobile", "الجوال") + '">' + NAV_ALL.map((n) => '<a href="#' + n[0] + '" data-act="closedlg">' + L(n[1], n[2]) + "</a>").join("") + "</nav>" +
      '<div class="stack">' + DOORS().map((x) => '<a class="btn ghost" href="' + x.href + '">' + ic(x.ico, 16) + x.t + "</a>").join("") + '<div class="row">' + langBtn("grow") + themeBtn() + "</div></div>", L("Menu", "القائمة"), "side");
    return d;
  }

  /* ---------- hero ---------- */
  function radarRows() {
    const e = P.employees, c = P.company;
    const rows = [
      { who: e[3].name, whoAr: e[3].ar, doc: L("Residence permit (QID)", "الإقامة (بطاقة الهوية)"), d: P.daysLeft(e[3].qidExpiry), svc: "rp-renew" },
      { who: e[0].name, whoAr: e[0].ar, doc: L("Residence permit (QID)", "الإقامة (بطاقة الهوية)"), d: P.daysLeft(e[0].qidExpiry), svc: "rp-renew" },
      { who: e[9].name, whoAr: e[9].ar, doc: L("Residence permit (QID)", "الإقامة (بطاقة الهوية)"), d: P.daysLeft(e[9].qidExpiry), svc: "rp-renew" },
      { who: P.company.name, whoAr: P.company.ar, doc: L("Qatar Chamber certificate", "شهادة غرفة قطر"), d: P.daysLeft(c.chamber.expiry), svc: "chamber-renew" },
      { who: e[5].name, whoAr: e[5].ar, doc: L("Health card", "البطاقة الصحية"), d: P.daysLeft(e[5].healthExpiry), svc: "hc-renew" },
      { who: P.company.name, whoAr: P.company.ar, doc: L("Commercial licence", "الرخصة التجارية"), d: P.daysLeft(c.licence.expiry), svc: "cl-renew" },
    ];
    return rows.sort((a, b) => a.d - b.d);
  }
  const tone = (d) => (d < 0 ? "bad" : d <= 14 ? "bad" : d <= 45 ? "warn" : d <= 90 ? "info" : "ok");
  const dayTxt = (d) => (d < 0 ? L("Expired " + -d + " days ago", "انتهت منذ " + N(-d) + " " + dayWord(-d)) : d === 0 ? L("Expires today", "تنتهي اليوم") : L(d + " days left", "باقي " + N(d) + " " + dayWord(d)));
  const rname = (r) => (isAr() ? r.whoAr : r.who);
  function ring(score, size, sw) {
    const r = (size - sw) / 2, c = 2 * Math.PI * r;
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img" aria-label="' + L("Compliance score " + score + " of 100", "درجة الامتثال " + N(score) + " من 100") + '"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="' + sw + '"/><circle class="ring-v" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--ok)" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + (c * score) / 100 + " " + c + '" transform="rotate(-90 ' + size / 2 + " " + size / 2 + ')"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-t">' + N(score) + "</text></svg>";
  }
  function stepsHtml(stages, now, cls) {
    return '<ol class="steps ' + (cls || "") + '">' + stages.map((s, i) => '<li class="' + (i + 1 < now ? "done" : i + 1 === now ? "now" : "") + '"' + (i + 1 === now ? ' aria-current="step"' : "") + "><i>" + (i + 1 < now ? ic("check", 14) : N(i + 1)) + "</i><span>" + esc(pk(s)) + "</span></li>").join("") + "</ol>";
  }
  function renderHero() {
    const wv = svc("work-visa"), fl = P.flowFor(wv);
    const rr = radarRows().slice(0, 3);
    const nS = P.services.length;
    $("#top").innerHTML =
      '<svg class="hero-lattice" aria-hidden="true" focusable="false"><defs><pattern id="lat" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M32 0 64 32 32 64 0 32Z" fill="none" stroke="#c9a24b" stroke-width="1" opacity=".5"/><path d="M32 13 51 32 32 51 13 32Z" fill="none" stroke="#c9a24b" stroke-width=".8" opacity=".3"/><circle cx="32" cy="32" r="1.8" fill="#e5cf93" opacity=".7"/></pattern>' +
      '<radialGradient id="latf" cx="75%" cy="35%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="latm"><rect width="100%" height="100%" fill="url(#latf)"/></mask></defs><rect width="100%" height="100%" fill="url(#lat)" mask="url(#latm)"/></svg>' +
      '<div class="wrap hero-grid"><div class="hero-copy rv">' +
      '<p class="pill"><span class="dot"></span>' + L("Your PRO officer, online. Sample prices shown.", "معقّبك على الإنترنت. الأسعار المعروضة تجريبية.") + "</p>" +
      '<h1 class="display hero-h">' + L("Every government service for your business, <em>handled.</em>", "كل الخدمات الحكومية لأعمالك، <em>نتولاها عنك.</em>") + "</h1>" +
      '<p class="lead">' + L("Licences, visas, QID and health card renewals and " + (nS - 8) + " more services. We queue, submit and follow up on your behalf. You track every step and never miss an expiry.", "تراخيص وتأشيرات وتجديد الهوية والبطاقة الصحية وأكثر من " + N(nS - 8) + " خدمة أخرى. نراجع الجهات ونقدّم الطلبات ونتابعها نيابةً عنك، وأنت تتابع كل خطوة ولا يفوتك أي تاريخ انتهاء.") + "</p>" +
      '<div class="paths"><a class="path" href="#services" data-act="aud" data-v="company"><span class="path-ic">' + ic("building", 22) + '</span><span class="path-tx"><b>' + L("For companies", "للشركات") + "</b><small>" + L("Licences, employees, renewals", "تراخيص وموظفون وتجديدات") + "</small></span>" + arrow() + "</a>" +
      '<a class="path" href="#services" data-act="aud" data-v="individual"><span class="path-ic">' + ic("user", 22) + '</span><span class="path-tx"><b>' + L("For individuals", "للأفراد") + "</b><small>" + L("QID, family visa, driving licence", "الإقامة وتأشيرة العائلة ورخصة القيادة") + "</small></span>" + arrow() + "</a></div>" +
      '<div class="hero-meta"><a class="btn whatsapp" href="' + WA + '" target="_blank" rel="noopener">' + ic("whatsapp", 18) + L("Chat on WhatsApp", "تحدث عبر واتساب") + '</a><a class="link-arrow" href="#track">' + L("Track a request", "تتبّع طلبك") + arrow() + "</a></div>" +
      '<ul class="hero-stats">' + [[nS, L("services", "خدمة")], [P.categories.length, L("categories", "فئات")], [P.bundles.length, L("ready packs", "باقات جاهزة")], [Object.keys(P.authorities).length - 1, L("authorities", "جهات")]].map((x) => '<li><b class="num">' + N(x[0]) + "</b><span>" + x[1] + "</span></li>").join("") + "</ul></div>" +
      '<div class="hero-visual rv" aria-hidden="true"><div class="win hero-win"><div class="win-bar"><i></i><i></i><i></i><span>app.proqatar.example</span></div>' +
      '<div class="win-body"><div class="m-top"><div><small>' + L("Good morning", "صباح الخير") + "</small><b>" + esc(isAr() ? P.company.ar : P.company.name) + "</b></div>" + '<div class="m-score">' + ring(P.company.compliance, 64, 7) + "<small>" + L("Compliance", "الامتثال") + "</small></div></div>" +
      '<div class="m-card"><div class="row between"><b>' + esc(svcName(wv)) + '</b><span class="chip info">' + L("In progress", "قيد التنفيذ") + "</span></div><small class=\"muted\">" + esc(isAr() ? P.employees[10].ar : P.employees[10].name) + " · PQ-24790</small>" + stepsHtml(fl, 4, "mini") + '<p class="m-now">' + ic("clock", 14) + " " + esc(pk(fl[3])) + " · " + L("ETA " + I.date(P.iso(6)), "الموعد المتوقع " + I.date(P.iso(6))) + "</p></div>" +
      '<div class="m-card"><div class="row between"><b>' + L("Expiry Radar", "رادار الانتهاء") + '</b><small class="muted">' + L("next 90 days", "٩٠ يوماً القادمة") + "</small></div>" +
      rr.map((r) => '<div class="m-row"><span class="dot ' + tone(r.d) + (r.d < 15 ? " pulse" : "") + '"></span><span class="grow"><b>' + esc(rname(r)) + "</b><small>" + r.doc + '</small></span><span class="chip ' + tone(r.d) + '">' + dayTxt(r.d) + "</span></div>").join("") + "</div></div></div>" +
      '<div class="float fl1">' + ic("whatsapp", 18) + "<span><b>WhatsApp</b>" + L("PQ-24790 approved by the labour office. Visa slip is next.", "تمت موافقة وزارة العمل على الطلب PQ-24790. الخطوة التالية: التأشيرة.") + '</span></div><div class="float fl2">' + ic("shield", 18) + "<span><b>" + M(1200) + "</b>" + L("penalties avoided this month (sample)", "غرامات تم تجنّبها هذا الشهر (مثال)") + "</span></div></div></div>" +
      '<div class="wrap"><div class="trust-strip"><span class="ts-label">' + L("We submit on your behalf, through authorised channels, to", "نقدّم الطلبات نيابةً عنك عبر القنوات المعتمدة إلى") + '</span><ul class="auth-chips">' +
      ["MOCI", "MOL", "MOI", "MOPH", "MOFA", "GTA", "MOM", "QFC", "QCC"].map((c) => '<li title="' + esc(authName(c)) + '"><b>' + c + "</b><span>" + esc(authName(c)) + "</span></li>").join("") + "</ul></div></div>";
  }

  /* ---------- track a request ---------- */
  function whoOf(r) { if (r.who === "company") return isAr() ? P.company.ar : P.company.name; const e = P.employees.find((x) => x.id === r.who); return e ? (isAr() ? e.ar : e.name) : ""; }
  function trackResult(r) {
    const s = svc(r.svc) || { en: r.svc, ar: r.svc, flow: "documents" }, fl = P.flowFor(s), st = P.statuses[r.status], off = P.officers.find((o) => o.id === r.by) || P.officers[0];
    const d = P.daysLeft(r.eta);
    return '<div class="trk"><div class="trk-head"><div><span class="mono trk-ref">' + esc(r.ref) + "</span><h3>" + esc(svcName(s)) + '</h3><p class="muted">' + esc(whoOf(r)) + " · " + L("Opened ", "فُتح في ") + I.date(r.opened) + '</p></div><div class="trk-meta"><span class="chip ' + st.tone + '">' + pk(st) + "</span><span class=\"small\">" + (r.stage === 6 ? L("Completed", "اكتمل") : L("Expected ", "المتوقع ") + "<b>" + I.date(r.eta) + "</b> · " + (d <= 0 ? L("today", "اليوم") : L(d + " days", N(d) + " " + dayWord(d)))) + "</span></div></div>" +
      stepsHtml(fl, r.stage === 6 && r.status === "done" ? 7 : r.stage, "") +
      (r.status === "needs-docs" ? '<div class="banner warn">' + ic("alert", 20) + "<div><b>" + L("Action needed", "مطلوب إجراء منك") + "</b><p>" + esc(r.note) + '</p></div><button class="btn primary sm" type="button" data-act="toast" data-m="' + L("Upload window opened (demo)", "تم فتح نافذة الرفع (تجريبي)") + '">' + ic("upload", 16) + L("Upload", "رفع") + "</button></div>" : r.note ? '<div class="banner info">' + ic("chat", 20) + "<div><b>" + L("Latest note", "آخر ملاحظة") + "</b><p>" + esc(r.note) + "</p></div></div>" : "") +
      '<div class="trk-foot"><div class="trk-off"><span class="avatar" style="--h:' + off.hue + '">' + off.initials + "</span><span><b>" + esc(isAr() ? off.ar : off.name) + "</b><small>" + pk(off.role) + '</small></span></div><div class="trk-fees"><span>' + L("Our fee", "رسومنا") + " <b>" + M(r.fee) + "</b></span><span>" + L("Government fee (at cost)", "الرسوم الحكومية (بالتكلفة)") + " <b>" + M(r.gov) + "</b> " + stChip(r.paid ? "verified" : "indicative") + '</span><span class="chip ' + (r.paid ? "ok" : "warn") + '">' + (r.paid ? L("Paid, receipt attached", "مدفوع والإيصال مرفق") : L("Awaiting payment", "بانتظار الدفع")) + "</span></div></div></div>";
  }
  function renderTrack() {
    $("#track").innerHTML = '<div class="wrap"><div class="card raised track-card rv"><div class="track-head"><div><p class="eyebrow">' + L("Live tracking", "تتبّع مباشر") + '</p><h2 class="h2 display">' + L("Where is my request?", "أين وصل طلبي؟") + '</h2><p class="muted">' + L("Enter the reference we sent you on WhatsApp or e-mail. Try a demo reference:", "أدخل رقم الطلب الذي أرسلناه لك عبر واتساب أو البريد. جرّب رقماً تجريبياً:") + '</p><div class="demo-refs">' +
      P.requests.slice(0, 5).map((r) => '<button type="button" class="chip-btn mono" data-act="trackref" data-v="' + r.ref + '">' + r.ref + "</button>").join("") + '</div></div>' +
      '<form class="track-form" id="trackForm" novalidate><label class="field"><span>' + L("Request reference", "رقم الطلب") + '</span><span class="input-btn"><input class="input mono" id="trackRef" autocomplete="off" placeholder="PQ-24817" value="' + esc(TRACK.ref) + '" aria-describedby="trackErr"><button class="btn primary" type="submit">' + ic("search", 18) + L("Track", "تتبّع") + '</button></span><span class="err" id="trackErr" role="alert"></span></label></form></div>' +
      '<div class="track-out" id="trackOut" aria-live="polite">' + (TRACK.res ? trackResult(TRACK.res) : "") + "</div></div></div>";
  }
  function doTrack(ref) {
    const v = String(ref || "").trim().toUpperCase().replace(/\s+/g, "");
    TRACK.ref = v; const err = $("#trackErr"), inp = $("#trackRef");
    if (!v) { err.textContent = L("Enter a reference such as PQ-24817.", "أدخل رقم الطلب مثل PQ-24817."); inp.setAttribute("aria-invalid", "true"); $("#trackOut").innerHTML = ""; TRACK.res = null; return; }
    const r = P.requests.find((x) => x.ref === v);
    if (!r) { err.textContent = L("We could not find " + v + ". Check the reference or try a demo one.", "لم نجد الطلب " + v + ". تحقق من الرقم أو جرّب رقماً تجريبياً."); inp.setAttribute("aria-invalid", "true"); $("#trackOut").innerHTML = '<div class="empty">' + ic("search", 28) + "<b>" + L("No request found", "لا يوجد طلب مطابق") + "</b></div>"; TRACK.res = null; return; }
    err.textContent = ""; inp.removeAttribute("aria-invalid"); TRACK.res = r; inp.value = r.ref;
    $("#trackOut").innerHTML = trackResult(r);
  }

  /* ---------- services showcase ---------- */
  const norm = (s) => String(s).toLowerCase().replace(/[ً-ٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  const hay = new Map();
  function hayOf(s) {
    if (!hay.has(s.id)) hay.set(s.id, norm([s.en, s.ar, s.id, s.auth, authName(s.auth), SHORT[s.cat].join(" "), s.docs.map((k) => pk(P.docs[k]) + " " + P.docs[k].ar).join(" ")].join(" ")));
    return hay.get(s.id);
  }
  const durOk = (s, d) => d === "all" || (d === "ongoing" ? !s.days[1] : d === "3" ? s.days[1] > 0 && s.days[1] <= 3 : d === "7" ? s.days[1] > 0 && s.days[1] <= 7 : d === "14" ? s.days[1] > 0 && s.days[1] <= 14 : s.days[1] > 14);
  function matches(s, skipCat) {
    if (!skipCat && S.cat !== "all" && S.cat !== "popular" && s.cat !== S.cat) return false;
    if (!skipCat && S.cat === "popular" && !s.popular) return false;
    if (S.aud === "company" && !s.co) return false;
    if (S.aud === "individual" && !s.pe) return false;
    if (S.auth !== "all" && s.auth !== S.auth) return false;
    if (S.pop && !s.popular) return false;
    if (S.fav && !S.favs.has(s.id)) return false;
    if (!durOk(s, S.dur)) return false;
    if (S.q) { const h = hayOf(s); if (!norm(S.q).split(/\s+/).filter(Boolean).every((t) => h.indexOf(t) > -1)) return false; }
    return true;
  }
  function results() {
    const r = P.services.filter((s) => matches(s));
    const ci = (s) => P.categories.findIndex((c) => c.id === s.cat);
    const cmp = { pop: (a, b) => (b.popular - a.popular) || ci(a) - ci(b), az: (a, b) => svcName(a).localeCompare(svcName(b), I.lang), fast: (a, b) => (a.days[1] || 999) - (b.days[1] || 999), fee: (a, b) => a.fee - b.fee }[S.view === "az" ? "az" : S.sort];
    return r.sort(cmp);
  }
  function renderServicesShell() {
    const auths = {}; P.services.forEach((s) => { auths[s.auth] = (auths[s.auth] || 0) + 1; });
    const ak = Object.keys(auths).sort((a, b) => auths[b] - auths[a]);
    const opt = (v, l, cur) => '<option value="' + v + '"' + (v === cur ? " selected" : "") + ">" + l + "</option>";
    $("#services").innerHTML = '<div class="wrap"><header class="sec-head rv"><p class="eyebrow">' + L("Service catalogue", "كتالوج الخدمات") + '</p><h2 class="h2 display">' + L("Every PRO service, one catalogue.", "كل خدمات المعقّب في كتالوج واحد.") + '</h2><p class="lead">' + L(N(P.services.length) + " services across " + P.categories.length + " categories. Our fee and the government fee are always shown separately. Government fees are paid at cost, with the receipt.", N(P.services.length) + " خدمة في " + N(P.categories.length) + " فئات. نعرض رسومنا والرسوم الحكومية منفصلتين دائماً، وتُسدَّد الرسوم الحكومية بالتكلفة مع الإيصال.") + "</p></header>" +
      '<div class="svc-layout"><aside class="svc-rail" id="svcRail" aria-label="' + L("Categories", "الفئات") + '"></aside><div class="svc-main">' +
      '<div class="svc-bar"><div class="search">' + ic("search", 18) + '<input class="input" id="svcQ" type="search" autocomplete="off" value="' + esc(S.q) + '" placeholder="' + L("Search 100+ services: visa, QID, licence, MOL...", "ابحث في أكثر من 100 خدمة: تأشيرة، هوية، رخصة...") + '" aria-label="' + L("Search services", "بحث في الخدمات") + '"></div>' +
      '<div class="seg" role="group" aria-label="' + L("Who is it for", "لمن الخدمة") + '">' + [["all", L("All", "الكل")], ["company", L("Companies", "الشركات")], ["individual", L("Individuals", "الأفراد")]].map((a) => '<button type="button" data-act="aud" data-v="' + a[0] + '" aria-pressed="' + (S.aud === a[0]) + '">' + a[1] + "</button>").join("") + "</div></div>" +
      '<div class="svc-filters"><label class="sel"><span>' + L("Authority", "الجهة") + '</span><select class="input" data-in="auth">' + opt("all", L("All authorities", "كل الجهات"), S.auth) + ak.map((a) => opt(a, authLabel(a) + " (" + N(auths[a]) + ")", S.auth)).join("") + "</select></label>" +
      '<label class="sel"><span>' + L("Duration", "المدة") + '</span><select class="input" data-in="dur">' + [["all", L("Any", "أي مدة")], ["3", L("Up to 3 days", "حتى 3 أيام")], ["7", L("Up to 1 week", "حتى أسبوع")], ["14", L("Up to 2 weeks", "حتى أسبوعين")], ["long", L("Over 2 weeks", "أكثر من أسبوعين")], ["ongoing", L("Ongoing", "مستمرة")]].map((o) => opt(o[0], o[1], S.dur)).join("") + "</select></label>" +
      '<label class="sel"><span>' + L("Sort", "الترتيب") + '</span><select class="input" data-in="sort">' + [["pop", L("Most popular", "الأكثر طلباً")], ["az", L("A to Z", "من الألف إلى الياء")], ["fast", L("Fastest", "الأسرع")], ["fee", L("Lowest fee", "الأقل رسوماً")]].map((o) => opt(o[0], o[1], S.view === "az" ? "az" : S.sort)).join("") + "</select></label>" +
      '<button class="tgl" type="button" data-act="poptoggle" aria-pressed="' + S.pop + '">' + ic("star", 16) + L("Popular", "الشائعة") + '</button><button class="tgl" type="button" data-act="favtoggle" aria-pressed="' + S.fav + '">' + ic("heart", 16) + L("Saved", "المحفوظة") + ' <b class="num" id="favN">' + N(S.favs.size) + "</b></button>" +
      '<div class="seg view" role="group" aria-label="' + L("View", "العرض") + '"><button type="button" data-act="view" data-v="cards" aria-pressed="' + (S.view === "cards") + '" aria-label="' + L("Cards", "بطاقات") + '">' + ic("home", 16) + '</button><button type="button" data-act="view" data-v="az" aria-pressed="' + (S.view === "az") + '" aria-label="' + L("A to Z list", "قائمة أبجدية") + '">' + ic("menu", 16) + "</button></div></div>" +
      '<div class="svc-meta"><p class="muted small" id="svcCount" aria-live="polite"></p><div class="recent" id="svcRecent"></div></div><div id="svcOut"></div>' +
      '<p class="note">' + ic("alert", 14) + " " + L("Sample: fees and timings are indicative. Government fees are confirmed in your quote and paid at cost, with the receipt.", "تنبيه: الرسوم والمدد إرشادية وتجريبية. تُؤكَّد الرسوم الحكومية في عرض السعر وتُسدَّد بالتكلفة مع الإيصال.") + "</p></div></div></div>";
  }
  function svcCard(s) {
    const open = S.open.has(s.id), inCart = cart.svc.indexOf(s.id) > -1, fav = S.favs.has(s.id);
    return '<article class="svc-card' + (open ? " open" : "") + '" id="svc-' + s.id + '"><div class="svc-top"><span class="svc-ic">' + ic(catIcon(s.cat), 20) + "</span>" + authChip(s.auth) + (s.popular ? '<span class="chip gold plain">' + ic("star", 12) + L("Popular", "شائعة") + "</span>" : "") +
      '<button class="fav" type="button" data-act="fav" data-id="' + s.id + '" aria-pressed="' + fav + '" aria-label="' + L("Save " + s.en, "حفظ " + s.ar) + '">' + ic("heart", 18) + "</button></div>" +
      '<h3 class="svc-name">' + esc(svcName(s)) + "</h3>" +
      '<p class="svc-who">' + (s.co ? "<span>" + L("Companies", "الشركات") + "</span>" : "") + (s.pe ? "<span>" + L("Individuals", "الأفراد") + "</span>" : "") + "</p>" +
      '<div class="svc-price"><div><small>' + L("Our fee from", "رسومنا من") + "</small><b class=\"num\">" + M(s.fee) + "</b></div><div class=\"svc-gov\"><small>+ " + L("government fee at cost", "رسوم حكومية بالتكلفة") + "</small>" + (s.auth === "PRO" ? "" : stChip(feeSt(s))) + "<span class=\"svc-dur\">" + ic("clock", 14) + durShort(s) + "</span></div></div>" +
      '<div class="svc-act"><button class="btn primary sm" type="button" data-act="quote" data-svc="' + s.id + '">' + L("Request", "اطلب الخدمة") + '</button><button class="btn ghost sm' + (inCart ? " on" : "") + '" type="button" data-act="addsvc" data-id="' + s.id + '" aria-pressed="' + inCart + '">' + ic(inCart ? "check" : "plus", 14) + (inCart ? L("Added", "تمت الإضافة") : L("Add to quote", "أضف للعرض")) + "</button>" +
      '<button class="more" type="button" data-act="detail" data-id="' + s.id + '" aria-expanded="' + open + '" aria-controls="det-' + s.id + '">' + L("Details", "التفاصيل") + ic("chevron-down", 16) + "</button></div>" + (open ? svcDetail(s) : "") + "</article>";
  }
  function svcDetail(s) {
    const fl = P.flowFor(s), g = gov(s);
    return '<div class="svc-det" id="det-' + s.id + '"><div class="det-cols"><div><h4>' + L("Required documents", "المستندات المطلوبة") + '</h4><ul class="docs">' + s.docs.map((k) => "<li>" + ic("file", 14) + "<span>" + esc(pk(P.docs[k])) + "</span></li>").join("") + "</ul></div>" +
      "<div><h4>" + L("How we track it", "كيف نتتبّعها") + '</h4><ol class="flow">' + fl.map((f) => "<li>" + esc(pk(f)) + "</li>").join("") + "</ol></div></div>" +
      '<dl class="det-fees"><div><dt>' + L("Our fee", "رسومنا") + "</dt><dd>" + M(s.fee) + "</dd></div><div><dt>" + L("Government fee (at cost)", "الرسوم الحكومية (بالتكلفة)") + "</dt><dd>" + (g ? L("At cost, about ", "بالتكلفة، نحو ") + M(g) + " " + stChip(feeSt(s)) : L("None", "لا يوجد")) + "</dd></div><div><dt>" + L("Indicative time", "المدة التقريبية") + "</dt><dd>" + durTxt(s) + "</dd></div><div><dt>" + L("Authority", "الجهة") + "</dt><dd>" + esc(authName(s.auth)) + "</dd></div></dl></div>";
  }
  function svcRow(s) {
    const open = S.open.has(s.id), inCart = cart.svc.indexOf(s.id) > -1;
    return '<div class="svc-row' + (open ? " open" : "") + '" id="svc-' + s.id + '"><button class="row-main" type="button" data-act="detail" data-id="' + s.id + '" aria-expanded="' + open + '"><span class="svc-ic sm">' + ic(catIcon(s.cat), 16) + '</span><span class="grow"><b>' + esc(svcName(s)) + "</b><small>" + esc(catName(s.cat)) + "</small></span>" + authChip(s.auth) + '<span class="r-dur">' + durShort(s) + '</span><span class="r-fee num">' + M(s.fee) + "</span></button>" +
      '<div class="r-act"><button class="btn ghost sm' + (inCart ? " on" : "") + '" type="button" data-act="addsvc" data-id="' + s.id + '" aria-pressed="' + inCart + '" aria-label="' + L("Add to quote", "أضف للعرض") + '">' + ic(inCart ? "check" : "plus", 14) + '</button><button class="btn primary sm" type="button" data-act="quote" data-svc="' + s.id + '">' + L("Request", "اطلب") + "</button></div>" + (open ? svcDetail(s) : "") + "</div>";
  }
  const first = (s) => { const c = norm(svcName(s)).replace(/[^\p{L}\p{N}]/gu, "").charAt(0); return c ? c.toUpperCase() : "#"; };
  function updateServices() {
    const out = $("#svcOut"); if (!out) return;
    const list = results(), total = P.services.length;
    // rail
    const cnt = (cid) => P.services.filter((s) => matches(s, true) && (cid === "all" || (cid === "popular" ? s.popular : s.cat === cid))).length;
    const item = (id, ico, label) => '<button type="button" class="rail-i" data-act="cat" data-v="' + id + '" aria-pressed="' + (S.cat === id) + '">' + ic(ico, 18) + "<span>" + label + '</span><b class="num">' + N(cnt(id)) + "</b></button>";
    $("#svcRail").innerHTML = item("all", "sparkle", L("All services", "كل الخدمات")) + item("popular", "star", L("Most requested", "الأكثر طلباً")) + '<hr>' + P.categories.map((c) => item(c.id, c.icon, catName(c.id))).join("");
    $("#svcCount").textContent = L("Showing " + Math.min(list.length, S.view === "az" ? list.length : S.limit) + " of " + list.length + " services (" + total + " in the catalogue)", "عرض " + N(Math.min(list.length, S.view === "az" ? list.length : S.limit)) + " من " + N(list.length) + " خدمة (إجمالي الكتالوج " + N(total) + ")");
    $("#svcRecent").innerHTML = S.recent.length ? "<span>" + L("Recently viewed", "شاهدتَها مؤخراً") + "</span>" + S.recent.slice(0, 4).map((id) => '<button type="button" class="chip-btn" data-act="detail" data-id="' + id + '" data-jump="1">' + esc(svcName(svc(id))) + "</button>").join("") : "";
    if ($("#favN")) $("#favN").textContent = N(S.favs.size);
    if (!list.length) {
      out.innerHTML = '<div class="empty big">' + ic("search", 34) + "<b>" + L("No services match these filters", "لا توجد خدمات مطابقة") + "</b><p>" + L("Try fewer filters, or tell us what you need. If a ministry handles it, we can usually handle it for you.", "جرّب تقليل عوامل التصفية، أو أخبرنا بما تحتاجه. إن كانت جهة حكومية تقدّمها فغالباً نستطيع إنجازها لك.") + '</p><div class="row wrap center"><button class="btn primary" type="button" data-act="clearfilters">' + L("Clear filters", "مسح التصفية") + '</button><a class="btn whatsapp" href="' + WA + '" target="_blank" rel="noopener">' + ic("whatsapp", 16) + L("Ask on WhatsApp", "اسأل عبر واتساب") + "</a></div></div>";
      return;
    }
    if (S.view === "az") {
      const groups = {}; list.forEach((s) => { (groups[first(s)] = groups[first(s)] || []).push(s); });
      const keys = Object.keys(groups);
      out.innerHTML = '<nav class="alpha" aria-label="' + L("Jump to letter", "انتقل إلى حرف") + '">' + keys.map((k) => '<a href="#az-' + esc(k) + '" data-act="azjump" data-v="' + esc(k) + '">' + esc(k) + "</a>").join("") + '</nav><div class="svc-list">' + keys.map((k) => '<h3 class="az-h" id="az-' + esc(k) + '">' + esc(k) + "</h3>" + groups[k].map(svcRow).join("")).join("") + "</div>";
    } else {
      out.innerHTML = '<div class="svc-grid">' + list.slice(0, S.limit).map(svcCard).join("") + "</div>" + (list.length > S.limit ? '<div class="center-row"><button class="btn ghost" type="button" data-act="more">' + L("Show " + Math.min(PAGE, list.length - S.limit) + " more", "عرض " + N(Math.min(PAGE, list.length - S.limit)) + " أخرى") + " (" + N(list.length - S.limit) + " " + L("left", "متبقية") + ")</button></div>" : "");
    }
  }
  function refreshCard(id) {
    const el = $("#svc-" + id); if (!el) return;
    const s = svc(id), tmp = document.createElement("div");
    tmp.innerHTML = el.classList.contains("svc-row") ? svcRow(s) : svcCard(s);
    el.replaceWith(tmp.firstElementChild);
  }
  function focusService(id, scroll) {
    const s = svc(id); if (!s) return;
    S.q = svcName(s); S.cat = "all"; S.aud = "all"; S.auth = "all"; S.dur = "all"; S.pop = false; S.fav = false; S.view = "cards";
    S.open.add(id); touchRecent(id);
    renderServicesShell(); updateServices();
    if (scroll !== false) setTimeout(() => { const e = $("#svc-" + id); (e || $("#services")).scrollIntoView({ behavior: "smooth", block: "center" }); }, 40);
  }
  function touchRecent(id) { S.recent = [id].concat(S.recent.filter((x) => x !== id)).slice(0, 6); }

  /* ---------- quote cart + estimator maths ---------- */
  const bun = (id) => P.bundles.find((b) => b.id === id);
  const qty = (u) => (u === "emp" ? cart.emp : u === "veh" ? cart.veh : 1);
  function calc() {
    const lines = [], inPack = new Set(); let fee = 0, g = 0, mo = 0, save = 0;
    cart.bun.forEach((id) => {
      const b = bun(id), u = BUNIT[id] || "one", q = qty(u);
      const sum = b.items.reduce((n, i) => n + svc(i).fee * q, 0), net = Math.round(sum * (1 - b.discount / 100)), gg = b.items.reduce((n, i) => n + gov(svc(i)) * q, 0);
      b.items.forEach((i) => inPack.add(i));
      lines.push({ kind: "pack", id, name: pk(b), q, u, fee: net, gross: sum, gov: gg, n: b.items.length }); fee += net; g += gg; save += sum - net;
    });
    cart.svc.forEach((id) => {
      if (inPack.has(id)) return;
      const s = svc(id), u = unitOf(s), q = u === "mo" ? 1 : qty(u), f = s.fee * q, gg = gov(s) * q;
      lines.push({ kind: "svc", id, name: svcName(s), q, u, fee: f, gov: gg });
      if (u === "mo") mo += f; else { fee += f; g += gg; }
    });
    const sts = []; lines.forEach((l) => { if (l.kind === "pack") bun(l.id).items.forEach((i) => sts.push(feeSt(svc(i)))); else sts.push(feeSt(svc(l.id))); });
    return { lines, fee, gov: g, mo, save, st: aggSt(sts), total: fee + g, count: cart.svc.length + cart.bun.length };
  }
  function addSvc(id) { const i = cart.svc.indexOf(id); if (i > -1) cart.svc.splice(i, 1); else cart.svc.push(id); afterCart(); }
  function addBun(id) { const i = cart.bun.indexOf(id); if (i > -1) cart.bun.splice(i, 1); else cart.bun.push(id); afterCart(); }
  function keepFocus(fn) {
    const a = document.activeElement, act = a && a.dataset && a.dataset.act, key = a && a.dataset && (a.dataset.id ? ["id", a.dataset.id] : a.dataset.v ? ["v", a.dataset.v] : null);
    fn();
    if (act && key) { const n = document.querySelector('[data-act="' + act + '"][data-' + key[0] + '="' + key[1] + '"]'); if (n && n !== a) n.focus({ preventScroll: true }); }
  }
  function afterCart() { keepFocus(() => { renderQuotePill(); updateEst(); renderBundleDetail(); updateServices(); renderJourneys(); settle(); const q = $("#estQ"); if (q) estResults(q.value); }); }
  function renderQuotePill() {
    const el = $("#quotePill"), c = calc();
    if (!c.count) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<span class="qp-ic">' + ic("receipt", 18) + '</span><span class="qp-tx"><b>' + L(c.count + (c.count === 1 ? " item" : " items") + " in your quote", N(c.count) + " في عرض السعر") + "</b><small>" + L("Estimate ", "التقدير ") + M(c.total) + "</small></span>" +
      '<a class="btn gold sm" href="#estimator">' + L("Review", "مراجعة") + '</a><button class="btn primary sm" type="button" data-act="quote">' + L("Request", "اطلب") + "</button>";
  }

  /* ---------- bundles ---------- */
  function renderBundles() {
    $("#bundles").innerHTML = '<div class="wrap"><header class="sec-head rv"><p class="eyebrow">' + L("Ready-made packs", "باقات جاهزة") + '</p><h2 class="h2 display">' + L("One request, several services, one invoice.", "طلب واحد، عدة خدمات، فاتورة واحدة.") + '</h2><p class="lead">' + L("Packs sequence the services for you, give one estimate with a pack saving, and run as a single tracker with sub-steps.", "ترتّب الباقات الخدمات لك، وتعطيك تقديراً واحداً مع وفر خاص بالباقة، وتُتابَع في مسار واحد بخطوات فرعية.") + '</p></header>' +
      '<div class="bun-layout rv"><div class="bun-tabs" role="tablist" aria-label="' + L("Packs", "الباقات") + '">' + P.bundles.map((b) => {
        const t = P.bundleTotal(b);
        return '<button type="button" role="tab" class="bun-tab" data-act="bunsel" data-id="' + b.id + '" aria-selected="' + (B.sel === b.id) + '"><span class="bun-ic">' + ic(b.icon, 20) + '</span><span class="grow"><b>' + esc(pk(b)) + "</b><small>" + L(b.items.length + " services · " + b.days[0] + "-" + b.days[1] + " days", N(b.items.length) + " خدمات · " + N(b.days[0]) + " إلى " + N(b.days[1]) + " يوماً") + '</small></span><span class="chip gold plain">-' + N(b.discount) + "%</span></button>";
      }).join("") + '</div><div class="bun-detail card" id="bunDetail" role="tabpanel"></div></div></div>';
    renderBundleDetail();
  }
  function renderBundleDetail() {
    const el = $("#bunDetail"); if (!el) return;
    $$(".bun-tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.id === B.sel)));
    const b = bun(B.sel), t = P.bundleTotal(b), u = BUNIT[b.id] || "one", g = b.items.reduce((n, i) => n + gov(svc(i)), 0), on = cart.bun.indexOf(b.id) > -1;
    el.innerHTML = '<div class="bd-head"><span class="bun-ic lg">' + ic(b.icon, 26) + "</span><div><h3>" + esc(pk(b)) + "</h3><p class=\"muted\">" + (u === "emp" ? L("Priced per employee", "السعر لكل موظف") : u === "veh" ? L("Priced per vehicle", "السعر لكل مركبة") : L("One pack for the whole job", "باقة واحدة للمعاملة كاملة")) + " · " + L(b.days[0] + " to " + b.days[1] + " working days", N(b.days[0]) + " إلى " + N(b.days[1]) + " يوم عمل") + "</p></div></div>" +
      '<div class="bd-cols"><ol class="tl">' + b.items.map((id, i) => { const s = svc(id); return '<li><i>' + N(i + 1) + '</i><div class="grow"><b>' + esc(svcName(s)) + "</b><small>" + authChip(s.auth) + " " + durShort(s) + '</small></div><span class="num tl-fee">' + M(s.fee) + '</span><button class="mini" type="button" data-act="jump" data-id="' + id + '" aria-label="' + L("View service", "عرض الخدمة") + '">' + chev() + "</button></li>"; }).join("") + "</ol>" +
      '<div class="bd-sum"><dl><div><dt>' + L("Services separately", "الخدمات منفصلة") + '</dt><dd class="strike num">' + M(t.sum) + "</dd></div><div><dt>" + L("Pack saving (sample)", "وفر الباقة (مثال)") + "</dt><dd class=\"save num\">-" + M(t.sum - t.net) + "</dd></div><div class=\"big\"><dt>" + L("Our fee, pack price", "رسومنا بسعر الباقة") + '</dt><dd class="num">' + M(t.net) + "</dd></div><div><dt>" + L("Government fees at cost", "رسوم حكومية بالتكلفة") + "</dt><dd>" + L("at cost, about ", "بالتكلفة، نحو ") + M(g) + " " + stChip(aggSt(b.items.map((i) => feeSt(svc(i))))) + "</dd></div></dl>" +
      '<div class="bd-track"><small>' + L("One tracker with sub-steps", "مسار واحد بخطوات فرعية") + '</small><div class="seg-bar">' + b.items.map((id, i) => '<i class="' + (i < 2 ? "done" : i === 2 ? "now" : "") + '" title="' + esc(svcName(svc(id))) + '"></i>').join("") + "</div></div>" +
      '<div class="row wrap"><button class="btn ' + (on ? "ghost on" : "primary") + '" type="button" data-act="addbun" data-id="' + b.id + '" aria-pressed="' + on + '">' + ic(on ? "check" : "plus", 16) + (on ? L("In your quote", "ضمن عرض السعر") : L("Add to quote", "أضف للعرض")) + '</button><button class="btn ghost" type="button" data-act="quote" data-bun="' + b.id + '">' + L("Request this pack", "اطلب هذه الباقة") + "</button></div></div></div>";
  }

  /* ---------- lifecycle journeys ---------- */
  const JD = {
    company: { start: ["Reserve a name, register, get licensed and open your government files.", "احجز الاسم وسجّل الشركة واستخرج الرخصة وافتح ملفاتك لدى الجهات."], operate: ["Approvals for your premises, payroll file, vehicles and utilities.", "موافقات المقر وملف الأجور والمركبات والخدمات."], renew: ["The yearly cycle. We remind you early and renew in one request.", "الدورة السنوية. نذكّرك مبكراً ونجدّد في طلب واحد."], grow: ["Change activities, partners, capital, address or open a branch.", "عدّل الأنشطة أو الشركاء أو رأس المال أو افتح فرعاً."], close: ["Close the company cleanly: liquidation and CR cancellation.", "أغلق الشركة بشكل سليم: التصفية وإلغاء السجل."] },
    employee: { recruit: ["Approval, work visa and an authenticated contract before the employee travels.", "الموافقة وتأشيرة العمل وتوثيق العقد قبل سفر الموظف."], arrive: ["Medical test, residence permit, health card, payroll and housing paperwork.", "الفحص الطبي والإقامة والبطاقة الصحية والأجور وأوراق السكن."], renew: ["Every year: QID, health card, passport details, licence and contract changes.", "كل سنة: الإقامة والبطاقة الصحية وبيانات الجواز والرخصة وتعديل العقد."], move: ["Transfers, no-objection letters, new profession, or bringing the family.", "النقل وخطابات عدم الممانعة وتغيير المهنة أو استقدام العائلة."], exit: ["Cancel the permit and residence, settle end-of-service, handle exit.", "إلغاء التصريح والإقامة وتسوية مستحقات نهاية الخدمة وإجراءات الخروج."] },
  };
  function renderJourneys() {
    const stages = P.lifecycles[J.kind], st = stages[Math.min(J.step, stages.length - 1)], desc = JD[J.kind][st.id];
    $("#journeys").innerHTML = '<div class="wrap"><header class="sec-head rv"><p class="eyebrow">' + L("Lifecycle journeys", "رحلة المعاملات") + '</p><h2 class="h2 display">' + L("What do I need next?", "ما الذي أحتاجه بعد ذلك؟") + '</h2><p class="lead">' + L("Pick where you are. We show the services that usually come next, for a company or for one employee.", "اختر مرحلتك وسنعرض الخدمات التي تأتي عادةً بعدها، للشركة أو للموظف.") + "</p></header>" +
      '<div class="center-row rv"><div class="seg lg" role="group" aria-label="' + L("Journey", "الرحلة") + '"><button type="button" data-act="jkind" data-v="company" aria-pressed="' + (J.kind === "company") + '">' + ic("building", 16) + L("Company journey", "رحلة الشركة") + '</button><button type="button" data-act="jkind" data-v="employee" aria-pressed="' + (J.kind === "employee") + '">' + ic("user", 16) + L("Employee journey", "رحلة الموظف") + "</button></div></div>" +
      '<ol class="jr-rail rv">' + stages.map((s, i) => '<li class="' + (i < J.step ? "past" : i === J.step ? "now" : "") + '"><button type="button" data-act="jstep" data-v="' + i + '" aria-pressed="' + (i === J.step) + '" aria-label="' + L("Step " + (i + 1) + ": ", "المرحلة " + N(i + 1) + ": ") + esc(pk(s)) + '"><i>' + N(i + 1) + "</i><b>" + esc(pk(s)) + "</b><small>" + L(s.items.length + (s.items.length === 1 ? " service" : " services"), N(s.items.length) + (s.items.length === 1 ? " خدمة" : " خدمات")) + "</small></button></li>").join("") + "</ol>" +
      '<div class="jr-panel card rv" role="region" aria-label="' + esc(pk(st)) + '"><div class="jr-head"><div><span class="eyebrow">' + L("Step " + (J.step + 1) + " of " + stages.length, "المرحلة " + N(J.step + 1) + " من " + N(stages.length)) + "</span><h3>" + esc(pk(st)) + '</h3><p class="muted">' + L(desc[0], desc[1]) + '</p></div><div class="row wrap"><button class="btn ghost sm" type="button" data-act="jprev"' + (J.step === 0 ? " disabled" : "") + ">" + '<span class="flipx">' + arrow() + "</span>" + L("Back", "السابق") + '</button><button class="btn primary sm" type="button" data-act="jnext"' + (J.step >= stages.length - 1 ? " disabled" : "") + ">" + L("Next step", "المرحلة التالية") + arrow() + "</button></div></div>" +
      '<ul class="jr-items">' + st.items.map((id, i) => { const s = svc(id), on = cart.svc.indexOf(id) > -1; return '<li class="jr-item"><span class="jr-n">' + (i === 0 ? L("Start here", "ابدأ من هنا") : N(i + 1)) + '</span><b>' + esc(svcName(s)) + "</b><small>" + authChip(s.auth) + '<span>' + durShort(s) + "</span><span class=\"num\">" + L("from ", "من ") + M(s.fee) + '</span></small><span class="row"><button class="btn ghost sm' + (on ? " on" : "") + '" type="button" data-act="addsvc" data-id="' + id + '" aria-pressed="' + on + '">' + ic(on ? "check" : "plus", 14) + (on ? L("Added", "تمت الإضافة") : L("Add", "أضف")) + '</button><button class="btn soft sm" type="button" data-act="jump" data-id="' + id + '">' + L("Details", "التفاصيل") + "</button></span></li>"; }).join("") + "</ul></div></div>";
  }

  /* ---------- estimator ---------- */
  function renderEstimator() {
    $("#estimator").innerHTML = '<div class="wrap"><header class="sec-head rv"><p class="eyebrow">' + L("Price estimator", "حاسبة التكلفة") + '</p><h2 class="h2 display">' + L("Know the cost before you ask.", "اعرف التكلفة قبل أن تطلب.") + '</h2><p class="lead">' + L("Combine services and packs and say how many employees and vehicles. You get our fee and the government fees at cost, separately.", "اجمع الخدمات والباقات وحدّد عدد الموظفين والمركبات. تحصل على رسومنا والرسوم الحكومية بالتكلفة منفصلتين.") + "</p></header>" +
      '<div class="est-grid rv"><div class="card pad est-left"><div class="est-step"><h3><i>1</i>' + L("Choose packs", "اختر الباقات") + '</h3><div class="pack-chips" id="estPacks"></div></div>' +
      '<div class="est-step"><h3><i>2</i>' + L("Add services", "أضف خدمات") + '</h3><div class="search">' + ic("search", 18) + '<input class="input" id="estQ" type="search" autocomplete="off" placeholder="' + L("Search a service to add", "ابحث عن خدمة لإضافتها") + '" aria-label="' + L("Search a service to add", "ابحث عن خدمة لإضافتها") + '" aria-controls="estRes"></div><ul class="est-res" id="estRes"></ul><ul class="est-sel" id="estSel"></ul></div>' +
      '<div class="est-step"><h3><i>3</i>' + L("How many?", "كم العدد؟") + '</h3><div class="counts"><div class="count"><label for="estEmp">' + ic("users", 18) + L("Employees", "الموظفون") + '</label><div class="stepper-n"><button type="button" class="btn ghost icon sm" data-act="step" data-k="emp" data-d="-1" aria-label="' + L("Fewer employees", "تقليل الموظفين") + '">-</button><input class="input num" id="estEmp" type="number" min="1" max="500" value="' + cart.emp + '" data-in="emp"><button type="button" class="btn ghost icon sm" data-act="step" data-k="emp" data-d="1" aria-label="' + L("More employees", "زيادة الموظفين") + '">+</button></div></div>' +
      '<div class="count"><label for="estVeh">' + ic("car", 18) + L("Vehicles", "المركبات") + '</label><div class="stepper-n"><button type="button" class="btn ghost icon sm" data-act="step" data-k="veh" data-d="-1" aria-label="' + L("Fewer vehicles", "تقليل المركبات") + '">-</button><input class="input num" id="estVeh" type="number" min="1" max="500" value="' + cart.veh + '" data-in="veh"><button type="button" class="btn ghost icon sm" data-act="step" data-k="veh" data-d="1" aria-label="' + L("More vehicles", "زيادة المركبات") + '">+</button></div></div></div></div></div>' +
      '<aside class="card raised est-right" id="estSum" aria-live="polite"></aside></div></div>';
    updateEst();
  }
  function estResults(q) {
    const t = norm(q).split(/\s+/).filter(Boolean), res = $("#estRes"); if (!res) return;
    if (!t.length) { res.innerHTML = ""; return; }
    const r = P.services.filter((s) => t.every((x) => hayOf(s).indexOf(x) > -1)).slice(0, 7);
    res.innerHTML = r.length ? r.map((s) => { const on = cart.svc.indexOf(s.id) > -1; return '<li><button type="button" data-act="addsvc" data-id="' + s.id + '" aria-pressed="' + on + '"><span class="grow"><b>' + esc(svcName(s)) + "</b><small>" + esc(authLabel(s.auth)) + " · " + durShort(s) + " · " + unitLbl(unitOf(s)) + '</small></span><span class="num">' + M(s.fee) + "</span>" + ic(on ? "check" : "plus", 16) + "</button></li>"; }).join("") : '<li class="none">' + L("No match. Try another word, or ask us: we may still handle it.", "لا نتيجة. جرّب كلمة أخرى أو اسألنا، فقد نتولاها أيضاً.") + "</li>";
  }
  function updateEst() {
    const sum = $("#estSum"); if (!sum) return;
    const c = calc();
    $("#estPacks").innerHTML = P.bundles.map((b) => { const on = cart.bun.indexOf(b.id) > -1; return '<button type="button" class="pack-chip" data-act="addbun" data-id="' + b.id + '" aria-pressed="' + on + '">' + ic(on ? "check" : b.icon, 16) + esc(pk(b)) + "</button>"; }).join("");
    $("#estSel").innerHTML = c.lines.map((l) => '<li><span class="grow"><b>' + esc(l.name) + "</b><small>" + (l.kind === "pack" ? L("Pack, " + l.n + " services", "باقة، " + N(l.n) + " خدمات") + " · " : "") + (l.u === "one" ? unitLbl("one") : unitLbl(l.u) + (l.u === "mo" ? "" : " × " + N(l.q))) + '</small></span><span class="num">' + M(l.fee) + '</span><button type="button" class="mini" data-act="' + (l.kind === "pack" ? "addbun" : "addsvc") + '" data-id="' + l.id + '" aria-label="' + L("Remove", "إزالة") + '">' + ic("x", 14) + "</button></li>").join("");
    const skipped = cart.svc.filter((id) => !c.lines.some((l) => l.id === id));
    if (skipped.length) $("#estSel").insertAdjacentHTML("beforeend", '<li class="note-li">' + L(skipped.length + " service(s) already included in a pack", N(skipped.length) + " خدمة مشمولة ضمن باقة") + "</li>");
    const plan = cart.emp >= 10 || c.mo ? "business-care" : "payg", pn = P.plans.find((p) => p.id === plan);
    sum.innerHTML = '<div class="est-h"><span class="eyebrow">' + L("Your estimate", "تقديرك") + "</span><span class=\"chip warn plain\">" + L("Sample", "مثال") + "</span></div>" +
      (c.count ? '<dl class="est-lines"><div><dt>' + L("Our fees", "رسومنا") + "</dt><dd class=\"num\">" + M(c.fee) + "</dd></div>" + (c.save ? '<div class="sv"><dt>' + L("Pack savings included", "وفر الباقات المشمول") + '</dt><dd class="num">-' + M(c.save) + "</dd></div>" : "") + "<div><dt>" + L("Government fees (at cost)", "الرسوم الحكومية (بالتكلفة)") + " " + stChip(c.st) + '</dt><dd class="num">' + M(c.gov) + '</dd></div></dl><div class="est-total"><span>' + L("One-off total", "الإجمالي لمرة واحدة") + '</span><b class="num">' + M(c.total) + "</b></div>" + (c.mo ? '<p class="est-mo">+ ' + M(c.mo) + " " + L("per month (retainer services)", "شهرياً (خدمات الاشتراك)") + "</p>" : "") +
        '<p class="tiny muted">' + L("Government fees are sample estimates. Real fees are confirmed in your quote and paid at cost with receipts. No hidden mark-up.", "الرسوم الحكومية تقديرية. تُؤكَّد الرسوم الفعلية في عرض السعر وتُسدَّد بالتكلفة مع الإيصالات، دون أي زيادة مخفية.") + "</p>" +
        '<div class="est-plan">' + ic("sparkle", 16) + "<span>" + L("Suggested: <b>" + esc(pk(pn)) + "</b>" + (plan === "business-care" ? " covers " + cart.emp + " employees with a dedicated officer and Expiry Radar." : " is enough for now."), "المقترح: <b>" + esc(pk(pn)) + "</b>" + (plan === "business-care" ? " يغطي " + N(cart.emp) + " موظفاً مع معقّب مخصص ورادار الانتهاء." : " يكفيك حالياً.")) + '</span></div><div class="stack"><button class="btn primary lg" type="button" data-act="quote">' + L("Request this quote", "اطلب عرض السعر") + '</button><div class="row"><a class="btn whatsapp grow" href="' + WA + '" target="_blank" rel="noopener">' + ic("whatsapp", 16) + "WhatsApp</a>" + '<button class="btn ghost" type="button" data-act="clearcart">' + L("Clear", "مسح") + "</button></div></div>"
        : '<div class="empty">' + ic("receipt", 30) + "<b>" + L("Nothing selected yet", "لم تختر شيئاً بعد") + "</b><p>" + L("Pick a pack or search a service on the left. Your estimate builds up here.", "اختر باقة أو ابحث عن خدمة وسيظهر تقديرك هنا.") + '</p><button class="btn soft" type="button" data-act="addbun" data-id="hire">' + L("Try: New employee onboarding", "جرّب: باقة تعيين موظف جديد") + "</button></div>");
  }

  /* ---------- shared section header ---------- */
  const head = (eb, h, lead, cls) => '<header class="sec-head rv ' + (cls || "") + '"><p class="eyebrow">' + eb + '</p><h2 class="h2 display">' + h + "</h2>" + (lead ? '<p class="lead">' + lead + "</p>" : "") + "</header>";

  /* ---------- platform modules ---------- */
  const MAPP = { catalogue: "cps", workflow: "cps", vault: "cps", employees: "cs", radar: "cps", finance: "cps", comms: "cps", team: "cs", reports: "cs", partners: "sw" };
  function renderPlatform() {
    const apps = { c: L("Company", "الشركة"), p: L("Personal", "الأفراد"), s: L("Staff", "الموظفون"), w: L("Website", "الموقع") };
    $("#platform").innerHTML = '<div class="wrap">' + head(L("Everything in one place", "كل شيء في مكان واحد"), L("One website. One software. Every PRO service.", "موقع واحد. نظام واحد. كل خدمات المعقّب."), L("The same account opens the company dashboard, the personal app and the staff console. Ten modules share one catalogue, one tracker and one notification model.", "حساب واحد يفتح لوحة الشركة وتطبيق الأفراد ولوحة الموظفين. عشر وحدات تتشارك كتالوجاً ومساراً وتنبيهات واحدة.")) +
      '<ul class="mod-grid">' + P.modules.map((m, i) => '<li class="mod rv"><span class="mod-n num">' + String(i + 1).padStart(2, "0") + '</span><span class="mod-ic">' + ic(m.icon, 22) + "</span><h3>" + esc(pk(m)) + "</h3><p>" + esc(pk(m.text)) + '</p><span class="mod-apps">' + MAPP[m.id].split("").map((k) => "<i>" + apps[k] + "</i>").join("") + "</span></li>").join("") + "</ul>" +
      '<div class="center-row rv"><a class="btn gold lg" href="#signin">' + L("Open the apps", "افتح التطبيقات") + arrow() + "</a></div></div>";
  }

  /* ---------- expiry radar + compliance ---------- */
  function renderRadar() {
    const rows = radarRows(), hist = [68, 71, 74, 77, 80, P.company.compliance];
    const pts = hist.map((v, i) => [10 + i * 44, 52 - (v - 60) * 1.9]);
    const fix = [
      [L("Renew Rahim Uddin's QID and health card (expired)", "جدّد إقامة رحيم الدين وبطاقته الصحية (منتهية)"), "+6", "rp-renew"],
      [L("Upload the signed chamber membership form", "ارفع نموذج عضوية الغرفة الموقّع"), "+5", "chamber-renew"],
      [L("Renew Ahmed Ibrahim's QID (9 days left)", "جدّد إقامة أحمد إبراهيم (باقي 9 أيام)"), "+4", "rp-renew"],
    ];
    $("#radar").innerHTML = '<div class="wrap">' + head(L("Expiry Radar and Compliance score", "رادار الانتهاء ودرجة الامتثال"), L("Nothing expires by surprise.", "لا شيء ينتهي دون إنذار."), L("Every QID, passport, health card, work permit, CR, licence, establishment card, chamber certificate and lease is tracked for you. We warn you early, then renew in one click.", "نتابع لك كل هوية وجواز وبطاقة صحية وتصريح عمل وسجل ورخصة وبطاقة منشأة وشهادة غرفة وعقد إيجار. ننبّهك مبكراً ثم نجدّد بنقرة واحدة.")) +
      '<div class="rad-grid"><div class="rv"><ol class="alerts">' + [[90, L("Heads-up", "تنبيه مبكر"), "info"], [60, L("Plan the renewal", "خطّط للتجديد"), "info"], [30, L("Start the request", "ابدأ الطلب"), "warn"], [7, L("Urgent, we call you", "عاجل ونتصل بك"), "bad"]].map((a) => '<li class="' + a[2] + '"><b class="num">' + N(a[0]) + '</b><span>' + L("days before", "يوماً قبل") + "<small>" + a[1] + "</small></span></li>").join("") + '</ol><div class="chan"><span>' + ic("whatsapp", 16) + "WhatsApp</span><span>" + ic("mail", 16) + L("E-mail", "البريد") + "</span><span>" + ic("phone", 16) + "SMS</span></div>" +
      '<ul class="ticks">' + [L("Colour by urgency, always with the days left in words", "اللون حسب الاستعجال ومعه دائماً عدد الأيام بالنص"), L("One-click Renew now pre-fills the request", "زر جدّد الآن يعبّئ الطلب تلقائياً"), L("Renewals calendar and ICS export", "تقويم التجديدات وتصديرها بصيغة ICS"), L("Employees get their own self-service link", "رابط ذاتي لكل موظف لمتابعة مستنداته")].map((t) => "<li>" + ic("check-circle", 18) + "<span>" + t + "</span></li>").join("") + "</ul>" +
      '<div class="fines card pad"><small>' + L("Estimated penalties avoided this year (sample)", "غرامات متوقع تجنّبها هذا العام (مثال)") + '</small><b class="num count-up" data-to="18400" data-money="1">' + M(18400) + "</b></div></div>" +
      '<div class="rad-card card raised rv"><div class="row between"><h3>' + L("Expiry Radar", "رادار الانتهاء") + '</h3><span class="chip info plain">' + L("Live sample", "مثال مباشر") + '</span></div><ul class="rad-list">' + rows.map((r) => '<li><span class="dot ' + tone(r.d) + '"></span><span class="grow"><b>' + esc(rname(r)) + "</b><small>" + r.doc + '</small></span><span class="chip ' + tone(r.d) + '">' + dayTxt(r.d) + '</span><button class="btn ' + (r.d < 15 ? "primary" : "ghost") + ' sm" type="button" data-act="quote" data-svc="' + r.svc + '">' + L("Renew now", "جدّد الآن") + "</button></li>").join("") + "</ul></div>" +
      '<div class="comp-card card raised rv"><div class="row between"><h3>' + L("Compliance score", "درجة الامتثال") + '</h3><span class="chip ok">+' + N(hist[5] - hist[4]) + " " + L("this month", "هذا الشهر") + '</span></div><div class="comp-top">' + ring(P.company.compliance, 112, 11) + '<div class="grow"><svg class="spark" viewBox="0 0 230 70" role="img" aria-label="' + L("Score trend over six months: " + hist.join(", "), "اتجاه الدرجة خلال ستة أشهر: " + hist.map(N).join("، ")) + '"><polyline points="' + pts.map((p) => p.join(",")).join(" ") + '" fill="none" stroke="var(--ok)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' + pts.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === 5 ? 4 : 2.5) + '" fill="' + (i === 5 ? "var(--ok)" : "var(--surface)") + '" stroke="var(--ok)" stroke-width="2"/>').join("") + "</svg><small class=\"muted\">" + L("Last 6 months", "آخر 6 أشهر") + "</small></div></div>" +
      '<h4>' + L("Fix these 3 things", "أصلح هذه الأمور الثلاثة") + '</h4><ul class="fixes">' + fix.map((f, i) => "<li><i>" + N(i + 1) + '</i><span class="grow">' + f[0] + '</span><b class="chip ok plain">' + f[1] + '</b><button class="btn soft sm" type="button" data-act="quote" data-svc="' + f[2] + '">' + L("Fix", "إصلاح") + "</button></li>").join("") + "</ul></div></div></div>";
  }

  /* ---------- product tour (live mini mock-ups) ---------- */
  function reqChip(r) { const st = P.statuses[r.status]; return '<span class="chip ' + st.tone + '">' + pk(st) + "</span>"; }
  function tourCompany() {
    const open = P.requests.filter((r) => r.status !== "done").length, exp30 = P.employees.filter((e) => Math.min(P.daysLeft(e.qidExpiry), P.daysLeft(e.healthExpiry)) <= 30).length;
    const side = [["home", L("Overview", "نظرة عامة")], ["file", L("Requests", "الطلبات")], ["users", L("Employees", "الموظفون")], ["lock", L("Documents", "المستندات")], ["calendar", L("Renewals", "التجديدات")], ["wallet", L("Billing", "الفواتير")], ["chat", L("Messages", "الرسائل")], ["chart", L("Reports", "التقارير")]];
    return '<div class="win tour-win"><div class="win-bar"><i></i><i></i><i></i><span>client.html</span></div><div class="tw-body"><aside class="tw-side">' + side.map((s, i) => '<span class="' + (i === 0 ? "on" : "") + '">' + ic(s[0], 16) + "<em>" + s[1] + "</em></span>").join("") + '</aside><div class="tw-main"><div class="tw-kpis"><div class="kp score">' + ring(P.company.compliance, 56, 6) + "<span><small>" + L("Compliance", "الامتثال") + "</small><b>" + N(P.company.compliance) + "/" + N(100) + '</b></span></div><div class="kp"><small>' + L("Open requests", "طلبات مفتوحة") + "</small><b class=\"num\">" + N(open) + '</b></div><div class="kp"><small>' + L("Expiring in 30 days", "تنتهي خلال 30 يوماً") + '</small><b class="num warn">' + N(exp30) + '</b></div><div class="kp"><small>' + L("Wallet", "المحفظة") + '</small><b class="num">' + M(P.company.wallet) + "</b></div></div>" +
      '<div class="tw-cols"><div class="m-card"><b>' + L("Requests", "الطلبات") + "</b>" + P.requests.slice(0, 4).map((r) => { const s = svc(r.svc); return '<div class="m-row"><span class="grow"><b>' + esc(s ? svcName(s) : r.svc) + "</b><small>" + esc(whoOf(r)) + " · " + r.ref + "</small></span>" + reqChip(r) + "</div>"; }).join("") + '</div><div class="m-card"><b>' + L("Expiry Radar", "رادار الانتهاء") + "</b>" + radarRows().slice(0, 4).map((r) => '<div class="m-row"><span class="dot ' + tone(r.d) + '"></span><span class="grow"><b>' + esc(rname(r)) + "</b><small>" + r.doc + '</small></span><span class="chip ' + tone(r.d) + '">' + dayTxt(r.d) + "</span></div>").join("") + "</div></div></div></div></div>";
  }
  function tourPersonal() {
    const items = [[L("Residence permit (QID)", "الإقامة (بطاقة الهوية)"), 46], [L("Health card", "البطاقة الصحية"), 46], [L("Driving licence", "رخصة القيادة"), 19], [L("Vehicle registration", "استمارة المركبة"), 71], [L("Passport", "جواز السفر"), 380]];
    const fv = svc("family-visa"), fl = P.flowFor(fv);
    return '<div class="phone"><div class="ph-notch"></div><div class="ph-body"><div class="ph-hi"><small>' + L("Good morning", "صباح الخير") + "</small><b>" + L("Hi, Ahmed", "أهلاً أحمد") + '</b></div><div class="m-card"><div class="row between"><b>' + esc(svcName(fv)) + '</b><span class="chip info">' + L("In progress", "قيد التنفيذ") + "</span></div>" + stepsHtml(fl, 3, "mini") + '<p class="m-now">' + ic("clock", 14) + " " + esc(pk(fl[2])) + "</p></div>" +
      '<div class="m-card"><b>' + L("My Expiry Radar", "رادار مستنداتي") + "</b>" + items.map((x) => '<div class="m-row"><span class="dot ' + tone(x[1]) + '"></span><span class="grow"><b>' + x[0] + '</b></span><span class="chip ' + tone(x[1]) + '">' + dayTxt(x[1]) + "</span></div>").join("") + '</div><div class="ph-tiles">' + [["id", L("Renew QID", "تجديد الهوية")], ["users", L("Family visa", "تأشيرة عائلية")], ["car", L("Licence", "الرخصة")], ["stamp", L("Attest", "تصديق")]].map((t) => "<span>" + ic(t[0], 20) + "<em>" + t[1] + "</em></span>").join("") + '</div></div><div class="ph-tab">' + ["home", "file", "plus", "chat", "user"].map((n, i) => '<span class="' + (i === 0 ? "on" : "") + '">' + ic(n, 20) + "</span>").join("") + "</div></div>";
  }
  const TRK_SVCS = ["work-visa", "hc-new", "rp-renew"];
  function tourTracker() {
    const id = TOUR.svc || "work-visa", s = svc(id), fl = P.flowFor(s), now = 4;
    return '<div class="trk-mock card raised"><div class="trk-pick" role="group" aria-label="' + L("Service", "الخدمة") + '">' + TRK_SVCS.map((x) => '<button type="button" class="chip-btn" data-act="tourSvc" data-id="' + x + '" aria-pressed="' + (x === id) + '">' + esc(svcName(svc(x))) + "</button>").join("") + '</div><div class="trk-cols"><div><div class="row between"><h3>' + esc(svcName(s)) + '</h3><span class="chip info">PQ-24790</span></div><ol class="vsteps">' + fl.map((f, i) => '<li class="' + (i + 1 < now ? "done" : i + 1 === now ? "now" : "") + '"><i>' + (i + 1 < now ? ic("check", 14) : N(i + 1)) + "</i><span><b>" + esc(pk(f)) + "</b><small>" + (i + 1 < now ? I.date(P.iso(-(now - i) * 2)) : i + 1 === now ? L("ETA ", "المتوقع ") + I.date(P.iso(6)) : L("Next", "لاحقاً")) + "</small></span></li>").join("") + '</ol></div><div class="stack"><div class="banner warn">' + ic("alert", 20) + "<div><b>" + L("Action needed", "مطلوب إجراء منك") + "</b><p>" + L("Passport copy is blurred. Please upload a clear photo.", "صورة الجواز غير واضحة. يرجى رفع صورة أوضح.") + '</p></div></div><div class="m-card"><b>' + L("Documents for this service", "مستندات هذه الخدمة") + "</b>" + s.docs.map((k, i) => '<div class="m-row"><span class="tick ' + (i === 1 ? "miss" : "ok") + '">' + ic(i === 1 ? "upload" : "check", 12) + '</span><span class="grow">' + esc(pk(P.docs[k])) + '</span><span class="chip ' + (i === 1 ? "warn" : "ok") + ' plain">' + (i === 1 ? L("Missing", "ناقص") : L("Received", "مستلم")) + "</span></div>").join("") + '</div><div class="bubble">' + ic("whatsapp", 16) + "<span><b>" + esc(isAr() ? P.officers[2].ar : P.officers[2].name) + "</b>" + L("Approved by the labour office. I will send the visa slip today.", "تمت موافقة وزارة العمل. سأرسل لك التأشيرة اليوم.") + "</span></div></div></div></div>";
  }
  function renderTour() {
    const caps = { company: [L("Company dashboard", "لوحة الشركة"), L("Compliance score, requests, Expiry Radar, wallet and bulk renewals for every employee.", "درجة الامتثال والطلبات ورادار الانتهاء والمحفظة والتجديد الجماعي لكل موظف."), "client.html"], personal: [L("Individual app", "تطبيق الأفراد"), L("A light, mobile-first app for residents: applications, family and every expiry.", "تطبيق خفيف للجوال للمقيمين: الطلبات والعائلة وكل تاريخ انتهاء."), "personal.html"], tracker: [L("Live tracker", "المتتبّع المباشر"), L("Stage names are specific to each service, with ETA, missing documents and a chat with your officer.", "أسماء المراحل خاصة بكل خدمة، مع الموعد المتوقع والمستندات الناقصة ومحادثة مع معقّبك."), "personal.html"] };
    const c = caps[TOUR.tab];
    $("#tour").innerHTML = '<div class="wrap">' + head(L("Product tour", "جولة في المنتج"), L("Your whole PRO desk, live.", "مكتب المعقّب كاملاً، مباشرةً."), L("Built live below, not screenshots. Switch the view.", "هذه نماذج حيّة وليست صوراً. بدّل العرض."), "center") +
      '<div class="tour rv"><div class="center-row"><div class="tabs" role="tablist" aria-label="' + L("Product tour", "جولة في المنتج") + '">' + [["company", L("Company dashboard", "لوحة الشركة")], ["personal", L("Individual app", "تطبيق الأفراد")], ["tracker", L("Live tracker", "المتتبّع المباشر")]].map((t) => '<button type="button" role="tab" data-act="tour" data-v="' + t[0] + '" aria-selected="' + (TOUR.tab === t[0]) + '">' + t[1] + "</button>").join("") + '</div></div><div class="tour-stage" role="tabpanel">' + (TOUR.tab === "company" ? tourCompany() : TOUR.tab === "personal" ? tourPersonal() : tourTracker()) + '</div><div class="tour-cap"><div><b>' + c[0] + "</b><p>" + c[1] + '</p></div><a class="btn soft" href="' + c[2] + '">' + L("Open the demo", "افتح النسخة التجريبية") + arrow() + "</a></div></div></div>";
  }

  /* ---------- how it works ---------- */
  function renderHow() {
    const st = [["search", L("Choose", "اختر"), L("Pick services or a ready pack. See the fee and the documents first.", "اختر الخدمات أو باقة جاهزة. نعرض الرسوم والمستندات من البداية.")], ["upload", L("Share documents", "شارك المستندات"), L("Upload a photo or send it on WhatsApp. Forms are filled for you.", "ارفع صورة أو أرسلها عبر واتساب. نملأ النماذج عنك.")], ["shield", L("We submit and follow up", "نقدّم ونتابع"), L("We submit through authorised channels with your authorisation and chase every stage.", "نقدّم عبر القنوات المعتمدة بتفويضك ونتابع كل مرحلة.")], ["truck", L("Track and collect", "تابع واستلم"), L("Live status, then delivery to your office or door, with receipts for every fee.", "حالة مباشرة ثم توصيل إلى مكتبك أو بابك، مع إيصال لكل رسم.")]];
    $("#how").innerHTML = '<div class="wrap">' + head(L("How it works", "كيف نعمل"), L("Four steps. No queues, no portals.", "أربع خطوات. بلا طوابير ولا بوابات."), "", "center") + '<ol class="how-grid">' + st.map((s, i) => '<li class="rv"><span class="how-n" aria-hidden="true">' + N(i + 1) + '</span><span class="how-ic">' + ic(s[0], 24) + "</span><h3>" + s[1] + "</h3><p>" + s[2] + "</p></li>").join("") + "</ol></div>";
  }

  /* ---------- plans ---------- */
  function renderPlans() {
    $("#plans").innerHTML = '<div class="wrap">' + head(L("Plans", "الخطط"), L("Pay per request, or put a PRO officer on retainer.", "ادفع لكل طلب، أو خصّص معقّباً باشتراك."), L("Sample prices. Government fees are always extra, at cost, with receipts.", "أسعار تجريبية. الرسوم الحكومية دائماً إضافية وبالتكلفة مع الإيصالات."), "center") +
      '<div class="center-row rv"><div class="seg" role="group" aria-label="' + L("Billing period", "فترة الفوترة") + '"><button type="button" data-act="billing" data-v="m" aria-pressed="' + !PL.annual + '">' + L("Monthly", "شهري") + '</button><button type="button" data-act="billing" data-v="y" aria-pressed="' + PL.annual + '">' + L("Annual", "سنوي") + ' <em class="chip gold plain">' + L("2 months free", "شهران مجاناً") + "</em></button></div></div>" +
      '<div class="plan-grid">' + P.plans.map((p) => {
        const price = p.price === null ? L("Custom", "حسب الاتفاق") : p.price === 0 ? M(0) : M(PL.annual ? Math.round((p.price * 10) / 12) : p.price);
        const unit = p.price === null ? "" : p.price === 0 ? pk(p.unit) : (isAr() ? "شهرياً" : "per month") + (PL.annual ? " · " + L("billed " + M(p.price * 10) + " a year", "تُدفع " + M(p.price * 10) + " سنوياً") : "");
        return '<article class="plan card rv' + (p.popular ? " pop" : "") + '">' + (p.popular ? '<span class="plan-flag">' + L("Most chosen", "الأكثر اختياراً") + "</span>" : "") + "<h3>" + esc(pk(p)) + '</h3><div class="plan-price"><b class="num">' + price + "</b><small>" + (unit || " ") + '</small></div><ul class="ticks">' + pk(p.points).map((t) => "<li>" + ic("check-circle", 18) + "<span>" + esc(t) + "</span></li>").join("") + '</ul><button class="btn ' + (p.popular ? "primary" : "ghost") + ' lg" type="button" data-act="quote" data-plan="' + p.id + '">' + (p.price === null ? L("Talk to sales", "تحدث مع المبيعات") : L("Choose " + pk(p), "اختر " + pk(p))) + "</button></article>";
      }).join("") + '</div><p class="note center">' + ic("alert", 14) + " " + L("Sample prices for design purposes. Final plans and fees will be confirmed.", "أسعار تجريبية لأغراض التصميم. ستُعتمد الخطط والرسوم النهائية لاحقاً.") + "</p></div>";
  }

  /* ---------- trust ---------- */
  function renderTrust() {
    const t = [["lock", L("Encrypted in transit and at rest", "تشفير أثناء النقل وعند التخزين"), L("Documents travel over TLS and sit in an encrypted vault. This is the design goal for the real build.", "تنتقل المستندات عبر TLS وتُحفظ في خزنة مشفّرة. هذا هدف التصميم للنسخة الفعلية.")], ["users", L("Role-based access and audit log", "صلاحيات حسب الدور وسجل تدقيق"), L("Staff see only what their job needs. Every view and change is logged.", "يرى الموظف ما تتطلبه مهمته فقط، وكل اطلاع أو تعديل يُسجَّل.")], ["receipt", L("A receipt for every fee", "إيصال لكل رسم"), L("Government fees are paid at cost and the receipt is attached to your request.", "تُسدَّد الرسوم الحكومية بالتكلفة ويُرفق الإيصال بطلبك.")], ["shield", L("Authorised channels only", "قنوات معتمدة فقط"), L("We act under your power of attorney. We never ask for your personal portal passwords.", "نعمل بوكالتك ولا نطلب منك كلمات مرور بواباتك الشخصية.")], ["globe", L("Privacy by design", "الخصوصية في التصميم"), L("Built to respect Qatar's data protection rules. We keep only what a service needs.", "مصمّم لاحترام قواعد حماية البيانات في قطر. نحتفظ بما تحتاجه الخدمة فقط.")], ["clock", L("Response-time goal: 1 working hour", "هدف الاستجابة: ساعة عمل"), L("A goal, not a guarantee. Urgent expiries are escalated to a senior officer.", "هدف وليس ضماناً. تُصعَّد التواريخ العاجلة إلى معقّب أول.")]];
    $("#trust").innerHTML = '<div class="wrap">' + head(L("Security and trust", "الأمان والثقة"), L("Your documents deserve a vault, not an inbox.", "مستنداتك تستحق خزنة لا صندوق بريد."), L("Sample copy for the design. We do not claim any certification, and every statement is confirmed before launch.", "نص تجريبي للتصميم. لا ندّعي أي شهادة اعتماد، وتُراجَع كل عبارة قبل الإطلاق."), "") +
      '<ul class="trust-grid">' + t.map((x) => '<li class="rv"><span class="mod-ic">' + ic(x[0], 22) + "</span><h3>" + x[1] + "</h3><p>" + x[2] + "</p></li>").join("") + '</ul><ol class="protect rv">' + [[L("Upload", "الرفع"), L("TLS connection", "اتصال TLS")], [L("Vault", "الخزنة"), L("Encrypted storage", "تخزين مشفّر")], [L("Access", "الوصول"), L("Role-based, logged", "حسب الدور مع تسجيل")], [L("Retention", "الاحتفاظ"), L("Deleted when no longer needed", "الحذف عند انتفاء الحاجة")]].map((s, i) => "<li><i>" + N(i + 1) + "</i><b>" + s[0] + "</b><small>" + s[1] + "</small></li>").join("") + "</ol></div>";
  }

  /* ---------- partners ---------- */
  function renderPartners() {
    const per = 1200, rate = 10, mo = Math.round(PART.n * per * rate / 100);
    $("#partners").innerHTML = '<div class="wrap part-grid"><div class="rv">' + head(L("Partner programme", "برنامج الشركاء"), L("Refer clients. Earn on every renewal.", "أحِل العملاء واكسب من كل تجديد."), L("For accountants, law firms, landlords and business-setup consultants. You get a referral link, a partner dashboard and a commission for as long as your client stays.", "للمحاسبين والمكاتب القانونية والملاك ومستشاري تأسيس الأعمال. تحصل على رابط إحالة ولوحة شريك وعمولة طوال بقاء عميلك.")) +
      '<ul class="ticks">' + [L("Sample commission: " + rate + "% of our fees", "عمولة تجريبية: " + N(rate) + "% من رسومنا"), L("Your clients get priority onboarding", "عملاؤك يحصلون على أولوية في الإعداد"), L("Track referrals and payouts in your dashboard", "تابع الإحالات والمدفوعات من لوحتك")].map((t) => "<li>" + ic("check-circle", 18) + "<span>" + t + "</span></li>").join("") + '</ul><button class="btn primary lg" type="button" data-act="partner">' + L("Become a partner", "كن شريكاً") + "</button></div>" +
      '<div class="card raised pad calc rv"><span class="eyebrow">' + L("Commission estimator (sample)", "حاسبة العمولة (مثال)") + '</span><label for="partN" class="est-lbl"><span>' + L("Clients you refer", "العملاء الذين تحيلهم") + '</span><output class="num" id="partOut">' + N(PART.n) + '</output></label><input type="range" id="partN" min="1" max="50" value="' + PART.n + '" data-in="part"><div class="calc-res"><small>' + L("Estimated monthly commission", "العمولة الشهرية التقديرية") + '</small><b class="num" id="partRes">' + M(mo) + "</b><small>" + L("Assumes " + M(per) + " of our fees per client per month.", "بافتراض رسوم قدرها " + M(per) + " لكل عميل شهرياً.") + '</small></div><div class="reflink"><span class="mono">proqatar.example/r/your-firm</span><button class="btn ghost sm" type="button" data-act="copy">' + ic("link", 14) + L("Copy link", "نسخ الرابط") + "</button></div></div></div>";
  }

  /* ---------- FAQ ---------- */
  function renderFaq() {
    const q = [
      [L("Are you a government entity?", "هل أنتم جهة حكومية؟"), L("No. ProQatar is a private PRO service provider and is not affiliated with any ministry. We submit on your behalf through authorised channels.", "لا. برو قطر مزوّد خاص لخدمات المعقّبين ولا نتبع أي وزارة. نقدّم الطلبات نيابةً عنك عبر القنوات المعتمدة.")],
      [L("What do I pay for?", "ما الذي أدفعه؟"), L("Our service fee plus the government fee, which is paid at cost with the receipt attached. They are shown separately, always.", "رسوم خدمتنا مع الرسوم الحكومية التي تُسدَّد بالتكلفة ويُرفق إيصالها. نعرضهما منفصلين دائماً.")],
      [L("How long does a service take?", "كم تستغرق الخدمة؟"), L("Each service shows an indicative time. The authority decides the final date, and we update you at every stage.", "تعرض كل خدمة مدة إرشادية. تحدد الجهة الموعد النهائي، ونحدّثك عند كل مرحلة.")],
      [L("What if my service is not listed?", "وماذا لو لم تكن خدمتي مدرجة؟"), L("Ask us. The catalogue covers " + P.services.length + " services, and our officers handle other requests case by case.", "اسألنا. يغطي الكتالوج " + N(P.services.length) + " خدمة، ويتولى معقّبونا الطلبات الأخرى كل حالة على حدة.")],
      [L("Do you need my government portal password?", "هل تحتاجون كلمة مرور بوابتي الحكومية؟"), L("No. We work with your authorisation (a digital power of attorney, signed electronically) and your documents.", "لا. نعمل بتفويضك (وكالة رقمية موقّعة إلكترونياً) ومستنداتك.")],
      [L("How do reminders work?", "كيف تعمل التذكيرات؟"), L("The Expiry Radar warns you 90, 60, 30 and 7 days before an expiry by WhatsApp, e-mail and SMS, with a one-click renewal.", "ينبّهك رادار الانتهاء قبل 90 و60 و30 و7 أيام عبر واتساب والبريد والرسائل، مع تجديد بنقرة واحدة.")],
      [L("Which languages are supported?", "ما اللغات المدعومة؟"), L("English and Arabic today. Hindi, Urdu, Malayalam, Tagalog and Bengali are planned for employee-facing pages.", "الإنجليزية والعربية حالياً، وتُخطَّط الهندية والأردية والمالايالامية والتاغالوغية والبنغالية لصفحات الموظفين.")],
      [L("How can I pay?", "كيف أدفع؟"), L("Prepaid wallet, card or bank transfer. Large invoices can use a payment plan.", "بمحفظة مسبقة الدفع أو بطاقة أو تحويل بنكي. ويمكن تقسيط الفواتير الكبيرة.")],
    ];
    $("#faq").innerHTML = '<div class="wrap faq-grid">' + head(L("FAQ", "الأسئلة الشائعة"), L("Good questions.", "أسئلة وجيهة."), "") + '<div class="faq rv">' + q.map((x, i) => '<details' + (i === 0 ? " open" : "") + "><summary>" + x[0] + "<span class=\"fq-i\">" + ic("plus", 18) + "</span></summary><p>" + x[1] + "</p></details>").join("") + "</div></div>";
  }

  /* ---------- contact ---------- */
  function renderContact() {
    const b = P.brand;
    $("#contact").innerHTML = '<div class="wrap">' + head(L("Contact", "تواصل معنا"), L("Talk to a PRO officer.", "تحدث مع معقّب."), L("WhatsApp is the fastest. Or leave your details and we will call you back.", "واتساب هو الأسرع. أو اترك بياناتك وسنتصل بك.")) +
      '<div class="ct-grid"><div class="ct-side rv"><a class="btn whatsapp lg" href="' + WA + '" target="_blank" rel="noopener">' + ic("whatsapp", 20) + L("Chat on WhatsApp", "تحدث عبر واتساب") + '</a><ul class="ct-list"><li>' + ic("phone", 18) + '<span dir="ltr">' + esc(b.phone) + "</span></li><li>" + ic("mail", 18) + '<span dir="ltr">' + esc(b.email) + "</span></li><li>" + ic("pin", 18) + "<span>" + esc(pk(b.address)) + "</span></li><li>" + ic("clock", 18) + "<span>" + L("Sun to Thu, 8:00 to 17:00 (sample hours)", "الأحد إلى الخميس، 8:00 إلى 17:00 (ساعات تجريبية)") + "</span></li></ul><p class=\"muted small\">" + L("Response goal: within one working hour.", "هدف الاستجابة: خلال ساعة عمل.") + "</p></div>" +
      '<form class="card pad ct-form rv" id="ctForm" novalidate>' + formFields("ct") + '<div class="row between wrap"><small class="muted">' + L("Nothing is sent to any authority. This is a demo form.", "لا يُرسل شيء إلى أي جهة. هذا نموذج تجريبي.") + '</small><button class="btn primary lg" type="submit">' + L("Send message", "إرسال") + "</button></div></form></div></div>";
  }
  function formFields(p, topic) {
    const tp = [["co", L("Company services", "خدمات الشركات")], ["pe", L("Individual services", "خدمات الأفراد")], ["plan", L("Plans and pricing", "الخطط والأسعار")], ["partner", L("Partner programme", "برنامج الشركاء")], ["other", L("Something else", "أمر آخر")]];
    return '<div class="f2"><label class="field"><span>' + L("Full name", "الاسم الكامل") + ' *</span><input class="input" name="name" data-req autocomplete="name" id="' + p + 'n"><em class="err" aria-live="polite"></em></label>' +
      '<label class="field"><span>' + L("Phone or WhatsApp", "الهاتف أو واتساب") + ' *</span><input class="input" name="phone" data-req data-type="phone" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="+974 5500 0000"><em class="err" aria-live="polite"></em></label></div>' +
      '<div class="f2"><label class="field"><span>' + L("E-mail (optional)", "البريد (اختياري)") + '</span><input class="input" name="email" data-type="email" inputmode="email" autocomplete="email" dir="ltr"><em class="err" aria-live="polite"></em></label>' +
      '<label class="field"><span>' + L("Topic", "الموضوع") + '</span><select class="input" name="topic">' + tp.map((t) => '<option value="' + t[0] + '"' + (t[0] === topic ? " selected" : "") + ">" + t[1] + "</option>").join("") + "</select></label></div>" +
      '<label class="field"><span>' + L("How can we help?", "كيف نساعدك؟") + ' *</span><textarea class="input" name="msg" rows="4" data-req></textarea><em class="err" aria-live="polite"></em></label>';
  }
  function validate(form) {
    let ok = true, firstBad = null;
    $$("[name]", form).forEach((f) => {
      const v = f.value.trim(), box = f.closest(".field"), err = box && $(".err", box); let m = "";
      if (f.hasAttribute("data-req") && !v) m = L("This field is required.", "هذا الحقل مطلوب.");
      else if (v && f.dataset.type === "phone" && !/^\+?[\d\s()-]{7,}$/.test(v)) m = L("Enter a valid phone number.", "أدخل رقم هاتف صحيحاً.");
      else if (v && f.dataset.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) m = L("Enter a valid e-mail address.", "أدخل بريداً إلكترونياً صحيحاً.");
      if (err) err.textContent = m;
      if (m) { ok = false; f.setAttribute("aria-invalid", "true"); firstBad = firstBad || f; } else f.removeAttribute("aria-invalid");
    });
    if (firstBad) firstBad.focus();
    return ok;
  }

  /* ---------- sign-in doors + footer ---------- */
  function renderSignin() {
    $("#signin").innerHTML = '<div class="wrap">' + head(L("Sign in", "تسجيل الدخول"), L("One account, three doors.", "حساب واحد وثلاثة أبواب."), L("Choose how you use ProQatar. In this demo you can open every app.", "اختر كيف تستخدم برو قطر. في هذه النسخة التجريبية يمكنك فتح كل التطبيقات."), "center") +
      '<ul class="door-grid">' + DOORS().map((d, i) => '<li class="rv"><a class="door" href="' + d.href + '"><span class="mod-ic">' + ic(d.ico, 24) + "</span><h3>" + d.t + "</h3><p>" + d.d + '</p><span class="door-go">' + L("Open", "افتح") + arrow() + "</span></a></li>").join("") + "</ul>" +
      '<div class="cta-band rv"><div><h2 class="display">' + L("Stop queuing. Start tracking.", "كفى طوابير. ابدأ التتبّع.") + "</h2><p>" + L("Tell us what you need and get a clear estimate today.", "أخبرنا بما تحتاجه واحصل على تقدير واضح اليوم.") + '</p></div><div class="row wrap"><button class="btn gold lg" type="button" data-act="quote">' + L("Get a quote", "اطلب عرض سعر") + '</button><a class="btn whatsapp lg" href="' + WA + '" target="_blank" rel="noopener">' + ic("whatsapp", 18) + "WhatsApp</a></div></div></div>";
  }
  function renderFooter() {
    const lk = (h, t, extra) => '<a href="' + h + '"' + (extra || "") + ">" + t + "</a>";
    $("#ftr").innerHTML = '<div class="wrap"><div class="ft-grid"><div><a class="logo" href="#top">' + LOGO + '<span class="logo-word">Pro<b>Qatar</b></span></a><p class="muted small">' + esc(pk(P.brand.tagline)) + '</p><div class="row wrap">' + langBtn("sm") + themeBtn("sm") + "</div></div>" +
      '<nav aria-label="' + L("Services", "الخدمات") + '"><h4>' + L("Services", "الخدمات") + "</h4>" + ["company", "labour", "residence", "health", "documents"].map((c) => '<a href="#services" data-act="cat" data-v="' + c + '">' + catName(c) + "</a>").join("") + "</nav>" +
      '<nav aria-label="' + L("Company", "الشركة") + '"><h4>' + L("Explore", "استكشف") + "</h4>" + lk("#bundles", L("Packs", "الباقات")) + lk("#journeys", L("Journeys", "الرحلات")) + lk("#estimator", L("Estimator", "حاسبة التكلفة")) + lk("#plans", L("Plans", "الخطط")) + lk("#partners", L("Partners", "الشركاء")) + lk("#faq", L("FAQ", "الأسئلة")) + "</nav>" +
      '<nav aria-label="' + L("Sign in", "الدخول") + '"><h4>' + L("Sign in", "الدخول") + "</h4>" + DOORS().map((d) => lk(d.href, d.t)).join("") + "</nav></div>" +
      '<p class="disclaimer">' + esc(pk(P.brand.disclaimer)) + '</p><p class="tiny muted">© 2026 ProQatar. ' + L("Placeholder brand, names, numbers and fees are samples.", "العلامة والأسماء والأرقام والرسوم المعروضة أمثلة تجريبية.") + "</p></div>";
  }

  /* ---------- quote dialog ---------- */
  function openQuote(o) {
    o = o || {};
    if (o.svc && cart.svc.indexOf(o.svc) < 0) cart.svc.push(o.svc);
    if (o.bun && cart.bun.indexOf(o.bun) < 0) cart.bun.push(o.bun);
    renderQuotePill(); updateEst();
    const c = calc(), pl = o.plan ? P.plans.find((p) => p.id === o.plan) : null;
    const d = openDialog('<div class="dlg-h"><div><span class="eyebrow">' + L("Request a quote", "اطلب عرض سعر") + "</span><h3>" + (pl ? L("Start with ", "ابدأ مع ") + esc(pk(pl)) : L("Tell us what you need", "أخبرنا بما تحتاجه")) + '</h3></div><button class="btn ghost icon" type="button" data-act="closedlg" aria-label="' + L("Close", "إغلاق") + '">' + ic("x", 20) + "</button></div>" +
      '<form id="quoteForm" novalidate>' + (c.count ? '<ul class="q-sum">' + c.lines.map((l) => "<li><span>" + esc(l.name) + (l.u !== "one" && l.u !== "mo" ? " <em>× " + N(l.q) + "</em>" : "") + '</span><b class="num">' + M(l.fee + l.gov) + "</b></li>").join("") + '</ul><div class="q-tot"><span>' + L("Estimate (our fee + government fees at cost)", "التقدير (رسومنا + الرسوم الحكومية بالتكلفة)") + " " + stChip(c.st) + '</span><b class="num">' + M(c.total) + "</b></div>" : '<p class="muted">' + L("No services selected yet. Describe what you need below, or browse the catalogue.", "لم تختر خدمات بعد. صف ما تحتاجه أدناه أو تصفّح الكتالوج.") + "</p>") +
      '<div class="f2"><label class="field"><span>' + L("Full name", "الاسم الكامل") + ' *</span><input class="input" name="name" data-req autocomplete="name" autofocus><em class="err" aria-live="polite"></em></label><label class="field"><span>' + L("Phone or WhatsApp", "الهاتف أو واتساب") + ' *</span><input class="input" name="phone" data-req data-type="phone" inputmode="tel" dir="ltr" placeholder="+974 5500 0000"><em class="err" aria-live="polite"></em></label></div>' +
      '<label class="field"><span>' + L("E-mail (optional)", "البريد (اختياري)") + '</span><input class="input" name="email" data-type="email" inputmode="email" dir="ltr"><em class="err" aria-live="polite"></em></label>' +
      '<label class="field"><span>' + L("Notes (optional)", "ملاحظات (اختياري)") + '</span><textarea class="input" name="msg" rows="3"' + (c.count ? "" : " data-req") + ">" + esc(o.note || "") + "</textarea><em class=\"err\" aria-live=\"polite\"></em></label>" +
      '<p class="tiny muted">' + L("We contact you by WhatsApp or phone to confirm. Nothing is submitted to any authority. Demo form.", "نتواصل معك عبر واتساب أو الهاتف للتأكيد. لا يُقدَّم شيء لأي جهة. نموذج تجريبي.") + '</p><div class="row end"><button class="btn ghost" type="button" data-act="closedlg">' + L("Cancel", "إلغاء") + '</button><button class="btn primary" type="submit">' + L("Send request", "إرسال الطلب") + "</button></div></form>", L("Request a quote", "اطلب عرض سعر"));
    return d;
  }
  function quoteDone() {
    const ref = "QR-" + (10000 + Math.floor(Math.random() * 89999)), d = $(".dlg", dlg.wrap);
    d.innerHTML = '<div class="done"><span class="done-ic">' + ic("check-circle", 44) + "</span><h3>" + L("Request received", "تم استلام طلبك") + '</h3><p class="muted">' + L("Reference " + ref + ". A PRO officer will contact you shortly on WhatsApp or phone.", "الرقم المرجعي " + ref + ". سيتواصل معك معقّب قريباً عبر واتساب أو الهاتف.") + '</p><p class="tiny muted">' + L("Demo only: nothing was sent.", "نسخة تجريبية: لم يُرسل شيء.") + '</p><div class="row center"><a class="btn primary" href="personal.html">' + L("See a tracker", "شاهد المتتبّع") + '</a><button class="btn ghost" type="button" data-act="closedlg" autofocus>' + L("Close", "إغلاق") + "</button></div></div>";
    const b = $("[autofocus]", d); if (b) b.focus();
    cart.svc = []; cart.bun = []; renderQuotePill(); updateEst(); updateServices();
  }

  /* ---------- events ---------- */
  function closeMenus() { const m = $("#siMenu"); if (m && !m.hidden) { m.hidden = true; const b = $("#siBtn"); if (b) b.setAttribute("aria-expanded", "false"); } }
  const rerenderSvc = () => keepFocus(() => { renderServicesShell(); updateServices(); });
  const ACT = {
    lang: () => I.set(isAr() ? "en" : "ar"),
    theme: toggleTheme,
    signin: (t) => { const m = $("#siMenu"), open = m.hidden; m.hidden = !open; t.setAttribute("aria-expanded", String(open)); if (open) { const a = $("a", m); if (a) a.focus(); } },
    drawer: () => openDrawer(),
    closedlg: () => closeDialog(),
    quote: (t) => openQuote({ svc: t.dataset.svc, bun: t.dataset.bun, plan: t.dataset.plan }),
    upd: (t) => openUpdate(t.dataset.id),
    updcheck: (t) => { const u = updById(t.dataset.id); closeDialog(true); openQuote({ svc: u.svcs[0], note: L("Please check how this update affects me: ", "يرجى التحقق من أثر هذا المستجد عليّ: ") + L(u.en, u.ar) }); },
    updauth: (t) => { U.auth = t.dataset.v; keepFocus(() => { renderUpdates(); settle(); }); },
    updnew: () => { U.news = !U.news; keepFocus(() => { renderUpdates(); settle(); }); },
    updreset: () => { U.q = ""; U.auth = "all"; U.news = false; renderUpdates(); settle(); },
    toast: (t) => toast(t.dataset.m),
    aud: (t) => { S.aud = t.dataset.v; S.limit = PAGE; rerenderSvc(); },
    cat: (t) => { S.cat = t.dataset.v; S.limit = PAGE; updateServices(); },
    view: (t) => { S.view = t.dataset.v; rerenderSvc(); },
    poptoggle: () => { S.pop = !S.pop; S.limit = PAGE; rerenderSvc(); },
    favtoggle: () => { S.fav = !S.fav; S.limit = PAGE; rerenderSvc(); },
    fav: (t) => { const id = t.dataset.id; if (S.favs.has(id)) S.favs.delete(id); else { S.favs.add(id); toast(L("Saved to your list", "تم الحفظ في قائمتك")); } $("#favN").textContent = N(S.favs.size); refreshCard(id); const n = $('[data-act="fav"][data-id="' + id + '"]'); if (n) n.focus({ preventScroll: true }); },
    detail: (t) => { const id = t.dataset.id; if (t.dataset.jump) return focusService(id); if (S.open.has(id)) S.open.delete(id); else { S.open.add(id); touchRecent(id); } refreshCard(id); $("#svcRecent").innerHTML = ""; updateServices(); const n = $('[data-act="detail"][data-id="' + id + '"]'); if (n) n.focus({ preventScroll: true }); },
    more: () => { S.limit += PAGE; keepFocus(updateServices); },
    clearfilters: () => { Object.assign(S, { q: "", cat: "all", aud: "all", auth: "all", dur: "all", pop: false, fav: false, view: "cards", limit: PAGE }); renderServicesShell(); updateServices(); },
    azjump: (t, e) => { e.preventDefault(); const h = document.getElementById("az-" + t.dataset.v); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); },
    addsvc: (t) => addSvc(t.dataset.id),
    addbun: (t) => addBun(t.dataset.id),
    bunsel: (t) => { B.sel = t.dataset.id; renderBundleDetail(); },
    jump: (t) => focusService(t.dataset.id),
    jkind: (t) => { J.kind = t.dataset.v; J.step = 0; renderJourneys(); settle(); },
    jstep: (t) => { J.step = +t.dataset.v; keepFocus(() => { renderJourneys(); settle(); }); },
    jprev: () => { J.step = Math.max(0, J.step - 1); renderJourneys(); settle(); },
    jnext: () => { J.step = Math.min(P.lifecycles[J.kind].length - 1, J.step + 1); renderJourneys(); settle(); const b = $("[data-act=jnext]"); if (b) b.focus({ preventScroll: true }); },
    step: (t) => { const k = t.dataset.k; cart[k] = Math.max(1, Math.min(500, cart[k] + +t.dataset.d)); $(k === "emp" ? "#estEmp" : "#estVeh").value = cart[k]; updateEst(); renderQuotePill(); },
    clearcart: () => { cart.svc = []; cart.bun = []; afterCart(); },
    trackref: (t) => { $("#trackRef").value = t.dataset.v; doTrack(t.dataset.v); },
    tour: (t) => { TOUR.tab = t.dataset.v; keepFocus(() => { renderTour(); settle(); }); },
    tourSvc: (t) => { TOUR.svc = t.dataset.id; keepFocus(() => { renderTour(); settle(); }); },
    billing: (t) => { PL.annual = t.dataset.v === "y"; keepFocus(() => { renderPlans(); settle(); }); },
    partner: () => { const f = $("#ctForm"); $("#contact").scrollIntoView({ behavior: "smooth" }); const s = $("select[name=topic]", f); if (s) s.value = "partner"; setTimeout(() => $("#ctn").focus({ preventScroll: true }), 500); },
    copy: () => { try { navigator.clipboard.writeText("proqatar.example/r/your-firm"); } catch (e) { /* ignore */ } toast(L("Referral link copied (demo)", "تم نسخ رابط الإحالة (تجريبي)")); },
  };
  function settle() { $$(".rv").forEach((n) => n.classList.add("in")); }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]");
    if (!e.target.closest(".signin")) closeMenus();
    if (!t) return;
    const fn = ACT[t.dataset.act]; if (fn) fn(t, e);
    if (t.dataset.act === "closedlg" && t.tagName === "A") closeDialog(true);
  });
  document.addEventListener("input", (e) => {
    const t = e.target, k = t.dataset && t.dataset.in;
    if (t.id === "svcQ") { S.q = t.value; S.limit = PAGE; updateServices(); }
    else if (t.id === "estQ") estResults(t.value);
    else if (t.id === "updQ") { U.q = t.value; updateUpdates(); }
    else if (k === "auth" || k === "dur") { S[k] = t.value; S.limit = PAGE; updateServices(); }
    else if (k === "sort") { if (t.value === "az") S.view = "az"; else { S.view = "cards"; S.sort = t.value; } S.limit = PAGE; rerenderSvc(); }
    else if (k === "emp" || k === "veh") { const v = Math.max(1, Math.min(500, parseInt(t.value, 10) || 1)); cart[k] = v; updateEst(); renderQuotePill(); }
    else if (k === "part") { PART.n = +t.value; $("#partOut").textContent = N(PART.n); $("#partRes").textContent = M(Math.round(PART.n * 120)); }
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault(); const f = e.target;
    if (f.id === "trackForm") doTrack($("#trackRef").value);
    else if (f.id === "ctForm") { if (validate(f)) { toast(L("Message received. We will contact you shortly (demo).", "وصلتنا رسالتك وسنتواصل معك قريباً (تجريبي).")); f.reset(); } }
    else if (f.id === "quoteForm") { if (validate(f)) quoteDone(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (dlg) closeDialog(); else { const m = $("#siMenu"); if (m && !m.hidden) { closeMenus(); $("#siBtn").focus(); } } }
    trap(e);
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") && $("#svcQ")) { e.preventDefault(); $("#svcQ").focus(); $("#services").scrollIntoView({ behavior: "smooth" }); }
  });

  /* ---------- reveal, count-up, active nav ---------- */
  let io = null, ready = false;
  function countUp(el) {
    const to = +el.dataset.to, money = el.dataset.money;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now();
    (function tick(now) { const p = Math.min(1, (now - t0) / 1100), v = Math.round(to * (1 - Math.pow(1 - p, 3))); el.textContent = money ? M(v) : N(v); if (p < 1) requestAnimationFrame(tick); })(t0);
  }
  function observe() {
    if (!io) io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); $$(".count-up", en.target).forEach(countUp); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    $$(".rv:not(.in)").forEach((n) => { if (ready) n.classList.add("in"); else io.observe(n); });
  }
  let tick = false;
  function onScroll() {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      tick = false; $("#hdr").classList.toggle("sc", window.scrollY > 8);
      let cur = "", best = -1e9; NAV.forEach((n) => { const s = document.getElementById(n[0]); if (!s) return; const tp = s.getBoundingClientRect().top; if (tp <= 140 && tp > best) { best = tp; cur = n[0]; } });
      $$("[data-nav]").forEach((a) => { if (a.dataset.nav === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    });
  }


  /* ---------- government updates (SAMPLE announcements, demo array) ---------- */
  const U = { q: "", auth: "all", news: false };
  const D = (k, t) => ({ k, t }); // doc change line: k = add | drop | keep, t = PRO.docs key or {en,ar}
  const UPD = [
    { id: "u1", auth: "MOI", pub: -2, eff: 12, svcs: ["rp-renew", "rp-passport"], en: "Residence permit renewal can start 90 days before expiry", ar: "فتح تجديد الإقامة قبل 90 يوماً من انتهائها",
      s: ["Renewal requests are accepted earlier, so employers can plan renewals in batches. The renewal date does not change.", "أصبح بالإمكان تقديم طلبات التجديد مبكراً ليتمكن أصحاب العمل من تجديد موظفيهم على دفعات. لا يتغير تاريخ التجديد."],
      d: [D("keep", "qid"), D("keep", "passport"), D("add", { en: "Passport valid for at least 6 months at renewal", ar: "جواز سفر ساري 6 أشهر على الأقل عند التجديد" })] },
    { id: "u2", auth: "MOL", pub: -4, eff: 30, svcs: ["work-visa", "contract-auth", "contract-amend"], en: "Employment contracts to be authenticated digitally before the work visa", ar: "توثيق عقود العمل رقمياً قبل إصدار تأشيرة العمل",
      s: ["The signed contract must be authenticated electronically before a work visa request is submitted. Paper contracts are no longer the first step.", "يجب توثيق العقد الموقّع إلكترونياً قبل تقديم طلب تأشيرة العمل. لم تعد العقود الورقية الخطوة الأولى."],
      d: [D("add", { en: "Digitally signed contract by both parties", ar: "عقد موقّع رقمياً من الطرفين" }), D("drop", { en: "Paper contract copy for the first submission", ar: "نسخة العقد الورقية للتقديم الأول" }), D("keep", "passport")] },
    { id: "u3", auth: "MOCI", pub: -9, eff: -5, svcs: ["trade-name", "cr-llc", "cr-sole"], en: "Trade name reservations stay valid for 90 days", ar: "حجز الاسم التجاري يبقى ساري المفعول 90 يوماً",
      s: ["A reserved trade name is held for longer, giving founders more time to prepare the lease and the articles of association.", "يُحتفظ بالاسم التجاري المحجوز لمدة أطول ليحصل المؤسسون على وقت أوسع لتجهيز عقد الإيجار والنظام الأساسي."],
      d: [D("keep", "nameopts"), D("keep", "owner")] },
    { id: "u4", auth: "GTA", pub: -6, eff: 45, svcs: ["tax-return", "tax-reg", "wht"], en: "Annual tax return: electronic filing reminders and supporting statements", ar: "الإقرار الضريبي السنوي: تنبيهات التقديم الإلكتروني والقوائم الداعمة",
      s: ["Companies should keep their financial statements ready at filing. Late filing may attract penalties, so we diarise the deadline for you.", "ينبغي أن تكون القوائم المالية جاهزة عند التقديم. قد يترتب على التأخير غرامات، ولذلك نسجّل الموعد لك."],
      d: [D("keep", "fin"), D("add", { en: "Trial balance with the filing", ar: "ميزان المراجعة مع الإقرار" })] },
    { id: "u5", auth: "MOPH", pub: -20, eff: 7, svcs: ["hc-new", "hc-renew", "hc-replace"], en: "Health card renewals use the updated QID number and photo", ar: "تجديد البطاقة الصحية يعتمد رقم الهوية والصورة المحدّثين",
      s: ["Health card renewals are matched to the latest QID record. If your QID was renewed recently, the new number must be used.", "تُطابَق طلبات تجديد البطاقة الصحية مع آخر بيانات الهوية. إذا جُدّدت هويتك مؤخراً فيجب استخدام الرقم الجديد."],
      d: [D("keep", "qid"), D("add", { en: "Recent photo if the QID photo changed", ar: "صورة حديثة إذا تغيّرت صورة الهوية" })] },
    { id: "u6", auth: "MOFA", pub: -3, eff: 60, svcs: ["attest-mofa", "translate", "attest-embassy"], en: "Attestation: certified Arabic translation required for more document types", ar: "التصديق: الترجمة العربية المعتمدة مطلوبة لمزيد من أنواع المستندات",
      s: ["More foreign documents must carry a certified Arabic translation before attestation. Plan extra days for translation.", "يلزم إرفاق ترجمة عربية معتمدة لمزيد من المستندات الأجنبية قبل التصديق. خصّص أياماً إضافية للترجمة."],
      d: [D("add", { en: "Certified Arabic translation", ar: "ترجمة عربية معتمدة" }), D("keep", "original")] },
    { id: "u7", auth: "MOM", pub: -35, eff: 21, svcs: ["municipal", "signboard", "civil-defence"], en: "Premises inspection booking moves online first", ar: "حجز معاينة المقر يتم عبر الإنترنت أولاً",
      s: ["Inspections for municipal licences are booked online before the application is accepted. Floor plans must match the leased unit.", "يُحجز موعد المعاينة للرخص البلدية عبر الإنترنت قبل قبول الطلب، ويجب أن يطابق المخطط الوحدة المؤجّرة."],
      d: [D("keep", "floor"), D("keep", "lease"), D("add", { en: "Inspection booking confirmation", ar: "تأكيد حجز المعاينة" })] },
    { id: "u8", auth: "MOI", pub: -1, eff: 14, svcs: ["veh-renew", "veh-inspect", "fleet-renew"], en: "Vehicle registration renewal needs a recent inspection certificate", ar: "تجديد استمارة المركبة يتطلب شهادة فحص حديثة",
      s: ["The inspection certificate must be recent when renewing the registration. Fleet owners should book inspections before renewals.", "يجب أن تكون شهادة الفحص حديثة عند تجديد الاستمارة. على أصحاب الأساطيل حجز الفحص قبل التجديد."],
      d: [D("keep", "istimara"), D("keep", "insurance"), D("add", { en: "Inspection certificate issued in the last 30 days", ar: "شهادة فحص صادرة خلال آخر 30 يوماً" })] },
  ];
  const updById = (id) => UPD.find((u) => u.id === id);
  const isNew = (u) => u.pub >= -7;
  const dText = (x) => (typeof x === "string" ? pk(P.docs[x]) : pk(x));
  function renderUpdates() {
    const auths = Array.from(new Set(UPD.map((u) => u.auth)));
    $("#updates").innerHTML = '<div class="wrap">' + head(L("Government updates", "مستجدات الجهات الحكومية"), L("Rules change. We tell you what it means for you.", "الأنظمة تتغير، ونخبرك بما يعنيه ذلك لك."), L("Announcements from the authorities, explained in plain language, with the services and documents they affect. Sample announcements for the design.", "إعلانات الجهات الحكومية بلغة مبسّطة، مع الخدمات والمستندات التي تتأثر بها. إعلانات تجريبية لأغراض التصميم.")) +
      '<div class="upd-bar rv"><div class="search">' + ic("search", 18) + '<input class="input" id="updQ" type="search" autocomplete="off" value="' + esc(U.q) + '" placeholder="' + L("Search updates, services or authorities", "ابحث في المستجدات أو الخدمات أو الجهات") + '" aria-label="' + L("Search updates", "بحث في المستجدات") + '"></div>' +
      '<div class="seg" role="group" aria-label="' + L("Authority", "الجهة") + '"><button type="button" data-act="updauth" data-v="all" aria-pressed="' + (U.auth === "all") + '">' + L("All", "الكل") + "</button>" + auths.map((a) => '<button type="button" data-act="updauth" data-v="' + a + '" aria-pressed="' + (U.auth === a) + '">' + a + "</button>").join("") + "</div>" +
      '<button class="tgl" type="button" data-act="updnew" aria-pressed="' + U.news + '">' + ic("bell", 16) + L("New only", "الجديد فقط") + '</button><span class="chip warn plain">' + L("Sample", "مثال") + '</span></div><p class="muted small" id="updCount" aria-live="polite"></p><div class="upd-grid" id="updList"></div></div>';
    updateUpdates();
  }
  function updateUpdates() {
    const out = $("#updList"); if (!out) return;
    const t = norm(U.q).split(/\s+/).filter(Boolean);
    const list = UPD.filter((u) => (U.auth === "all" || u.auth === U.auth) && (!U.news || isNew(u)) && t.every((x) => norm([u.en, u.ar, u.auth, authName(u.auth), u.s[0], u.s[1], u.svcs.map((i) => svc(i).en + " " + svc(i).ar).join(" ")].join(" ")).indexOf(x) > -1));
    $("#updCount").textContent = L(list.length + " of " + UPD.length + " announcements", N(list.length) + " من " + N(UPD.length) + " إعلانات");
    out.innerHTML = list.length ? list.map((u) => {
      const left = u.eff;
      return '<article class="upd-card"><div class="upd-top">' + authChip(u.auth) + (isNew(u) ? '<span class="chip ok">' + L("New", "جديد") + "</span>" : "") + '<span class="chip ' + (left < 0 ? "plain" : left <= 14 ? "warn" : "info") + '">' + (left < 0 ? L("In force since " + I.date(P.iso(left)), "ساري منذ " + I.date(P.iso(left))) : L("Effective " + I.date(P.iso(left)), "يسري من " + I.date(P.iso(left)))) + "</span></div><h3>" + esc(L(u.en, u.ar)) + "</h3><p>" + esc(L(u.s[0], u.s[1])) + '</p><ul class="upd-svcs">' + u.svcs.map((i) => "<li>" + esc(svcName(svc(i))) + "</li>").join("") + '</ul><div class="upd-act"><button class="btn primary sm" type="button" data-act="updcheck" data-id="' + u.id + '">' + L("Check if this affects me", "تحقق هل يؤثر عليّ") + '</button><button class="btn ghost sm" type="button" data-act="upd" data-id="' + u.id + '">' + L("Read details", "التفاصيل") + "</button></div></article>";
    }).join("") : '<div class="empty big">' + ic("bell", 32) + "<b>" + L("No announcements match", "لا توجد إعلانات مطابقة") + '</b><button class="btn primary" type="button" data-act="updreset">' + L("Clear filters", "مسح التصفية") + "</button></div>";
  }
  function openUpdate(id) {
    const u = updById(id);
    openDialog('<div class="dlg-h"><div class="row wrap">' + authChip(u.auth) + (isNew(u) ? '<span class="chip ok">' + L("New", "جديد") + "</span>" : "") + '<span class="chip warn plain">' + L("Sample", "مثال") + '</span></div><button class="btn ghost icon" type="button" data-act="closedlg" aria-label="' + L("Close", "إغلاق") + '">' + ic("x", 20) + '</button></div><h3 class="upd-h">' + esc(L(u.en, u.ar)) + '</h3><p class="muted small">' + esc(authName(u.auth)) + " · " + L("Published ", "نُشر ") + I.date(P.iso(u.pub)) + " · " + L("Effective ", "يسري من ") + I.date(P.iso(u.eff)) + "</p><p>" + esc(L(u.s[0], u.s[1])) + "</p>" +
      "<h4>" + L("What changes for your documents", "ما الذي يتغير في مستنداتك") + '</h4><ul class="dchg">' + u.d.map((x) => '<li class="' + x.k + '"><b>' + (x.k === "add" ? L("Added", "مضاف") : x.k === "drop" ? L("No longer needed", "لم يعد مطلوباً") : L("Unchanged", "دون تغيير")) + "</b><span>" + esc(dText(x.t)) + "</span></li>").join("") + "</ul>" +
      "<h4>" + L("Services affected", "الخدمات المتأثرة") + '</h4><ul class="upd-svcs">' + u.svcs.map((i) => "<li>" + esc(svcName(svc(i))) + "</li>").join("") + '</ul><p class="tiny muted">' + L("Sample announcement for the design. Always confirm with the authority; we verify requirements before quoting.", "إعلان تجريبي لأغراض التصميم. يُرجى التأكد من الجهة المعنية، ونتحقق من المتطلبات قبل التسعير.") + '</p><div class="row end wrap"><button class="btn ghost" type="button" data-act="closedlg">' + L("Close", "إغلاق") + '</button><button class="btn primary" type="button" data-act="updcheck" data-id="' + u.id + '" autofocus>' + L("Check if this affects me", "تحقق هل يؤثر عليّ") + "</button></div>", L("Government update", "مستجد حكومي"));
  }

  /* ---------- boot ---------- */
  function renderAll() {
    closeDialog(true);
    document.title = L("ProQatar | Every PRO service in Qatar, in one place", "برو قطر | كل خدمات المعقّب في قطر في مكان واحد");
    $(".skip").textContent = L("Skip to content", "انتقل إلى المحتوى");
    renderHeader(); renderHero(); renderTrack(); renderUpdates(); renderServicesShell(); updateServices(); renderBundles(); renderJourneys(); renderEstimator(); renderPlatform(); renderRadar(); renderTour(); renderHow(); renderPlans(); renderTrust(); renderPartners(); renderFaq(); renderContact(); renderSignin(); renderFooter(); renderQuotePill();
    const cn = $("#ctForm [name=name]"); if (cn) cn.id = "ctn";
    observe(); ready = true; onScroll();
  }
  initTheme();
  document.documentElement.classList.add("js");
  window.addEventListener("scroll", onScroll, { passive: true });
  I.onChange(renderAll);
  if (document.readyState !== "loading" && !$("#hdr").firstChild) renderAll();
})();
