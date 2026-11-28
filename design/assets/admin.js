/* ProQatar admin console. Vanilla JS, hash routing, all data is demo/sample. */
(function () {
  "use strict";
  const P = window.PRO, I = window.PRO_I18N;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const isAr = () => I.lang === "ar";
  const L = (e, a) => (isAr() ? a : e);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => I.num(n), M = (n) => I.money(n), D = (d) => I.date(d), ic = (n, s) => window.PRO_ICON(n, s || 16);
  const iso = P.iso, dl = P.daysLeft;
  const pk = (o) => I.pick(o);
  const nm = (o) => (isAr() && o.ar ? o.ar : o.name || o.en || "");

  /* ---------- seeded demo data ---------- */
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(20260);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const rp = (a) => a[Math.floor(R() * a.length)];

  const CO_AR = { "c-001": "ديمو للتجارة ذ.م.م", "c-002": "الأفق الخليجي للمقاولات", "c-003": "اللؤلؤة للخدمات اللوجستية", "c-004": "سدرة لخدمات التموين", "c-005": "النور للمستلزمات الطبية", "c-006": "بروة للديكور الداخلي", "c-007": "شركاء لوسيل التقنية", "c-008": "وردة الصحراء للتجارة", "c-009": "مزارع قطر الخضراء", "c-010": "مجموعة الكورنيش للضيافة", "c-011": "صقر لخدمات السيارات", "c-012": "وادي النيل للاستشارات" };
  const CITY_AR = { Doha: "الدوحة", "Al Wakrah": "الوكرة", Lusail: "لوسيل", "Al Khor": "الخور" };
  const NAT_AR = { Egypt: "مصر", India: "الهند", Philippines: "الفلبين", Bangladesh: "بنغلاديش", Qatar: "قطر", Pakistan: "باكستان", Jordan: "الأردن", Kenya: "كينيا", "Sri Lanka": "سريلانكا", Turkey: "تركيا", Nepal: "نيبال", Sudan: "السودان", Syria: "سوريا" };
  const TITLES = { "Operations manager": "مدير عمليات", "Warehouse supervisor": "مشرف مستودع", Accountant: "محاسب", Driver: "سائق", "Sales executive": "مسؤول مبيعات", "Site engineer": "مهندس موقع", "HR coordinator": "منسق موارد بشرية", Technician: "فني", Receptionist: "موظف استقبال", "Procurement officer": "مسؤول مشتريات", "Warehouse assistant": "مساعد مستودع", "Marketing specialist": "أخصائي تسويق", Cleaner: "عامل نظافة", Cook: "طاه", Electrician: "كهربائي", "Site foreman": "مراقب موقع", Cashier: "أمين صندوق" };
  const NAMES = [["Mohammed Saleem", "محمد سليم", "Pakistan"], ["Arjun Nair", "أرجون ناير", "India"], ["Hassan Farouk", "حسن فاروق", "Egypt"], ["Jose Reyes", "خوسيه رييس", "Philippines"], ["Kamal Hossain", "كمال حسين", "Bangladesh"], ["Rajesh Menon", "راجيش مينون", "India"], ["Sami Khoury", "سامي خوري", "Jordan"], ["Bikash Thapa", "بيكاش ثابا", "Nepal"], ["Ibrahim Osman", "إبراهيم عثمان", "Sudan"], ["Rana Darwish", "رنا درويش", "Syria"], ["Michael Tan", "مايكل تان", "Philippines"], ["Imran Sheikh", "عمران شيخ", "Pakistan"], ["Anil Perera", "أنيل بيريرا", "Sri Lanka"], ["Waleed Nasr", "وليد نصر", "Egypt"], ["Suresh Pillai", "سوريش بيلاي", "India"], ["Noor Ahmed", "نور أحمد", "Bangladesh"]];
  const TLIST = Object.keys(TITLES);

  const CLIENTS = P.clients.map((c) => Object.assign({}, c, { ar: CO_AR[c.id], cityAr: CITY_AR[c.city] || c.city, name: c.name }));
  const CO = {}; CLIENTS.forEach((c) => { CO[c.id] = c; });
  const OFF = {}; P.officers.forEach((o) => { OFF[o.id] = o; });
  const SVC = {}; P.services.forEach((s) => { SVC[s.id] = s; });
  const planName = (id) => pk((P.plans.find((p) => p.id === id) || {}));
  const stageName = (n) => pk(P.stages[n - 1]);

  const EMP_CACHE = {};
  function empsOf(cid) {
    if (EMP_CACHE[cid]) return EMP_CACHE[cid];
    const c = CO[cid]; let list;
    if (cid === "c-001") {
      list = P.employees.map((e) => ({ id: e.id, cid, name: e.name, ar: e.ar, title: e.title, nat: e.nat, qid: e.qid, qidD: dl(e.qidExpiry), ppD: dl(e.passportExpiry), hcD: dl(e.healthExpiry), phone: e.phone, status: e.status }));
    } else {
      const n = Math.min(c.employees, 14); list = [];
      for (let i = 0; i < n; i++) {
        const nn = NAMES[(i * 5 + cid.charCodeAt(3) * 3) % NAMES.length];
        const roll = R(); const q = roll < 0.08 ? -ri(1, 20) : roll < 0.26 ? ri(1, 30) : roll < 0.46 ? ri(31, 90) : ri(91, 700);
        const h = R() < 0.6 ? q : ri(-4, 400);
        list.push({ id: cid + "-e" + (i + 1), cid, name: nn[0], ar: nn[1], nat: nn[2], title: rp(TLIST), qid: "28" + ri(10, 99) + "•••••" + ri(10, 99), qidD: i === 0 ? c.nextExpiry : q, ppD: ri(100, 1400), hcD: i === 0 ? c.nextExpiry + ri(0, 4) : h, phone: "+974 55" + ri(10, 99) + " " + ri(1000, 9999), status: "active" });
      }
    }
    EMP_CACHE[cid] = list; return list;
  }
  CLIENTS.forEach((c) => empsOf(c.id));
  const ALL_EMP = [].concat(...CLIENTS.map((c) => EMP_CACHE[c.id]));
  const empById = (id) => ALL_EMP.find((e) => e.id === id);
  const titleOf = (t) => (isAr() ? TITLES[t] || t : t);
  const natOf = (n) => (isAr() ? NAT_AR[n] || n : n);

  /* company documents */
  const DOCS_CACHE = {};
  function docsOf(cid) {
    if (DOCS_CACHE[cid]) return DOCS_CACHE[cid];
    let list;
    if (cid === "c-001") list = P.documents.map((d) => ({ id: d.id, kind: ({ d1: "cr", d2: "licence", d3: "est", d4: "tax", d5: "chamber", d6: "lease", d7: "qid", d8: "poa" })[d.id], days: dl(d.expiry) }));
    else { const base = CO[cid].nextExpiry; list = [["cr", base + 120], ["licence", base + 40], ["est", base + 200], ["tax", ri(120, 400)], ["chamber", base + 20], ["lease", ri(90, 500)], ["qid", ri(100, 600)], ["poa", ri(200, 700)]].map((a, i) => ({ id: cid + "-d" + i, kind: a[0], days: a[1] })); }
    DOCS_CACHE[cid] = list; return list;
  }
  const KIND = { qid: ["QID", "الهوية"], passport: ["Passport", "جواز السفر"], health: ["Health card", "البطاقة الصحية"], cr: ["Commercial registration", "السجل التجاري"], licence: ["Commercial licence", "الرخصة التجارية"], est: ["Establishment card", "بطاقة المنشأة"], tax: ["Tax card", "البطاقة الضريبية"], chamber: ["Chamber certificate", "شهادة الغرفة"], lease: ["Lease contract", "عقد الإيجار"], poa: ["Power of attorney", "الوكالة"] };
  const kindName = (k) => L(KIND[k][0], KIND[k][1]);
  const kindSvc = { qid: "rp-renew", passport: "rp-passport", health: "hc-renew", cr: "cr-renew", licence: "cl-renew", est: "est-renew", tax: "tax-return", chamber: "chamber-renew", lease: "ejari", poa: "poa" };

  /* requests */
  const REQ = [];
  const statusForStage = (s, roll) => (s === 1 ? "in-progress" : s === 2 ? (roll < 0.5 ? "needs-docs" : "in-progress") : s === 3 ? "in-progress" : s === 4 ? (roll < 0.1 ? "on-hold" : "waiting") : s === 5 ? "ready" : "done");
  function mkReq(r) {
    const s = SVC[r.svc]; r.auth = s.auth; r.slaDue = iso(-r.opened + s.days[1]);
    r.slaIn = dl(r.slaDue); r.inStage = r.inStage == null ? Math.min(r.opened, ri(0, 6)) : r.inStage; r.priority = r.priority || (R() < 0.12 ? "high" : "normal");
    r.client = r.client || "en"; r.time = r.time || ri(10, 140); r.docs = null; r.msgs = 0; REQ.push(r); return r;
  }
  P.requests.forEach((r) => mkReq({ ref: r.ref, cid: "c-001", svc: r.svc, who: r.who, stage: r.stage, status: r.status, opened: dl(r.opened) * -1, eta: dl(r.eta), by: r.by, fee: r.fee, gov: r.gov, paid: r.paid, note: r.note }));
  let refN = 24840;
  CLIENTS.slice(1).forEach((c) => {
    const n = Math.min(c.open, 8) + 1;
    for (let i = 0; i < n; i++) {
      const pool = P.services.filter((s) => s.co && s.days[1] > 0).flatMap((s) => (s.popular ? [s, s, s] : [s])); const s = rp(pool); const emps = EMP_CACHE[c.id];
      const companyLevel = ["company", "licences", "tax", "property", "support"].includes(s.cat) || s.id === "fleet-renew"; const who = companyLevel ? "company" : rp(emps).id;
      const stage = i === n - 1 ? 6 : rp([1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5]);
      const opened = stage === 6 ? ri(8, 30) : ri(0, s.days[1] + 5);
      const status = statusForStage(stage, R());
      const gov = rp([0, 50, 100, 150, 300, 500, 1000, 2000]);
      mkReq({ ref: "PQ-" + (refN++), cid: c.id, svc: s.id, who, stage, status, opened, eta: s.days[1] - opened + (stage === 6 ? -5 : 0), by: R() < 0.8 ? c.officer : rp(P.officers).id, fee: s.fee, gov, paid: stage > 2 || R() < 0.3, note: status === "needs-docs" ? L("Document is missing or unclear.", "المستند ناقص أو غير واضح.") : "" });
    }
  });
  /* bundle requests: ONE request, several services, one estimate and invoice */
  [["c-001", "renew-emp", "e01", 3, 4, "o2"], ["c-001", "annual", "company", 2, 3, "o4"], ["c-002", "hire", "c-002-e2", 4, 9, "o3"], ["c-002", "hire", "c-002-e5", 2, 3, "o3"], ["c-003", "fleet", "company", 3, 2, "o2"], ["c-005", "annual", "company", 5, 6, "o1"], ["c-007", "hire", "c-007-e3", 1, 0, "o3"], ["c-010", "exit", "c-010-e4", 3, 4, "o3"]].forEach((a) => {
    const b = P.bundles.find((x) => x.id === a[1]), t = P.bundleTotal(b), lead = b.items.includes("work-visa") ? "work-visa" : b.items[0];
    const r = mkReq({ ref: "PQ-" + (refN++), cid: a[0], svc: lead, who: a[2], stage: a[3], status: statusForStage(a[3], 1), opened: a[4], eta: b.days[1] - a[4], by: a[5], fee: t.net, gov: Math.round(t.sum * 1.4), paid: a[3] > 2, note: "", bundle: b.id });
    r.slaDue = iso(-a[4] + b.days[1]); r.slaIn = dl(r.slaDue);
  });
  REQ.sort((a, b) => b.ref.localeCompare(a.ref));
  const bundleOf = (r) => (r.bundle ? P.bundles.find((b) => b.id === r.bundle) : null);
  const rTitle = (r) => { const b = bundleOf(r); return b ? pk(b) : pk(SVC[r.svc]); };
  const subSteps = (r) => { const b = bundleOf(r); if (!b) return []; const n = b.items.length, done = r.stage >= 6 ? n : Math.floor(((r.stage - 1) / 5) * n); return b.items.map((id, i) => ({ svc: id, st: i < done ? "done" : i === done ? "now" : "wait", stage: i < done ? 6 : i === done ? Math.max(2, r.stage) : 1 })); };
  const NOTE_AR = { "Passport copy is blurred. Please upload a clear photo.": "صورة جواز السفر غير واضحة. يرجى رفع صورة واضحة.", "Approved by the labour office, waiting for the visa slip.": "اعتمدها مكتب العمل، وننتظر ورقة التأشيرة.", "Submitted. The inspector visit is not needed.": "تم التقديم. لا حاجة لزيارة المفتش.", "Card is ready. Delivery to your office tomorrow morning.": "البطاقة جاهزة. سنوصلها إلى مكتبكم صباح الغد.", "We need the signed membership form.": "نحتاج نموذج العضوية موقّعاً.", "Request received today. We will start with the document check.": "استلمنا الطلب اليوم وسنبدأ بمراجعة المستندات." };
  const noteOf = (r) => (isAr() && NOTE_AR[r.note]) || r.note;
  const reqByRef = (ref) => REQ.find((r) => r.ref === ref);
  const reqWho = (r) => (r.who === "company" ? { name: CO[r.cid].name, ar: CO[r.cid].ar } : empById(r.who) || { name: "-", ar: "-" });
  const chkDocs = (r) => {
    if (r.docs) return r.docs; const s = SVC[r.svc];
    const bd = bundleOf(r), keys = bd ? [...new Set(bd.items.flatMap((i) => (SVC[i] ? SVC[i].docs : [])))].slice(0, 8) : s.docs; r.docs = keys.map((k, i) => ({ k, st: r.stage >= 3 ? "approved" : r.stage === 2 ? (i === 0 ? "approved" : r.status === "needs-docs" && i === 1 ? "rejected" : "pending") : i === 0 ? "pending" : "missing", reason: r.status === "needs-docs" && r.stage === 2 && i === 1 ? L("Image is blurred, please upload a clear photo.", "الصورة غير واضحة، يرجى رفع صورة واضحة.") : "" }));
    return r.docs;
  };
  const docName = (k) => (P.docs[k] ? pk(P.docs[k]) : k);
  const durText = (s) => (s.days[1] === 0 ? L("Ongoing", "مستمرة") : s.days[0] === s.days[1] ? L(s.days[1] + (s.days[1] === 1 ? " day" : " days"), N(s.days[1]) + " " + arDays(s.days[1])) : L(s.days[0] + " to " + s.days[1] + " days", N(s.days[0]) + " إلى " + N(s.days[1]) + " أيام"));
  const fstage = (r, n) => pk(P.flowFor(SVC[r.svc])[n - 1]);

  /* ledger */
  const LEDGER = [];
  (function () {
    let k = 9100; const methods = ["wallet", "card", "bank"];
    REQ.filter((r) => r.gov > 0).forEach((r) => {
      const d = Math.max(r.opened - ri(0, 2), 0); let st;
      if (!r.paid) st = "held"; else { const x = R(); st = x < 0.55 ? "reconciled" : x < 0.8 ? "pending" : x < 0.92 ? "no-receipt" : "refund"; }
      if (r.stage === 6 && r.paid) st = R() < 0.8 ? "reconciled" : "pending";
      LEDGER.push({ id: "TX-" + (k++), date: iso(-d), ref: r.ref, cid: r.cid, auth: r.auth, amount: r.gov, method: rp(methods), st, receipt: st !== "no-receipt" && st !== "held" ? "RC-" + ri(100000, 999999) : "" });
    });
    LEDGER.sort((a, b) => (a.date < b.date ? 1 : -1));
  })();

  /* audit */
  const AUDIT = [];
  (function () {
    const acts = [["status", "Moved to stage 4", "نقل إلى المرحلة 4"], ["doc", "Approved document", "اعتماد مستند"], ["doc", "Rejected document", "رفض مستند"], ["msg", "Sent WhatsApp message", "إرسال رسالة واتساب"], ["fee", "Reconciled government fee", "مطابقة رسم حكومي"], ["note", "Added internal note", "إضافة ملاحظة داخلية"], ["login", "Signed in", "تسجيل الدخول"], ["price", "Changed service fee", "تعديل رسوم خدمة"], ["assign", "Reassigned request", "إعادة إسناد طلب"]];
    for (let i = 0; i < 70; i++) {
      const a = rp(acts), r = rp(REQ), who = R() < 0.1 ? "sys" : rp(P.officers).id;
      AUDIT.push({ t: Date.now() - (i + R()) * 2400000, who, kind: a[0], en: a[1], ar: a[2], ent: a[0] === "login" ? "" : r.ref, cid: r.cid });
    }
  })();
  AUDIT.sort((a, b) => b.t - a.t);
  let me = P.officers[0];
  const logA = (kind, en, ar, ent, cid) => AUDIT.unshift({ t: Date.now(), who: me.id, kind, en, ar, ent: ent || "", cid: cid || "" });

  /* ---------- expiry items across clients ---------- */
  const EXP = [];
  (function () {
    CLIENTS.forEach((c) => {
      EMP_CACHE[c.id].forEach((e) => [["qid", e.qidD], ["passport", e.ppD], ["health", e.hcD]].forEach(([k, d]) => { if (d <= 90) EXP.push({ id: e.id + k, cid: c.id, who: e.id, kind: k, days: d, contacted: "" }); }));
      docsOf(c.id).forEach((d) => { if (d.days <= 90 && d.kind !== "qid" && d.kind !== "poa") EXP.push({ id: c.id + d.kind, cid: c.id, who: "company", kind: d.kind, days: d.days, contacted: "" }); });
    });
    EXP.sort((a, b) => a.days - b.days);
  })();
  const bucket = (d) => (d < 0 ? "expired" : d <= 7 ? "d7" : d <= 30 ? "d30" : d <= 60 ? "d60" : "d90");
  const BK = { expired: ["Expired", "منتهية", "bad"], d7: ["Within 7 days", "خلال 7 أيام", "bad"], d30: ["8 to 30 days", "من 8 إلى 30 يوماً", "warn"], d60: ["31 to 60 days", "من 31 إلى 60 يوماً", "info"], d90: ["61 to 90 days", "من 61 إلى 90 يوماً", "ok"] };
  const BKEYS = ["expired", "d7", "d30", "d60", "d90"];

  /* sample money series (our fee, government fee at cost), thousands of QAR */
  const SERIES = { fee: [96, 104, 101, 118, 126, 122, 133, 141, 139, 152, 158, 131], gov: [182, 201, 190, 233, 251, 240, 268, 290, 281, 312, 329, 266] };
  const CAP = { o1: 38, o2: 42, o3: 36, o4: 30, o5: 24 };

  /* ---------- small UI helpers ---------- */
  const arDays = (d) => (d === 1 ? "يوم" : d === 2 ? "يومان" : d >= 3 && d <= 10 ? "أيام" : "يوماً");
  const dText = (d) => (d < 0 ? L("Expired " + (-d) + "d ago", "منتهية منذ " + N(-d) + " " + arDays(-d)) : d === 0 ? L("Today", "اليوم") : L(d + (d === 1 ? " day" : " days"), d === 1 ? "يوم واحد" : d === 2 ? "يومان" : N(d) + " " + arDays(d)));
  const dTone = (d) => (d <= 7 ? "bad" : d <= 30 ? "warn" : d <= 60 ? "info" : "ok");
  const dChip = (d) => `<span class="chip ${dTone(d)} num">${esc(dText(d))}</span>`;
  const chip = (t, tone) => `<span class="chip ${tone || ""}">${esc(t)}</span>`;
  const sChip = (s) => { const x = P.statuses[s]; return `<span class="chip ${x.tone}">${esc(pk(x))}</span>`; };
  const hue = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const ini = (o) => { const t = (isAr() && o.ar ? o.ar : o.name || o.en || "?").split(/\s+/).filter((w) => !/^(al|آل|ال)/i.test(w) || true); return (t[0] ? Array.from(t[0])[0] : "") + (t[1] ? Array.from(t[1])[0] : ""); };
  const av = (o, big) => `<span class="avatar ${big ? "lg" : ""}" style="--h:${o.hue != null ? o.hue : hue(o.name || o.id)}">${esc(o.initials && !isAr() ? o.initials : ini(o))}</span>`;
  const offTag = (id) => { const o = OFF[id]; return o ? `<span class="who">${av(o)}<span>${esc(nm(o))}</span></span>` : "-"; };
  const authChip = (a) => `<span class="auth" data-tip="${esc(pk(P.authorities[a]))}">${a}</span>`;
  const scoreCell = (s) => `<span class="score"><i class="bar ${s >= 85 ? "ok" : s >= 70 ? "warn" : "bad"}"><i style="width:${s}%"></i></i><b class="num">${N(s)}</b></span>`;
  const coName = (c) => nm(c);
  const link = (h, t, cls) => `<a href="#/${h}" class="${cls || ""}">${t}</a>`;
  const coLink = (cid) => link("company/" + cid, esc(coName(CO[cid])), "lnk");
  const reqLink = (r) => link("request/" + r.ref, `<span class="mono">${r.ref}</span>`, "lnk");
  const svcName = (id) => pk(SVC[id]);
  const kbd = (t) => `<kbd class="kbd">${t}</kbd>`;
  const empty = (icon, t, s) => `<div class="empty">${ic(icon, 28)}<b>${t}</b><span>${s || ""}</span></div>`;
  const panel = (title, body, right, cls) => `<section class="panel ${cls || ""}"><header class="ph2"><h3>${title}</h3>${right ? `<div class="ph2r">${right}</div>` : ""}</header>${body}</section>`;
  const pageHead = (title, sub, actions, crumbs) => `<div class="pagehead">${crumbs ? `<nav class="crumbs" aria-label="Breadcrumb">${crumbs}</nav>` : ""}<div class="pagehead-row"><div><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ""}</div><div class="row wrap actions">${actions || ""}</div></div></div>`;
  const seg = (name, opts, cur) => `<div class="seg" role="group">${opts.map((o) => `<button type="button" data-act="seg" data-n="${name}" data-v="${o[0]}" aria-pressed="${o[0] === cur}">${o[1]}</button>`).join("")}</div>`;
  const sel = (name, opts, cur, label) => `<label class="sel"><span class="sr-only">${label}</span><select class="input" data-in="${name}" aria-label="${esc(label)}">${opts.map((o) => `<option value="${esc(o[0])}" ${String(o[0]) === String(cur) ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>`;
  const sparkline = (arr, tone) => { const mx = Math.max(...arr), mn = Math.min(...arr); const pts = arr.map((v, i) => (i / (arr.length - 1)) * 100 + "," + (26 - ((v - mn) / (mx - mn || 1)) * 22)).join(" "); return `<svg class="spark ${tone || ""}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
  const ring = (v, size) => { const r = 15.5, c = 2 * Math.PI * r; const tone = v >= 85 ? "ok" : v >= 70 ? "warn" : "bad"; return `<span class="ring ${tone}" style="--s:${size || 56}px"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="${r}" fill="none" stroke="var(--bg-2)" stroke-width="3.2"/><circle cx="18" cy="18" r="${r}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${(v / 100) * c} ${c}" transform="rotate(-90 18 18)"/></svg><b class="num">${N(v)}</b></span>`; };
  const clock = (ts) => new Date(ts).toLocaleTimeString(isAr() ? "ar-QA" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  const dayOf = (ts) => { const d = Math.round((new Date(new Date().toDateString()) - new Date(new Date(ts).toDateString())) / 86400000); return d === 0 ? L("Today", "اليوم") : d === 1 ? L("Yesterday", "أمس") : D(new Date(ts).toISOString().slice(0, 10)); };
  const sortBy = (arr, f, dir) => arr.slice().sort((a, b) => { const x = f(a), y = f(b); return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir; });
  const th = (key, label, st, cls) => `<th class="${cls || ""}" aria-sort="${st.sort === key ? (st.dir > 0 ? "ascending" : "descending") : "none"}"><button class="thb" data-act="sort" data-k="${key}">${label}${st.sort === key ? `<span class="sa">${st.dir > 0 ? "▲" : "▼"}</span>` : ""}</button></th>`;

  /* ---------- overlays: modal, drawer, menu, toast, tooltip ---------- */
  const layer = () => $("#layer"); const stack = [];
  function modal(o) {
    const prev = document.activeElement; const el = document.createElement("div");
    el.className = "mw " + (o.kind || "dlg");
    el.innerHTML = `<div class="mb" data-act="mclose"></div><div class="md ${o.wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="mt${stack.length}"><header class="mh"><h2 id="mt${stack.length}">${esc(o.title)}</h2><button class="btn ghost icon sm" data-act="mclose" aria-label="${L("Close", "إغلاق")}">${ic("x", 16)}</button></header><div class="mbody">${o.body}</div>${o.foot ? `<footer class="mf">${o.foot}</footer>` : ""}</div>`;
    layer().appendChild(el); $("#app").inert = true; requestAnimationFrame(() => el.classList.add("in"));
    el.__close = () => { el.classList.remove("in"); setTimeout(() => el.remove(), 160); stack.splice(stack.indexOf(el), 1); if (!stack.length) $("#app").inert = false; if (prev && prev.focus && document.contains(prev)) prev.focus(); if (o.onClose) o.onClose(); };
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return; const f = $$('button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', el).filter((x) => x.offsetParent !== null);
      if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    stack.push(el);
    const focusEl = $("[autofocus]", el) || $("input,select,textarea", el) || $(".md .btn.primary", el) || $(".md", el);
    if (focusEl) { focusEl.setAttribute("tabindex", focusEl.getAttribute("tabindex") || "-1"); setTimeout(() => focusEl.focus(), 30); }
    if (o.onMount) o.onMount(el);
    return el;
  }
  const drawer = (o) => modal(Object.assign({}, o, { kind: "drawer" }));
  const closeTop = () => { const t = stack[stack.length - 1]; if (t) t.__close(); return !!t; };
  const closeAll = () => { while (stack.length) stack[stack.length - 1].__close(); };
  const dlgBtns = (okLabel, okAct, extra) => `<button class="btn ghost" data-act="mclose">${L("Cancel", "إلغاء")}</button>${extra || ""}<button class="btn primary" data-act="${okAct}">${okLabel}</button>`;

  let menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function popMenu(anchor, items) {
    closeMenu(); const m = document.createElement("div"); m.className = "menu"; m.setAttribute("role", "menu");
    m.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : `<${it.href ? "a href=\"" + it.href + "\"" : "button"} role="menuitem" data-mi="${i}" class="${it.tone || ""}">${it.icon ? ic(it.icon, 15) : ""}<span>${it.label}</span>${it.hint ? `<kbd class="kbd">${it.hint}</kbd>` : ""}</${it.href ? "a" : "button"}>`).join("");
    document.body.appendChild(m); const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    let x = isAr() ? r.right - w : r.left; x = Math.max(8, Math.min(x, innerWidth - w - 8)); let y = r.bottom + 4; if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 4);
    m.style.left = x + "px"; m.style.top = y + "px"; menuEl = m;
    m.addEventListener("click", (e) => { const b = e.target.closest("[data-mi]"); if (!b) return; const it = items[+b.dataset.mi]; closeMenu(); if (it && it.fn) it.fn(); });
    m.addEventListener("keydown", (e) => { const bs = $$("button,a", m), i = bs.indexOf(document.activeElement); if (e.key === "ArrowDown") { e.preventDefault(); (bs[i + 1] || bs[0]).focus(); } if (e.key === "ArrowUp") { e.preventDefault(); (bs[i - 1] || bs[bs.length - 1]).focus(); } });
    const f = $("button,a", m); if (f) f.focus();
  }
  function toast(msg, o) {
    o = o || {}; const t = document.createElement("div"); t.className = "toast " + (o.tone || "");
    t.innerHTML = `${ic(o.tone === "bad" ? "alert" : "check-circle", 18)}<span>${msg}</span>${o.undo ? `<button class="tb">${L("Undo", "تراجع")}</button>` : ""}`;
    $("#toasts").appendChild(t); requestAnimationFrame(() => t.classList.add("in"));
    const kill = () => { t.classList.remove("in"); setTimeout(() => t.remove(), 200); };
    if (o.undo) $(".tb", t).addEventListener("click", () => { o.undo(); kill(); });
    setTimeout(kill, o.undo ? 6000 : 3600);
  }
  const tip = $("#tip");
  document.addEventListener("mouseover", (e) => { const t = e.target.closest("[data-tip]"); if (!t) return; tip.innerHTML = t.getAttribute("data-tip"); tip.hidden = false; const r = t.getBoundingClientRect(); const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = (r.top - tip.offsetHeight - 8 < 4 ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + "px"; });
  document.addEventListener("mouseout", (e) => { if (e.target.closest("[data-tip]")) tip.hidden = true; });
  document.addEventListener("scroll", () => { tip.hidden = true; }, true);

  const NAV = [["Work", "العمل", [["overview", "Overview", "نظرة عامة", "home"], ["queue", "Work queue", "قائمة العمل", "briefcase"], ["radar", "Expiry radar", "رادار الانتهاء", "clock"], ["companies", "Companies", "الشركات", "building"], ["govupdates", "Gov updates", "مستجدات الجهات", "flag"], ["lifecycle", "Lifecycle", "دورة الحياة", "refresh"]]], ["Money", "المال", [["ledger", "Fee ledger", "سجل الرسوم", "receipt"], ["upsell", "Upsell", "فرص الترقية", "trending"]]], ["Manage", "الإدارة", [["services", "Services and pricing", "الخدمات والأسعار", "stamp"], ["modules", "Platform modules", "وحدات المنصة", "sparkle"], ["team", "Team", "الفريق", "users"], ["partners", "Partners", "الشركاء", "link"], ["audit", "Audit log", "سجل التدقيق", "shield"]]]];
  const NAVFLAT = [].concat(...NAV.map((g) => g[2]));

  /* ---------- government updates: SAMPLE data (a ministry changes a rule, staff publish one notice, clients upload what is new) ---------- */
  const GTYPE = { add: ["New document required", "مستند جديد مطلوب"], rem: ["Document no longer required", "مستند لم يعد مطلوباً"], fee: ["Fee change", "تغيير في الرسوم"], proc: ["Process or form change", "تغيير في الإجراء أو النموذج"], dl: ["New deadline", "موعد نهائي جديد"], susp: ["Service suspended", "إيقاف خدمة"] };
  const GSEV = { info: ["Information", "معلومة", "info"], imp: ["Important", "مهم", "warn"], crit: ["Critical", "حرج", "bad"] };
  const GST = { draft: ["Draft", "مسودة", "plain"], pub: ["Published", "منشور", "ok"], sup: ["Superseded", "مستبدل", "plain"], wd: ["Withdrawn", "مسحوب", "bad"] };
  const GKEYS = ["pend", "up", "rev", "ok", "od", "wv"];
  const gC = (svc, add, rem, fee, days, en, ar, tmpl) => ({ svc, add, rem, fee, days, instr: { en, ar }, tmpl });
  const gG = (id, st, auth, type, sev, en, ar, ben, bar, ref, eff, due, chg, pub) => ({ id, st, auth, type, sev, title: { en, ar }, body: { en: ben, ar: bar }, ref, src: "https://example.gov.qa/circulars/" + ref.replace(/\W+/g, "-").toLowerCase(), attach: "circular-" + ref.replace(/\W+/g, "-").toLowerCase() + ".pdf", eff: iso(eff), due: due == null ? "" : iso(due), pub: !!pub, chg });
  const GOV = [
    gG("g1", "pub", "MOI", "add", "imp", "New photo specification for residence permits", "مواصفات جديدة للصورة الشخصية في الإقامة", "From the effective date every residence permit renewal needs a new passport-size photo that meets the biometric specification (plain white background, no glasses, taken in the last 6 months).", "اعتباراً من تاريخ السريان يلزم في كل تجديد إقامة صورة شخصية جديدة تطابق المواصفات البيومترية (خلفية بيضاء، دون نظارات، ملتقطة خلال آخر 6 أشهر).", "MOI/Circ/2026/14", -12, 18, [gC("rp-renew", ["photo"], [], 0, 0, "Upload a new photo on a white background. See the example.", "ارفع صورة جديدة بخلفية بيضاء. راجع المثال المرفق.", "photo-spec-example.jpg"), gC("hc-renew", ["photo"], [], 0, 0, "Same photo as the QID renewal.", "الصورة نفسها المستخدمة في تجديد الإقامة.", "photo-spec-example.jpg")], true),
    gG("g2", "pub", "MOL", "proc", "imp", "Employment contract form version 3", "نموذج عقد العمل الإصدار الثالث", "Contract authentication and amendments must use the new form (version 3). Older versions will be rejected after the deadline.", "يجب استخدام النموذج الجديد (الإصدار 3) في توثيق العقود وتعديلها. تُرفض الإصدارات القديمة بعد الموعد النهائي.", "MOL/Notice/2026/31", -20, 9, [gC("contract-auth", ["form"], [], 0, 0, "Download the v3 form, sign it and upload a scan.", "حمّل النموذج الإصدار 3 ووقّعه وارفع نسخة ممسوحة.", "contract-form-v3.pdf"), gC("contract-amend", ["form"], [], 0, 0, "Use the v3 amendment annex.", "استخدم ملحق التعديل الإصدار 3.", "contract-form-v3.pdf"), gC("work-visa", ["form"], [], 0, 1, "Signed v3 contract is now part of the visa file.", "العقد الموقّع بالإصدار 3 صار جزءاً من ملف التأشيرة.", "contract-form-v3.pdf")], true),
    gG("g3", "pub", "GTA", "add", "crit", "Bank reference letter for annual tax returns", "خطاب مرجع بنكي مع الإقرارات الضريبية السنوية", "Companies filing annual and withholding tax returns must attach a bank reference letter issued in the last 3 months. The client deadline has passed for part of the base.", "على الشركات التي تقدّم الإقرارات الضريبية السنوية وإقرارات الضريبة المقتطعة إرفاق خطاب مرجع بنكي صادر خلال آخر 3 أشهر. انتهى الموعد النهائي لجزء من العملاء.", "GTA/Dir/2026/7", -30, -3, [gC("tax-return", ["bank"], [], 0, 2, "Ask your bank for a reference letter dated within 3 months.", "اطلب من البنك خطاب مرجع حديث (خلال 3 أشهر).", "bank-letter-example.pdf"), gC("wht", ["bank"], [], 0, 0, "Same letter can be reused for both filings.", "يمكن استخدام الخطاب نفسه للإقرارين.", "bank-letter-example.pdf")], true),
    gG("g4", "sup", "MOPH", "rem", "info", "Medical result no longer needed for some permits", "إلغاء اشتراط نتيجة الفحص الطبي لبعض التصاريح", "The medical fitness result is no longer attached for first-time residence permits of dependants. Replaced by notice g1 for photo rules.", "لم تعد نتيجة اللياقة الطبية مطلوبة لإقامات المرافقين لأول مرة. استُبدل بالإشعار g1 في ما يخص الصورة.", "MOPH/Circ/2026/3", -70, null, [gC("rp-new", [], ["medical"], 0, -1, "No action. Do not upload the medical result.", "لا إجراء مطلوب. لا ترفع نتيجة الفحص الطبي.", "")], true),
    gG("g5", "draft", "MOCI", "fee", "imp", "Commercial licence renewal fee change", "تغيير رسوم تجديد الرخصة التجارية", "Draft: the government fee for commercial licence renewal is expected to rise. Waiting for the official circular before publishing.", "مسودة: يُتوقع ارتفاع الرسوم الحكومية لتجديد الرخصة التجارية. بانتظار التعميم الرسمي قبل النشر.", "MOCI/Circ/2026/22 (draft)", 30, 45, [gC("cl-renew", ["lease"], [], 50, 0, "Registered lease contract must be current.", "يجب أن يكون عقد الإيجار الموثّق ساري المفعول.", "")], false),
    gG("g6", "wd", "MOM", "susp", "crit", "Municipal approvals temporarily suspended", "إيقاف موافقات البلدية مؤقتاً", "Withdrawn: the authority cancelled the suspension of municipal licence processing the next day. No client action needed.", "مسحوب: ألغت الجهة قرار إيقاف معالجة تراخيص البلدية في اليوم التالي. لا إجراء مطلوب من العملاء.", "MOM/Notice/2026/9", -45, null, [gC("municipal", [], [], 0, 0, "Service was paused for 2 days.", "كانت الخدمة موقوفة يومين.", "")], true),
  ];
  const GRP = { pend: ["Requested", "مطلوب"], up: ["Uploaded", "مرفوع"], rev: ["Under review", "قيد المراجعة"], ok: ["Approved", "معتمد"], od: ["Overdue", "متأخر"], wv: ["Waived", "مُعفى"] };
  function trackerOf(g) {
    if (g.tr) return g.tr; g.tr = []; if (g.st !== "pub" && g.st !== "sup") return g.tr;
    const rnd = rng(Array.from(g.id).reduce((a, c) => a * 31 + c.charCodeAt(0), 7)), docKey = (g.chg[0].add[0] || g.chg[0].rem[0] || "form");
    CLIENTS.forEach((c) => {
      const force = c.id === "c-001" && (g.id === "g1" || g.id === "g3"); if (!force && rnd() > 0.62) return;
      const req = Math.max(2, Math.min(22, Math.round(c.employees * 0.22) + 2)), prog = g.st === "sup" ? 1 : 0.25 + rnd() * 0.7, ok = Math.floor(req * prog * 0.7), rev = Math.floor(req * prog * 0.15), up = Math.floor(req * prog * 0.15), left = req - ok - rev - up;
      const late = g.due && dl(g.due) < 0 ? Math.floor(left * 0.5) : rnd() < 0.15 ? 1 : 0, row = { cid: c.id, pend: left - late, up, rev, ok, od: late, wv: 0, lines: [] };
      const mine = REQ.filter((r) => r.cid === c.id && r.stage < 6); const refs = (force && g.id === "g1" ? [reqByRef("PQ-24817")] : []).concat(mine).filter(Boolean).filter((r, i, a) => a.indexOf(r) === i).slice(0, 4);
      refs.forEach((r, i) => { const st = i === 0 && force && g.id === "g1" ? "rev" : GKEYS[Math.floor(rnd() * 5)]; row.lines.push({ ref: r.ref, who: r.who, doc: docKey, st, reason: "" }); });
      g.tr.push(row);
    });
    return g.tr;
  }
  const rowReq = (r) => GKEYS.reduce((a, k) => a + r[k], 0);
  function govTotals(g) { const t = { req: 0, pend: 0, up: 0, rev: 0, ok: 0, od: 0, wv: 0, n: 0 }; trackerOf(g).forEach((r) => { t.n++; GKEYS.forEach((k) => { t[k] += r[k]; }); t.req += rowReq(r); }); t.pct = t.req ? Math.round(((t.ok + t.wv) / t.req) * 100) : null; return t; }
  const govOverdue = () => GOV.filter((g) => g.st === "pub").reduce((a, g) => a + govTotals(g).od, 0);
  const govLines = (ref) => { const out = []; GOV.forEach((g) => { if (g.st === "pub") trackerOf(g).forEach((r) => r.lines.forEach((l) => { if (l.ref === ref) out.push({ g, l }); })); }); return out; };
  const govBanner = (ref) => govLines(ref).map((x) => `<div class="callout info">${ic("flag", 16)}<span>${L("Documents requested because of", "المستندات مطلوبة بسبب")}: <a class="lnk" href="#/govupdates/${x.g.id}"><b>${esc(pk(x.g.title))}</b></a> <span class="muted">(${esc(x.g.auth)} · ${esc(x.g.ref)})</span> ${chip(L(GRP[x.l.st][0], GRP[x.l.st][1]), x.l.st === "od" ? "bad" : x.l.st === "ok" || x.l.st === "wv" ? "ok" : "info")}</span></div>`).join("");
  const govForCo = (cid) => GOV.filter((g) => g.st === "pub" && trackerOf(g).some((r) => r.cid === cid)).map((g) => ({ g, r: trackerOf(g).find((r) => r.cid === cid) }));

  /* ---------- shared state, canned replies, message dialogs ---------- */
  const S = { co: { q: "", plan: "", officer: "", health: "", cat: "", auth: "", sort: "name", dir: 1, view: "all", sel: new Set() }, views: [], q: { auth: "", cat: "", off: "", mine: false, breach: false, q: "" }, rx: { kind: "", off: "", bucket: "", group: "urgency", q: "" }, lg: { st: "", auth: "", q: "", sel: new Set(), sort: "date", dir: -1 }, sv: { cat: "", q: "", who: "", auth: "", pop: false, az: false, tab: "cat", edits: {}, active: {} }, lc: { emp: "renew", co: "renew" }, ver: { rec: {}, own: {}, f: { q: "", conf: "", cat: "", stale: false, need: false, all: false } }, gu: { q: "", st: "", auth: "", step: 1, d: null, aud: { open: true, ren: true, past: false, days: 60 }, chan: "whatsapp", lang: "en", open: {}, sel: new Set(), err: {}, sq: "", confirm: false }, au: { who: "", kind: "", q: "" }, up: { gone: new Set() }, e360: { q: "", win: "" }, ctab: {} };
  const NOTES = { "c-001": [{ by: "o1", t: Date.now() - 86400000 * 2, pin: true, en: "Managing director prefers WhatsApp in the morning. Invoices go to finance@ (cc Hamad).", ar: "المدير العام يفضّل واتساب صباحاً. الفواتير تُرسل إلى قسم المالية مع نسخة لحمد." }, { by: "o3", t: Date.now() - 86400000 * 6, pin: false, en: "Chamber renewal needs the signed form: client is travelling until the 3rd.", ar: "تجديد الغرفة يحتاج النموذج الموقّع: العميل مسافر حتى يوم 3." }] };
  const TASKS = [
    { id: "t1", en: "Call Rahim Uddin (Demo Trading): QID expired 6 days ago", ar: "اتصل برحيم الدين (ديمو للتجارة): انتهت هويته منذ 6 أيام", h: "radar", done: false },
    { id: "t2", en: "Escalate the SLA breaches older than 2 days", ar: "صعّد الطلبات المتأخرة عن الاتفاق أكثر من يومين", h: "queue", done: false },
    { id: "t3", en: "Reconcile government fee receipts from yesterday", ar: "طابق إيصالات الرسوم الحكومية من أمس", h: "ledger", done: false },
    { id: "t4", en: "Send Business Care offer to Sidra Catering", ar: "أرسل عرض رعاية الأعمال إلى سدرة للتموين", h: "upsell", done: true },
    { id: "t5", en: "Approve partner payout for Al Dana Accounting", ar: "اعتمد دفعة الشريك مكتب الدانة للمحاسبة", h: "partners", done: false },
  ];
  const CAN = [
    { id: "exp30", en: ["Renewal reminder (30 days)", "Hello {name}, your {doc} expires in {days}. Reply YES and we will renew it for you. Government fees are charged at cost, with the receipt."], ar: ["تذكير بالتجديد (30 يوماً)", "مرحباً {name}، تنتهي صلاحية {doc} خلال {days}. أرسل «نعم» وسنجدّدها لك. الرسوم الحكومية بالتكلفة الفعلية مع الإيصال."] },
    { id: "exp7", en: ["Urgent renewal (7 days)", "Hello {name}, your {doc} expires in {days}. To avoid a fine we should start today. Shall we proceed?"], ar: ["تجديد عاجل (7 أيام)", "مرحباً {name}، تنتهي صلاحية {doc} خلال {days}. لتفادي الغرامة يجب أن نبدأ اليوم. هل نتابع؟"] },
    { id: "expired", en: ["Expired document", "Hello {name}, your {doc} has expired. Fines grow every day, so please let us renew it now. We only need a clear photo of the passport."], ar: ["مستند منتهي", "مرحباً {name}، انتهت صلاحية {doc}. الغرامات تتزايد يومياً، فدعنا نجدّدها الآن. نحتاج فقط صورة واضحة من الجواز."] },
    { id: "docs", en: ["Documents needed", "Hello {name}, to continue request {ref} we need a clear copy of: {doc}. You can reply here with a photo."], ar: ["مستندات مطلوبة", "مرحباً {name}، لمتابعة الطلب {ref} نحتاج نسخة واضحة من: {doc}. يمكنك الرد هنا بصورة."] },
    { id: "ready", en: ["Ready for delivery", "Good news {name}: request {ref} is approved and ready. We will deliver it to your office tomorrow morning."], ar: ["جاهز للتسليم", "خبر سار يا {name}: الطلب {ref} معتمد وجاهز. سنوصله إلى مكتبك صباح الغد."] },
    { id: "gov", en: ["Government update", "Hello {name}, {auth} has updated a requirement ({ref}). Please upload: {doc} by {days}. Reply here with a photo or use your dashboard."], ar: ["تحديث حكومي", "مرحباً {name}، حدّثت {auth} أحد المتطلبات ({ref}). يرجى رفع: {doc} قبل {days}. يمكنك الرد هنا بصورة أو استخدام لوحتك."] },
    { id: "receipt", en: ["Government fee receipt", "Hello {name}, the government fee for {ref} was paid at cost. The receipt is attached to your account."], ar: ["إيصال الرسم الحكومي", "مرحباً {name}، سُدّد الرسم الحكومي للطلب {ref} بالتكلفة الفعلية. الإيصال مرفق في حسابك."] },
  ];
  const fillT = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
  const bubble = (text, ch) => `<div class="wa ${ch === "email" ? "em" : ""}"><div class="wa-h">${ch === "email" ? ic("mail", 14) + " " + L("Email preview", "معاينة البريد") : ic("whatsapp", 14) + " " + (ch === "sms" ? "SMS" : "WhatsApp")}</div><p dir="auto">${esc(text)}</p><small>${clock(Date.now())}</small></div>`;

  function msgDialog(o) {
    const st = { ch: "whatsapp", lang: I.lang, tpl: o.tpl || "exp30" };
    const body = () => `<div class="mrow muted small">${L("To", "إلى")}: <b class="ink">${esc(o.name)}</b> <span class="mono">${esc(o.phone || "")}</span></div>
      <div class="mgrid"><div><label class="lbl">${L("Channel", "القناة")}</label><div class="seg" id="mdCh">${[["whatsapp", "WhatsApp"], ["email", L("Email", "بريد")], ["sms", "SMS"]].map((c) => `<button type="button" data-v="${c[0]}" aria-pressed="${st.ch === c[0]}">${c[1]}</button>`).join("")}</div></div>
      <div><label class="lbl">${L("Message language", "لغة الرسالة")}</label><div class="seg" id="mdLang">${[["en", "English"], ["ar", "العربية"]].map((c) => `<button type="button" data-v="${c[0]}" aria-pressed="${st.lang === c[0]}">${c[1]}</button>`).join("")}</div></div></div>
      <label class="field"><span>${L("Canned reply", "رد جاهز")}</span><select class="input" id="mdTpl">${CAN.map((c) => `<option value="${c.id}" ${c.id === st.tpl ? "selected" : ""}>${esc(c[I.lang][0])}</option>`).join("")}</select></label>
      <label class="field"><span>${L("Message", "الرسالة")}</span><textarea class="input" id="mdText" rows="5" dir="auto"></textarea></label>
      <div class="lbl">${L("Client will see", "ما سيراه العميل")}</div><div id="mdPrev"></div>`;
    const el = modal({ title: o.title || L("Message client", "مراسلة العميل"), body: body(), wide: true, foot: dlgBtns(ic("whatsapp", 15) + " " + L("Send", "إرسال"), "msend"), onMount: (el) => {
      const ta = $("#mdText", el), pv = $("#mdPrev", el);
      const fillTpl = () => { const c = CAN.find((x) => x.id === st.tpl); ta.value = fillT(c[st.lang][1], Object.assign({ name: o.first || o.name, doc: "", days: "", ref: "" }, o.vars || {})); upd(); };
      const upd = () => { pv.innerHTML = bubble(ta.value, st.ch); };
      $("#mdCh", el).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; st.ch = b.dataset.v; $$("#mdCh button", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); upd(); });
      $("#mdLang", el).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; st.lang = b.dataset.v; $$("#mdLang button", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); fillTpl(); });
      $("#mdTpl", el).addEventListener("change", (e) => { st.tpl = e.target.value; fillTpl(); });
      ta.addEventListener("input", upd); fillTpl();
      el.__send = () => { const ch = { whatsapp: "WhatsApp", email: L("email", "البريد"), sms: "SMS" }[st.ch]; closeTop(); toast(L("Sent to " + o.name + " by " + ch, "أُرسلت إلى " + o.name + " عبر " + ch)); logA("msg", "Sent " + ch + " message", "إرسال رسالة " + ch, o.ref || "", o.cid); if (o.onSend) o.onSend(); };
    } });
    return el;
  }

  function noteDialog(cid) {
    modal({ title: L("Add internal note", "إضافة ملاحظة داخلية"), body: `<p class="muted small">${L("Only staff can see notes. The client never receives them.", "الملاحظات للموظفين فقط ولا تصل إلى العميل.")}</p><label class="field"><span>${L("Note", "الملاحظة")}</span><textarea class="input" id="ntText" rows="4" placeholder="${L("What should the next officer know?", "ما الذي يجب أن يعرفه المعقّب التالي؟")}" dir="auto"></textarea><span class="err" id="ntErr" hidden>${L("Write a note first.", "اكتب ملاحظة أولاً.")}</span></label><label class="chk"><input type="checkbox" id="ntPin"> ${L("Pin to the top of the company page", "تثبيت أعلى صفحة الشركة")}</label>`, foot: dlgBtns(L("Save note", "حفظ الملاحظة"), "nsave"), onMount: (el) => {
      el.__save = () => { const t = $("#ntText", el).value.trim(); if (!t) { $("#ntErr", el).hidden = false; $("#ntText", el).focus(); return; } (NOTES[cid] = NOTES[cid] || []).unshift({ by: me.id, t: Date.now(), pin: $("#ntPin", el).checked, en: t, ar: t }); logA("note", "Added internal note", "إضافة ملاحظة داخلية", "", cid); closeTop(); toast(L("Note saved", "تم حفظ الملاحظة")); if (curName === "company") route(true); };
    } });
  }

  function reminderDialog(cid) {
    const items = EXP.filter((x) => x.cid === cid && x.days <= 60).slice(0, 8);
    modal({ title: L("Send expiry reminder", "إرسال تذكير بالانتهاء"), wide: true, body: items.length ? `<p class="muted small">${L("Choose what to include. One message covers everything selected.", "اختر ما تريد تضمينه. رسالة واحدة تشمل كل ما اخترته.")}</p><div class="picklist">${items.map((x, i) => `<label class="chk row"><input type="checkbox" checked data-i="${i}"><span class="grow">${esc(x.who === "company" ? coName(CO[cid]) : nm(empById(x.who)))} · ${esc(kindName(x.kind))}</span>${dChip(x.days)}</label>`).join("")}</div><div class="lbl">${L("Channels", "القنوات")}</div><div class="row wrap"><label class="chk"><input type="checkbox" checked> WhatsApp</label><label class="chk"><input type="checkbox" checked> ${L("Email", "بريد")}</label><label class="chk"><input type="checkbox"> SMS</label></div><div class="lbl">${L("Preview", "معاينة")}</div><div id="rmPrev">${bubble(L("Hello, these items are expiring soon: " + items.slice(0, 3).map((x) => kindName(x.kind) + " (" + dText(x.days) + ")").join(", ") + ". Reply YES and we will renew them all in one request.", "مرحباً، هذه الوثائق تنتهي قريباً: " + items.slice(0, 3).map((x) => kindName(x.kind) + " (" + dText(x.days) + ")").join("، ") + ". أرسل «نعم» وسنجدّدها كلها في طلب واحد."), "whatsapp")}</div>` : empty("check-circle", L("Nothing expiring within 60 days", "لا شيء ينتهي خلال 60 يوماً")), foot: items.length ? dlgBtns(L("Send reminder", "إرسال التذكير"), "rsend") : "", onMount: (el) => { el.__rsend = () => { closeTop(); toast(L("Reminder sent to the company contact", "أُرسل التذكير إلى مسؤول الشركة")); logA("msg", "Sent expiry reminder", "إرسال تذكير بالانتهاء", "", cid); }; } });
  }

  function newReqDialog(cid0, svc0, emp0) {
    cid0 = cid0 || (curName === "company" && curArgs[0]) || "c-001";
    modal({ title: L("New request", "طلب جديد"), wide: true, body: `<div class="fgrid">
      <label class="field"><span>${L("Company", "الشركة")}</span><select class="input" id="nrCo">${CLIENTS.map((c) => `<option value="${c.id}" ${c.id === cid0 ? "selected" : ""}>${esc(coName(c))}</option>`).join("")}</select></label>
      <label class="field"><span>${L("Service", "الخدمة")}</span><select class="input" id="nrSvc">${P.categories.map((k) => `<optgroup label="${esc(pk(k))}">${P.services.filter((s) => s.cat === k.id && s.co).map((s) => `<option value="${s.id}" ${s.id === svc0 ? "selected" : ""}>${esc(pk(s))}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <label class="field"><span>${L("For employee", "للموظف")}</span><select class="input" id="nrEmp"></select></label>
      <label class="field"><span>${L("Assign to", "إسناد إلى")}</span><select class="input" id="nrOff">${P.officers.map((o) => `<option value="${o.id}">${esc(nm(o))}</option>`).join("")}</select></label></div>
      <div class="feebox" id="nrFee"></div>`, foot: dlgBtns(L("Create request", "إنشاء الطلب"), "nrsave"), onMount: (el) => {
      const co = $("#nrCo", el), sv = $("#nrSvc", el), em = $("#nrEmp", el), of = $("#nrOff", el);
      const fill = () => { em.innerHTML = `<option value="company">${L("Company level", "على مستوى الشركة")}</option>` + empsOf(co.value).map((e) => `<option value="${e.id}" ${e.id === emp0 ? "selected" : ""}>${esc(nm(e))}</option>`).join(""); of.value = CO[co.value].officer; fee(); };
      const fee = () => { const s = SVC[sv.value]; $("#nrFee", el).innerHTML = `<div class="row"><span>${L("Our fee", "رسومنا")}</span><b class="num">${M(s.fee)}</b></div><div class="row"><span>${L("Government fee", "الرسوم الحكومية")} <small class="muted">(${L("at cost, confirmed at submission", "بالتكلفة، تؤكد عند التقديم")})</small></span><b class="num muted">${L("TBC", "تؤكد لاحقاً")}</b></div><div class="row muted small"><span>${L("Indicative time", "المدة التقريبية")}</span><span>${durText(s)}</span></div>`; };
      co.addEventListener("change", fill); sv.addEventListener("change", fee); fill();
      el.__nr = () => { const s = SVC[sv.value]; const r = mkReq({ ref: "PQ-" + (++refN), cid: co.value, svc: s.id, who: em.value, stage: 1, status: "in-progress", opened: 0, eta: s.days[1], by: of.value, fee: s.fee, gov: 0, paid: false, note: "", inStage: 0 }); REQ.unshift(r); logA("status", "Created request", "إنشاء طلب", r.ref, r.cid); closeTop(); toast(L("Request " + r.ref + " created", "تم إنشاء الطلب " + r.ref)); go("request/" + r.ref); };
    } });
  }

  /* ---------- OVERVIEW ---------- */
  const expCount = (cid) => { const o = { expired: 0, d7: 0, d30: 0, d60: 0, d90: 0 }; EXP.forEach((x) => { if (!cid || x.cid === cid) o[bucket(x.days)]++; }); return o; };
  const openReqs = () => REQ.filter((r) => r.stage < 6);
  const breaches = () => REQ.filter((r) => r.stage < 5 && r.slaIn < 0);
  const monthLabels = () => { const o = []; for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); o.push(d.toLocaleDateString(isAr() ? "ar-QA" : "en-GB", { month: "short" })); } return o; };
  const heldTotal = () => LEDGER.filter((l) => l.st === "held").reduce((a, l) => a + l.amount, 0);
  const revOf = (c) => Math.round(c.employees * 46 + c.open * 120 + (c.plan === "enterprise" ? 9000 : c.plan === "business-care" ? 750 * 12 : 0));

  function vOverview() {
    const open = openReqs(), br = breaches(), needs = open.filter((r) => r.status === "needs-docs").length;
    const avg = Math.round(CLIENTS.reduce((a, c) => a + c.score * c.employees, 0) / CLIENTS.reduce((a, c) => a + c.employees, 0));
    const mtd = SERIES.fee[11] * 1000, prev = SERIES.fee[10] * 1000;
    const kpi = (label, val, sub, h, tone, extra) => `<a class="kpi2 ${tone || ""}" href="#/${h}"><span class="kl">${label}</span><b class="kv num">${val}</b><span class="ks">${sub}</span>${extra || ""}</a>`;
    const mx = Math.ceil(Math.max(...SERIES.fee.map((f, i) => f + SERIES.gov[i])) / 100) * 100, ml = monthLabels();
    const bars = SERIES.fee.map((f, i) => `<div class="bc" tabindex="0" data-tip="<b>${ml[i]}</b><br>${L("Our fees", "رسومنا")}: ${M(f * 1000)}<br>${L("Government fees (at cost)", "رسوم حكومية (بالتكلفة)")}: ${M(SERIES.gov[i] * 1000)}"><div class="bg" style="height:${(SERIES.gov[i] / mx) * 100}%"></div><div class="bf" style="height:${(f / mx) * 100}%"></div><span>${ml[i]}</span></div>`).join("");
    const cnt = [1, 2, 3, 4, 5, 6].map((s) => ({ s, n: REQ.filter((r) => r.stage === s).length, b: REQ.filter((r) => r.stage === s && r.stage < 5 && r.slaIn < 0).length }));
    const mxc = Math.max(...cnt.map((c) => c.n));
    const stages = cnt.map((c) => `<a class="fr" href="#/queue"><span class="fn">${c.s}</span><span class="fl">${esc(stageName(c.s))}</span><span class="fb"><i style="width:${(c.n / mxc) * 100}%"></i></span><b class="num">${N(c.n)}</b>${c.b ? `<span class="chip bad plain" data-tip="${L("Past their SLA", "تجاوزت اتفاق الخدمة")}">${N(c.b)}</span>` : "<span></span>"}</a>`).join("");
    const tot = expCount(); const top = CLIENTS.map((c) => ({ c, e: expCount(c.id) })).sort((a, b) => b.e.expired * 5 + b.e.d7 * 3 + b.e.d30 - (a.e.expired * 5 + a.e.d7 * 3 + a.e.d30)).slice(0, 6);
    const cell = (n, k) => `<td><span class="hc ${n ? BK[k][2] : "zero"}">${N(n)}</span></td>`;
    const heat = `<div class="table-wrap"><table class="tbl heat"><thead><tr><th>${L("Company", "الشركة")}</th>${BKEYS.map((k) => `<th class="c">${esc(L(BK[k][0], BK[k][1]))}</th>`).join("")}</tr></thead><tbody><tr class="tot"><td><b>${L("All clients", "كل العملاء")}</b></td>${BKEYS.map((k) => cell(tot[k], k)).join("")}</tr>${top.map((t) => `<tr><td>${coLink(t.c.id)}</td>${BKEYS.map((k) => cell(t.e[k], k)).join("")}</tr>`).join("")}</tbody></table></div>`;
    const tasks = TASKS.map((t) => `<li class="${t.done ? "done" : ""}"><label class="chk"><input type="checkbox" data-act="task" data-id="${t.id}" ${t.done ? "checked" : ""}><span>${esc(L(t.en, t.ar))}</span></label><a class="go" href="#/${t.h}" aria-label="${L("Open", "فتح")}">${ic("arrow", 14)}</a></li>`).join("");
    const brs = sortBy(br, (r) => r.slaIn, 1).slice(0, 6).map((r) => `<a class="li" href="#/request/${r.ref}"><span class="grow"><b class="mono">${r.ref}</b> <span class="muted">${esc(rTitle(r))}</span><br><small class="muted">${esc(coName(CO[r.cid]))}</small></span><span class="chip bad">${esc(L(-r.slaIn + "d late", "متأخر " + N(-r.slaIn) + " " + arDays(-r.slaIn)))}</span></a>`).join("");
    const work = P.officers.map((o) => { const n = open.filter((r) => r.by === o.id).length, pct = Math.round((n / CAP[o.id]) * 100); return `<div class="wl"><span class="who">${av(o)}<span>${esc(nm(o))}</span></span><span class="bar ${pct > 90 ? "bad" : pct > 75 ? "warn" : "ok"}"><i style="width:${Math.min(pct, 100)}%"></i></span><b class="num">${N(n)}/${N(CAP[o.id])}</b></div>`; }).join("");
    const topc = sortBy(CLIENTS, revOf, -1).slice(0, 6); const mr = revOf(topc[0]);
    const tcl = topc.map((c) => `<a class="li" href="#/company/${c.id}"><span class="grow"><b>${esc(coName(c))}</b><br><small class="muted">${esc(planName(c.plan))} · ${L(c.employees + " employees", N(c.employees) + " موظف")}</small></span><span class="mini"><i style="width:${(revOf(c) / mr) * 100}%"></i></span><b class="num">${M(revOf(c))}</b></a>`).join("");
    const d = new Date().toLocaleDateString(isAr() ? "ar-QA" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
    return pageHead(L("Good morning, " + me.name.split(" ")[0], "صباح الخير يا " + me.ar.split(" ")[0]), d + " · " + L("sample data", "بيانات تجريبية"), `<button class="btn ghost sm" data-act="palette">${ic("search", 14)} ${L("Jump to", "انتقل إلى")} ${kbd("Ctrl K")}</button>`) +
      `<div class="kpis">${kpi(L("Our fees this month", "رسومنا هذا الشهر"), M(mtd), L(N(Math.round((mtd / prev) * 100)) + "% of last month, 4 days left", N(Math.round((mtd / prev) * 100)) + "٪ من الشهر الماضي، تبقّى 4 أيام"), "ledger", "", sparkline(SERIES.fee, "ok"))}
      ${kpi(L("Government fees held", "رسوم حكومية محتجزة"), M(heldTotal()), L("Paid on behalf, at cost", "تُسدَّد نيابةً بالتكلفة"), "ledger")}
      ${kpi(L("Open requests", "الطلبات المفتوحة"), N(open.length), L(needs + " waiting for client documents", N(needs) + " بانتظار مستندات العميل"), "queue")}
      ${kpi(L("SLA breaches", "تجاوزات اتفاق الخدمة"), N(br.length), L("Escalate before noon", "صعّد قبل الظهر"), "queue", br.length ? "bad" : "ok")}
      ${kpi(L("Client compliance", "امتثال العملاء"), N(avg) + "/100", L("Weighted by employees", "موزون بعدد الموظفين"), "companies", avg >= 80 ? "ok" : "warn")}</div>
      <div class="g2">${panel(L("Revenue, last 12 months", "الإيرادات آخر 12 شهراً"), `<div class="chart"><div class="legend"><span class="muted">${L("QAR, thousands", "ر.ق، بالآلاف")}</span><span><i class="lg1"></i>${L("Our fees", "رسومنا")}</span><span><i class="lg2"></i>${L("Government fees (at cost)", "رسوم حكومية (بالتكلفة)")}</span></div><div class="plot"><div class="gl" aria-hidden="true">${[0, 1, 2, 3, 4].filter((k) => k * 100 <= mx).map((k) => `<span style="bottom:${(k * 100 / mx) * 100}%"><em>${k ? N(k * 100) + "k" : "0"}</em></span>`).join("")}</div><div class="bars">${bars}</div></div></div>`, `<span class="chip gold plain">${L("Sample", "تجريبي")}</span>`)}
      ${panel(L("Requests by stage", "الطلبات حسب المرحلة"), `<div class="funnel">${stages}</div>`, `<a class="small lnk" href="#/queue">${L("Open board", "فتح اللوحة")}</a>`)}</div>
      <div class="g2b">${panel(L("Risk radar across clients", "رادار المخاطر عبر العملاء"), heat, `<a class="small lnk" href="#/radar">${L("Who to call today", "من نتصل به اليوم")}</a>`)}
      ${panel(L("Today's tasks", "مهام اليوم"), `<ul class="tasks" id="tasks">${tasks}</ul>`, `<span class="chip plain">${N(TASKS.filter((t) => !t.done).length)} ${L("left", "متبقية")}</span>`)}</div>
      <div class="g3">${panel(L("SLA breaches", "تجاوزات الخدمة"), `<div class="list">${brs || empty("check-circle", L("No breaches", "لا تجاوزات"))}</div>`)}
      ${panel(L("Officer workload", "حمل المعقّبين"), `<div class="wls">${work}</div>`, `<a class="small lnk" href="#/team">${L("Team", "الفريق")}</a>`)}
      ${panel(L("Top clients (sample revenue)", "أبرز العملاء (إيراد تجريبي)"), `<div class="list">${tcl}</div>`)}</div>`;
  }

  /* ---------- COMPANIES ---------- */
  const COVIEWS = [["all", ["All companies", "كل الشركات"], () => true], ["risk", ["At risk", "معرّضة للخطر"], (c) => c.score < 75 || c.nextExpiry <= 7], ["ent", ["Enterprise", "المؤسسات"], (c) => c.plan === "enterprise"], ["bal", ["Outstanding balance", "رصيد مستحق"], (c) => c.outstanding > 0], ["mine", ["My companies", "شركاتي"], (c) => c.officer === me.id]];
  const allViews = () => COVIEWS.concat(S.views.map((v) => [v.id, [v.name, v.name], (c) => coMatch(c, v.f, true)]));
  function coMatch(c, f, skipView) {
    if (!skipView) { const v = allViews().find((x) => x[0] === f.view); if (v && !v[2](c)) return false; }
    if (f.q && !(c.name + " " + c.ar + " " + c.id + " " + c.city).toLowerCase().includes(f.q.toLowerCase())) return false;
    if (f.plan && c.plan !== f.plan) return false; if (f.cat && !REQ.some((r) => r.cid === c.id && r.stage < 6 && SVC[r.svc].cat === f.cat)) return false; if (f.auth && !REQ.some((r) => r.cid === c.id && r.stage < 6 && r.auth === f.auth)) return false; if (f.officer && c.officer !== f.officer) return false;
    if (f.health === "low" && c.score >= 75) return false; if (f.health === "mid" && (c.score < 75 || c.score >= 90)) return false; if (f.health === "high" && c.score < 90) return false;
    return true;
  }
  const coRows = () => { const f = S.co; const k = { name: (c) => c.name, plan: (c) => c.plan, employees: (c) => c.employees, open: (c) => c.open, nextExpiry: (c) => c.nextExpiry, outstanding: (c) => c.outstanding, officer: (c) => c.officer, score: (c) => c.score }[f.sort]; return sortBy(CLIENTS.filter((c) => coMatch(c, f)), k, f.dir); };
  function coTable() {
    const rows = coRows(), f = S.co; const allSel = rows.length && rows.every((c) => f.sel.has(c.id));
    const head = `<thead><tr><th class="cb"><input type="checkbox" data-act="selall" ${allSel ? "checked" : ""} aria-label="${L("Select all", "تحديد الكل")}"></th>${th("name", L("Company", "الشركة"), f)}${th("plan", L("Plan", "الباقة"), f)}${th("employees", L("Employees", "الموظفون"), f, "r")}${th("open", L("Open", "مفتوحة"), f, "r")}${th("nextExpiry", L("Next expiry", "أقرب انتهاء"), f)}${th("outstanding", L("Balance due", "المستحق"), f, "r")}${th("officer", L("Officer", "المعقّب"), f)}${th("score", L("Health", "الصحة"), f)}<th></th></tr></thead>`;
    const body = rows.map((c) => `<tr class="click ${f.sel.has(c.id) ? "sel" : ""}" data-href="company/${c.id}"><td class="cb"><input type="checkbox" data-act="rowsel" data-id="${c.id}" ${f.sel.has(c.id) ? "checked" : ""} aria-label="${L("Select", "تحديد")} ${esc(coName(c))}"></td><td><a class="lnk strong" href="#/company/${c.id}">${esc(coName(c))}</a><br><small class="muted">${esc(L(c.city, c.cityAr))} · ${L("client for " + Math.round((Date.now() - new Date(c.since)) / 2629800000) + " mo", "عميل منذ " + N(Math.round((Date.now() - new Date(c.since)) / 2629800000)) + " شهراً")}</small></td><td data-l="${L("Plan", "الباقة")}">${chip(planName(c.plan), c.plan === "enterprise" ? "gold" : c.plan === "business-care" ? "info" : "")}</td><td class="r num" data-l="${L("Employees", "الموظفون")}">${N(c.employees)}</td><td class="r num" data-l="${L("Open", "مفتوحة")}">${N(c.open)}</td><td data-l="${L("Next expiry", "أقرب انتهاء")}">${dChip(c.nextExpiry)}</td><td class="r num ${c.outstanding ? "" : "muted"}" data-l="${L("Balance due", "المستحق")}">${c.outstanding ? M(c.outstanding) : "-"}</td><td data-l="${L("Officer", "المعقّب")}">${offTag(c.officer)}</td><td data-l="${L("Health", "الصحة")}">${scoreCell(c.score)}</td><td class="act"><button class="btn ghost icon sm" data-act="rowmenu" data-id="${c.id}" aria-label="${L("Actions", "إجراءات")}">${ic("more", 16)}</button></td></tr>`).join("");
    return `<div class="table-wrap"><table class="tbl rsp"><caption class="sr-only">${L("Client companies", "الشركات العملاء")}</caption>${head}<tbody>${body}</tbody></table></div>${rows.length ? "" : empty("search", L("No companies match", "لا توجد شركات مطابقة"), L("Try clearing a filter.", "جرّب إزالة أحد المرشحات."))}<div class="tfoot muted small">${L(rows.length + " of " + CLIENTS.length + " companies", N(rows.length) + " من " + N(CLIENTS.length) + " شركة")}</div>`;
  }
  const bulkBar = () => { const n = S.co.sel.size; return `<div class="bulk ${n ? "on" : ""}" id="bulk" role="region" aria-label="${L("Bulk actions", "إجراءات جماعية")}"><b>${L(n + " selected", "تم تحديد " + N(n))}</b><button class="btn sm" data-act="bulkassign">${ic("user", 14)} ${L("Assign officer", "إسناد معقّب")}</button><button class="btn sm" data-act="bulkremind">${ic("bell", 14)} ${L("Send reminder", "إرسال تذكير")}</button><button class="btn sm" data-act="bulkexport">${ic("download", 14)} ${L("Export CSV", "تصدير CSV")}</button><button class="btn sm ghost" data-act="bulkclear">${L("Clear", "مسح")}</button></div>`; };
  function coSaved() {
    const vs = allViews(); return `<div class="views" role="tablist" aria-label="${L("Saved views", "العروض المحفوظة")}">${vs.map((v) => `<button role="tab" aria-selected="${S.co.view === v[0]}" data-act="coview" data-id="${v[0]}">${esc(L(v[1][0], v[1][1]))}<b class="num">${N(CLIENTS.filter((c) => coMatch(c, Object.assign({}, S.co, { view: v[0], q: "", plan: "", officer: "", health: "" }))).length)}</b></button>`).join("")}<button class="vsave" data-act="saveview">${ic("plus", 13)} ${L("Save view", "حفظ عرض")}</button></div>`;
  }
  function vCompanies() {
    const f = S.co;
    return pageHead(L("Companies", "الشركات"), L(CLIENTS.length + " client companies · " + N(CLIENTS.reduce((a, c) => a + c.employees, 0)) + " employees under care", N(CLIENTS.length) + " شركة عميلة · " + N(CLIENTS.reduce((a, c) => a + c.employees, 0)) + " موظف تحت الرعاية"), `<button class="btn ghost sm" data-act="bulkexport">${ic("download", 14)} ${L("Export", "تصدير")}</button><button class="btn primary sm" data-act="addco">${ic("plus", 14)} ${L("Add company", "إضافة شركة")}</button>`) +
      `<div id="cosaved">${coSaved()}</div><div class="toolbar"><div class="search grow"><i data-icon="search" data-size="18"></i><input class="input js-search" data-in="co.q" value="${esc(f.q)}" placeholder="${L("Search name, city or ID  (press / )", "ابحث بالاسم أو المدينة أو الرقم  ( / )")}" aria-label="${L("Search companies", "بحث في الشركات")}"></div>
      ${sel("co.plan", [["", L("All plans", "كل الباقات")]].concat(P.plans.map((p) => [p.id, pk(p)])), f.plan, L("Plan", "الباقة"))}${sel("co.officer", [["", L("All officers", "كل المعقّبين")]].concat(P.officers.map((o) => [o.id, nm(o)])), f.officer, L("Officer", "المعقّب"))}${sel("co.cat", [["", L("Any service category", "أي فئة خدمة")]].concat(P.categories.map((k) => [k.id, pk(k)])), f.cat, L("Open requests in category", "طلبات مفتوحة في فئة"))}${sel("co.auth", [["", L("Any authority", "أي جهة")]].concat(Object.keys(P.authorities).map((a) => [a, a])), f.auth, L("Open requests at authority", "طلبات مفتوحة لدى جهة"))}${sel("co.health", [["", L("Any health", "أي صحة")], ["low", L("Below 75", "أقل من 75")], ["mid", L("75 to 89", "من 75 إلى 89")], ["high", L("90 and above", "90 فأكثر")]], f.health, L("Health score", "درجة الصحة"))}</div>
      <div class="panel flush" id="cores">${coTable()}</div>${bulkBar()}`;
  }

  /* ---------- COMPANY 360 ---------- */
  const TABS = [["summary", ["Summary", "الملخص"]], ["employees", ["Employees", "الموظفون"]], ["requests", ["Requests", "الطلبات"]], ["documents", ["Documents", "المستندات"]], ["invoices", ["Invoices and fees", "الفواتير والرسوم"]], ["notes", ["Notes", "الملاحظات"]], ["activity", ["Activity", "النشاط"]], ["contacts", ["Contacts", "جهات الاتصال"]]];
  const contactsOf = (c) => c.id === "c-001" ? [{ n: "Hamad Al-Kuwari", a: "حمد الكواري", r: ["Managing director", "المدير العام"], p: "+974 5555 0123", m: "hamad@demo-trading.example" }, { n: "Layla Hassan", a: "ليلى حسن", r: ["HR coordinator", "منسقة الموارد البشرية"], p: "+974 5512 0007", m: "layla@demo-trading.example" }, { n: "Maria Santos", a: "ماريا سانتوس", r: ["Finance", "المالية"], p: "+974 5512 0003", m: "finance@demo-trading.example" }] : [{ n: NAMES[(c.employees) % 16][0], a: NAMES[(c.employees) % 16][1], r: ["Managing director", "المدير العام"], p: "+974 5" + (400 + c.employees) + " 22" + (10 + c.open), m: "md@" + c.id + ".example" }, { n: NAMES[(c.open + 3) % 16][0], a: NAMES[(c.open + 3) % 16][1], r: ["HR manager", "مدير الموارد البشرية"], p: "+974 5" + (300 + c.open) + " 41" + (10 + c.employees % 80), m: "hr@" + c.id + ".example" }];
  const invsOf = (c) => c.id === "c-001" ? P.invoices.map((i) => ({ no: i.no, d: i.date, t: i.items, fee: i.fee, gov: i.gov, st: i.status })) : REQ.filter((r) => r.cid === c.id).slice(0, 6).map((r, k) => ({ no: "INV-2026-0" + (500 - k * 7 - c.employees % 9), d: iso(-r.opened), t: rTitle(r), fee: r.fee, gov: r.gov, st: r.paid ? "paid" : "unpaid" }));
  function actLog(c) {
    const items = []; REQ.filter((r) => r.cid === c.id).slice(0, 5).forEach((r) => items.push({ t: Date.now() - r.inStage * 86400000, ic: "file", en: r.ref + " is at stage " + r.stage + ": " + SVC[r.svc].en, ar: r.ref + " في المرحلة " + N(r.stage) + ": " + SVC[r.svc].ar }));
    (NOTES[c.id] || []).forEach((n) => items.push({ t: n.t, ic: "chat", en: "Note by " + OFF[n.by].name, ar: "ملاحظة من " + OFF[n.by].ar }));
    AUDIT.filter((a) => a.cid === c.id).slice(0, 6).forEach((a) => items.push({ t: a.t, ic: a.kind === "doc" ? "check-circle" : a.kind === "msg" ? "whatsapp" : "refresh", en: a.en + (a.ent ? " (" + a.ent + ")" : ""), ar: a.ar + (a.ent ? " (" + a.ent + ")" : "") }));
    return items.sort((a, b) => b.t - a.t);
  }
  function empTable(c) {
    const f = S.e360; let es = empsOf(c.id).filter((e) => (!f.q || (e.name + e.ar).toLowerCase().includes(f.q.toLowerCase())) && (!f.win || Math.min(e.qidD, e.hcD, e.ppD) <= +f.win));
    const dc = (d) => `<td>${dChip(d)}</td>`;
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>${L("Employee", "الموظف")}</th><th>${L("Nationality", "الجنسية")}</th><th>QID</th><th>${L("Passport", "الجواز")}</th><th>${L("Health card", "البطاقة الصحية")}</th><th></th></tr></thead><tbody>${es.map((e) => `<tr><td><span class="who">${av(e)}<span><b>${esc(nm(e))}</b><br><small class="muted">${esc(titleOf(e.title))}</small></span></span></td><td>${esc(natOf(e.nat))}</td>${dc(e.qidD)}${dc(e.ppD)}${dc(e.hcD)}<td class="act"><button class="btn ghost sm" data-act="renewemp" data-id="${e.id}">${L("Renew", "تجديد")}</button></td></tr>`).join("")}</tbody></table></div>${es.length ? "" : empty("users", L("No employees match", "لا موظفين مطابقين"))}${c.employees > empsOf(c.id).length ? `<div class="tfoot muted small">${L("Showing " + empsOf(c.id).length + " of " + c.employees + " employees (sample)", "عرض " + N(empsOf(c.id).length) + " من " + N(c.employees) + " موظف (عينة)")}</div>` : ""}`;
  }
  function vCompany(cid, tab) {
    const c = CO[cid]; if (!c) return panel(L("Not found", "غير موجود"), empty("alert", L("Company not found", "الشركة غير موجودة")));
    tab = tab || "summary"; const exp = EXP.filter((x) => x.cid === cid).slice(0, 6); const reqs = REQ.filter((r) => r.cid === cid); const ct = contactsOf(c), o = OFF[c.officer];
    let content = "";
    if (tab === "summary") {
      content = `<div class="g2b"><div class="stack">${panel(L("Next expiries", "أقرب الانتهاءات"), exp.length ? `<div class="list">${exp.map((x) => `<div class="li"><span class="grow"><b>${esc(kindName(x.kind))}</b><br><small class="muted">${esc(x.who === "company" ? coName(c) : nm(empById(x.who)))}</small></span>${dChip(x.days)}<button class="btn ghost sm" data-act="renewexp" data-id="${x.id}">${L("Renew", "تجديد")}</button></div>`).join("")}</div>` : empty("check-circle", L("Nothing expiring within 90 days", "لا شيء ينتهي خلال 90 يوماً")), `<a class="small lnk" href="#/radar">${L("Radar", "الرادار")}</a>`)}
      ${govForCo(cid).length ? panel(L("Government updates", "مستجدات الجهات الحكومية"), `<div class="list">${govForCo(cid).map((x) => `<a class="li" href="#/govupdates/${x.g.id}"><span class="grow"><b>${esc(pk(x.g.title))}</b><br><small class="muted">${esc(x.g.auth)} · ${L("deadline", "الموعد")} ${x.g.due ? D(x.g.due) : "-"} · ${L(rowReq(x.r) + " documents requested", N(rowReq(x.r)) + " مستنداً مطلوباً")}</small></span>${x.r.od ? chip(L(x.r.od + " overdue", N(x.r.od) + " متأخر"), "bad") : chip(L("On track", "في الموعد"), "ok")}</a>`).join("")}</div>`, `<span class="chip gold plain">${L("Sample", "تجريبي")}</span>`) : ""}
      ${panel(L("Open requests", "الطلبات المفتوحة"), `<div class="list">${reqs.filter((r) => r.stage < 6).slice(0, 5).map((r) => `<a class="li" href="#/request/${r.ref}"><span class="grow"><b>${esc(rTitle(r))}</b><br><small class="muted"><span class="mono">${r.ref}</span> · ${esc(nm(reqWho(r)))}</small></span>${sChip(r.status)}<span class="chip plain">${N(r.stage)}/${N(6)}</span></a>`).join("") || empty("check-circle", L("All caught up", "لا طلبات مفتوحة"))}</div>`, `<a class="small lnk" href="#/company/${cid}/requests">${L("All", "الكل")}</a>`)}</div>
      <div class="stack">${panel(L("Compliance", "الامتثال"), `<div class="row comp">${ring(c.score, 72)}<div><b>${scoreWord(c.score)}</b><p class="muted small">${L("Fix: " + exp.slice(0, 3).length + " items expiring soon, " + (c.outstanding ? "balance due" : "billing is clear"), "للإصلاح: " + N(exp.slice(0, 3).length) + " عناصر تنتهي قريباً، " + (c.outstanding ? "يوجد رصيد مستحق" : "الفواتير مسدّدة"))}</p></div></div>`)}
      ${panel(L("Account", "الحساب"), `<dl class="dl"><dt>${L("Plan", "الباقة")}</dt><dd>${chip(planName(c.plan), c.plan === "enterprise" ? "gold" : "info")}</dd><dt>${L("Officer", "المعقّب")}</dt><dd>${offTag(c.officer)}</dd><dt>${L("Client since", "عميل منذ")}</dt><dd>${D(c.since)}</dd><dt>${L("Balance due", "المستحق")}</dt><dd class="num">${c.outstanding ? M(c.outstanding) : "-"}</dd>${cid === "c-001" ? `<dt>CR</dt><dd class="mono">${P.company.cr.no}</dd><dt>${L("Wallet", "المحفظة")}</dt><dd class="num">${M(P.company.wallet)}</dd>` : ""}</dl>`)}
      ${panel(L("Pinned note", "ملاحظة مثبتة"), (NOTES[cid] || []).filter((n) => n.pin)[0] ? `<p class="note-t" dir="auto">${esc(L((NOTES[cid].filter((n) => n.pin)[0]).en, (NOTES[cid].filter((n) => n.pin)[0]).ar))}</p>` : `<p class="muted small">${L("No pinned note.", "لا توجد ملاحظة مثبتة.")}</p>`)}</div></div>`;
    } else if (tab === "employees") content = panel(L("Employees", "الموظفون"), `<div class="toolbar tight"><div class="search grow"><i data-icon="search" data-size="18"></i><input class="input js-search" data-in="e360.q" value="${esc(S.e360.q)}" placeholder="${L("Search employees", "ابحث عن موظف")}" aria-label="${L("Search employees", "ابحث عن موظف")}"></div>${sel("e360.win", [["", L("Any expiry", "أي انتهاء")], ["30", L("Within 30 days", "خلال 30 يوماً")], ["60", L("Within 60 days", "خلال 60 يوماً")], ["90", L("Within 90 days", "خلال 90 يوماً")]], S.e360.win, L("Expiry window", "نافذة الانتهاء"))}</div><div id="e360res">${empTable(c)}</div>`, "", "flush");
    else if (tab === "requests") content = panel(L("Requests", "الطلبات"), reqTable(reqs), "", "flush");
    else if (tab === "documents") content = panel(L("Company documents", "مستندات الشركة"), `<div class="docgrid">${docsOf(cid).map((d) => `<div class="docc"><div class="docth">${docSvg(d.kind)}</div><b>${esc(kindName(d.kind))}</b>${dChip(d.days)}<small class="muted">${L("Expires", "تنتهي")} ${D(iso(d.days))}</small></div>`).join("")}</div>`);
    else if (tab === "invoices") { const iv = invsOf(c); content = panel(L("Invoices and fees", "الفواتير والرسوم"), `<div class="table-wrap"><table class="tbl"><thead><tr><th>${L("Invoice", "الفاتورة")}</th><th>${L("Date", "التاريخ")}</th><th>${L("For", "عن")}</th><th class="r">${L("Our fee", "رسومنا")}</th><th class="r">${L("Government (at cost)", "حكومية (بالتكلفة)")}</th><th class="r">${L("Total", "الإجمالي")}</th><th>${L("Status", "الحالة")}</th></tr></thead><tbody>${iv.map((i) => `<tr><td class="mono">${i.no}</td><td>${D(i.d)}</td><td>${esc(i.t)}</td><td class="r num">${M(i.fee)}</td><td class="r num">${M(i.gov)}</td><td class="r num"><b>${M(i.fee + i.gov)}</b></td><td>${chip(i.st === "paid" ? L("Paid", "مدفوعة") : L("Unpaid", "غير مدفوعة"), i.st === "paid" ? "ok" : "warn")}</td></tr>`).join("")}</tbody></table></div>`, "", "flush"); }
    else if (tab === "notes") content = panel(L("Internal notes", "الملاحظات الداخلية"), `<div class="notes">${(NOTES[cid] || []).map((n) => `<article class="note ${n.pin ? "pin" : ""}">${n.pin ? `<span class="chip gold plain">${ic("pin", 12)} ${L("Pinned", "مثبتة")}</span>` : ""}<p dir="auto">${esc(L(n.en, n.ar))}</p><small class="muted">${esc(nm(OFF[n.by]))} · ${dayOf(n.t)}</small></article>`).join("") || empty("chat", L("No notes yet", "لا ملاحظات بعد"))}</div>`, `<button class="btn sm" data-act="addnote" data-id="${cid}">${ic("plus", 14)} ${L("Add note", "إضافة ملاحظة")}</button>`);
    else if (tab === "activity") content = panel(L("Activity", "النشاط"), `<ol class="tl">${actLog(c).map((a) => `<li><span class="tli">${ic(a.ic, 14)}</span><div><b>${esc(L(a.en, a.ar))}</b><br><small class="muted">${dayOf(a.t)} · ${clock(a.t)}</small></div></li>`).join("")}</ol>`);
    else content = panel(L("Contacts", "جهات الاتصال"), `<div class="list">${ct.map((p) => `<div class="li"><span class="avatar" style="--h:${hue(p.n)}">${esc(ini({ name: p.n, ar: p.a }))}</span><span class="grow"><b>${esc(isAr() ? p.a : p.n)}</b><br><small class="muted">${esc(L(p.r[0], p.r[1]))} · <span class="mono">${esc(p.p)}</span> · ${esc(p.m)}</small></span><button class="btn whatsapp sm" data-act="msg" data-id="${cid}" data-p="${esc(p.n)}">${ic("whatsapp", 14)} WhatsApp</button><button class="btn ghost sm" data-act="call" data-p="${esc(isAr() ? p.a : p.n)}">${ic("phone", 14)} ${L("Call", "اتصال")}</button></div>`).join("")}</div>`);
    return `<nav class="crumbs" aria-label="Breadcrumb">${link("companies", L("Companies", "الشركات"))} <span class="sep">/</span> <span>${esc(coName(c))}</span></nav>
      <div class="c360"><div class="c360-id"><span class="cmark">${esc(ini(c))}</span><div><h1>${esc(coName(c))}</h1><div class="row wrap gap6">${chip(planName(c.plan), c.plan === "enterprise" ? "gold" : "info")}${chip(L("Health " + c.score, "الصحة " + N(c.score)), c.score >= 85 ? "ok" : c.score >= 70 ? "warn" : "bad")}<span class="muted small">${esc(L(c.city, c.cityAr))} · ${N(c.employees)} ${L("employees", "موظف")} · ${esc(c.id.toUpperCase())}</span></div></div></div>
      <div class="row wrap actions"><button class="btn whatsapp sm" data-act="msg" data-id="${cid}">${ic("whatsapp", 14)} ${L("Message", "مراسلة")}</button><button class="btn primary sm" data-act="newreq" data-id="${cid}">${ic("plus", 14)} ${L("Create request", "إنشاء طلب")}</button><button class="btn ghost sm" data-act="remind" data-id="${cid}">${ic("bell", 14)} ${L("Send reminder", "إرسال تذكير")}</button><button class="btn ghost sm" data-act="addnote" data-id="${cid}">${ic("chat", 14)} ${L("Add note", "إضافة ملاحظة")}</button></div></div>
      <div class="tabbar" role="tablist" aria-label="${L("Company sections", "أقسام الشركة")}">${TABS.map((t) => `<a role="tab" aria-selected="${t[0] === tab}" href="#/company/${cid}/${t[0]}">${esc(L(t[1][0], t[1][1]))}${t[0] === "requests" ? `<b class="num">${N(reqs.length)}</b>` : t[0] === "employees" ? `<b class="num">${N(c.employees)}</b>` : ""}</a>`).join("")}</div><div id="tabc">${content}</div>`;
  }
  const scoreWord = (s) => (s >= 90 ? L("Excellent standing", "وضع ممتاز") : s >= 75 ? L("Good, a few items to fix", "جيد، مع بعض البنود للإصلاح") : L("Needs attention", "يحتاج متابعة"));
  function docSvg(kind) {
    const lab = { cr: "CR", licence: "LIC", est: "EST", tax: "TAX", chamber: "QCC", lease: "LEASE", qid: "QID", poa: "POA" }[kind] || "DOC";
    return `<svg viewBox="0 0 64 80" width="52" height="64" aria-hidden="true"><rect x="2" y="2" width="60" height="76" rx="6" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="2"/><path d="M12 22h40M12 30h40M12 38h26" stroke="var(--line-strong)" stroke-width="3" stroke-linecap="round"/><rect x="10" y="48" width="30" height="16" rx="4" fill="var(--maroon-100)"/><text x="25" y="60" text-anchor="middle" font-size="9" font-weight="700" fill="var(--maroon-700)" font-family="Inter,sans-serif">${lab}</text><circle cx="50" cy="58" r="8" fill="none" stroke="var(--gold-500)" stroke-width="2"/><path d="m46 58 3 3 5-6" fill="none" stroke="var(--gold-500)" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  function reqTable(list) {
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>${L("Reference", "المرجع")}</th><th>${L("Service", "الخدمة")}</th><th>${L("For", "الجهة")}</th><th>${L("Stage", "المرحلة")}</th><th>${L("Status", "الحالة")}</th><th>SLA</th><th class="r">${L("Fees", "الرسوم")}</th></tr></thead><tbody>${list.map((r) => `<tr class="click" data-href="request/${r.ref}"><td>${reqLink(r)}</td><td>${esc(rTitle(r))}<br><small class="muted">${authChip(r.auth)}</small></td><td>${esc(nm(reqWho(r)))}</td><td><span class="stg">${stageDots(r.stage)}</span></td><td>${sChip(r.status)}</td><td>${slaChip(r)}</td><td class="r num">${M(r.fee)}<br><small class="muted">+ ${M(r.gov)}</small></td></tr>`).join("")}</tbody></table></div>${list.length ? "" : empty("file", L("No requests", "لا طلبات"))}`;
  }
  const stageDots = (s) => `<span class="dots" data-tip="${esc(stageName(s))}" aria-label="${esc(stageName(s))}">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i < s ? "d" : i === s ? "n" : ""}"></i>`).join("")}</span><small class="muted num">${N(s)}/${N(6)}</small>`;
  const slaChip = (r) => (r.stage >= 5 ? chip(L("Met", "ضمن الاتفاق"), "ok") : r.slaIn < 0 ? chip(L("Late " + (-r.slaIn) + "d", "متأخر " + N(-r.slaIn) + " " + arDays(-r.slaIn)), "bad") : r.slaIn <= 1 ? chip(L("Due " + (r.slaIn ? "tomorrow" : "today"), r.slaIn ? "غداً" : "اليوم"), "warn") : chip(L(r.slaIn + "d left", "متبقي " + N(r.slaIn) + " " + arDays(r.slaIn)), "plain"));

  /* ---------- WORK QUEUE (kanban) ---------- */
  const stuckN = (r) => (r.stage < 5 && r.inStage >= 4 ? r.inStage : 0);
  const qFiltered = () => { const q = S.q; return REQ.filter((r) => (!q.auth || r.auth === q.auth) && (!q.cat || SVC[r.svc].cat === q.cat) && (!q.off || r.by === q.off) && (!q.mine || r.by === me.id) && (!q.breach || (r.stage < 5 && r.slaIn < 0)) && (!q.q || (r.ref + " " + SVC[r.svc].en + SVC[r.svc].ar + rTitle(r) + CO[r.cid].name + CO[r.cid].ar).toLowerCase().includes(q.q.toLowerCase()))); };
  function card(r) {
    const o = OFF[r.by], sn = stuckN(r);
    return `<article class="kc ${r.slaIn < 0 && r.stage < 5 ? "late" : ""}" draggable="true" tabindex="0" data-ref="${r.ref}" aria-label="${r.ref} ${esc(rTitle(r))}">
      <div class="kc-top"><span class="mono">${r.ref}</span>${authChip(r.auth)}${r.priority === "high" ? `<span class="pri" data-tip="${L("High priority", "أولوية عالية")}">${ic("flag", 13)}</span>` : ""}<span class="grow"></span>${av(o)}</div>
      <b class="kc-t">${esc(rTitle(r))}</b><span class="kc-s muted">${esc(coName(CO[r.cid]))}${r.who !== "company" ? " · " + esc(nm(reqWho(r))) : ""}</span>
      <div class="kc-f">${slaChip(r)}${sn ? `<span class="chip warn" data-tip="${L("No movement for " + sn + " days", "لا حركة منذ " + N(sn) + " أيام")}">${L("Stuck " + sn + "d", "عالق " + N(sn) + " أيام")}</span>` : ""}${r.bundle ? `<span class="chip gold plain" data-tip="${esc(L("Bundle: one request, " + subSteps(r).length + " services", "باقة: طلب واحد و" + N(subSteps(r).length) + " خدمات"))}">${L("Bundle", "باقة")} ${N(subSteps(r).filter((x) => x.st === "done").length)}/${N(subSteps(r).length)}</span>` : ""}${r.status === "needs-docs" ? `<span class="chip warn plain">${ic("alert", 12)} ${L("Docs", "مستندات")}</span>` : ""}</div>
      <div class="kc-mv"><button class="btn ghost icon sm" data-act="mv" data-d="-1" data-ref="${r.ref}" aria-label="${L("Move to previous stage", "نقل إلى المرحلة السابقة")}" ${r.stage === 1 ? "disabled" : ""}><span class="mir">${ic("chevron-right", 14)}</span></button><button class="btn ghost icon sm" data-act="mv" data-d="1" data-ref="${r.ref}" aria-label="${L("Move to next stage", "نقل إلى المرحلة التالية")}" ${r.stage === 6 ? "disabled" : ""}><span class="mir2">${ic("chevron-right", 14)}</span></button></div></article>`;
  }
  function boardHtml() {
    const list = qFiltered();
    return P.stages.map((st) => { const items = list.filter((r) => r.stage === st.id); const shown = st.id === 6 ? items.slice(0, 5) : items; const late = items.filter((r) => r.stage < 5 && r.slaIn < 0).length;
      return `<section class="kcol" data-stage="${st.id}" aria-label="${esc(pk(st))}"><header><span class="kn">${N(st.id)}</span><b>${esc(pk(st))}</b><span class="num cnt">${N(items.length)}</span>${late ? `<span class="chip bad plain" data-tip="${L("Past SLA", "تجاوزت الاتفاق")}">${N(late)}</span>` : ""}</header><div class="kbody">${shown.map(card).join("") || `<div class="kempty">${L("Drop a card here", "أسقط بطاقة هنا")}</div>`}${items.length > shown.length ? `<div class="kmore muted small">+ ${N(items.length - shown.length)} ${L("more completed", "مكتملة أخرى")}</div>` : ""}</div></section>`; }).join("");
  }
  function vQueue() {
    const q = S.q; const auths = Object.keys(P.authorities);
    return pageHead(L("Work queue", "قائمة العمل"), L("Drag cards between stages, or use the arrow buttons. Moving a card notifies the client (simulated).", "اسحب البطاقات بين المراحل أو استخدم الأسهم. نقل البطاقة يُخطر العميل (محاكاة)."), `<button class="btn primary sm" data-act="newreq">${ic("plus", 14)} ${L("New request", "طلب جديد")}</button>`) +
      `<div class="toolbar"><div class="search grow"><i data-icon="search" data-size="18"></i><input class="input js-search" data-in="q.q" value="${esc(q.q)}" placeholder="${L("Search reference, service or company", "ابحث بالمرجع أو الخدمة أو الشركة")}" aria-label="${L("Search the board", "بحث في اللوحة")}"></div>
      ${sel("q.auth", [["", L("All authorities", "كل الجهات")]].concat(auths.map((a) => [a, a + " · " + pk(P.authorities[a])])), q.auth, L("Authority", "الجهة"))}${sel("q.cat", [["", L("All categories", "كل الفئات")]].concat(P.categories.map((k) => [k.id, pk(k)])), q.cat, L("Category", "الفئة"))}${sel("q.off", [["", L("All officers", "كل المعقّبين")]].concat(P.officers.map((o) => [o.id, nm(o)])), q.off, L("Officer", "المعقّب"))}
      <button class="tg" data-act="qtoggle" data-k="mine" aria-pressed="${q.mine}">${L("Mine", "طلباتي")}</button><button class="tg" data-act="qtoggle" data-k="breach" aria-pressed="${q.breach}">${ic("alert", 13)} ${L("SLA breaches", "تجاوزات الخدمة")}</button></div>
      <div class="board" id="board">${boardHtml()}</div>`;
  }
  function statusFor(stage, cur) { return stage === 2 && cur === "needs-docs" ? cur : statusForStage(stage, 1); }
  function moveReq(ref, to, quiet) {
    const r = reqByRef(ref); if (!r || to < 1 || to > 6 || to === r.stage) return; const prev = { stage: r.stage, status: r.status, inStage: r.inStage };
    r.stage = to; r.status = statusFor(to, r.status); r.inStage = 0; logA("status", "Moved to stage " + to, "نقل إلى المرحلة " + to, ref, r.cid);
    if (curName === "queue") { $("#board").innerHTML = boardHtml(); const c = $('.kc[data-ref="' + ref + '"]'); if (c) { c.classList.add("flash"); if (quiet) c.focus(); } }
    toast(L(ref + " moved to “" + fstage(r, to) + "”. Client notified.", "نُقل الطلب " + ref + " إلى «" + fstage(r, to) + "». أُخطر العميل."), { undo: () => { Object.assign(r, prev); if (curName === "queue") $("#board").innerHTML = boardHtml(); else if (curName === "request") route(true); } });
    if (curName === "request") route(true);
  }
  const subHtml = (r, inPanel) => { const subs = subSteps(r), b = bundleOf(r), tt = P.bundleTotal(b), dn = subs.filter((x) => x.st === "done").length; return `<div class="subs"><div class="row ckh">${inPanel ? "" : `<b>${L("Bundle sub-steps", "الخطوات الفرعية للباقة")}</b>`}<span class="grow"></span><span class="num muted">${L("done", "منجزة")} ${N(dn)}/${N(subs.length)}</span></div><span class="bar ok"><i style="width:${(dn / subs.length) * 100}%"></i></span><ol class="subl">${subs.map((x) => { const s = SVC[x.svc]; return `<li class="${x.st}"><span class="si">${x.st === "done" ? ic("check", 13) : x.st === "now" ? ic("clock", 13) : ""}</span><span class="grow">${esc(pk(s))}<br><small class="muted">${esc(P.flowFor(s)[x.stage - 1] ? pk(P.flowFor(s)[x.stage - 1]) : "")}</small></span>${authChip(s.auth)}<span class="num muted small">${M(s.fee)}</span></li>`; }).join("")}</ol><p class="muted small">${L("One estimate, one invoice, one tracker. Separately " + M(tt.sum) + ", bundle " + M(tt.net) + " (sample).", "تقدير واحد وفاتورة واحدة وتتبّع واحد. منفصلة " + M(tt.sum) + "، الباقة " + M(tt.net) + " (تجريبي).")}</p></div>`; };
  function quickDrawer(ref) {
    const r = reqByRef(ref), c = CO[r.cid];
    drawer({ title: r.ref, body: `<div class="stack"><h3 class="dtitle">${esc(rTitle(r))}</h3><div class="row wrap gap6">${authChip(r.auth)}${sChip(r.status)}${slaChip(r)}</div>
      <ol class="stepper">${P.flowFor(SVC[r.svc]).map((s) => `<li class="${s.id < r.stage ? "done" : s.id === r.stage ? "now" : ""}">${esc(pk(s))}</li>`).join("")}</ol>
      <dl class="dl"><dt>${L("Company", "الشركة")}</dt><dd>${coLink(r.cid)}</dd><dt>${L("For", "الجهة")}</dt><dd>${esc(nm(reqWho(r)))}</dd><dt>${L("Officer", "المعقّب")}</dt><dd>${offTag(r.by)}</dd><dt>${L("Opened", "فُتح")}</dt><dd>${D(iso(-r.opened))}</dd><dt>${L("Expected", "المتوقع")}</dt><dd>${D(iso(r.eta))}</dd><dt>${L("Our fee", "رسومنا")}</dt><dd class="num">${M(r.fee)}</dd><dt>${L("Government fee (at cost)", "رسوم حكومية (بالتكلفة)")}</dt><dd class="num">${M(r.gov)}</dd></dl>
      ${r.bundle ? subHtml(r) : ""}${r.note ? `<div class="callout warn">${ic("alert", 16)}<span dir="auto">${esc(noteOf(r))}</span></div>` : ""}</div>`, foot: `<button class="btn ghost" data-act="mclose">${L("Close", "إغلاق")}</button><button class="btn ghost" data-act="msg" data-id="${c.id}" data-ref="${r.ref}">${ic("whatsapp", 14)} ${L("Message", "مراسلة")}</button><a class="btn primary" href="#/request/${r.ref}" data-act="mclose">${L("Open request", "فتح الطلب")}</a>` });
  }

  /* ---------- REQUEST DETAIL ---------- */
  const TIMER = { ref: "", t0: 0, iv: 0 };
  const REASONS = [["blur", ["Image is blurred or cut off", "الصورة غير واضحة أو مقصوصة"]], ["expired", ["Document has expired", "المستند منتهي الصلاحية"]], ["wrong", ["Wrong document uploaded", "تم رفع مستند خاطئ"]], ["mismatch", ["Name does not match the passport", "الاسم لا يطابق الجواز"]], ["other", ["Other (write below)", "سبب آخر (اكتبه أدناه)"]]];
  const docStChip = (st) => ({ approved: chip(L("Approved", "معتمد"), "ok"), rejected: chip(L("Rejected", "مرفوض"), "bad"), pending: chip(L("To review", "للمراجعة"), "info"), missing: chip(L("Missing", "ناقص"), "warn") })[st];
  const RNOTES = {};
  function vRequest(ref) {
    const r = reqByRef(ref); if (!r) return empty("alert", L("Request not found", "الطلب غير موجود"));
    const c = CO[r.cid], docs = chkDocs(r), who = reqWho(r), ok = docs.filter((d) => d.st === "approved").length;
    const ledg = LEDGER.find((l) => l.ref === r.ref); const sec = r.time * 60 + (TIMER.ref === r.ref ? Math.floor((Date.now() - TIMER.t0) / 1000) : 0);
    const notes = (RNOTES[ref] = RNOTES[ref] || [{ by: r.by, t: Date.now() - 86400000, en: r.note || "Client asked for updates by WhatsApp.", ar: NOTE_AR[r.note] || r.note || "طلب العميل تحديثات عبر واتساب." }]);
    const rows = docs.map((d, i) => `<li class="drow ${d.st}"><span class="dic">${ic(d.st === "approved" ? "check-circle" : d.st === "rejected" ? "x" : d.st === "missing" ? "upload" : "file", 18)}</span><span class="grow"><b>${esc(docName(d.k))}</b>${d.reason ? `<br><small class="bad-t" dir="auto">${esc(d.reason)}</small>` : ""}</span>${docStChip(d.st)}<span class="dact"><button class="btn ghost sm" data-act="viewdoc" data-ref="${ref}" data-i="${i}" ${d.st === "missing" ? "disabled" : ""}>${ic("eye", 14)} ${L("View", "عرض")}</button><button class="btn sm okb" data-act="docok" data-ref="${ref}" data-i="${i}" ${d.st === "approved" || d.st === "missing" ? "disabled" : ""}>${ic("check", 14)} ${L("Approve", "اعتماد")}</button><button class="btn sm badb" data-act="docno" data-ref="${ref}" data-i="${i}" ${d.st === "rejected" || d.st === "missing" ? "disabled" : ""}>${ic("x", 14)} ${L("Reject", "رفض")}</button>${d.st === "missing" ? `<button class="btn sm" data-act="docask" data-ref="${ref}" data-i="${i}">${ic("whatsapp", 14)} ${L("Ask client", "اطلب من العميل")}</button>` : ""}</span></li>`).join("");
    return `<nav class="crumbs">${link("queue", L("Work queue", "قائمة العمل"))} <span class="sep">/</span> <span class="mono">${r.ref}</span></nav>
      <div class="c360"><div><h1>${esc(rTitle(r))}</h1><div class="row wrap gap6"><span class="mono strong">${r.ref}</span>${authChip(r.auth)}<span class="chip plain" data-tip="${L("Service-specific tracker", "تتبّع خاص بهذه الخدمة")}">${r.bundle ? L("Bundle", "باقة") : esc(pk(P.categories.find((c) => c.id === SVC[r.svc].cat)))}</span>${sChip(r.status)}${slaChip(r)}${r.priority === "high" ? chip(L("High priority", "أولوية عالية"), "bad") : ""}<span class="muted small">${coLink(r.cid)} · ${esc(nm(who))}</span></div></div>
      <div class="row wrap actions"><button class="btn whatsapp sm" data-act="msg" data-id="${c.id}" data-ref="${r.ref}" data-p="${esc(nm(who))}">${ic("whatsapp", 14)} ${L("Message client", "مراسلة العميل")}</button><button class="btn ghost sm" data-act="escalate" data-ref="${ref}">${ic("flag", 14)} ${L("Escalate", "تصعيد")}</button></div></div>
      <div class="g-req"><div class="stack">
      ${govBanner(r.ref)}
      ${panel(L("Progress", "التقدم"), `${r.status === "needs-docs" ? `<div class="callout warn">${ic("alert", 16)}<span><b>${L("Action needed from the client", "مطلوب إجراء من العميل")}</b> · ${esc(noteOf(r) || L("A document is missing.", "هناك مستند ناقص."))}</span></div>` : ""}<ol class="stepper rq">${P.flowFor(SVC[r.svc]).map((s) => `<li class="${s.id < r.stage ? "done" : s.id === r.stage ? "now" : ""}">${esc(pk(s))}</li>`).join("")}</ol><div class="facts"><div><span>${L("Opened", "فُتح")}</span><b>${D(iso(-r.opened))}</b></div><div><span>${L("Expected", "المتوقع")}</span><b>${D(iso(r.eta))}</b></div><div><span>SLA</span><b>${D(r.slaDue)}</b></div><div><span>${L("In this stage", "في هذه المرحلة")}</span><b>${L(r.inStage + " days", N(r.inStage) + " " + arDays(r.inStage))}</b></div></div>`)}
      ${r.bundle ? panel(L("Bundle: " + bundleOf(r).en, "الباقة: " + bundleOf(r).ar), subHtml(r, true), `<span class="chip gold plain">${L("One invoice", "فاتورة واحدة")}</span>`) : ""}
      ${panel(L("Service checklist and document review", "قائمة الخدمة ومراجعة المستندات"), `<div class="row ckh"><span class="bar ${ok === docs.length ? "ok" : ""}" style="flex:1"><i style="width:${(ok / docs.length) * 100}%"></i></span><b class="num">${N(ok)}/${N(docs.length)}</b></div><ul class="docs" id="docs">${rows}</ul>`, `<button class="btn sm" data-act="approveall" data-ref="${ref}" ${docs.some((d) => d.st === "pending") ? "" : "disabled"}>${ic("check", 14)} ${L("Approve all pending", "اعتماد كل المعلّق")}</button>`)}
      ${panel(L("Update status and notify the client", "تحديث الحالة وإخطار العميل"), `<div class="fgrid"><label class="field"><span>${L("Stage", "المرحلة")}</span><select class="input" id="suStage">${P.flowFor(SVC[r.svc]).map((s) => `<option value="${s.id}" ${s.id === r.stage ? "selected" : ""}>${N(s.id)}. ${esc(pk(s))}</option>`).join("")}</select></label><label class="field"><span>${L("Status", "الحالة")}</span><select class="input" id="suStatus">${Object.keys(P.statuses).map((k) => `<option value="${k}" ${k === r.status ? "selected" : ""}>${esc(pk(P.statuses[k]))}</option>`).join("")}</select></label></div><label class="chk"><input type="checkbox" id="suNotify" checked> ${L("Notify the client by WhatsApp and email", "إخطار العميل عبر واتساب والبريد")}</label><div class="lbl">${L("Client will see", "ما سيراه العميل")}</div><div id="suPrev"></div><div class="row end"><button class="btn primary" data-act="suapply" data-ref="${ref}">${L("Update status", "تحديث الحالة")}</button></div>`)}
      </div><div class="stack">
      ${panel(L("Fees", "الرسوم"), `<div class="fees">${r.bundle ? `<div class="muted"><span>${L("Services separately", "الخدمات منفصلة")}</span><s class="num">${M(P.bundleTotal(bundleOf(r)).sum)}</s></div><div class="muted"><span>${L("Bundle discount", "خصم الباقة")}</span><span class="num">-${N(bundleOf(r).discount)}%</span></div>` : ""}<div><span>${L("Our fee", "رسومنا")}</span><b class="num">${M(r.fee)}</b></div><div><span>${L("Government fee", "الرسوم الحكومية")} <small class="muted">(${L("at cost", "بالتكلفة")})</small></span><b class="num">${M(r.gov)}</b></div><div class="tot"><span>${L("Total", "الإجمالي")}</span><b class="num">${M(r.fee + r.gov)}</b></div></div><div class="row wrap gap6">${chip(r.paid ? L("Paid by client", "دفعها العميل") : L("Awaiting payment", "بانتظار الدفع"), r.paid ? "ok" : "warn")}${ledg && ledg.receipt ? `<a class="chip info" href="#/ledger">${ic("receipt", 12)} ${ledg.receipt}</a>` : r.gov ? chip(L("Receipt after payment", "الإيصال بعد الدفع"), "plain") : ""}</div>`)}
      ${panel(L("Assignment", "الإسناد"), `<label class="field"><span class="sr-only">${L("Assigned officer", "المعقّب المسؤول")}</span><select class="input" data-in="reassign" data-ref="${ref}">${P.officers.map((o) => `<option value="${o.id}" ${o.id === r.by ? "selected" : ""}>${esc(nm(o))} · ${esc(pk(o.role))}</option>`).join("")}</select></label>`)}
      ${panel(L("Time spent", "الوقت المستغرق"), `<div class="timer"><b class="num mono" id="tmr">${fmtSec(sec)}</b><button class="btn sm ${TIMER.ref === ref ? "primary" : ""}" data-act="timer" data-ref="${ref}" id="tmrBtn">${TIMER.ref === ref ? ic("clock", 14) + " " + L("Stop", "إيقاف") : ic("clock", 14) + " " + L("Start", "بدء")}</button></div><p class="muted small">${L("Budget for this service: " + Math.max(SVC[r.svc].days[0], 1) * 20 + " min", "الميزانية لهذه الخدمة: " + N(Math.max(SVC[r.svc].days[0], 1) * 20) + " دقيقة")}</p>`)}
      ${panel(L("Canned replies", "ردود جاهزة"), `<div class="chips">${CAN.map((x) => `<button class="tg" data-act="canned" data-t="${x.id}" data-ref="${ref}">${esc(x[I.lang][0])}</button>`).join("")}</div>`)}
      ${panel(L("Internal notes", "ملاحظات داخلية"), `<div class="notes slim" id="rnotes">${notes.map((n) => `<article class="note"><p dir="auto">${esc(L(n.en, n.ar))}</p><small class="muted">${esc(nm(OFF[n.by]))} · ${dayOf(n.t)}</small></article>`).join("")}</div><form class="row" data-form="rnote" data-ref="${ref}"><input class="input" name="t" placeholder="${L("Add a note", "أضف ملاحظة")}" aria-label="${L("Add a note", "أضف ملاحظة")}"><button class="btn sm primary">${L("Add", "إضافة")}</button></form>`)}</div></div>`;
  }
  const fmtSec = (s0) => { const s = Math.floor(s0); const m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ":" : "") + String(m % 60).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  function updSuPrev() {
    const st = +$("#suStage").value, sv = $("#suStatus").value, r = reqByRef(curArgs[0]); if (!r) return;
    const txt = L("Hello, update on " + r.ref + " (" + SVC[r.svc].en + "): it is now “" + P.flowFor(SVC[r.svc])[st - 1].en + "” (" + P.statuses[sv].en + "). Expected by " + D(iso(r.eta)) + ".", "مرحباً، تحديث على الطلب " + r.ref + " (" + SVC[r.svc].ar + "): أصبح الآن «" + P.flowFor(SVC[r.svc])[st - 1].ar + "» (" + P.statuses[sv].ar + "). التسليم المتوقع " + D(iso(r.eta)) + ".");
    $("#suPrev").innerHTML = $("#suNotify").checked ? bubble(txt, "whatsapp") : `<p class="muted small">${L("The client will not be notified.", "لن يتم إخطار العميل.")}</p>`;
  }
  function rejectDialog(ref, i) {
    const r = reqByRef(ref), d = chkDocs(r)[i], st = { lang: I.lang };
    modal({ title: L("Reject document", "رفض المستند"), wide: true, body: `<p class="small"><b>${esc(docName(d.k))}</b> · <span class="mono">${ref}</span></p><div class="fgrid"><label class="field"><span>${L("Reason", "السبب")}</span><select class="input" id="rjR">${REASONS.map((x) => `<option value="${x[0]}">${esc(L(x[1][0], x[1][1]))}</option>`).join("")}</select></label><div><label class="lbl">${L("Message language", "لغة الرسالة")}</label><div class="seg" id="rjL">${[["en", "English"], ["ar", "العربية"]].map((c) => `<button type="button" data-v="${c[0]}" aria-pressed="${st.lang === c[0]}">${c[1]}</button>`).join("")}</div></div></div><label class="field"><span>${L("Extra note for the client (optional)", "ملاحظة إضافية للعميل (اختياري)")}</span><textarea class="input" id="rjC" rows="2" dir="auto"></textarea></label><div class="lbl">${L("Client notification preview", "معاينة إشعار العميل")}</div><div id="rjP"></div>`, foot: dlgBtns(L("Reject and notify client", "رفض وإخطار العميل"), "rjsend"), onMount: (el) => {
      const upd = () => { const rs = REASONS.find((x) => x[0] === $("#rjR", el).value)[1], l = st.lang === "ar" ? 1 : 0, c = $("#rjC", el).value.trim();
        const txt = l ? "مرحباً، لم نتمكن من قبول «" + P.docs[d.k].ar + "» للطلب " + ref + ": " + rs[1] + "." + (c ? " " + c : "") + " يمكنك الرد هنا بصورة جديدة وسنتابع فوراً." : "Hello, we could not accept “" + P.docs[d.k].en + "” for request " + ref + ": " + rs[0] + "." + (c ? " " + c : "") + " Reply here with a new photo and we will continue right away.";
        $("#rjP", el).innerHTML = bubble(txt, "whatsapp"); el.__reason = rs; };
      $("#rjR", el).addEventListener("change", upd); $("#rjC", el).addEventListener("input", upd);
      $("#rjL", el).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; st.lang = b.dataset.v; $$("#rjL button", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); upd(); }); upd();
      el.__rj = () => { d.st = "rejected"; d.reason = L(el.__reason[0], el.__reason[1]); r.status = "needs-docs"; r.note = d.reason; logA("doc", "Rejected document", "رفض مستند", ref, r.cid); closeTop(); toast(L("Rejected. Client notified by WhatsApp and email.", "تم الرفض. أُخطر العميل عبر واتساب والبريد.")); route(true); };
    } });
  }
  function viewDoc(ref, i) {
    const r = reqByRef(ref), d = chkDocs(r)[i], bad = d.st === "rejected";
    modal({ title: docName(d.k), wide: true, body: `<div class="docview"><svg viewBox="0 0 320 220" role="img" aria-label="${esc(docName(d.k))}"><rect width="320" height="220" rx="10" fill="var(--bg-2)"/><rect x="40" y="14" width="240" height="192" rx="6" fill="#fff" stroke="#d3c9bb"/><g ${bad ? 'filter="url(#bl)"' : ""}><rect x="56" y="30" width="46" height="56" rx="3" fill="#e9dfd2"/><circle cx="79" cy="50" r="9" fill="#bfae98"/><path d="M62 80c3-10 11-14 17-14s14 4 17 14" fill="#bfae98"/>${[34, 46, 58, 70].map((y, k) => `<rect x="116" y="${y}" width="${150 - k * 14}" height="6" rx="3" fill="#d9cdbd"/>`).join("")}<rect x="56" y="104" width="208" height="5" rx="2.5" fill="#d9cdbd"/><rect x="56" y="118" width="190" height="5" rx="2.5" fill="#d9cdbd"/><rect x="56" y="132" width="200" height="5" rx="2.5" fill="#d9cdbd"/><path d="M56 176h208" stroke="#cbb9a2" stroke-dasharray="3 3"/><text x="58" y="170" font-family="JetBrains Mono,monospace" font-size="10" fill="#8a7a68">P&lt;QAT&lt;SAMPLE&lt;&lt;DOCUMENT&lt;&lt;000</text><circle cx="232" cy="74" r="22" fill="none" stroke="#a31c45" stroke-width="2" opacity=".55"/></g><defs><filter id="bl"><feGaussianBlur stdDeviation="3.2"/></filter></defs></svg><p class="muted small">${L("Sample preview. In production this shows the uploaded file with zoom and rotate.", "معاينة تجريبية. في النسخة الفعلية يظهر الملف المرفوع مع التكبير والتدوير.")}</p></div>`, foot: `<button class="btn ghost" data-act="mclose">${L("Close", "إغلاق")}</button>` });
  }


  /* ---------- ROUTER AND SHELL ---------- */
  let curName = "", curArgs = [], started = false, tmrIv = 0;
  const VIEWS = { overview: vOverview, companies: vCompanies, company: vCompany, queue: vQueue, request: vRequest };
  /* the rest of the console (radar, ledger, services, team, upsell, partners, audit, lifecycle, modules, command palette) lives in admin-views.js, loaded on first use */
  const LAZYV = new Set(["radar", "ledger", "services", "team", "upsell", "partners", "audit", "lifecycle", "modules", "govupdates"]);
  let LZ = null, lzP = null;
  function loadLazy() {
    if (LZ) return Promise.resolve(LZ);
    if (!lzP) lzP = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "assets/admin-views.js"; s.onload = () => { LZ = window.__adminViews(CTX()); res(LZ); }; s.onerror = () => { lzP = null; rej(new Error("admin-views.js failed to load")); }; document.head.appendChild(s); });
    return lzP;
  }
  const lz = (fn) => loadLazy().then(fn).catch(() => toast(L("Could not load this section. Check the connection and try again.", "تعذّر تحميل هذا القسم. تحقق من الاتصال وحاول مرة أخرى."), { tone: "bad" }));
  const go = (h) => { if (location.hash === "#/" + h) route(); else location.hash = "#/" + h; };
  const skel = () => `<div class="skel" aria-hidden="true"><i class="s1"></i><i class="s2"></i><div class="sg"><i></i><i></i><i></i><i></i></div><i class="s3"></i></div>`;
  const top = () => stack[stack.length - 1];
  function route(keep) {
    const parts = (location.hash.replace(/^#\/?/, "") || "overview").split("/"); const name = VIEWS[parts[0]] || LAZYV.has(parts[0]) ? parts[0] : "overview";
    curName = name; curArgs = parts.slice(1); clearInterval(tmrIv); closeMenu();
    const v = $("#view"), active = name === "company" ? "companies" : name === "request" ? "queue" : name;
    $$("#nav a").forEach((a) => { const on = a.dataset.nav === active; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const nv = NAVFLAT.find((n) => n[0] === name); document.title = (nv ? L(nv[1], nv[2]) : name === "company" ? L("Company 360", "ملف الشركة") : L("Request", "الطلب")) + " · ProQatar Admin";
    $("#app").classList.remove("nav-open");
    const render = () => { v.innerHTML = (VIEWS[name] || LZ.views[name]).apply(null, curArgs); window.PRO_FILL_ICONS(v); afterRender(); };
    if (keep) { if (!VIEWS[name] && !LZ) return; render(); return; }
    closeAll(); v.innerHTML = skel(); window.scrollTo(0, 0);
    const show = () => { if (curName === name) { render(); v.classList.remove("in"); void v.offsetWidth; v.classList.add("in"); } };
    if (VIEWS[name]) setTimeout(show, 130); else Promise.all([loadLazy(), new Promise((r) => setTimeout(r, 130))]).then(show).catch(() => { v.innerHTML = empty("alert", L("Could not load this section", "تعذّر تحميل هذا القسم"), L("Check the connection and reload.", "تحقق من الاتصال وأعد التحميل.")); });
  }
  function afterRender() {
    if (curName === "request") {
      const ref = curArgs[0], r = reqByRef(ref); if (!r) return;
      if (TIMER.ref === ref) tmrIv = setInterval(() => { const t = $("#tmr"); if (t) t.textContent = fmtSec(r.time * 60 + (Date.now() - TIMER.t0) / 1000); }, 1000);
      const sv = $("#suStage"); if (sv) { sv.addEventListener("change", () => { $("#suStatus").value = statusFor(+sv.value, r.status); updSuPrev(); }); $("#suStatus").addEventListener("change", updSuPrev); $("#suNotify").addEventListener("change", updSuPrev); updSuPrev(); }
    }
  }
  const badge = (id) => { const n = id === "queue" ? breaches().length : id === "radar" ? expCount().expired + expCount().d7 : id === "ledger" ? LEDGER.filter((l) => l.st === "no-receipt").length : id === "govupdates" ? govOverdue() : 0; return n ? `<b class="nb ${id === "ledger" ? "warn" : ""}">${N(n)}</b>` : ""; };
  function shell() {
    $("#nav").innerHTML = NAV.map((g) => `<div class="ng"><h6>${L(g[0], g[1])}</h6>${g[2].map((n) => `<a href="#/${n[0]}" data-nav="${n[0]}" title="${L(n[1], n[2])}">${ic(n[3], 17)}<span>${L(n[1], n[2])}</span>${badge(n[0])}</a>`).join("")}</div>`).join("");
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
    $("#palKbd").textContent = mac ? "⌘ K" : "Ctrl K"; $("#palLabel").textContent = L("Search companies, requests, services", "ابحث عن شركة أو طلب أو خدمة");
    $("#newLabel").textContent = L("New request", "طلب جديد"); $("#appsLabel").textContent = L("Staff", "الموظفون"); $("#sbRole").textContent = L("Staff console", "لوحة الموظفين");
    $("#menuBtn").setAttribute("aria-label", L("Menu", "القائمة")); $("#kbBtn").setAttribute("aria-label", L("Keyboard shortcuts", "اختصارات لوحة المفاتيح")); $("#bellBtn").setAttribute("aria-label", L("Notifications", "الإشعارات")); $("#skip").textContent = L("Skip to content", "انتقل إلى المحتوى"); $("#palBtn").setAttribute("aria-label", L("Search", "بحث"));
    $("#sbFoot").innerHTML = `<div class="me-card">${av(me)}<div><b>${esc(nm(me))}</b><small>${esc(pk(me.role))}</small></div></div><div class="hint">${L("Press", "اضغط")} ${kbd("?")} ${L("for shortcuts", "للاختصارات")}</div>`;
    $("#foot").innerHTML = `<p>${esc(pk(P.brand.disclaimer))}</p><p class="muted">${L("All names, numbers and fees are sample data. Fees and timings are indicative.", "كل الأسماء والأرقام والرسوم بيانات تجريبية. الرسوم والمدد إرشادية.")}</p>`;
    $(".me .avatar").textContent = me.initials && !isAr() ? me.initials : ini(me);
  }
  const APPITEMS = () => [{ icon: "globe", label: L("Public website", "الموقع العام"), href: "index.html" }, { icon: "building", label: L("Company dashboard", "لوحة الشركة"), href: "client.html" }, { icon: "user", label: L("Personal dashboard", "اللوحة الشخصية"), href: "personal.html" }, "-", { icon: "shield", label: L("Staff admin (here)", "لوحة الموظفين (هنا)"), href: "admin.html" }];
  function notifDrawer() {
    const ex = expCount(); const items = [["bad", L(breaches().length + " requests are past their SLA", N(breaches().length) + " طلبات تجاوزت اتفاق الخدمة"), "queue", L("now", "الآن")], ["warn", L(ex.expired + " documents expired and " + ex.d7 + " expire this week", N(ex.expired) + " مستنداً منتهياً و" + N(ex.d7) + " ينتهي هذا الأسبوع"), "radar", "09:12"], ["info", L("Hamad Al-Kuwari uploaded a new passport photo for PQ-24817", "رفع حمد الكواري صورة جواز جديدة للطلب PQ-24817"), "request/PQ-24817", "08:40"], ["ok", L("Payment received: INV-2026-0451", "تم استلام دفعة: INV-2026-0451"), "ledger", L("Yesterday", "أمس")], ["gold", L("Partner payout awaits approval", "دفعة شريك بانتظار الاعتماد"), "partners", L("Yesterday", "أمس")]];
    drawer({ title: L("Notifications", "الإشعارات"), body: `<div class="list nlist">${items.map((i) => `<a class="li" href="#/${i[2]}" data-act="mclose"><span class="ndot ${i[0]}"></span><span class="grow">${esc(i[1])}</span><small class="muted">${i[3]}</small></a>`).join("")}</div>`, foot: `<button class="btn ghost" data-act="mclose">${L("Close", "إغلاق")}</button>` });
  }
  function escalateDialog(ref) {
    const r = reqByRef(ref);
    modal({ title: L("Escalate " + ref, "تصعيد " + ref), body: `<label class="field"><span>${L("Escalate to", "تصعيد إلى")}</span><select class="input" id="esTo">${P.officers.filter((o) => o.id !== r.by).map((o) => `<option value="${o.id}">${esc(nm(o))} · ${esc(pk(o.role))}</option>`).join("")}</select></label><label class="field"><span>${L("What is blocking this request?", "ما الذي يعطّل هذا الطلب؟")}</span><textarea class="input" id="esWhy" rows="3" dir="auto"></textarea><span class="err" id="esErr" hidden>${L("Add a short reason.", "أضف سبباً مختصراً.")}</span></label><label class="chk"><input type="checkbox" id="esPri" checked> ${L("Mark as high priority", "تحديد كأولوية عالية")}</label>`, foot: dlgBtns(L("Escalate", "تصعيد"), "esok"), onMount: (el) => { el.__es = () => { if (!$("#esWhy", el).value.trim()) { $("#esErr", el).hidden = false; return; } if ($("#esPri", el).checked) r.priority = "high"; logA("assign", "Escalated " + ref, "تصعيد " + ref, ref, r.cid); closeTop(); toast(L("Escalated to " + nm(OFF[$("#esTo", el).value]), "تم التصعيد إلى " + nm(OFF[$("#esTo", el).value]))); route(true); }; } });
  }
  function addCoDialog() {
    modal({ title: L("Add company", "إضافة شركة"), body: `<div class="fgrid"><label class="field"><span>${L("Company name (English)", "اسم الشركة (إنجليزي)")}</span><input class="input" id="acEn" autofocus><span class="err" id="acErr" hidden>${L("Enter the company name.", "أدخل اسم الشركة.")}</span></label><label class="field"><span>${L("Company name (Arabic)", "اسم الشركة (عربي)")}</span><input class="input" id="acAr" dir="rtl"></label><label class="field"><span>${L("Plan", "الباقة")}</span><select class="input" id="acPlan">${P.plans.map((p) => `<option value="${p.id}">${esc(pk(p))}</option>`).join("")}</select></label><label class="field"><span>${L("Officer", "المعقّب")}</span><select class="input" id="acOff">${P.officers.map((o) => `<option value="${o.id}">${esc(nm(o))}</option>`).join("")}</select></label><label class="field"><span>${L("Employees", "عدد الموظفين")}</span><input class="input" id="acN" type="number" min="1" value="5"></label></div>`, foot: dlgBtns(L("Add company", "إضافة الشركة"), "acok"), onMount: (el) => { el.__ac = () => { const en = $("#acEn", el).value.trim(); if (!en) { $("#acErr", el).hidden = false; $("#acEn", el).focus(); return; } const c = { id: "c-0" + (13 + CLIENTS.length - 12), name: en, ar: $("#acAr", el).value.trim() || en, plan: $("#acPlan", el).value, employees: Math.max(1, +$("#acN", el).value || 1), open: 0, nextExpiry: 90, outstanding: 0, officer: $("#acOff", el).value, score: 90, since: iso(0), city: "Doha", cityAr: "الدوحة" }; CLIENTS.push(c); CO[c.id] = c; empsOf(c.id).forEach((e) => ALL_EMP.push(e)); logA("assign", "Added company " + en, "إضافة شركة " + en, "", c.id); closeTop(); toast(L(en + " added", "تمت إضافة " + en)); route(true); }; } });
  }
  function saveViewDialog() {
    modal({ title: L("Save this view", "حفظ هذا العرض"), body: `<p class="muted small">${L("Saves the current search and filters so you can return to them in one click.", "يحفظ البحث والمرشحات الحالية لتعود إليها بنقرة واحدة.")}</p><label class="field"><span>${L("View name", "اسم العرض")}</span><input class="input" id="svName" autofocus placeholder="${L("e.g. Enterprise with debt", "مثال: مؤسسات عليها رصيد")}"><span class="err" id="svErr" hidden>${L("Give the view a name.", "أعطِ العرض اسماً.")}</span></label>`, foot: dlgBtns(L("Save view", "حفظ العرض"), "svvok"), onMount: (el) => { el.__sv = () => { const n = $("#svName", el).value.trim(); if (!n) { $("#svErr", el).hidden = false; return; } const f = Object.assign({}, S.co, { sel: undefined }); S.views.push({ id: "v" + (S.views.length + 1), name: n, f }); S.co.view = "v" + S.views.length; closeTop(); toast(L("View “" + n + "” saved", "تم حفظ العرض «" + n + "»")); route(true); }; } });
  }

  /* ---------- actions ---------- */
  const regionRefresh = (a) => { const m = { co: () => { $("#cores").innerHTML = coTable(); $("#cosaved").innerHTML = coSaved(); }, q: () => { $("#board").innerHTML = boardHtml(); }, e360: () => { $("#e360res").innerHTML = empTable(CO[curArgs[0]]); } }; if (m[a]) m[a](); else if (LZ && LZ.refresh[a]) LZ.refresh[a](); };
  const bulkSync = (n) => { const b = $("#bulk"); if (!b) return; b.classList.toggle("on", n > 0); const t = $("b", b); if (t) t.textContent = L(n + " selected", "تم تحديد " + N(n)); };
  const ACT = {
    mclose: () => closeTop(), navopen: () => $("#app").classList.add("nav-open"), navclose: () => $("#app").classList.remove("nav-open"),
    palette: () => lz((z) => z.palette()), newreq: (a) => newReqDialog(a.dataset.id), shortcuts: () => lz((z) => z.shortcutsDialog()), notifs: notifDrawer,
    apps: (a) => popMenu(a, APPITEMS()), me: (a) => popMenu(a, [{ icon: "globe", label: L("Switch language", "تبديل اللغة"), fn: () => I.set(isAr() ? "en" : "ar") }, { icon: "moon", label: L("Toggle theme", "تبديل المظهر"), fn: () => $("[data-theme-toggle]").click() }, "-"].concat(APPITEMS(), ["-", { icon: "lock", label: L("Sign out (demo)", "تسجيل الخروج (تجريبي)"), fn: () => toast(L("Sign-out is disabled in the demo", "تسجيل الخروج معطّل في العرض")) }])),
    seg: (a) => { const p = a.dataset.n.split("."); S[p[0]][p[1]] = a.dataset.v; route(true); },
    sort: (a) => { const st = curName === "ledger" ? S.lg : S.co, k = a.dataset.k; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = 1; } regionRefresh(curName === "ledger" ? "lg" : "co"); },
    task: (a) => { const t = TASKS.find((x) => x.id === a.dataset.id); t.done = a.checked; a.closest("li").classList.toggle("done", t.done); },
    selall: (a) => { const rows = coRows(); rows.forEach((c) => (a.checked ? S.co.sel.add(c.id) : S.co.sel.delete(c.id))); $$("#cores tbody tr").forEach((tr) => { tr.classList.toggle("sel", a.checked); tr.querySelector("input").checked = a.checked; }); bulkSync(S.co.sel.size); },
    rowsel: (a) => { a.checked ? S.co.sel.add(a.dataset.id) : S.co.sel.delete(a.dataset.id); a.closest("tr").classList.toggle("sel", a.checked); bulkSync(S.co.sel.size); },
    rowmenu: (a) => { const id = a.dataset.id; popMenu(a, [{ icon: "building", label: L("Open company 360", "فتح ملف الشركة"), fn: () => go("company/" + id) }, { icon: "whatsapp", label: L("Message", "مراسلة"), fn: () => ACT.msg({ dataset: { id } }) }, { icon: "plus", label: L("Create request", "إنشاء طلب"), fn: () => newReqDialog(id) }, { icon: "bell", label: L("Send reminder", "إرسال تذكير"), fn: () => reminderDialog(id) }]); },
    coview: (a) => { const id = a.dataset.id, cv = S.views.find((v) => v.id === id); if (cv) Object.assign(S.co, cv.f, { view: id }); else Object.assign(S.co, { view: id, q: "", plan: "", officer: "", health: "", cat: "", auth: "" }); route(true); },
    saveview: saveViewDialog, addco: addCoDialog,
    bulkassign: (a) => popMenu(a, P.officers.map((o) => ({ label: nm(o), fn: () => { const ids = [...S.co.sel], prev = ids.map((i) => CO[i].officer); ids.forEach((i) => { CO[i].officer = o.id; }); logA("assign", "Bulk assigned " + ids.length + " companies", "إسناد جماعي لـ " + ids.length + " شركات"); toast(L(ids.length + " companies assigned to " + nm(o), "تم إسناد " + N(ids.length) + " شركات إلى " + nm(o)), { undo: () => { ids.forEach((i, k) => { CO[i].officer = prev[k]; }); regionRefresh("co"); } }); regionRefresh("co"); } }))),
    bulkremind: () => { toast(L("Reminders queued for " + S.co.sel.size + " companies", "تمت جدولة تذكيرات لـ " + N(S.co.sel.size) + " شركات")); logA("msg", "Bulk reminders", "تذكيرات جماعية"); },
    bulkexport: () => toast(L("CSV with " + (S.co.sel.size || coRows().length) + " rows is ready (simulated)", "ملف CSV بعدد " + N(S.co.sel.size || coRows().length) + " صفاً جاهز (محاكاة)")),
    bulkclear: () => { S.co.sel.clear(); regionRefresh("co"); bulkSync(0); },
    renewemp: (a) => { const e = empById(a.dataset.id); newReqDialog(e.cid, "rp-renew", e.id); },
    renewexp: (a) => { const x = EXP.find((i) => i.id === a.dataset.id); newReqDialog(x.cid, kindSvc[x.kind], x.who !== "company" ? x.who : undefined); },
    addnote: (a) => noteDialog(a.dataset.id || curArgs[0]),
    msg: (a) => { const d = a.dataset, c = CO[d.id], ct = contactsOf(c)[0], p = d.p || ct.n, r = d.ref ? reqByRef(d.ref) : null; msgDialog({ title: L("Message " + c.name, "مراسلة " + coName(c)), cid: c.id, name: d.p ? p : ct.n, first: (d.p || ct.n).split(" ")[0], phone: ct.p, tpl: r ? "docs" : "exp30", vars: { ref: d.ref || "", doc: r ? chkDocs(r).filter((x) => x.st !== "approved").map((x) => docName(x.k))[0] || "" : "", days: "30" }, ref: d.ref }); },
    remind: (a) => reminderDialog(a.dataset.id),
    call: (a) => { toast(L("Calling " + a.dataset.p + " …", "جارٍ الاتصال بـ " + a.dataset.p + " …")); logA("msg", "Phone call", "مكالمة هاتفية"); },
    mv: (a) => { const r = reqByRef(a.dataset.ref); moveReq(r.ref, r.stage + +a.dataset.d, true); },
    qtoggle: (a) => { S.q[a.dataset.k] = !S.q[a.dataset.k]; route(true); },
    viewdoc: (a) => viewDoc(a.dataset.ref, +a.dataset.i),
    docok: (a) => { const r = reqByRef(a.dataset.ref), d = chkDocs(r)[+a.dataset.i]; d.st = "approved"; d.reason = ""; if (chkDocs(r).every((x) => x.st === "approved") && r.status === "needs-docs") r.status = "in-progress"; logA("doc", "Approved document", "اعتماد مستند", r.ref, r.cid); toast(L("Document approved", "تم اعتماد المستند")); route(true); },
    docno: (a) => rejectDialog(a.dataset.ref, +a.dataset.i),
    docask: (a) => { const r = reqByRef(a.dataset.ref), c = CO[r.cid], w = reqWho(r), d = chkDocs(r)[+a.dataset.i]; msgDialog({ title: L("Ask for a document", "طلب مستند"), cid: c.id, name: nm(w), first: nm(w).split(" ")[0], phone: w.phone || contactsOf(c)[0].p, tpl: "docs", vars: { ref: r.ref, doc: docName(d.k) }, ref: r.ref }); },
    approveall: (a) => { const r = reqByRef(a.dataset.ref); chkDocs(r).forEach((d) => { if (d.st === "pending") d.st = "approved"; }); logA("doc", "Approved document", "اعتماد مستند", r.ref, r.cid); toast(L("All pending documents approved", "تم اعتماد كل المستندات المعلّقة")); route(true); },
    escalate: (a) => escalateDialog(a.dataset.ref),
    suapply: (a) => { const r = reqByRef(a.dataset.ref), st = +$("#suStage").value, sv = $("#suStatus").value, notify = $("#suNotify").checked; const prevS = r.stage; r.stage = st; r.status = sv; if (st !== prevS) r.inStage = 0; logA("status", "Moved to stage " + st, "نقل إلى المرحلة " + st, r.ref, r.cid); toast(notify ? L("Status updated. Client notified by WhatsApp and email.", "تم تحديث الحالة وإخطار العميل عبر واتساب والبريد.") : L("Status updated (client not notified).", "تم تحديث الحالة (دون إخطار العميل).")); route(true); },
    timer: (a) => { const r = reqByRef(a.dataset.ref); if (TIMER.ref === r.ref) { r.time += (Date.now() - TIMER.t0) / 60000; TIMER.ref = ""; toast(L("Time logged", "تم تسجيل الوقت")); } else { TIMER.ref = r.ref; TIMER.t0 = Date.now(); } route(true); },
    canned: (a) => { const r = reqByRef(a.dataset.ref), c = CO[r.cid], w = reqWho(r); msgDialog({ title: L("Reply to client", "الرد على العميل"), cid: c.id, name: nm(w), first: nm(w).split(" ")[0], phone: w.phone || contactsOf(c)[0].p, tpl: a.dataset.t, vars: { ref: r.ref, doc: chkDocs(r).filter((x) => x.st !== "approved").map((x) => docName(x.k))[0] || "", days: "30" }, ref: r.ref }); },
    msend: () => top().__send(), nsave: () => top().__save(), rsend: () => top().__rsend(), nrsave: () => top().__nr(), rjsend: () => top().__rj(), rfok: () => top().__rf(), sdsave: () => top().__sd(), bnsave: () => top().__bn(), rbok: () => top().__rb(), esok: () => top().__es(), ofok: () => top().__of(), acok: () => top().__ac(), svvok: () => top().__sv(), ivok: () => top().__iv(),
  };
  /* ---------- global events ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target; if (menuEl && !t.closest(".menu")) closeMenu();
    const a = t.closest("[data-act]"); if (a) { const f = ACT[a.dataset.act] || (LZ && LZ.act[a.dataset.act]); if (f) f(a, e); return; }
    const row = t.closest("tr[data-href]"); if (row && !t.closest("a,button,input,select,label")) { go(row.dataset.href); return; }
    const kc = t.closest(".kc"); if (kc && !t.closest("button")) quickDrawer(kc.dataset.ref);
  });
  function onIn(e) {
    const t = e.target, k = t.dataset && t.dataset.in; if (!k) return;
    if (e.type === "change" && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && t.type !== "checkbox"))) return; /* "input" already handled it; a late "change" on blur would re-render under the pointer */
    if (k === "svfee" || k === "svd0" || k === "svd1") { const id = t.dataset.id, s = SVC[id], f = { svfee: "fee", svd0: "d0", svd1: "d1" }[k], v = t.value === "" ? null : +t.value, orig = f === "fee" ? s.fee : f === "d0" ? s.days[0] : s.days[1]; const ed = (S.sv.edits[id] = S.sv.edits[id] || {}); if (v == null || v === orig) delete ed[f]; else ed[f] = v; if (!Object.keys(ed).length) delete S.sv.edits[id]; t.classList.toggle("dirty", ed[f] != null); if (LZ) $("#svbar").innerHTML = LZ.fns.svBar(); return; }
    if (k === "reassign") { const r = reqByRef(t.dataset.ref); r.by = t.value; logA("assign", "Reassigned request", "إعادة إسناد طلب", r.ref, r.cid); toast(L("Reassigned to " + nm(OFF[t.value]), "تمت إعادة الإسناد إلى " + nm(OFF[t.value]))); return; }
    const p = k.split("."); let o = S; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = t.type === "checkbox" ? t.checked : t.type === "number" ? (t.value === "" ? "" : +t.value) : t.value; if (p[0] === "gu" || p[0] === "ver") { if (LZ && LZ.refresh[p[0]]) LZ.refresh[p[0]](k); } else regionRefresh(p[0]);
  }
  document.addEventListener("input", onIn); document.addEventListener("change", onIn);
  document.addEventListener("submit", (e) => { const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault(); if (f.dataset.form === "rnote") { const v = f.t.value.trim(); if (!v) { f.t.focus(); return; } (RNOTES[f.dataset.ref] = RNOTES[f.dataset.ref] || []).unshift({ by: me.id, t: Date.now(), en: v, ar: v }); logA("note", "Added internal note", "إضافة ملاحظة داخلية", f.dataset.ref); toast(L("Note added", "تمت إضافة الملاحظة")); route(true); } });
  let gPend = 0;
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); if (stack.some((x) => x.classList.contains("pal"))) closeTop(); else ACT.palette(); return; }
    if (e.key === "Escape") { if (menuEl) { closeMenu(); return; } if (closeTop()) return; $("#app").classList.remove("nav-open"); return; }
    const tg = e.target, kc = tg.closest && tg.closest(".kc");
    if (kc && tg === kc) { if (e.key === "Enter") { quickDrawer(kc.dataset.ref); return; } if (e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); const fw = (e.key === "ArrowRight") !== isAr(); const r = reqByRef(kc.dataset.ref); moveReq(r.ref, r.stage + (fw ? 1 : -1), true); return; } }
    if (/INPUT|TEXTAREA|SELECT/.test(tg.tagName) || tg.isContentEditable || mod || e.altKey || stack.length) return;
    if (e.key === "/") { e.preventDefault(); const s = $(".js-search"); if (s) s.focus(); else ACT.palette(); return; }
    if (e.key === "?") { ACT.shortcuts(); return; }
    if (e.key === "n" || e.key === "N") { e.preventDefault(); newReqDialog(); return; }
    if (gPend && Date.now() - gPend < 1200) { const m = { g: "govupdates", o: "overview", q: "queue", r: "radar", c: "companies", l: "ledger", s: "services", t: "team", u: "upsell", p: "partners", a: "audit", y: "lifecycle", m: "modules" }[e.key.toLowerCase()]; gPend = 0; if (m) go(m); return; }
    if (e.key.toLowerCase() === "g") gPend = Date.now();
  });
  document.addEventListener("dragstart", (e) => { const c = e.target.closest && e.target.closest(".kc"); if (!c) return; e.dataTransfer.setData("text/plain", c.dataset.ref); e.dataTransfer.effectAllowed = "move"; setTimeout(() => c.classList.add("drag"), 0); document.body.classList.add("dragging"); });
  document.addEventListener("dragend", () => { document.body.classList.remove("dragging"); $$(".kc.drag").forEach((x) => x.classList.remove("drag")); $$(".kcol.over").forEach((x) => x.classList.remove("over")); });
  document.addEventListener("dragover", (e) => { const col = e.target.closest && e.target.closest(".kcol"); if (!col) return; e.preventDefault(); $$(".kcol.over").forEach((x) => x !== col && x.classList.remove("over")); col.classList.add("over"); });
  document.addEventListener("drop", (e) => { const col = e.target.closest && e.target.closest(".kcol"); if (!col) return; e.preventDefault(); col.classList.remove("over"); moveReq(e.dataTransfer.getData("text/plain"), +col.dataset.stage); });
  window.addEventListener("hashchange", () => route());
  function start() { if (started) return; started = true; shell(); route(); }
  I.onChange(() => { if (!started) { start(); return; } shell(); closeAll(); route(true); });
  if (document.readyState !== "loading") start();
  /* shared scope handed to admin-views.js */
  const CTX = () => ({ $, $$, ALL_EMP, AUDIT, BK, BKEYS, CAP, CLIENTS, CO, D, EMP_CACHE, EXP, GKEYS, GOV, GRP, GSEV, GST, GTYPE, I, KIND, L, LEDGER, M, N, NAVFLAT, OFF, P, REQ, S, SVC, authChip, av, bubble, bucket, bundleOf, card, chip, clock, closeTop, coLink, coName, contactsOf, curArgs, curName, dChip, dText, dayOf, dl, dlgBtns, docName, docsOf, drawer, empById, empty, esc, expCount, go, govOverdue, govTotals, hue, ic, isAr, iso, kbd, kindName, kindSvc, link, logA, me, modal, msgDialog, newReqDialog, nm, openReqs, pageHead, panel, pk, planName, rTitle, reqByRef, reqWho, route, rowReq, scoreCell, scoreWord, seg, sel, sortBy, sparkline, start, th, titleOf, toast, top, trackerOf, get curName() { return curName; }, get curArgs() { return curArgs; } });
  window.__admin = { go, S };
})();
