/* ProQatar company dashboard. Vanilla JS, hash routing, demo data from window.PRO (data.js + catalog.js). Nothing is sent anywhere. */
(function () {
  'use strict';
  const P = window.PRO, I = window.PRO_I18N;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ic = (n, s) => '<span class="ico">' + PRO_ICON(n, s || 18) + '</span>';
  const icm = (n, s) => '<span class="ico mir">' + PRO_ICON(n, s || 16) + '</span>';
  const isAr = () => I.lang === 'ar';
  I.add({ en: { 'c.skip': 'Skip to content', 'c.portal': 'Company portal' }, ar: { 'c.skip': 'تخطَّ إلى المحتوى', 'c.portal': 'بوابة الشركات' } });
  const AD = '٠١٢٣٤٥٦٧٨٩', arDigits = (s) => s.replace(/(?<![A-Za-z\-\d])\d[\d,.]*/g, (d) => d.replace(/\d/g, (x) => AD[x]));
  const L = (en, a) => (isAr() ? arDigits(a) : en);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = (n) => I.num(n), M = (n) => I.money(n), D = (d) => I.date(d);
  const dl = (d) => P.daysLeft(d);
  const loc = () => (isAr() ? 'ar-QA' : 'en-GB');
  const bundleOf = (id) => P.bundles.find((b) => b.id === id);
  function svc(id) {
    if (String(id).indexOf('bundle:') === 0) {
      const b = bundleOf(id.slice(7)); if (!b) return null; const t = P.bundleTotal(b), dk = [];
      b.items.forEach((i) => ((P.serviceById(i) || {}).docs || []).forEach((k) => { if (dk.indexOf(k) < 0) dk.push(k); }));
      return { id, en: b.en, ar: b.ar, cat: 'support', auth: 'PRO', days: b.days, fee: t.net, flow: 'documents', docs: dk, co: 1, bundle: b };
    }
    return P.serviceById(id);
  }
  const svcName = (id) => { const s = svc(id); return s ? I.pick(s) : id; };
  const docNm = (k) => (P.docs[k] ? I.pick(P.docs[k]) : k);
  const stageName = (r, n) => I.pick(P.flowFor(svc(r.svc))[n - 1]);
  const dword = (n) => { if (!isAr()) return n === 1 ? '1 day' : N(n) + ' days'; if (n === 1) return 'يوم واحد'; if (n === 2) return 'يومان'; return n <= 10 ? N(n) + ' أيام' : N(n) + ' يوماً'; };
  const whenTxt = (d) => (d < 0 ? L('Expired ' + dword(-d) + ' ago', 'منتهية منذ ' + dword(-d)) : d === 0 ? L('Expires today', 'تنتهي اليوم') : L('In ' + dword(d), 'بعد ' + dword(d)));
  const tone = (d) => (d <= 7 ? 'bad' : d <= 30 ? 'warn' : d <= 90 ? 'info' : 'ok');
  const urg = (d) => (d <= 7 ? 'crit' : d <= 30 ? 'soon' : d <= 90 ? 'watch' : 'ok');
  const dchip = (d, sm) => '<span class="chip ' + tone(d) + (sm ? ' sm' : '') + '">' + (d < 0 ? L('Expired', 'منتهية') : dword(d)) + '</span>';
  const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const avatar = (name, cls) => '<span class="avatar ' + (cls || '') + '" style="--h:' + hue(name) + '" aria-hidden="true">' + esc(isAr() ? name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') : initials(name)) + '</span>';

  /* extra demo data (Arabic labels for fields data.js only has in English, sample figures) */
  const AR = {
    dept: { Operations: 'العمليات', Logistics: 'الخدمات اللوجستية', Finance: 'المالية', Sales: 'المبيعات', Projects: 'المشاريع', HR: 'الموارد البشرية', Admin: 'الإدارة', Procurement: 'المشتريات' },
    title: { 'Operations manager': 'مدير العمليات', 'Warehouse supervisor': 'مشرف مستودع', Accountant: 'محاسبة', Driver: 'سائق', 'Sales executive': 'مسؤول مبيعات', 'Site engineer': 'مهندس موقع', 'HR coordinator': 'منسقة الموارد البشرية', Technician: 'فني', Receptionist: 'موظفة استقبال', 'Procurement officer': 'مسؤول مشتريات', 'Warehouse assistant': 'مساعد مستودع', 'Marketing specialist': 'أخصائي تسويق' },
    nat: { Egypt: 'مصر', India: 'الهند', Philippines: 'الفلبين', Bangladesh: 'بنغلاديش', Qatar: 'قطر', Jordan: 'الأردن', Pakistan: 'باكستان', Kenya: 'كينيا', 'Sri Lanka': 'سريلانكا', Turkey: 'تركيا' },
    notes: { 'PQ-24817': 'صورة جواز السفر غير واضحة. يرجى رفع صورة واضحة.', 'PQ-24790': 'اعتمدها مكتب العمل، وننتظر ورقة التأشيرة.', 'PQ-24771': 'تم التقديم. لا حاجة لزيارة المفتش.', 'PQ-24755': 'البطاقة جاهزة. سيتم التوصيل إلى مكتبكم صباح الغد.', 'PQ-24688': 'نحتاج نموذج العضوية الموقّع.', 'PQ-24832': 'استلمنا الطلب اليوم وسنبدأ بمراجعة المستندات.' },
    inv: { 'INV-2026-0451': 'تجديد إقامة (رحيم الدين)', 'INV-2026-0447': 'تأشيرة عمل (دينيش بيريرا)', 'INV-2026-0440': 'تجديد الرخصة التجارية', 'INV-2026-0432': 'بطاقة صحية (جوزيف ماثيو)', 'INV-2026-0419': 'نقل كفالة (علي رضا)', 'INV-2026-0402': 'توثيق عقد (يوسف دمير)' },
    docs: { 'Commercial registration': 'السجل التجاري', 'Commercial licence': 'الرخصة التجارية', 'Establishment card': 'بطاقة المنشأة', 'Tax card': 'البطاقة الضريبية', 'Qatar Chamber certificate': 'شهادة غرفة قطر', 'Lease contract': 'عقد الإيجار', 'Authorised signatory QID': 'هوية المفوّض بالتوقيع', 'Power of attorney to ProQatar': 'وكالة لصالح برو قطر', 'Insurance policy': 'وثيقة التأمين', 'Civil defence certificate': 'شهادة الدفاع المدني' },
  };
  const trF = (map, k) => (isAr() ? (AR[map][k] || k) : k);
  const nm = (e) => (isAr() ? e.ar : e.name);
  const empById = (id) => emps.find((e) => e.id === id);
  const off = (id) => P.officers.find((o) => o.id === id);
  const offName = (id) => { const o = off(id); return o ? (isAr() ? o.ar : o.name) : ''; };
  const GOVX = { 'rp-new': 300, 'rp-renew': 300, 'hc-new': 100, 'hc-renew': 100, 'work-visa': 500, 'cl-renew': 2000, 'cl-new': 1500, 'chamber-renew': 1500, 'chamber-new': 1500, 'est-renew': 500, 'est-new': 500, 'cr-renew': 1000, 'cr-llc': 1500, 'trade-name': 100, transfer: 0, 'contract-auth': 50, 'medical-fit': 320, wps: 0, 'tax-return': 0, 'tax-reg': 0 };
  const govFee = (s) => (s.bundle ? s.bundle.items.reduce((n, i) => n + govFee(P.serviceById(i) || { fee: 0, auth: 'PRO' }), 0) : s.id in GOVX ? GOVX[s.id] : s.auth === 'PRO' ? 0 : Math.round(s.fee * 0.7 / 50) * 50);
  const EMPSVC = ['recruit', 'work-visa', 'contract-auth', 'contract-amend', 'transfer', 'noc', 'cancel-wp', 'eosb', 'labour-case', 'absconding', 'rp-new', 'rp-renew', 'rp-cancel', 'rp-transfer', 'rp-profession', 'rp-replace', 'rp-passport', 'visa-extend', 'reentry', 'exit-permit', 'visit-business', 'hc-new', 'hc-renew', 'hc-replace', 'medical-fit', 'vaccine', 'salary-cert', 'good-conduct', 'dl-renew'];
  const EMPB = ['hire', 'renew-emp', 'exit'];
  const perEmp = (s) => !!s && (s.bundle ? EMPB.indexOf(s.bundle.id) >= 0 : EMPSVC.indexOf(s.id) >= 0);
  const MISSING = { r01: [{ en: 'Clear passport copy (photo page)', ar: 'صورة واضحة لجواز السفر (صفحة الصورة)' }], r06: [{ en: 'Signed Chamber membership form', ar: 'نموذج عضوية الغرفة الموقّع' }] };
  const SAMPLE_MONTHS = [6, 9, 7, 11, 8, 10, 12, 9, 14, 11, 13];
  const SAMPLE_COST = { e01: 2350, e02: 1480, e03: 1120, e04: 2920, e05: 640, e06: 1890, e07: 780, e08: 2210, e09: 590, e10: 1710, e11: 3540, e12: 1180 };

  /* ---------- state ---------- */
  const emps = P.employees.map((e) => Object.assign({}, e));
  const reqs = P.requests.map((r) => Object.assign({}, r, { got: [], chat: [], rating: 0, comment: '' }));
  const invs = P.invoices.map((v) => Object.assign({}, v));
  const docs = P.documents.map((d) => Object.assign({}, d));
  docs.push({ id: 'd9', name: 'Insurance policy', kind: 'company', expiry: P.iso(76), status: 'valid' }, { id: 'd10', name: 'Civil defence certificate', kind: 'company', expiry: P.iso(133), status: 'valid' });
  const auths = [
    { id: 'a1', name: { en: 'Power of attorney to ProQatar', ar: 'وكالة لصالح برو قطر' }, status: 'signed', by: 'Hamad Al-Kuwari', date: P.iso(-418), until: P.iso(520) },
    { id: 'a2', name: { en: 'Authorisation: municipal approvals', ar: 'تفويض: موافقات البلدية' }, status: 'awaiting', by: 'Hamad Al-Kuwari', date: P.iso(-1), until: P.iso(365) },
  ];
  const S = { viewKey: '', r: { view: 'overview', a: '', q: {} }, wallet: P.company.wallet, lowAt: 1000, sel: new Set(), empF: 'all', empQ: '', empDept: '', empSort: 'next', reqF: 'all', reqQ: '', cal: new Date(), calSel: null, thread: 'fatima', drawerId: null, notifRead: new Set(), tx: [], setTab: 'profile', rdGroup: 'request', rdF: 'all', updF: 'all' };
  S.cal.setDate(1);
  S.tx = [{ d: P.iso(-9), t: { en: 'Work visa (Dinesh Perera)', ar: 'تأشيرة عمل (دينيش بيريرا)' }, a: -1150 }, { d: P.iso(-12), t: { en: 'Top-up by card', ar: 'تعبئة بالبطاقة' }, a: 5000 }, { d: P.iso(-18), t: { en: 'Employer transfer (Ali Raza)', ar: 'نقل كفالة (علي رضا)' }, a: -500 }];
  const approvals = [
    { id: 'p1', t: { en: 'Renew QID: Ahmed Ibrahim', ar: 'تجديد الإقامة: أحمد إبراهيم' }, by: 'Layla Hassan', byAr: 'ليلى حسن', amt: 550, need: 'Manager', status: 'pending' },
    { id: 'p2', t: { en: 'Wallet top-up of QAR 5,000', ar: 'تعبئة المحفظة بمبلغ 5,000 ر.ق' }, by: 'Maria Santos', byAr: 'ماريا سانتوس', amt: 5000, need: 'Owner', status: 'pending' },
    { id: 'p3', t: { en: 'Work visas for 2 new hires', ar: 'تأشيرتا عمل لموظفَين جديدين' }, by: 'Layla Hassan', byAr: 'ليلى حسن', amt: 2300, need: 'Manager', status: 'pending' },
  ];
  const team = [
    { n: 'Hamad Al-Kuwari', a: 'حمد الكواري', role: 'owner', mail: 'hamad@demo-trading.example' },
    { n: 'Layla Hassan', a: 'ليلى حسن', role: 'hr', mail: 'layla@demo-trading.example' },
    { n: 'Ahmed Ibrahim', a: 'أحمد إبراهيم', role: 'manager', mail: 'ahmed@demo-trading.example' },
    { n: 'Maria Santos', a: 'ماريا سانتوس', role: 'finance', mail: 'maria@demo-trading.example' },
  ];
  const ROLES = { owner: { en: 'Owner', ar: 'المالك' }, hr: { en: 'HR', ar: 'الموارد البشرية' }, manager: { en: 'Manager', ar: 'مدير' }, finance: { en: 'Finance', ar: 'المالية' } };
  const threads = {
    fatima: { name: () => offName('o1'), role: () => I.pick(off('o1').role), msgs: [
      { me: 0, t: { en: 'Good morning Hamad. Your Chamber certificate expires in 18 days. Shall I start the renewal?', ar: 'صباح الخير حمد. تنتهي شهادة غرفة قطر بعد 18 يوماً. هل أبدأ التجديد؟' }, h: '08:55' },
      { me: 1, t: { en: 'Yes please. What do you need from us?', ar: 'نعم من فضلك. ماذا تحتاجون منا؟' }, h: '09:02' },
      { me: 0, t: { en: 'Only the signed membership form. I created request PQ-24688.', ar: 'فقط نموذج العضوية الموقّع. أنشأت الطلب PQ-24688.' }, h: '09:04' },
      { ref: 'PQ-24688', h: '09:04' },
      { file: { en: 'Licence renewal receipt.pdf', ar: 'إيصال تجديد الرخصة.pdf' }, me: 0, h: '09:10' },
    ] },
    omar: { name: () => offName('o2'), role: () => I.pick(off('o2').role), msgs: [
      { me: 0, t: { en: 'Joseph\'s health card is ready. We will deliver it to your office tomorrow morning.', ar: 'البطاقة الصحية لجوزيف جاهزة. سنوصلها إلى مكتبكم صباح الغد.' }, h: '17:20' },
      { ref: 'PQ-24755', h: '17:20' },
    ] },
    updates: { name: () => L('Automatic updates', 'تحديثات تلقائية'), role: () => L('Expiry Radar alerts', 'تنبيهات رادار الانتهاء'), msgs: [
      { me: 0, t: { en: 'Alert: Ahmed Ibrahim\'s QID expires in 9 days. Tap to renew.', ar: 'تنبيه: تنتهي إقامة أحمد إبراهيم بعد 9 أيام. اضغط للتجديد.' }, h: '08:40' },
    ] },
  };
  const unreadMsgs = 2;
  /* sample government updates and requested documents (demo data, labelled Sample in the UI) */
  const UPDATES = [
    { id: 'u1', auth: 'MOCI', sev: 'high', eff: P.iso(-3), due: P.iso(14), read: false,
      title: { en: 'Commercial registration: beneficial owner details must be confirmed', ar: 'السجل التجاري: يجب تأكيد بيانات المستفيد الحقيقي' },
      sum: { en: 'Every registered company must confirm who ultimately owns and controls it.', ar: 'على كل شركة مسجّلة تأكيد من يملكها ويتحكم بها فعلياً.' },
      changes: [{ en: 'New online confirmation for owners and managers', ar: 'تأكيد جديد عبر الإنترنت للملاك والمديرين' }, { en: 'Owner passports and QIDs must be on file', ar: 'يجب توفير جوازات وهويات الملاك' }, { en: 'Late confirmations may be fined', ar: 'قد تُفرض غرامة على التأخير' }],
      impact: { en: 'We submit the confirmation for you once the owner documents and a signed authorisation reach us.', ar: 'نقدّم التأكيد نيابةً عنك بعد وصول مستندات الملاك وتفويض موقّع.' } },
    { id: 'u2', auth: 'MOI', sev: 'high', eff: P.iso(5), due: P.iso(30), read: false,
      title: { en: 'Residence permit renewals: updated health card copy required', ar: 'تجديد الإقامة: يلزم نسخة محدّثة من البطاقة الصحية' },
      sum: { en: 'From the effective date a valid health card copy is checked at every QID renewal.', ar: 'ابتداءً من تاريخ السريان تُفحص نسخة البطاقة الصحية الصالحة عند كل تجديد إقامة.' },
      changes: [{ en: 'Health card must be valid for at least 30 days', ar: 'يجب أن تكون البطاقة الصحية سارية 30 يوماً على الأقل' }, { en: 'Renewals without it are returned', ar: 'تُعاد طلبات التجديد التي تفتقدها' }],
      impact: { en: 'Two employees renew soon. Send their health card copies so no renewal is returned.', ar: 'يجدّد موظفان قريباً. أرسل نسخ بطاقاتهما الصحية كي لا يُعاد أي تجديد.' } },
    { id: 'u3', auth: 'MOL', sev: 'medium', eff: P.iso(10), due: P.iso(25), read: false,
      title: { en: 'Wage Protection System: new payroll file format', ar: 'نظام حماية الأجور: صيغة جديدة لملف الرواتب' },
      sum: { en: 'Payroll files must use the new column layout and include the bank IBAN for every employee.', ar: 'يجب أن تستخدم ملفات الرواتب التخطيط الجديد للأعمدة وتتضمن رقم الآيبان لكل موظف.' },
      changes: [{ en: 'New column order in the SIF file', ar: 'ترتيب جديد للأعمدة في ملف SIF' }, { en: 'IBAN is mandatory', ar: 'رقم الآيبان إلزامي' }],
      impact: { en: 'Send the latest payroll sheet with IBANs. We convert it to the new format.', ar: 'أرسل أحدث كشف رواتب مع الآيبان ونحوّله إلى الصيغة الجديدة.' } },
    { id: 'u4', auth: 'MOPH', sev: 'medium', eff: P.iso(15), due: P.iso(45), read: true,
      title: { en: 'Health card renewal: medical test for some professions', ar: 'تجديد البطاقة الصحية: فحص طبي لبعض المهن' },
      sum: { en: 'Staff in food and care roles need a fresh medical fitness result at renewal.', ar: 'يحتاج العاملون في الأغذية والرعاية نتيجة فحص لياقة طبية حديثة عند التجديد.' },
      changes: [{ en: 'Applies to food handling and care roles', ar: 'ينطبق على مهن الأغذية والرعاية' }],
      impact: { en: 'None of your current roles are affected. We keep watching for changes.', ar: 'لا تتأثر أي من وظائفك الحالية. نواصل المتابعة.' } },
    { id: 'u5', auth: 'GTA', sev: 'info', eff: P.iso(20), due: null, read: true,
      title: { en: 'Tax: annual return filing window opens', ar: 'الضرائب: فتح نافذة تقديم الإقرار السنوي' },
      sum: { en: 'The annual return can be filed from the effective date. Prepare your financial statements.', ar: 'يمكن تقديم الإقرار السنوي ابتداءً من تاريخ السريان. جهّز قوائمك المالية.' },
      changes: [{ en: 'Filing is online only', ar: 'التقديم عبر الإنترنت فقط' }],
      impact: { en: 'No action yet. We will remind you 30 days before the due date.', ar: 'لا إجراء الآن. سنذكّرك قبل 30 يوماً من الموعد.' } },
    { id: 'u6', auth: 'QCC', sev: 'info', eff: P.iso(-10), due: null, read: true,
      title: { en: 'Chamber membership: e-signature accepted on forms', ar: 'عضوية الغرفة: قبول التوقيع الإلكتروني على النماذج' },
      sum: { en: 'Membership forms can now be signed electronically instead of on paper.', ar: 'يمكن الآن توقيع نماذج العضوية إلكترونياً بدلاً من الورق.' },
      changes: [{ en: 'No wet signature needed', ar: 'لا حاجة لتوقيع ورقي' }],
      impact: { en: 'Your pending Chamber form can be signed in the Documents page.', ar: 'يمكن توقيع نموذج الغرفة المعلّق من صفحة المستندات.' } },
  ];
  const REQDOCS = [
    { id: 'rd1', ref: 'PQ-24817', upd: null, name: { en: 'Clear passport copy (Rahim Uddin)', ar: 'صورة واضحة لجواز السفر (رحيم الدين)' }, by: 'o2', asked: P.iso(-2), due: P.iso(3), status: 'rejected', reason: 'The photo page is cut off on the right. Please include all four corners.', reasonAr: 'صفحة الصورة مقصوصة من اليمين. يرجى إظهار الزوايا الأربع.', files: [] },
    { id: 'rd2', ref: 'PQ-24688', upd: null, name: { en: 'Signed Chamber membership form', ar: 'نموذج عضوية الغرفة الموقّع' }, by: 'o4', asked: P.iso(-3), due: P.iso(4), status: 'requested', files: [] },
    { id: 'rd3', ref: null, upd: 'u1', key: 'owner', by: 'o1', asked: P.iso(-3), due: P.iso(14), status: 'requested', files: [] },
    { id: 'rd4', ref: null, upd: 'u1', key: 'signatory', by: 'o1', asked: P.iso(-3), due: P.iso(14), status: 'requested', files: [] },
    { id: 'rd5', ref: null, upd: 'u2', name: { en: 'Health card copy (Ahmed Ibrahim)', ar: 'نسخة البطاقة الصحية (أحمد إبراهيم)' }, by: 'o2', asked: P.iso(-1), due: P.iso(30), status: 'review', files: ['health-card-ahmed.jpg'] },
    { id: 'rd6', ref: 'PQ-24832', upd: null, name: { en: 'Passport copy (Ahmed Ibrahim)', ar: 'نسخة الجواز (أحمد إبراهيم)' }, by: 'o2', asked: P.iso(0), due: P.iso(5), status: 'approved', files: ['passport-ahmed.pdf'] },
    { id: 'rd7', ref: null, upd: 'u3', key: 'payroll', by: 'o3', asked: P.iso(-1), due: P.iso(25), status: 'uploaded', files: ['payroll-nov.pdf'] },
    { id: 'rd8', ref: 'PQ-24790', upd: null, name: { en: 'Passport photo, white background (Dinesh Perera)', ar: 'صورة شخصية بخلفية بيضاء (دينيش بيريرا)' }, by: 'o3', asked: P.iso(-8), due: P.iso(-2), status: 'approved', files: ['photo-dinesh.jpg'] },
  ];
  const rdName = (d) => (d.key ? docNm(d.key) : I.pick(d.name));
  const rdOpen = () => REQDOCS.filter((d) => d.status === 'requested' || d.status === 'rejected');
  const updUnread = () => UPDATES.filter((u) => !u.read).length;
  function actionBanner() {
    const open = rdOpen().sort((a, b) => (a.due < b.due ? -1 : 1)), n = open.length, un = updUnread(); if (!n && !un) return '';
    return '<section class="act-banner" role="region" aria-label="' + L('Action needed', 'مطلوب إجراء') + '"><span class="ab-ico">' + ic(n ? 'upload' : 'globe', 22) + '</span><div class="grow"><b>' + (n ? L('Action needed: ' + N(n) + (n === 1 ? ' document' : ' documents') + ' requested', 'مطلوب إجراء: ' + N(n) + ' مستندات مطلوبة') : L('New government updates', 'تحديثات حكومية جديدة')) + '</b><span>' + (n ? L('Next deadline: ', 'أقرب موعد: ') + esc(rdName(open[0])) + ' · ' + whenTxt(dl(open[0].due)).replace(/^(In|Expired)/, (m) => (m === 'In' ? 'in' : m)) : L('Read what changed and what we need from you.', 'اقرأ ما تغيّر وما نحتاجه منك.')) + '</span></div>' + (n ? '<a class="btn primary" href="#/requested">' + L('Upload now', 'ارفع الآن') + '</a>' : '') + (un ? '<a class="btn ghost" href="#/updates">' + N(un) + L(' new government update' + (un === 1 ? '' : 's'), ' تحديث حكومي جديد') + '</a>' : '') + '</section>';
  }
  function kpi(label, value, sub, icon) { return '<div class="card kpi"><span class="ico-b">' + ic(icon, 18) + '</span><div class="label">' + label + '</div><div class="value">' + value + '</div><div class="sub">' + sub + '</div></div>'; }

  /* ---------- small UI primitives ---------- */
  const layerEl = () => $('#layer');
  const layers = [];
  const SS = 'pq-client-demo-v1';
  function persist() { try { sessionStorage.setItem(SS, JSON.stringify({ wallet: S.wallet, tx: S.tx, invs, reqs, emps, docs, auths, approvals, ud: UPDATES, rd: REQDOCS, fav: [...S.fav], read: [...S.notifRead], lowAt: S.lowAt })); } catch (e) { /* storage unavailable */ } }
  function restore() {
    try { const j = JSON.parse(sessionStorage.getItem(SS) || 'null'); if (!j) return false; S.wallet = j.wallet; S.tx = j.tx; S.lowAt = j.lowAt || S.lowAt;
      [[invs, j.invs], [reqs, j.reqs], [emps, j.emps], [docs, j.docs], [auths, j.auths], [approvals, j.approvals], [UPDATES, j.ud], [REQDOCS, j.rd]].forEach((p) => { if (p[1]) { p[0].length = 0; p[1].forEach((x) => p[0].push(x)); } }); S.fav = new Set(j.fav); S.notifRead = new Set(j.read); return true; } catch (e) { return false; }
  }
  function toast(msg, kind) { persist();
    const t = document.createElement('div'); t.className = 'toast ' + (kind || '');
    t.innerHTML = ic(kind === 'bad' ? 'alert' : 'check-circle', 20) + '<span>' + esc(msg) + '</span>';
    $('#toasts').appendChild(t); setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 320); }, 3800);
  }
  function openLayer(html, o) {
    o = o || {}; const el = document.createElement('div'); el.className = 'ov' + (o.kind === 'md' ? ' center' : '');
    el.innerHTML = '<div class="' + (o.kind === 'md' ? 'md' + (o.wide ? ' wide' : '') : 'dr') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.label || '') + '" tabindex="-1">' + html + '</div>';
    el.addEventListener('mousedown', (e) => { if (e.target === el) closeLayer(el); });
    el._prev = document.activeElement; el._onClose = o.onClose; el._kind = o.kind || 'dr'; layerEl().appendChild(el); layers.push(el);
    document.body.style.overflow = 'hidden';
    const first = $('[data-autofocus]', el) || $('input:not([type=file]):not([type=checkbox]),select,textarea', el);
    (first || el.firstChild).focus({ preventScroll: true }); return el;
  }
  function closeLayer(el, silent) {
    el = el || layers[layers.length - 1]; if (!el) return; const i = layers.indexOf(el); if (i < 0) return; layers.splice(i, 1); el.remove();
    if (!layers.length) document.body.style.overflow = '';
    if (!silent && el._prev && el._prev.isConnected && el._prev.focus) el._prev.focus({ preventScroll: true });
    if (!silent && el._onClose) el._onClose();
  }
  const closeAllLayers = () => { while (layers.length) closeLayer(layers[layers.length - 1], true); };
  const head = (title, sub, extra) => '<div class="dr-h"><div><h2>' + title + '</h2>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><div class="row">' + (extra || '') + '<button class="btn ghost icon" data-act="close" aria-label="' + L('Close', 'إغلاق') + '">' + ic('x', 18) + '</button></div></div>';
  function modal(title, body, foot, o) {
    return openLayer(head(title, o && o.sub) + '<div class="dr-b">' + body + '</div>' + (foot ? '<div class="dr-f">' + foot + '</div>' : ''), Object.assign({ kind: 'md', label: title }, o));
  }

  /* tooltip (hover/focus on [data-tip]) */
  document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) $('#tip').hidden = true; });
  document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t); });
  document.addEventListener('focusout', () => { $('#tip').hidden = true; });
  function showTip(t) {
    const tip = $('#tip'); tip.textContent = t.getAttribute('data-tip'); tip.hidden = false; const r = t.getBoundingClientRect(), w = tip.offsetWidth;
    let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(innerWidth - w - 8, x)); tip.style.left = x + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  }

  /* inline form validation */
  function fieldErr(input, msg) {
    input.classList.toggle('invalid', !!msg); input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    let e = input.parentElement.querySelector('.err'); if (!msg) { if (e) e.remove(); return; }
    if (!e) { e = document.createElement('div'); e.className = 'err'; e.setAttribute('role', 'alert'); input.parentElement.appendChild(e); } e.textContent = msg;
  }
  const REQ = () => L('This field is required', 'هذا الحقل مطلوب');
  function checkForm(form, rules) {
    let ok = true, firstBad = null;
    Object.keys(rules).forEach((name) => {
      const inp = form.elements[name]; if (!inp) return; const v = (inp.value || '').trim(); let m = ''; const rule = rules[name];
      if (rule.req && !v) m = REQ(); else if (v && rule.re && !rule.re.test(v)) m = rule.msg; else if (v && rule.fn) m = rule.fn(v) || '';
      fieldErr(inp, m); if (m) { ok = false; firstBad = firstBad || inp; }
    }); if (firstBad) firstBad.focus(); return ok;
  }

  /* ---------- lazy views (client-views.js) ---------- */
  const V = {}; let viewsState = 0, viewsQ = [];
  const LAZY = ["updates", "requested", "employees","documents","renewals","billing","messages","reports","team","settings","services"];
  function loadViews(cb) {
    if (viewsState === 2) return cb(); viewsQ.push(cb); if (viewsState === 1) return; viewsState = 1;
    const sc = document.createElement('script'); sc.src = 'assets/client-views.js'; sc.onload = () => { viewsState = 2; viewsQ.splice(0).forEach((f) => f()); }; sc.onerror = () => { viewsState = 0; toast(L('Could not load this page. Check your connection.', 'تعذّر تحميل الصفحة. تحقّق من اتصالك.'), 'bad'); };
    document.head.appendChild(sc);
  }
  const NOTIF = { lead: [90, 60, 30, 7], ch: ['whatsapp', 'email', 'sms'], on: { '90:email': 1, '60:email': 1, '60:whatsapp': 1, '30:email': 1, '30:whatsapp': 1, '30:sms': 1, '7:email': 1, '7:whatsapp': 1, '7:sms': 1 } };
  const minDays = (e) => Math.min(dl(e.qidExpiry), dl(e.healthExpiry), dl(e.passportExpiry));
  V.addEmpDialog = (...a) => loadViews(() => V.addEmpDialog(...a));
  V.importDialog = (...a) => loadViews(() => V.importDialog(...a));
  V.topupDialog = (...a) => loadViews(() => V.topupDialog(...a));
  V.payDialog = (...a) => loadViews(() => V.payDialog(...a));
  V.docUpDialog = (...a) => loadViews(() => V.docUpDialog(...a));
  V.signDialog = (...a) => loadViews(() => V.signDialog(...a));
  V.icsExport = (...a) => loadViews(() => V.icsExport(...a));
  V.selfLinkDialog = (...a) => loadViews(() => V.selfLinkDialog(...a));
  /* ---------- radar data ---------- */
  const KINDS = {
    qid: { en: 'Residence permit (QID)', ar: 'الإقامة (بطاقة الهوية)', lane: 'qid', icon: 'id', svc: 'rp-renew' },
    health: { en: 'Health card', ar: 'البطاقة الصحية', lane: 'health', icon: 'heart', svc: 'hc-renew' },
    passport: { en: 'Passport', ar: 'جواز السفر', lane: 'passport', icon: 'file', svc: 'rp-passport' },
    cr: { en: 'Commercial registration', ar: 'السجل التجاري', lane: 'company', icon: 'building', svc: 'cr-renew' },
    licence: { en: 'Commercial licence', ar: 'الرخصة التجارية', lane: 'company', icon: 'stamp', svc: 'cl-renew' },
    establishment: { en: 'Establishment card', ar: 'بطاقة المنشأة', lane: 'company', icon: 'building', svc: 'est-renew' },
    tax: { en: 'Tax card', ar: 'البطاقة الضريبية', lane: 'company', icon: 'receipt', svc: 'tax-reg' },
    chamber: { en: 'Qatar Chamber certificate', ar: 'شهادة غرفة قطر', lane: 'company', icon: 'flag', svc: 'chamber-renew' },
    lease: { en: 'Lease contract', ar: 'عقد الإيجار', lane: 'company', icon: 'file', svc: null },
  };
  function radarItems() {
    const out = []; const co = P.company;
    emps.forEach((e) => { if (e.status === 'new') return; [['qid', e.qidExpiry], ['health', e.healthExpiry], ['passport', e.passportExpiry]].forEach(([k, d]) => out.push({ id: e.id + ':' + k, kind: k, emp: e.id, date: d, days: dl(d) })); });
    [['cr', co.cr.expiry], ['licence', co.licence.expiry], ['establishment', co.establishment.expiry], ['tax', co.tax.expiry], ['chamber', co.chamber.expiry], ['lease', P.iso(150)]].forEach(([k, d]) => out.push({ id: 'co:' + k, kind: k, emp: null, date: d, days: dl(d) }));
    return out.sort((a, b) => a.days - b.days);
  }
  const itemName = (it) => (it.emp ? nm(empById(it.emp)) + ' · ' : '') + I.pick(KINDS[it.kind]);
  const itemShort = (it) => (it.emp ? nm(empById(it.emp)).split(' ')[0] : L('Company', 'الشركة')) + ' · ' + I.pick(KINDS[it.kind]);
  const itemRenewUrl = (it) => { const k = KINDS[it.kind]; if (!k.svc) return null; return '#/requests/new?svc=' + k.svc + (it.emp ? '&emp=' + it.emp : ''); };
  const openReqFor = (empId, kind) => { const sv = KINDS[kind].svc; return reqs.find((r) => (r.who === empId || (r.bulk && r.bulk.includes(empId))) && r.svc === sv && r.status !== 'done'); };
  const fixList = () => [
    { t: L('Renew Rahim Uddin\'s QID and health card (expired)', 'جدّد إقامة رحيم الدين وبطاقته الصحية (منتهيتان)'), s: L('Passport copy is blurred: upload a clear photo', 'صورة الجواز غير واضحة: ارفع صورة واضحة'), pts: 6, href: '#/requests/PQ-24817' },
    { t: L('Renew Ahmed Ibrahim\'s QID (9 days left)', 'جدّد إقامة أحمد إبراهيم (متبقي 9 أيام)'), s: L('A renewal was opened today and is waiting for the check', 'فُتح طلب تجديد اليوم وينتظر المراجعة'), pts: 4, href: '#/requests/PQ-24832' },
    { t: L('Send the signed Chamber membership form', 'أرسل نموذج عضوية الغرفة الموقّع'), s: L('Certificate expires in 18 days', 'تنتهي الشهادة بعد 18 يوماً'), pts: 3, href: '#/requests/PQ-24688' },
  ];
  const needAction = () => reqs.filter((r) => r.status === 'needs-docs');
  const openReqs = () => reqs.filter((r) => r.status !== 'done');
  const whoName = (r) => (r.forName ? r.forName : r.who === 'company' ? (isAr() ? P.company.ar : P.company.name) : nm(empById(r.who) || { name: '', ar: '' })) + (r.bulk && r.bulk.length > 1 ? ' +' + N(r.bulk.length - 1) : '');
  const statusChip = (s) => { const st = P.statuses[s]; return '<span class="chip ' + st.tone + '">' + I.pick(st) + '</span>'; };
  const minitrk = (r) => '<span class="minitrk" role="img" aria-label="' + L('Stage ', 'المرحلة ') + N(r.stage) + L(' of 6', ' من 6') + '">' + [1, 2, 3, 4, 5, 6].map((i) => '<i class="' + (i < r.stage || r.status === 'done' ? 'd' : i === r.stage ? 'n' : '') + '"></i>').join('') + '</span>';
  const nextRef = () => 'PQ-' + (24832 + reqs.filter((r) => +r.ref.slice(3) > 24832).length + 1);
  const csvEsc = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  function download(name, text, type) {
    try { const b = new Blob([text], { type: type || 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); } catch (e) { /* ignore */ }
  }
  const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
  const noteOf = (r) => (isAr() ? (AR.notes[r.ref] || r.note) : r.note);
  const reqTotal = (r) => r.fee + r.gov;
  P.statuses.approval = { en: 'Awaiting approval', ar: 'بانتظار الموافقة', tone: 'warn' };
  const APPROVAL_LIMIT = 2000;

  /* ---------- shell ---------- */
  const NAV = [
    [{ en: 'Workspace', ar: 'مساحة العمل' }, [['overview', 'home', { en: 'Overview', ar: 'نظرة عامة' }], ['requests', 'file', { en: 'Requests', ar: 'الطلبات' }], ['requested', 'upload', { en: 'Requested documents', ar: 'المستندات المطلوبة' }], ['updates', 'globe', { en: 'Government updates', ar: 'التحديثات الحكومية' }], ['services', 'flag', { en: 'Services and journey', ar: 'الخدمات والمسار' }], ['employees', 'users', { en: 'Employees', ar: 'الموظفون' }], ['documents', 'stamp', { en: 'Documents', ar: 'المستندات' }], ['renewals', 'calendar', { en: 'Renewals', ar: 'التجديدات' }]]],
    [{ en: 'Money and talk', ar: 'المال والتواصل' }, [['billing', 'wallet', { en: 'Billing', ar: 'الفواتير' }], ['messages', 'chat', { en: 'Messages', ar: 'الرسائل' }], ['reports', 'chart', { en: 'Reports', ar: 'التقارير' }]]],
    [{ en: 'Company', ar: 'الشركة' }, [['team', 'shield', { en: 'Team and approvals', ar: 'الفريق والموافقات' }], ['settings', 'settings', { en: 'Settings', ar: 'الإعدادات' }]]],
  ];
  const PAGE = {}; NAV.forEach((g) => g[1].forEach((n) => { PAGE[n[0]] = n[2]; }));
  function navCount(id) {
    if (id === 'requests') { const n = needAction().length; return n ? [n, 1] : null; }
    if (id === 'requested') { const n = rdOpen().length; return n ? [n, 1] : null; }
    if (id === 'updates') { const n = updUnread(); return n ? [n, 0] : null; }
    if (id === 'employees') { const n = emps.filter((e) => Math.min(dl(e.qidExpiry), dl(e.healthExpiry)) <= 30).length; return n ? [n, 0] : null; }
    if (id === 'messages') return unreadMsgs ? [unreadMsgs, 1] : null;
    if (id === 'team') { const n = approvals.filter((a) => a.status === 'pending').length; return n ? [n, 0] : null; }
    if (id === 'billing') { const n = invs.filter((v) => v.status === 'unpaid').length; return n ? [n, 1] : null; }
    return null;
  }
  function renderShell() {
    $('#nav').innerHTML = NAV.map((g) => '<div class="nav-h">' + I.pick(g[0]) + '</div>' + g[1].map((n) => { const c = navCount(n[0]); return '<a class="ni" href="#/' + n[0] + '" data-nav="' + n[0] + '">' + ic(n[1], 19) + '<span>' + I.pick(n[2]) + '</span>' + (c ? '<span class="cnt' + (c[1] ? ' hot' : '') + '">' + N(c[0]) + '</span>' : '') + '</a>'; }).join('')).join('');
    const cn = isAr() ? P.company.ar : P.company.name;
    $('#cosw').innerHTML = '<button class="cosw" data-menu="copop" aria-haspopup="true" aria-expanded="false">' + avatar(cn) + '<span class="grow"><b>' + esc(cn) + '</b><small>' + L('Business Care plan', 'باقة رعاية الأعمال') + '</small></span>' + ic('chevron-down', 16) + '</button><div class="pop-menu start" id="copop" hidden style="inset-inline-start:0;width:260px"><button class="pm-link" data-act="co-pick">' + avatar(cn) + '<span class="grow"><b>' + esc(cn) + '</b><br><small class="muted">' + L('CR', 'سجل') + ' ' + N(P.company.cr.no) + '</small></span>' + ic('check', 16) + '</button><button class="pm-link" data-act="co-add">' + ic('plus', 18) + L('Add another company', 'إضافة شركة أخرى') + '</button></div>';
    const o = off(P.company.officer);
    $('#sidefoot').innerHTML = '<div class="row">' + avatar(offName(o.id)) + '<div><small>' + L('Your PRO officer', 'المعقّب المسؤول عنك') + '</small><b>' + esc(offName(o.id)) + '</b></div></div><a class="btn whatsapp sm" href="#/messages">' + ic('whatsapp', 16) + L('Message on WhatsApp', 'راسلها عبر واتساب') + '</a>';
    $('#newbtn').innerHTML = ic('plus', 16) + L('New request', 'طلب جديد');
    $('#burger').innerHTML = ic('menu', 20); $('#belli').innerHTML = ic('bell', 19);
    const un = isAr() ? P.company.contact.ar : P.company.contact.name;
    $('#userbtn').innerHTML = avatar(un) + '<span class="un">' + esc(un.split(' ')[0]) + '</span>' + ic('chevron-down', 14);
    $('#userpop').innerHTML = '<div class="ph2"><div><b>' + esc(un) + '</b><br><small class="muted" style="font-weight:500">' + L('Managing director', 'المدير العام') + '</small></div></div><a class="pm-link" href="#/settings">' + ic('user', 18) + L('Profile and company', 'الملف والشركة') + '</a><a class="pm-link" href="#/team">' + ic('shield', 18) + L('Team and approvals', 'الفريق والموافقات') + '</a><button class="pm-link" data-act="help">' + ic('phone', 18) + L('Contact support', 'تواصل مع الدعم') + '</button><button class="pm-link" data-act="signout">' + ic('lock', 18) + L('Sign out', 'تسجيل الخروج') + '</button>';
    $('#foot').innerHTML = '<p>' + esc(I.pick(P.brand.disclaimer)) + '</p><span>' + esc(P.brand.name) + ' · ' + esc(P.brand.phone) + ' · <button class="linkbtn" data-act="reset-demo">' + L('Reset demo data', 'إعادة ضبط البيانات التجريبية') + '</button></span>';
    $('#gsq').placeholder = L('Search employees, requests, documents', 'ابحث في الموظفين والطلبات والمستندات');
    renderBell(); document.title = 'ProQatar · ' + I.pick(PAGE[S.r.view] || PAGE.overview);
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === S.r.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  const NOTIF_HREF = { n1: '#/employees/e04', n2: '#/employees/e01', n3: '#/renewals', n4: '#/requests/PQ-24755', n5: '#/requests/PQ-24771' };
  function renderBell() {
    const un = P.notifications.filter((n) => !S.notifRead.has(n.id)).length; $('#belldot').hidden = !un;
    $('#bellpop').innerHTML = '<div class="ph2"><span>' + L('Notifications', 'الإشعارات') + ' <span class="chip sm plain">' + N(un) + ' ' + L('new', 'جديد') + '</span></span><button class="linkbtn" data-act="read-all">' + L('Mark all read', 'تحديد الكل كمقروء') + '</button></div>' +
      P.notifications.map((n) => '<a class="pm-item" href="' + NOTIF_HREF[n.id] + '" data-act="read-one" data-id="' + n.id + '" style="' + (S.notifRead.has(n.id) ? 'opacity:.65' : '') + '"><span class="ni-dot ' + n.tone + '">' + ic(n.tone === 'ok' ? 'check' : n.tone === 'info' ? 'file' : 'alert', 17) + '</span><span><p>' + esc(I.pick(n)) + '</p><small>' + esc(n.when === 'Yesterday' ? L('Yesterday', 'أمس') : n.when === '2 days ago' ? L('2 days ago', 'قبل يومين') : n.when) + '</small></span></a>').join('');
  }

  /* menus */
  function closeMenus(except) { $$('.pop-menu').forEach((m) => { if (m !== except && !m.hidden) { m.hidden = true; const b = $('[data-menu="' + m.id + '"]'); if (b) b.setAttribute('aria-expanded', 'false'); } }); closeRdPop(); }
  document.addEventListener('click', (e) => {
    const mb = e.target.closest('[data-menu]');
    if (mb) { const m = $('#' + mb.dataset.menu); const open = m.hidden; closeMenus(m); m.hidden = !open; mb.setAttribute('aria-expanded', String(open)); e.stopPropagation(); return; }
    if (!e.target.closest('.pop-menu') && !e.target.closest('#gs') && !e.target.closest('.rdpop')) closeMenus();
    if (!e.target.closest('#gs')) $('#gsres').hidden = true;
    if (e.target.closest('.pop-menu a, .pop-menu .pm-link, .pop-menu .pm-item')) closeMenus();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="menu"]'); const s = $('#side');
    if (b) { if (b.id === 'scrim') s.classList.remove('open'); else s.classList.toggle('open'); return; }
    if (e.target.closest('#side a.ni, #side .btn')) s.classList.remove('open');
  });

  /* global search */
  function searchResults(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const out = [];
    emps.forEach((e) => { if ((e.name + ' ' + e.ar + ' ' + e.qid + ' ' + e.title + ' ' + e.dept).toLowerCase().includes(q)) out.push({ g: L('Employees', 'الموظفون'), t: nm(e), s: trF('title', e.title) + ' · ' + trF('dept', e.dept), href: '#/employees/' + e.id, i: 'user' }); });
    reqs.forEach((r) => { if ((r.ref + ' ' + svcName(r.svc) + ' ' + svc(r.svc).en + ' ' + whoName(r)).toLowerCase().includes(q)) out.push({ g: L('Requests', 'الطلبات'), t: r.ref + ' · ' + svcName(r.svc), s: whoName(r), href: '#/requests/' + r.ref, i: 'file' }); });
    docs.forEach((d) => { if ((d.name + ' ' + trF('docs', d.name)).toLowerCase().includes(q)) out.push({ g: L('Documents', 'المستندات'), t: trF('docs', d.name), s: whenTxt(dl(d.expiry)), href: '#/documents', i: 'stamp' }); });
    P.services.filter((s) => s.co && (s.en + ' ' + s.ar + ' ' + s.id).toLowerCase().includes(q)).slice(0, 3).forEach((s) => out.push({ g: L('Services', 'الخدمات'), t: I.pick(s), s: s.auth + ' · ' + L('from ', 'من ') + M(s.fee), href: '#/requests/new?svc=' + s.id, i: 'plus' }));
    Object.keys(PAGE).forEach((k) => { if (I.pick(PAGE[k]).toLowerCase().includes(q) || k.includes(q)) out.push({ g: L('Pages', 'الصفحات'), t: I.pick(PAGE[k]), s: '', href: '#/' + k, i: 'arrow' }); });
    return out.slice(0, 10);
  }
  function paintSearch() {
    const q = $('#gsq').value, box = $('#gsres'); if (!q.trim()) { box.hidden = true; return; }
    const r = searchResults(q); let g = '';
    box.innerHTML = r.length ? r.map((x) => (x.g !== g ? ((g = x.g), '<div class="nav-h" style="color:var(--ink-3);padding:10px 16px 4px">' + esc(x.g) + '</div>') : '') + '<a class="pm-item" href="' + x.href + '" style="padding:9px 16px"><span class="ni-dot info">' + ic(x.i, 16) + '</span><span><p>' + esc(x.t) + '</p><small>' + esc(x.s) + '</small></span></a>').join('') : '<div class="empty" style="padding:24px"><p>' + L('Nothing found for', 'لا نتائج لـ') + ' "' + esc(q) + '"</p></div>';
    box.hidden = false;
  }
  $('#gsq').addEventListener('input', paintSearch); $('#gsq').addEventListener('focus', paintSearch);
  $('#gsq').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = $('#gsres a'); if (a) { location.hash = a.getAttribute('href'); $('#gsres').hidden = true; $('#gsq').blur(); } } if (e.key === 'Escape') { $('#gsres').hidden = true; $('#gsq').blur(); } });
  $('#gsres').addEventListener('click', () => { $('#gsres').hidden = true; $('#gsq').value = ''; });

  /* keyboard: Escape, focus trap, "/" and Ctrl+K */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (layers.length) { closeLayer(); e.preventDefault(); } else if ($$('.pop-menu').some((m) => !m.hidden) || $('.rdpop')) closeMenus(); else $('#side').classList.remove('open'); return; }
    if (e.key === 'Tab' && layers.length) {
      const top = layers[layers.length - 1], f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex="0"]', top).filter((x) => x.offsetParent !== null);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === top.firstChild)) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
    }
    const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); $('#gs').classList.add('open'); $('#gsq').focus(); }
  });
  $('#gsq').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('#gsq')) $('#gs').classList.remove('open'); }, 200));

  /* ---------- router ---------- */
  const VIEWS = {};
  let paintTimer = 0;
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, ''); const [path, qs] = raw.split('?'); const seg = path.split('/').filter(Boolean).map(decodeURIComponent);
    const q = {}; new URLSearchParams(qs || '').forEach((v, k) => { q[k] = v; });
    return { view: (VIEWS[seg[0]] || LAZY.indexOf(seg[0]) >= 0) ? seg[0] : 'overview', a: seg[1] || '', q };
  }
  const skeleton = () => '<div class="sk" style="height:38px;width:260px;margin-bottom:12px"></div><div class="sk" style="height:16px;width:420px;max-width:100%;margin-bottom:28px"></div><div class="g12"><div class="sk s5" style="height:380px"></div><div class="sk s7" style="height:380px"></div><div class="sk s12" style="height:240px"></div></div>';
  function route(first) {
    S.r = parseHash(); const key = S.r.view + (S.r.view === 'requests' && S.r.a === 'new' ? '/new' : '');
    if (key !== 'requests/new') S.wizSig = null;
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === S.r.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = 'ProQatar · ' + I.pick(PAGE[S.r.view]); $('#sr').textContent = document.title;
    const changed = key !== S.viewKey; S.viewKey = key; clearTimeout(paintTimer);
    if (LAZY.indexOf(S.r.view) >= 0 && viewsState !== 2) { $('#main').innerHTML = skeleton(); loadViews(() => route(true)); return; }
    if (changed && !first) { $('#main').innerHTML = skeleton(); window.scrollTo(0, 0); paintTimer = setTimeout(() => { paint(); syncOverlays(); }, 140); } else { paint(); syncOverlays(); }
  }
  function paint() { $('#main').innerHTML = VIEWS[S.r.view](S.r); if (VIEWS[S.r.view].after) VIEWS[S.r.view].after(S.r); renderShell(); }
  function refresh() { persist(); const y = window.scrollY; paint(); window.scrollTo(0, y); if (S.drawerId) repaintDrawer(); }
  function syncOverlays() {
    const r = S.r; let want = '';
    if (r.view === 'requests' && r.a && r.a !== 'new') want = 'r:' + r.a; else if (r.view === 'employees' && r.a) want = 'e:' + r.a; else if (r.view === 'updates' && r.a) want = 'u:' + r.a;
    if (S.drawerId === want) return;
    if (S.drawerEl) { const el = S.drawerEl; S.drawerEl = null; S.drawerId = null; closeLayer(el, true); }
    if (!want) return;
    if (want[0] === 'r') { const rq = reqs.find((x) => x.ref === r.a); if (rq) openReqDrawer(rq); } else if (want[0] === 'u') { const u = UPDATES.find((x) => x.id === r.a); if (u) V.openUpdateDrawer(u); } else { const e = empById(r.a); if (e) V.openEmpDrawer(e); }
  }
  function drawerClosed(base) { S.drawerId = null; S.drawerEl = null; if (location.hash.indexOf('#/' + base + '/') === 0) { history.replaceState(null, '', '#/' + base); S.r = parseHash(); } }

  /* ---------- overview ---------- */
  function ringSvg(v) {
    const r = 54, c = 2 * Math.PI * r, col = v >= 85 ? 'var(--ok)' : v >= 70 ? 'var(--gold-500)' : 'var(--bad)';
    return '<svg viewBox="0 0 132 132" role="img" aria-label="' + L('Compliance score ', 'درجة الامتثال ') + N(v) + L(' out of 100', ' من 100') + '"><circle cx="66" cy="66" r="' + r + '" fill="none" stroke="var(--bg-2)" stroke-width="12"/><circle cx="66" cy="66" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (c * v / 100).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>';
  }
  function trendSvg(arr) {
    const w = 110, h = 30, mn = Math.min(...arr) - 2, mx = Math.max(...arr) + 2, pts = arr.map((v, i) => [i / (arr.length - 1) * w, h - (v - mn) / (mx - mn) * h]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '); const last = pts[pts.length - 1];
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"' + (isAr() ? ' style="transform:scaleX(-1)"' : '') + '><path d="' + d + '" fill="none" stroke="var(--maroon-700)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="3.5" fill="var(--maroon-700)"/></svg>';
  }
  const TREND = [71, 74, 73, 77, 79, 82];
  function nextRows() {
    const its = radarItems().filter((i) => i.days <= 60), over = its.filter((i) => i.days < 0), up = its.filter((i) => i.days >= 0).slice(0, 5 - Math.min(over.length, 2));
    return over.slice(0, 2).concat(up).slice(0, 5);
  }
  function nxRow(it) {
    const t = tone(it.days), k = KINDS[it.kind], rq = it.emp ? openReqFor(it.emp, it.kind) : (k.svc ? reqs.find((r) => r.svc === k.svc && r.who === 'company' && r.status !== 'done') : null), url = itemRenewUrl(it);
    return '<div class="nx"><span class="ib ' + t + '">' + ic(k.icon, 19) + '</span><div class="t"><b>' + esc(itemName(it)) + '</b><small>' + whenTxt(it.days) + ' · ' + D(it.date) + '</small></div>' + dchip(it.days, 1) +
      (rq ? '<a class="btn soft sm" href="#/requests/' + rq.ref + '">' + L('Track', 'تتبّع') + '</a>' : url ? '<a class="btn primary sm" href="' + url + '">' + L('Renew now', 'جدّد الآن') + '</a>' : '') + '</div>';
  }
  function radarHtml() {
    const items = radarItems().filter((i) => i.days >= -15 && i.days <= 90), MIN = -15, MAX = 90, p = (d) => (d - MIN) / (MAX - MIN) * 100;
    const lanes = [['company', L('Company papers', 'أوراق الشركة'), 'building'], ['qid', L('Residence (QID)', 'الإقامة (الهوية)'), 'id'], ['health', L('Health cards', 'البطاقات الصحية'), 'heart'], ['passport', L('Passports', 'جوازات السفر'), 'file']];
    const zones = [[-15, 0, 'z0'], [0, 7, 'z1'], [7, 30, 'z2'], [30, 60, 'z3'], [60, 90, 'z4']].map((z) => '<i class="' + z[2] + '" style="inset-inline-start:' + p(z[0]) + '%;width:' + (p(z[1]) - p(z[0])) + '%"></i>').join('');
    const ticks = [[0, L('Today', 'اليوم')], [7, N(7) + L('d', 'ي')], [30, N(30) + L('d', 'ي')], [60, N(60) + L('d', 'ي')], [90, N(90) + L('d', 'ي')]].map((t) => '<span class="' + (t[0] === 0 ? 'today' : '') + '" style="inset-inline-start:' + p(t[0]) + '%">' + t[1] + '</span>').join('');
    const lh = lanes.filter((ln) => items.some((i) => KINDS[i.kind].lane === ln[0])).map((ln) => {
      const its = items.filter((i) => KINDS[i.kind].lane === ln[0]); const rowsX = []; let rows = 1;
      const mk = its.map((it) => { let r = 0; while (rowsX[r] != null && p(it.days) - rowsX[r] < 5.6) r++; rowsX[r] = p(it.days); rows = Math.max(rows, r + 1);
        const e = it.emp ? empById(it.emp) : null, inner = e ? esc(isAr() ? e.ar.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') : initials(e.name)) : ic(KINDS[it.kind].icon, 15);
        return { r, html: '<button class="mk ' + urg(it.days) + '" data-act="rd-pop" data-id="' + it.id + '" style="inset-inline-start:' + p(it.days) + '%;top:ROW" data-tip="' + esc(itemName(it) + ' · ' + whenTxt(it.days)) + '" aria-label="' + esc(itemName(it) + ', ' + whenTxt(it.days)) + '">' + inner + '</button>' }; });
      return '<div class="rd-lane" style="height:' + Math.max(58, 20 + rows * 36) + 'px"><div class="lab">' + ic(ln[2], 17) + esc(ln[1]) + '</div><div class="rd-track">' + (its.length ? mk.map((m) => m.html.replace('ROW', (12 + m.r * 36) + 'px')).join('') : '<div class="rd-empty">' + L('Nothing expires in this window', 'لا شيء ينتهي في هذه الفترة') + '</div>') + '</div></div>';
    }).join('');
    const cnt = (f) => radarItems().filter(f).length, pp = radarItems().filter((i) => i.kind === 'passport' && i.days > 90)[0], ppNote = pp && !items.some((i) => i.kind === 'passport') ? '<span><i style="background:var(--ok)"></i>' + L('No passports expire in 90 days (next in ' + dword(pp.days) + ')', 'لا جوازات تنتهي خلال 90 يوماً (التالي بعد ' + dword(pp.days) + ')') + '</span>' : '';
    return '<div class="radar-scroll"><div class="radar"><div class="rd-ticks">' + ticks + '</div><div class="rd-lanes" style="position:relative"><div class="rd-zones">' + zones + '</div><div class="rd-today" style="inset-inline-start:calc(132px + (100% - 132px) * ' + (p(0) / 100).toFixed(4) + ')"></div>' + lh + '</div></div></div>' +
      '<div class="rd-legend"><span><i style="background:var(--bad)"></i><b>' + N(cnt((i) => i.days <= 7)) + '</b> ' + L('expired or within 7 days', 'منتهية أو خلال 7 أيام') + '</span><span><i style="background:#c47a00"></i><b>' + N(cnt((i) => i.days > 7 && i.days <= 30)) + '</b> ' + L('within 30 days', 'خلال 30 يوماً') + '</span><span><i style="background:#8a6d1d"></i><b>' + N(cnt((i) => i.days > 30 && i.days <= 90)) + '</b> ' + L('within 90 days', 'خلال 90 يوماً') + '</span>' + ppNote + '<span class="muted">' + L('Alerts go out at 90, 60, 30 and 7 days by WhatsApp, e-mail and SMS.', 'تصلك التنبيهات قبل 90 و60 و30 و7 أيام عبر واتساب والبريد والرسائل.') + '</span></div>';
  }
  function closeRdPop() { const p = $('.rdpop'); if (p) p.remove(); $$('.mk.on').forEach((m) => m.classList.remove('on')); }
  function rdPop(btn) {
    const it = radarItems().find((i) => i.id === btn.dataset.id); closeRdPop(); closeMenus(); if (!it) return; btn.classList.add('on');
    const url = itemRenewUrl(it), rq = it.emp ? openReqFor(it.emp, it.kind) : null, pop = document.createElement('div'); pop.className = 'rdpop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', itemName(it));
    pop.innerHTML = '<h4>' + esc(itemName(it)) + '</h4><p>' + D(it.date) + ' · ' + whenTxt(it.days) + '</p><div class="row wrap">' + dchip(it.days) + (rq ? '<a class="btn soft sm" href="#/requests/' + rq.ref + '">' + L('Track ', 'تتبّع ') + rq.ref + '</a>' : url ? '<a class="btn primary sm" href="' + url + '">' + L('Renew now', 'جدّد الآن') + '</a>' : '<button class="btn soft sm" data-act="remind">' + L('Remind me', 'ذكّرني') + '</button>') + (it.emp ? '<a class="btn ghost sm" href="#/employees/' + it.emp + '">' + L('Profile', 'الملف') + '</a>' : '') + '</div>';
    document.body.appendChild(pop); const r = btn.getBoundingClientRect(); let x = r.left + r.width / 2 - 140; x = Math.max(8, Math.min(innerWidth - 288, x)); const below = r.bottom + 10 + pop.offsetHeight < innerHeight; pop.style.left = x + 'px'; pop.style.top = (below ? r.bottom + 10 : r.top - pop.offsetHeight - 10) + 'px';
  }
  window.addEventListener('scroll', () => closeRdPop(), { passive: true });
  const FEED = () => [
    { tone: 'info', i: 'receipt', t: L('Fatima uploaded the receipt for your licence renewal', 'رفعت فاطمة إيصال تجديد الرخصة'), w: L('2 days ago', 'قبل يومين') },
    { tone: 'ok', i: 'check-circle', t: L('Health card for Joseph Mathew is ready', 'البطاقة الصحية لجوزيف ماثيو جاهزة'), w: L('Yesterday', 'أمس') },
    { tone: 'ok', i: 'stamp', t: L('Work visa for Dinesh Perera approved by MOL', 'اعتمدت وزارة العمل تأشيرة دينيش بيريرا'), w: L('Yesterday', 'أمس') },
    { tone: 'warn', i: 'alert', t: L('Passport copy for Rahim Uddin was too blurry', 'صورة جواز رحيم الدين غير واضحة'), w: L('2 days ago', 'قبل يومين') },
    { tone: 'info', i: 'wallet', t: L('Invoice INV-2026-0451 issued', 'صدرت الفاتورة INV-2026-0451'), w: L('2 days ago', 'قبل يومين') },
  ];
  function miniCal() {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1).getDay(), dim = new Date(y, m + 1, 0).getDate(), ev = {};
    radarItems().forEach((it) => { const d = new Date(it.date + 'T00:00:00'); if (d.getFullYear() === y && d.getMonth() === m) (ev[d.getDate()] = ev[d.getDate()] || []).push(it); });
    let h = [0, 1, 2, 3, 4, 5, 6].map((i) => '<div class="dn">' + new Date(2024, 0, 7 + i).toLocaleDateString(loc(), { weekday: 'narrow' }) + '</div>').join('');
    for (let i = 0; i < first; i++) h += '<div></div>';
    for (let d = 1; d <= dim; d++) { const e = ev[d]; h += '<' + (e ? 'button' : 'div') + ' class="d' + (d === now.getDate() ? ' today' : '') + '"' + (e ? ' data-act="cal-go" data-n="' + e.length + '" aria-label="' + N(d) + ': ' + N(e.length) + L(' renewals', ' تجديدات') + '"' : '') + '>' + N(d) + (e ? '<i>' + e.slice(0, 3).map((x) => '<b class="' + urg(x.days) + '"></b>').join('') + '</i>' : '') + '</' + (e ? 'button' : 'div') + '>'; }
    return '<div class="cal">' + h + '</div>';
  }
  VIEWS.overview = function () {
    const co = P.company, sc = co.compliance, fl = fixList(), items = radarItems(), over = items.filter((i) => i.days < 0).length, n30 = items.filter((i) => i.days >= 0 && i.days <= 30).length, n90 = items.filter((i) => i.days > 30 && i.days <= 90).length, act = needAction(), ready = reqs.filter((r) => r.status === 'ready');
    const hr = new Date().getHours(), greet = hr < 12 ? L('Good morning', 'صباح الخير') : hr < 18 ? L('Good afternoon', 'مساء الخير') : L('Good evening', 'مساء الخير');
    const pill = (t, n, txt, href) => '<a class="chip lg ' + t + '" href="' + href + '" style="text-decoration:none"><b>' + N(n) + '</b> ' + txt + '</a>';
    return '<div class="ph"><div><div class="hello">' + ic('calendar', 15) + new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' }) + '</div><h1>' + greet + ', ' + esc((isAr() ? co.contact.ar : co.contact.name).split(' ')[0]) + '</h1><div class="row wrap" style="margin-top:12px;gap:8px">' + (over ? pill('bad', over, L('expired', 'منتهية'), '#/employees') : '') + (act.length ? pill('warn', act.length, L('need your documents', 'تحتاج مستنداتك'), '#/requests') : '') + pill('info', n30, L('expire within 30 days', 'تنتهي خلال 30 يوماً'), '#/renewals') + (ready.length ? pill('ok', ready.length, L('ready for delivery', 'جاهزة للتوصيل'), '#/requests/' + ready[0].ref) : '') + '</div></div><div class="acts"><button class="btn ghost" data-act="add-emp">' + ic('user', 16) + L('Add employee', 'إضافة موظف') + '</button><a class="btn primary" href="#/requests/new">' + ic('plus', 16) + L('New request', 'طلب جديد') + '</a></div></div>' +
      actionBanner() + '<div class="g12 eq">' +
      '<section class="card score-card s5" aria-labelledby="h-score"><div class="score-top"><div class="ring">' + ringSvg(sc) + '<div class="rv"><b>' + N(sc) + '</b><span>' + L('of 100', 'من 100') + '</span></div></div><div><div class="eyebrow">' + L('Are we compliant?', 'هل نحن ملتزمون؟') + '</div><h2 id="h-score">' + (sc >= 85 ? L('Strong', 'ممتاز') : L('Good, with 3 things to fix', 'جيد، مع 3 أمور للمعالجة')) + '</h2><p>' + L('Up 3 points since last month.', 'ارتفعت 3 نقاط عن الشهر الماضي.') + '</p><div class="trend">' + trendSvg(TREND) + '<span>' + L('6 months', '6 أشهر') + '</span></div></div></div>' +
      '<div class="fixlist"><div class="sec-t" style="margin:14px 22px 2px"><span>' + L('Fix these 3 things to reach 95', 'عالج هذه الأمور الثلاثة لتصل إلى 95') + '</span></div>' + fl.map((f, i) => '<a class="fix" href="' + f.href + '" style="color:inherit;text-decoration:none"><span class="n">' + N(i + 1) + '</span><span class="t">' + esc(f.t) + '<small>' + esc(f.s) + '</small></span><span class="pts">+' + N(f.pts) + '</span>' + icm('chevron-right', 16) + '</a>').join('') + '</div></section>' +
      '<section class="card s7" aria-labelledby="h-next"><div class="card-h"><div><h2 id="h-next">' + L('What expires next', 'ما الذي ينتهي قريباً') + '</h2><div class="sub">' + L('Overdue first, then the nearest dates', 'المتأخر أولاً ثم الأقرب موعداً') + '</div></div><a class="linkbtn" href="#/renewals">' + L('All renewals', 'كل التجديدات') + icm('arrow', 14) + '</a></div><div class="card-b">' + nextRows().map(nxRow).join('') + '</div><div class="stat-row"><div class="' + (over ? 'hot' : '') + '"><b>' + N(over) + '</b><span>' + L('Overdue', 'متأخرة') + '</span></div><div><b>' + N(n30) + '</b><span>' + L('Next 30 days', 'خلال 30 يوماً') + '</span></div><div><b>' + N(n90) + '</b><span>' + L('31 to 90 days', 'من 31 إلى 90 يوماً') + '</span></div></div></section>' +
      '<section class="card s12" aria-labelledby="h-radar"><div class="card-h"><div><h2 id="h-radar">' + L('Expiry Radar', 'رادار انتهاء الوثائق') + '</h2><div class="sub">' + L('Every QID, health card, passport and company paper on one timeline. Select a dot to renew.', 'كل إقامة وبطاقة صحية وجواز وورقة للشركة على خط زمني واحد. اضغط على نقطة للتجديد.') + '</div></div><a class="btn soft sm" href="#/renewals">' + ic('calendar', 15) + L('Calendar view', 'عرض التقويم') + '</a></div>' + radarHtml() + '</section>' +
      '<div class="s12"><div class="kpis">' + kpi(L('Active employees', 'الموظفون النشطون'), N(emps.length), L('1 new this month', 'موظف جديد هذا الشهر'), 'users') + kpi(L('Open requests', 'الطلبات المفتوحة'), N(openReqs().length), N(act.length) + L(' need documents', ' تحتاج مستندات'), 'file') + kpi(L('Renewed on time (12 months)', 'تجديدات في موعدها (12 شهراً)'), N(94) + '%', L('Sample figure', 'رقم تجريبي'), 'check-circle') + kpi(L('Wallet balance', 'رصيد المحفظة'), M(S.wallet), '<a href="#/billing">' + L('Top up', 'تعبئة') + '</a>', 'wallet') + '</div></div>' +
      '<section class="card s4" aria-labelledby="h-act"><div class="card-h"><h2 id="h-act">' + L('Needs your action', 'يحتاج إجراءً منك') + '</h2><span class="chip ' + (act.length ? 'warn' : 'ok') + '">' + N(act.length + ready.length) + ' ' + L('open', 'مفتوحة') + '</span></div><div class="card-b">' + (act.concat(ready).map((r) => '<div class="nx"><span class="ib ' + (r.status === 'ready' ? 'ok' : 'warn') + '">' + ic(r.status === 'ready' ? 'truck' : 'upload', 19) + '</span><div class="t"><b>' + esc(svcName(r.svc)) + '</b><small>' + esc(whoName(r)) + '</small></div><a class="btn ' + (r.status === 'ready' ? 'soft' : 'primary') + ' sm" href="#/requests/' + r.ref + '">' + (r.status === 'ready' ? L('Details', 'التفاصيل') : L('Upload', 'ارفع')) + '</a></div>').join('') || '<div class="empty"><p>' + L('All clear. Nothing needs you right now.', 'كل شيء على ما يرام. لا شيء يحتاجك الآن.') + '</p></div>') + '</div></section>' +
      '<section class="card s4" aria-labelledby="h-cal"><div class="card-h"><div><h2 id="h-cal">' + new Date().toLocaleDateString(loc(), { month: 'long', year: 'numeric' }) + '</h2><div class="sub">' + L('Renewals this month', 'تجديدات هذا الشهر') + '</div></div></div><div class="card-b">' + miniCal() + '</div></section>' +
      '<section class="card s4" aria-labelledby="h-feed"><div class="card-h"><h2 id="h-feed">' + L('Recent activity', 'آخر الأنشطة') + '</h2></div><div class="card-b"><ul class="feed">' + FEED().map((f) => '<li><span class="fd ' + f.tone + '">' + ic(f.i, 16) + '</span><div>' + esc(f.t) + '<small>' + f.w + '</small></div></li>').join('') + '</ul></div></section>' +
      '<section class="card fines s6" style="padding:22px"><div class="eyebrow">' + L('Fines avoided this year', 'غرامات تم تجنبها هذا العام') + '</div><div class="big">' + M(18400) + '</div><p>' + L('Estimated penalties avoided by renewing 14 documents before expiry.', 'تقدير للغرامات التي تفاديتموها بتجديد 14 وثيقة قبل انتهائها.') + '</p><span class="tag">' + L('Estimate, sample data', 'تقدير، بيانات تجريبية') + '</span></section>' +
      '<section class="card pad s6" aria-labelledby="h-qa"><h2 id="h-qa" style="font-size:16px;margin-bottom:12px">' + L('Quick actions', 'إجراءات سريعة') + '</h2><div class="qa"><button data-act="bulk-renew">' + ic('refresh', 20) + L('Renew all expiring', 'جدّد المنتهية') + '</button><button data-act="new">' + ic('plus', 20) + L('New request', 'طلب جديد') + '</button><button data-act="add-emp">' + ic('user', 20) + L('Add employee', 'إضافة موظف') + '</button><button data-act="import">' + ic('upload', 20) + L('Import CSV', 'استيراد CSV') + '</button></div></section>' +
      '</div>';
  };

  /* ---------- requests ---------- */
  const REQ_FILTERS = [['all', { en: 'All', ar: 'الكل' }, () => true], ['action', { en: 'Needs action', ar: 'يحتاج إجراء' }, (r) => r.status === 'needs-docs' || r.status === 'approval'], ['progress', { en: 'In progress', ar: 'قيد التنفيذ' }, (r) => ['in-progress', 'waiting', 'on-hold'].includes(r.status)], ['ready', { en: 'Ready', ar: 'جاهزة' }, (r) => r.status === 'ready'], ['done', { en: 'Completed', ar: 'مكتملة' }, (r) => r.status === 'done']];
  function reqRows() {
    const f = REQ_FILTERS.find((x) => x[0] === S.reqF)[2], q = S.reqQ.trim().toLowerCase();
    return reqs.filter((r) => f(r) && (!q || (r.ref + ' ' + svc(r.svc).en + ' ' + svcName(r.svc) + ' ' + whoName(r)).toLowerCase().includes(q)));
  }
  function reqTable() {
    const rows = reqRows(); if (!rows.length) return '<div class="empty"><svg class="illus" viewBox="0 0 120 90" aria-hidden="true"><rect x="28" y="12" width="64" height="70" rx="8" fill="var(--bg-2)" stroke="var(--line-strong)"/><path d="M42 34h36M42 46h36M42 58h20" stroke="var(--line-strong)" stroke-width="4" stroke-linecap="round"/><circle cx="88" cy="68" r="14" fill="var(--maroon-50)" stroke="var(--maroon-700)" stroke-width="2"/><path d="m83 68 4 4 8-8" fill="none" stroke="var(--maroon-700)" stroke-width="2.5" stroke-linecap="round"/></svg><h3>' + L('No requests match', 'لا توجد طلبات مطابقة') + '</h3><p>' + L('Try another filter or start a new request.', 'جرّب فلتراً آخر أو ابدأ طلباً جديداً.') + '</p><a class="btn primary sm" href="#/requests/new">' + L('New request', 'طلب جديد') + '</a></div>';
    return '<div class="table-wrap"><table class="table rt"><thead><tr><th>' + L('Request', 'الطلب') + '</th><th>' + L('Stage', 'المرحلة') + '</th><th>' + L('Status', 'الحالة') + '</th><th>' + L('Expected', 'المتوقع') + '</th><th style="text-align:end">' + L('Total', 'الإجمالي') + '</th><th>' + L('Officer', 'المعقّب') + '</th></tr></thead><tbody>' +
      rows.map((r) => '<tr class="tr-click" data-act="open-req" data-ref="' + r.ref + '"><td class="full"><div class="who">' + avatar(whoName(r)) + '<div><b><button class="linkbtn rowlink" data-act="open-req" data-ref="' + r.ref + '">' + esc(svcName(r.svc)) + '</button>' + (svc(r.svc).bundle ? ' <span class="chip gold sm plain">' + L('Bundle', 'باقة') + ' · ' + bundleProg(r) + '</span>' : '') + '</b><span>' + r.ref + ' · ' + esc(whoName(r)) + '</span></div></div></td><td data-l="' + L('Stage', 'المرحلة') + '"><div class="cell-d">' + minitrk(r) + '<small>' + N(r.stage) + '/6 · ' + esc(stageName(r, r.stage)) + '</small></div></td><td data-l="' + L('Status', 'الحالة') + '">' + statusChip(r.status) + '</td><td data-l="' + L('Expected', 'المتوقع') + '">' + (r.status === 'done' ? '<span class="muted">' + L('Closed', 'أُغلق') + ' ' + D(r.eta) + '</span>' : D(r.eta)) + '</td><td data-l="' + L('Total', 'الإجمالي') + '" style="text-align:end" class="num"><b>' + M(reqTotal(r)) + '</b><br><span class="sub">' + (r.paid ? L('Paid', 'مدفوع') : L('Unpaid', 'غير مدفوع')) + '</span></td><td class="hide-sm">' + esc(offName(r.by)) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  VIEWS.requests = function (r) {
    if (r.a === 'new') return wizardView(r);
    return '<div class="ph"><div><h1>' + L('Requests', 'الطلبات') + '</h1><p>' + L('Every government request we handle for you, with live status. Select a row for the full tracker, fees and chat.', 'كل معاملة حكومية ننجزها لك مع حالتها المباشرة. اختر صفاً لعرض المتتبّع والرسوم والمحادثة.') + '</p></div><div class="acts"><a class="btn primary" href="#/requests/new">' + ic('plus', 16) + L('New request', 'طلب جديد') + '</a></div></div>' +
      '<div class="card"><div class="toolbar"><div class="search">' + ic('search', 18) + '<input class="input" id="reqq" type="search" placeholder="' + L('Search by reference, service or person', 'ابحث بالرقم أو الخدمة أو الشخص') + '" aria-label="' + L('Search requests', 'ابحث في الطلبات') + '" value="' + esc(S.reqQ) + '"></div><div class="seg-f" role="group" aria-label="' + L('Filter', 'تصفية') + '">' + REQ_FILTERS.map((f) => '<button data-act="req-f" data-f="' + f[0] + '" aria-pressed="' + (S.reqF === f[0]) + '">' + I.pick(f[1]) + '<span class="n">' + N(reqs.filter(f[2]).length) + '</span></button>').join('') + '</div></div><div id="reqtbl">' + reqTable() + '</div></div>';
  };
  function openReqDrawer(r) { S.drawerId = 'r:' + r.ref; S.drawerEl = openLayer('', { label: r.ref, onClose: () => drawerClosed('requests') }); repaintDrawer(); }
  function stageDates(r) {
    const el = Math.max(0, -dl(r.opened)), out = [];
    for (let i = 1; i <= 6; i++) { if (r.status === 'done' || i < r.stage) out.push(P.iso(-Math.round(el - (i - 1) * el / Math.max(1, (r.status === 'done' ? 6 : r.stage) - 1)))); else out.push(null); }
    if (r.status === 'done') out[5] = r.eta; return out;
  }
  function trackerHtml(r) {
    const ds = stageDates(r);
    return '<ol class="trk">' + P.flowFor(svc(r.svc)).map((s, i) => { const n = i + 1, cls = r.status === 'done' || n < r.stage ? 'done' : n === r.stage ? 'now' + (r.status === 'needs-docs' || r.status === 'on-hold' ? ' hold' : '') : 'todo';
      const sub = n === r.stage && r.status !== 'done' ? (r.status === 'needs-docs' ? L('Waiting for your documents', 'بانتظار مستنداتكم') : r.status === 'ready' ? L('Ready: delivery or collection', 'جاهز: توصيل أو استلام') : L('We are on it with ' + offName(r.by), 'نعمل عليه مع ' + offName(r.by))) : '';
      return '<li class="' + cls + '"' + (cls.startsWith('now') ? ' aria-current="step"' : '') + '><span class="dot">' + (cls === 'done' ? PRO_ICON('check', 15) : N(n)) + '</span><span class="tt">' + esc(I.pick(s)) + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="dt">' + (ds[i] ? D(ds[i]) : n === 6 ? L('ETA ', 'متوقع ') + D(r.eta) : '') + '</span></li>'; }).join('') + '</ol>';
  }
  function missingList(r) { const base = (svc(r.svc).docs || []).map((d) => ({ n: docNm(d), ok: true })); const ms = (MISSING[r.id] || []).map((m, i) => ({ n: I.pick(m), ok: r.got.includes(i), i, miss: true })); return base.concat(ms); }
  function bundleProg(r) { const n = svc(r.svc).bundle.items.length, d = r.status === 'done' ? n : Math.round((r.stage - 1) / 5 * n); return N(d) + '/' + N(n); }
  function bundleSteps(r) {
    const sv = svc(r.svc); if (!sv.bundle) return ''; const its = sv.bundle.items.map((i) => P.serviceById(i)), n = its.length, done = r.status === 'done' ? n : Math.round((r.stage - 1) / 5 * n);
    return '<div><div class="sec-t"><span>' + L('Included services', 'الخدمات المشمولة') + '</span><span class="chip sm info plain">' + N(done) + '/' + N(n) + '</span></div><div class="bar ok" style="margin-bottom:10px"><i style="width:' + (done / n * 100) + '%"></i></div><div class="docs-need">' + its.map((x, i) => '<div class="dn-i ' + (i < done ? 'ok' : '') + '"><span class="st">' + (i < done ? PRO_ICON('check', 14) : N(i + 1)) + '</span><div class="grow"><b>' + esc(I.pick(x)) + '</b></div><span class="chip sm ' + (i < done ? 'ok' : i === done ? 'info' : 'plain') + '">' + (i < done ? L('Done', 'تم') : i === done ? L('In progress', 'قيد التنفيذ') : L('Queued', 'بالانتظار')) + '</span></div>').join('') + '</div></div>';
  }
  function reqDrawerBody(r) {
    const s = svc(r.svc), docsL = missingList(r), left = docsL.filter((d) => !d.ok).length, eta = dl(r.eta);
    const chat = r.chat.length ? r.chat : (r.note ? [{ me: 0, t: noteOf(r) }] : []);
    return '<div class="dr-b">' +
      (r.status === 'approval' ? '<div class="note warn">' + ic('shield', 20) + '<div><b>' + L('Awaiting approval', 'بانتظار الموافقة') + '</b>' + L('A manager must approve this request (policy: above QAR 2,000). We start as soon as it is approved.', 'يجب أن يعتمد المدير هذا الطلب (السياسة: فوق 2,000 ر.ق). نبدأ فور الاعتماد.') + '</div></div>' : '') + (r.status === 'needs-docs' && left ? '<div class="note warn" role="alert">' + ic('alert', 20) + '<div><b>' + L('Action needed', 'مطلوب إجراء') + '</b>' + esc(noteOf(r)) + '</div></div>' : '') +
      (r.status === 'ready' ? '<div class="note ok">' + ic('truck', 20) + '<div><b>' + L('Ready for delivery', 'جاهز للتوصيل') + '</b>' + esc(noteOf(r)) + '</div></div>' : '') +
      '<div class="eta">' + ic('clock', 22) + '<div><b>' + (r.status === 'done' ? L('Completed on ', 'اكتمل في ') + D(r.eta) : L('Expected ', 'متوقع ') + D(r.eta)) + '</b><small>' + (r.status === 'done' ? L('Delivered and closed', 'تم التسليم والإغلاق') : eta <= 0 ? L('Today', 'اليوم') : L('In ', 'بعد ') + dword(eta) + ' · ' + L('indicative, set by the authority', 'تقديري وتحدده الجهة')) + '</small></div></div>' +
      '<div><div class="sec-t">' + L('Progress', 'التقدّم') + '</div>' + trackerHtml(r) + '</div>' + bundleSteps(r) +
      '<div><div class="sec-t"><span>' + L('Documents', 'المستندات') + '</span><span class="chip sm ' + (left ? 'warn' : 'ok') + '">' + (left ? N(left) + L(' missing', ' ناقص') : L('Complete', 'مكتملة')) + '</span></div><div class="docs-need">' + docsL.map((d) => '<div class="dn-i ' + (d.ok ? 'ok' : 'miss') + '"><span class="st">' + (d.ok ? PRO_ICON('check', 14) : PRO_ICON('upload', 13)) + '</span><div class="grow"><b>' + esc(d.n) + '</b></div>' + (!d.ok ? '<label class="btn primary sm" tabindex="0">' + L('Upload', 'رفع') + '<input type="file" data-up="' + r.ref + ':' + d.i + '" hidden accept="image/*,.pdf"></label>' : '<span class="small muted">' + L('Received', 'مستلم') + '</span>') + '</div>').join('') + '</div></div>' +
      '<div><div class="sec-t">' + L('Fees', 'الرسوم') + '</div><div class="fee"><div><span>' + L('Our fee', 'رسوم خدمتنا') + '<small>' + L('ProQatar service fee', 'أتعاب برو قطر') + '</small></span><span class="num">' + M(r.fee) + '</span></div><div><span>' + L('Government fee (at cost)', 'الرسوم الحكومية (بالتكلفة)') + '<small>' + (r.gov ? esc(I.pick(P.authorities[s.auth] || {})) : L('No government fee', 'لا رسوم حكومية')) + '</small></span><span class="num">' + M(r.gov) + '</span></div><div class="t"><span>' + L('Total', 'الإجمالي') + '</span><span class="num">' + M(reqTotal(r)) + '</span></div><div><span>' + (r.paid ? '<span class="chip ok">' + L('Paid', 'مدفوع') + '</span>' : '<span class="chip warn">' + L('Unpaid', 'غير مدفوع') + '</span>') + '</span>' + (r.paid && r.gov ? '<button class="rcpt" data-act="receipt" data-ref="' + r.ref + '">' + ic('receipt', 15) + L('Government receipt attached', 'إيصال الجهة الحكومية مرفق') + '</button>' : !r.paid ? '<button class="btn primary sm" data-act="pay-req" data-ref="' + r.ref + '">' + L('Pay now', 'ادفع الآن') + '</button>' : '<span class="muted small">' + L('Our fee invoice only', 'فاتورة أتعابنا فقط') + '</span>') + '</div></div></div>' +
      '<div><div class="sec-t"><span>' + L('Chat with ', 'محادثة مع ') + esc(offName(r.by)) + '</span><a class="linkbtn" href="#/messages">' + L('Open all messages', 'كل الرسائل') + '</a></div><div class="minichat"><div class="msgs" id="dchat">' + chat.map((m) => '<div class="bub ' + (m.me ? 'me' : '') + '">' + esc(m.t) + '</div>').join('') + (r.typing ? '<div class="bub"><span class="typing"><i></i><i></i><i></i></span></div>' : '') + (chat.length ? '' : '<div class="muted small">' + L('No messages yet.', 'لا رسائل بعد.') + '</div>') + '</div><form data-form="req-chat" data-ref="' + r.ref + '"><input class="input" name="m" autocomplete="off" placeholder="' + L('Write to your officer', 'اكتب إلى المعقّب') + '" aria-label="' + L('Message', 'رسالة') + '"><button class="btn primary icon" aria-label="' + L('Send', 'إرسال') + '">' + ic('arrow', 18) + '</button></form></div></div>' +
      (r.status === 'done' ? '<div><div class="sec-t">' + L('How did we do?', 'كيف كان أداؤنا؟') + '</div>' + (r.rated ? '<div class="note ok">' + ic('star', 20) + '<div><b>' + L('Thank you for your feedback', 'شكراً لملاحظاتك') + '</b></div></div>' : '<div class="stars" role="radiogroup" aria-label="' + L('Rating', 'التقييم') + '">' + [1, 2, 3, 4, 5].map((n) => '<button class="' + (r.rating >= n ? 'on' : '') + '" data-act="rate" data-ref="' + r.ref + '" data-v="' + n + '" role="radio" aria-checked="' + (r.rating === n) + '" aria-label="' + N(n) + '">' + ic('star', 26) + '</button>').join('') + '</div><form data-form="rate" data-ref="' + r.ref + '" class="stack" style="margin-top:10px"><textarea class="input" name="c" rows="2" placeholder="' + L('Optional comment', 'تعليق اختياري') + '"></textarea><button class="btn soft" style="justify-self:start">' + L('Send feedback', 'أرسل الملاحظات') + '</button></form>') + '</div>' : '') +
      '</div><div class="dr-f"><a class="btn whatsapp sm" href="#/messages">' + ic('whatsapp', 16) + L('WhatsApp ', 'واتساب ') + esc(offName(r.by).split(' ')[0]) + '</a><button class="btn ghost sm" data-act="close">' + L('Close', 'إغلاق') + '</button></div>';
  }
  function repaintDrawer() {
    const el = S.drawerEl; if (!el) return; const dr = $('.dr', el), sc = $('.dr-b', el), y = sc ? sc.scrollTop : 0; let html;
    if (S.drawerId[0] === 'r') { const r = reqs.find((x) => x.ref === S.drawerId.slice(2)); html = head(esc(svcName(r.svc)), r.ref + ' · ' + esc(whoName(r)), statusChip(r.status)) + reqDrawerBody(r); }
    else if (S.drawerId[0] === 'u') { html = V.updateDrawerHtml(UPDATES.find((x) => x.id === S.drawerId.slice(2))); } else { html = V.empDrawerHtml(empById(S.drawerId.slice(2))); }
    dr.innerHTML = html; const nb = $('.dr-b', el); if (nb) nb.scrollTop = y; const dc = $('#dchat', el); if (dc) dc.scrollTop = 9999;
  }
  function uploaded(ref, i, name) {
    const r = reqs.find((x) => x.ref === ref); if (!r) return; if (!r.got.includes(+i)) r.got.push(+i);
    if (!missingList(r).some((d) => !d.ok) && r.status === 'needs-docs') { r.status = 'in-progress'; r.chat.push({ me: 0, t: L('Thank you, ' + (name || 'document') + ' received. I will check it and submit today.', 'شكراً، تم استلام ' + (name || 'المستند') + '. سأراجعه وأقدّمه اليوم.') }); toast(L('Document uploaded. ' + offName(r.by) + ' will review it.', 'تم رفع المستند. سيراجعه ' + offName(r.by) + '.')); } else toast(L('Document uploaded', 'تم رفع المستند'));
    refresh();
  }

  /* ---------- new request wizard: full catalogue, favourites, bundles ---------- */
  S.fav = new Set(['rp-renew', 'hc-renew', 'cl-renew', 'work-visa']);
  let W = null;
  const WBUNDLES = ['launch', 'hire', 'renew-emp', 'exit', 'annual', 'fleet'];
  const RENEWAL = (s) => /renew|medical|veh-|dl-|fines/.test(s.id) || (!!s.bundle && ['renew-emp', 'annual', 'fleet'].includes(s.bundle.id));
  const ONFILE = ['cr', 'est', 'poa', 'signatory', 'lease'];
  function initWiz(q) {
    W = { step: 0, mode: 'svc', cat: 'all', q: '', auth: '', pop: false, dur: 0, az: false, svc: null, bundle: null, emps: new Set(), units: 3, hire: { n: '', nat: 'India', j: '' }, got: {}, route: 'self', pay: 'wallet', card: { n: '', e: '', c: '' }, done: null, err: '' };
    if (q.bundle && bundleOf(q.bundle)) { W.mode = 'bundle'; W.bundle = q.bundle; W.step = 1; }
    else if (q.svc && svc(q.svc)) { W.svc = q.svc; W.step = 1; }
    if (q.emp) q.emp.split(',').forEach((id) => { if (empById(id)) W.emps.add(id); });
    if ((W.svc || W.bundle) && W.emps.size) W.step = 3;
  }
  const curSvc = () => (W.mode === 'bundle' ? (W.bundle ? svc('bundle:' + W.bundle) : null) : W.svc ? svc(W.svc) : null);
  function calc() {
    const s = curSvc(); if (!s) return { qty: 0, our: 0, disc: 0, gov: 0, total: 0, s: null, unitGov: 0, unit: 0 };
    if (s.bundle) { const b = s.bundle, t = P.bundleTotal(b), qty = b.id === 'fleet' ? W.units : b.id === 'hire' ? 1 : perEmp(s) ? W.emps.size : 1, unitGov = govFee(s); return { s, qty, our: t.sum * qty, disc: (t.sum - t.net) * qty, gov: unitGov * qty, unitGov, total: t.net * qty + unitGov * qty, unit: t.sum }; }
    const qty = perEmp(s) ? W.emps.size : 1, our = s.fee * qty, disc = qty >= 3 ? Math.round(our * 0.1) : 0, unitGov = govFee(s);
    return { s, qty, our, disc, gov: unitGov * qty, unitGov, total: our - disc + unitGov * qty, unit: s.fee };
  }
  const WZ_STEPS = () => [L('Service', 'الخدمة'), L('Who', 'لمن'), L('Documents', 'المستندات'), L('Review fees', 'مراجعة الرسوم'), L('Payment', 'الدفع'), L('Confirm', 'التأكيد')];
  function wizardView(r) {
    const sig = location.hash; if (S.wizSig !== sig || !W) { S.wizSig = sig; initWiz(r.q); }
    const steps = WZ_STEPS();
    const h1 = '<div class="ph"><div><h1>' + L('New request', 'طلب جديد') + '</h1><p>' + L('Browse all ', 'تصفّح ') + N(P.services.filter((x) => x.co).length) + L(' company services or start a bundle. You see every fee before you pay.', ' خدمة للشركات أو ابدأ باقة. ترى كل الرسوم قبل أن تدفع.') + '</p></div><a class="btn ghost" href="#/requests">' + L('Cancel', 'إلغاء') + '</a></div>';
    const bar = '<ol class="wz" aria-label="' + L('Steps', 'الخطوات') + '">' + steps.map((t, i) => '<li class="' + (i < W.step ? 'done' : i === W.step ? 'now' : '') + '"' + (i === W.step ? ' aria-current="step"' : '') + '>' + (i < W.step && W.step < 5 ? '<button class="linkbtn" style="display:contents;color:inherit" data-act="wiz-go" data-i="' + i + '"><span class="n">' + PRO_ICON('check', 13) + '</span>' + t + '</button>' : '<span class="n">' + (i < W.step ? PRO_ICON('check', 13) : N(i + 1)) + '</span>' + t) + '</li>').join('') + '</ol>';
    if (W.step === 5) return h1 + bar + wzDone();
    return h1 + bar + (W.step === 0 ? '<div class="card pad">' + wzService() + wzFoot() + '</div>' : '<div class="g12"><div class="s8"><div class="card pad">' + [wzService, wzWho, wzDocs, wzReview, wzPay][W.step]() + wzFoot() + '</div></div><aside class="s4"><div class="card sum" aria-label="' + L('Summary', 'الملخص') + '">' + wzSummary() + '</div></aside></div>');
  }
  function wzFoot() {
    const last = W.step === 4, c = calc();
    return '<div class="wz-foot"><button class="btn ghost" data-act="wiz-back"' + (W.step === 0 ? ' disabled style="visibility:hidden"' : '') + '><span class="ico" style="transform:scaleX(' + (isAr() ? 1 : -1) + ')">' + PRO_ICON('arrow', 16) + '</span>' + L('Back', 'رجوع') + '</button><div class="row" style="gap:14px">' + (W.step === 0 && c.s ? '<span class="small muted">' + esc(I.pick(c.s)) + '</span>' : '') + '<button class="btn primary lg" data-act="wiz-next">' + (last ? (needAppr(c) && W.route === 'manager' ? L('Send for approval', 'أرسل للموافقة') : L('Confirm and pay ', 'أكّد وادفع ') + M(c.total)) : L('Continue', 'متابعة')) + (last ? '' : icm('arrow', 18)) + '</button></div></div>';
  }
  function recentIds() { const o = []; reqs.forEach((r) => { if (o.indexOf(r.svc) < 0 && r.svc.indexOf('bundle:') < 0) o.push(r.svc); }); return o; }
  function catList() {
    const q = W.q.trim().toLowerCase(); let list = P.services.filter((s) => s.co);
    if (W.cat === 'fav') list = list.filter((s) => S.fav.has(s.id)); else if (W.cat === 'recent') { list = recentIds().map((id) => P.serviceById(id)).filter((s) => s && s.co); } else if (W.cat !== 'all') list = list.filter((s) => s.cat === W.cat);
    if (q) list = list.filter((s) => (s.en + ' ' + s.ar + ' ' + s.id + ' ' + s.auth + ' ' + I.pick(P.authorities[s.auth] || {})).toLowerCase().includes(q));
    if (W.auth) list = list.filter((s) => s.auth === W.auth); if (W.pop) list = list.filter((s) => s.popular); if (W.dur) list = list.filter((s) => s.days[1] <= W.dur);
    if (W.az) list = list.slice().sort((a, b) => I.pick(a).localeCompare(I.pick(b), isAr() ? 'ar' : 'en')); return list;
  }
  function svcRow(s) {
    const on = W.svc === s.id && W.mode === 'svc';
    return '<div class="srow' + (on ? ' on' : '') + '"><button class="fav' + (S.fav.has(s.id) ? ' on' : '') + '" data-act="fav" data-id="' + s.id + '" aria-pressed="' + S.fav.has(s.id) + '" aria-label="' + L('Favourite', 'المفضلة') + '">' + ic('star', 18) + '</button><button class="pick" data-act="wiz-svc" data-id="' + s.id + '" aria-pressed="' + on + '"><span class="grow"><b>' + esc(I.pick(s)) + '</b>' + (s.popular ? ' <span class="chip gold sm plain">' + L('Popular', 'شائعة') + '</span>' : '') + '</span><span class="chip sm plain info">' + s.auth + '</span><span class="dur">' + (s.days[1] ? N(s.days[0]) + '–' + N(s.days[1]) + ' ' + L('d', 'ي') : L('ongoing', 'مستمر')) + '</span><span class="from">' + L('from ', 'من ') + M(s.fee) + '</span></button></div>';
  }
  function svcListHtml() {
    if (W.cat === 'bundles') return '<div class="svc-grid">' + WBUNDLES.map((id) => bundleOf(id)).map((b) => { const t = P.bundleTotal(b); return '<button class="svc" data-act="wiz-bundle" data-id="' + b.id + '" aria-pressed="' + (W.mode === 'bundle' && W.bundle === b.id) + '"><div class="row" style="gap:10px"><span class="ib" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--maroon-50);color:var(--maroon-700)">' + ic(b.icon, 20) + '</span><b class="grow">' + esc(I.pick(b)) + '</b></div><div class="small muted">' + b.items.slice(0, 4).map((i) => esc(I.pick(P.serviceById(i)))).join(' · ') + (b.items.length > 4 ? ' +' + N(b.items.length - 4) : '') + '</div><div class="meta"><span>' + N(b.items.length) + ' ' + L('services', 'خدمات') + ' · ' + N(b.days[0]) + '–' + N(b.days[1]) + ' ' + L('days', 'يوماً') + '</span><span class="chip ok sm plain">−' + N(b.discount) + '%</span></div><div class="small"><s class="muted">' + M(t.sum) + '</s> <b>' + M(t.net) + '</b> <span class="muted">' + L('+ gov. fees at cost (sample)', '+ رسوم حكومية بالتكلفة (تجريبي)') + '</span></div></button>'; }).join('') + '</div>';
    const list = catList(); if (!list.length) return '<div class="empty"><svg class="illus" viewBox="0 0 120 90" aria-hidden="true"><circle cx="54" cy="40" r="22" fill="var(--bg-2)" stroke="var(--line-strong)" stroke-width="3"/><path d="m71 57 18 18" stroke="var(--maroon-700)" stroke-width="5" stroke-linecap="round"/></svg><h3>' + L('No services found', 'لا توجد خدمات') + '</h3><p>' + (W.cat === 'fav' ? L('Tap the star on any service to pin it here.', 'اضغط النجمة على أي خدمة لتثبيتها هنا.') : L('Try a shorter word or clear the filters.', 'جرّب كلمة أقصر أو امسح الفلاتر.')) + '</p><button class="btn soft sm" data-act="wiz-clear">' + L('Clear filters', 'مسح الفلاتر') + '</button></div>';
    let g = '', h = ''; list.forEach((s) => { if (W.cat === 'all' && !W.az && !W.q && s.cat !== g) { g = s.cat; const c = P.categories.find((x) => x.id === g); h += '<div class="sgrp">' + ic(c.icon, 16) + esc(I.pick(c)) + '</div>'; } h += svcRow(s); });
    return '<div class="small muted" style="margin-bottom:8px" aria-live="polite">' + N(list.length) + L(' services', ' خدمة') + '</div>' + h;
  }
  function wzService() {
    const co = P.services.filter((s) => s.co), cnt = (c) => co.filter((s) => s.cat === c).length;
    const rail = [['all', { en: 'All services', ar: 'كل الخدمات' }, 'sparkle', co.length], ['fav', { en: 'Favourites', ar: 'المفضلة' }, 'star', S.fav.size], ['recent', { en: 'Recently used', ar: 'استُخدمت مؤخراً' }, 'clock', recentIds().length]].concat(P.categories.map((c) => [c.id, c, c.icon, cnt(c.id)])).concat([['bundles', { en: 'Bundles', ar: 'الباقات' }, 'flag', WBUNDLES.length]]);
    const auths = [...new Set(co.map((s) => s.auth))].sort();
    return '<div class="cat-wrap"><nav class="rail" aria-label="' + L('Categories', 'التصنيفات') + '">' + rail.map((r) => '<button data-act="wiz-cat" data-c="' + r[0] + '" aria-pressed="' + (W.cat === r[0]) + '">' + ic(r[2], 17) + '<span class="grow">' + esc(I.pick(r[1])) + '</span><span class="n">' + N(r[3]) + '</span></button>').join('') + '</nav><div style="min-width:0">' +
      (W.cat === 'bundles' ? '<p class="muted small" style="margin-bottom:12px">' + L('A bundle creates one request with several services, one estimate, one invoice and one tracker. Sample discounts.', 'الباقة تنشئ طلباً واحداً بعدة خدمات وتقديراً وفاتورة ومتتبّعاً واحداً. خصومات تجريبية.') + '</p>' :
        '<div class="row wrap" style="margin-bottom:12px"><div class="search grow" style="min-width:200px">' + ic('search', 18) + '<input class="input" data-w="q" type="search" value="' + esc(W.q) + '" placeholder="' + L('Search 100+ services: visa, renewal, MOL, health card…', 'ابحث في أكثر من 100 خدمة: تأشيرة، تجديد، وزارة العمل…') + '" aria-label="' + L('Search services', 'ابحث في الخدمات') + '"></div><select class="input" data-w="auth" style="width:auto" aria-label="' + L('Authority', 'الجهة') + '"><option value="">' + L('All authorities', 'كل الجهات') + '</option>' + auths.map((a) => '<option value="' + a + '"' + (W.auth === a ? ' selected' : '') + '>' + a + '</option>').join('') + '</select><select class="input" data-w="dur" style="width:auto" aria-label="' + L('Duration', 'المدة') + '"><option value="0">' + L('Any duration', 'أي مدة') + '</option>' + [[3, L('Up to 3 days', 'حتى 3 أيام')], [7, L('Up to 7 days', 'حتى 7 أيام')], [14, L('Up to 14 days', 'حتى 14 يوماً')]].map((d) => '<option value="' + d[0] + '"' + (W.dur === d[0] ? ' selected' : '') + '>' + d[1] + '</option>').join('') + '</select><div class="seg-f"><button data-act="wiz-pop" aria-pressed="' + W.pop + '">' + L('Popular', 'الأكثر طلباً') + '</button><button data-act="wiz-az" aria-pressed="' + W.az + '">' + L('A to Z', 'أ إلى ي') + '</button></div></div>') +
      '<div id="svclist" class="svclist">' + svcListHtml() + '</div></div></div>';
  }
  const WHO_ERR = () => (W.err ? '<div class="note bad" role="alert" style="margin-bottom:12px">' + ic('alert', 18) + '<div>' + esc(W.err) + '</div></div>' : '');
  function wzWho() {
    const s = curSvc();
    if (s.bundle && s.bundle.id === 'hire') return '<h2 style="font-size:20px;margin-bottom:4px">' + L('Who are you hiring?', 'من الذي ستوظّفه؟') + '</h2><p class="muted small" style="margin-bottom:14px">' + L('One request covers recruitment, visa, medical, residence, health card, contract and payroll set-up.', 'طلب واحد يشمل الاستقدام والتأشيرة والفحص والإقامة والبطاقة الصحية والعقد والرواتب.') + '</p>' + WHO_ERR() + '<div class="form-grid"><label class="field full"><span>' + L('Full name', 'الاسم الكامل') + '</span><input class="input" data-w="hn" value="' + esc(W.hire.n) + '" autocomplete="off"></label><label class="field"><span>' + L('Nationality', 'الجنسية') + '</span><select class="input" data-w="hnat">' + Object.keys(AR.nat).map((n) => '<option value="' + n + '"' + (W.hire.nat === n ? ' selected' : '') + '>' + esc(trF('nat', n)) + '</option>').join('') + '</select></label><label class="field"><span>' + L('Job title', 'المسمى الوظيفي') + '</span><input class="input" data-w="hj" value="' + esc(W.hire.j) + '"></label></div>';
    if (s.bundle && s.bundle.id === 'fleet') return '<h2 style="font-size:20px;margin-bottom:12px">' + L('How many vehicles?', 'كم عدد المركبات؟') + '</h2>' + WHO_ERR() + '<label class="field" style="max-width:180px"><span>' + L('Vehicles', 'المركبات') + '</span><input class="input" type="number" min="1" max="200" data-w="units" value="' + W.units + '"></label>';
    if (!perEmp(s)) return '<h2 style="font-size:20px;margin-bottom:12px">' + L('This request is for the company', 'هذا الطلب للشركة') + '</h2><div class="note">' + ic('building', 20) + '<div><b>' + esc(isAr() ? P.company.ar : P.company.name) + '</b>' + L('CR ', 'سجل ') + N(P.company.cr.no) + '</div></div>';
    const all = emps.every((e) => W.emps.has(e.id));
    return '<div class="row wrap" style="justify-content:space-between;margin-bottom:12px"><div><h2 style="font-size:20px">' + L('Who is it for?', 'لمن هذا الطلب؟') + '</h2><p class="muted small">' + L('Select several to handle them in one request with one invoice. 3 or more get 10% off our fee (sample offer).', 'اختر عدة موظفين لإنجازهم في طلب واحد وفاتورة واحدة. من 3 فأكثر خصم 10% على أتعابنا (عرض تجريبي).') + '</p></div><div class="row"><button class="linkbtn" data-act="wiz-all" data-v="' + (all ? 0 : 1) + '">' + (all ? L('Clear', 'إلغاء التحديد') : L('Select all', 'تحديد الكل')) + '</button><button class="linkbtn" data-act="wiz-exp">' + L('Select expiring', 'تحديد المنتهية') + '</button></div></div>' + WHO_ERR() +
      '<div class="emp-pick">' + emps.map((e) => { const d = Math.min(dl(e.qidExpiry), dl(e.healthExpiry)); return '<label class="ep"><input type="checkbox" class="cb" data-w="emp" value="' + e.id + '"' + (W.emps.has(e.id) ? ' checked' : '') + '>' + avatar(nm(e)) + '<div class="grow"><b>' + esc(nm(e)) + '</b><br><span class="small muted">' + esc(trF('title', e.title)) + '</span></div><div style="text-align:end" class="small">' + dchip(d, 1) + '<div class="muted tiny" style="margin-top:3px">' + L('QID ', 'الهوية ') + D(e.qidExpiry) + '</div></div></label>'; }).join('') + '</div>';
  }
  function wzDocs() {
    const s = curSvc(), ren = RENEWAL(s), keys = s.docs || [];
    const onf = (k) => ONFILE.includes(k) || (ren && ['qid', 'passport', 'photo', 'form'].includes(k));
    return '<h2 style="font-size:20px;margin-bottom:4px">' + L('Required documents', 'المستندات المطلوبة') + '</h2><p class="muted small" style="margin-bottom:14px">' + L('Generated from the service checklist. We hold some on file; upload what is missing, or add it later from the request or WhatsApp.', 'قائمة مولّدة من متطلبات الخدمة. نحتفظ ببعضها في ملفكم؛ ارفع الناقص أو أضفه لاحقاً من الطلب أو واتساب.') + '</p><div class="docs-need">' + (keys.length ? keys.map((k) => { const ok = W.got[k] || onf(k); return '<div class="upl ' + (ok ? 'ok' : '') + '"><span style="color:' + (ok ? 'var(--ok)' : 'var(--ink-3)') + '">' + ic(ok ? 'check-circle' : 'upload', 22) + '</span><div class="grow"><b>' + esc(docNm(k)) + '</b><br><span class="small muted">' + (W.got[k] ? esc(W.got[k]) : ok ? L('On file', 'محفوظ في الملف') : L('Not added yet', 'لم يُضف بعد')) + '</span></div><label class="btn ' + (ok ? 'ghost' : 'primary') + ' sm" tabindex="0">' + (ok ? L('Replace', 'استبدال') : L('Upload', 'رفع')) + '<input type="file" hidden data-w="doc" data-k="' + k + '" accept="image/*,.pdf"></label></div>'; }).join('') : '<div class="note">' + ic('check-circle', 18) + '<div>' + L('No documents needed for this service.', 'لا مستندات مطلوبة لهذه الخدمة.') + '</div></div>') + '</div>';
  }
  function wzSummary() {
    const c = calc(); if (!c.s) return '<div class="card-b"><div class="sec-t">' + L('Summary', 'الملخص') + '</div><p class="muted small">' + L('Pick a service to see the fee breakdown.', 'اختر خدمة لعرض تفاصيل الرسوم.') + '</p></div>';
    return '<div class="card-b"><div class="sec-t">' + L('Summary', 'الملخص') + '</div><b style="font-size:15px;line-height:1.35;display:block">' + esc(I.pick(c.s)) + '</b><div class="small muted" style="margin:4px 0 14px">' + c.s.auth + ' · ' + N(c.s.days[0]) + '–' + N(c.s.days[1]) + ' ' + L('days (indicative)', 'أيام (تقديري)') + (c.qty > 1 ? ' · ×' + N(c.qty) : '') + '</div>' + (c.s.bundle ? '<ul class="small" style="margin:0 0 14px;padding-inline-start:18px;display:grid;gap:3px">' + c.s.bundle.items.map((i) => '<li>' + esc(I.pick(P.serviceById(i))) + '</li>').join('') + '</ul>' : '') +
      '<div class="fee"><div><span>' + L('Our fee', 'رسوم خدمتنا') + (c.qty > 1 ? '<small>' + N(c.qty) + ' × ' + M(c.unit) + '</small>' : '') + '</span><span class="num">' + M(c.our) + '</span></div>' + (c.disc ? '<div><span>' + (c.s.bundle ? L('Bundle discount (' + c.s.bundle.discount + '%)', 'خصم الباقة (' + N(c.s.bundle.discount) + '%)') : L('Bulk discount (10%)', 'خصم الكمية (10%)')) + '</span><span class="num" style="color:var(--ok)"><bdi dir="ltr">−' + M(c.disc) + '</bdi></span></div>' : '') + '<div><span>' + L('Government fee (at cost)', 'الرسوم الحكومية (بالتكلفة)') + (c.qty > 1 ? '<small>' + N(c.qty) + ' × ' + M(c.unitGov) + '</small>' : '') + '</span><span class="num">' + M(c.gov) + '</span></div><div class="t"><span>' + L('Total', 'الإجمالي') + '</span><span class="num">' + M(c.total) + '</span></div></div><p class="tiny muted" style="margin-top:10px">' + L('Sample prices. Government fees are indicative and charged at cost with the receipt attached.', 'أسعار تجريبية. الرسوم الحكومية تقديرية وتُحتسب بالتكلفة مع إرفاق الإيصال.') + '</p></div>';
  }
  const whoLine = () => { const s = curSvc(); if (s.bundle && s.bundle.id === 'hire') return W.hire.n; return s.bundle && s.bundle.id === 'fleet' ? N(W.units) + L(' vehicles', ' مركبة') : perEmp(s) ? [...W.emps].map((id) => nm(empById(id))).join(L(', ', '، ')) : (isAr() ? P.company.ar : P.company.name); };
  const needAppr = (c) => c.total > APPROVAL_LIMIT;
  function wzReview() { const c = calc(); return wzReviewInner() + (needAppr(c) ? '<div class="note warn" style="margin-top:12px">' + ic('shield', 18) + '<div><b>' + L('This request needs approval', 'هذا الطلب يحتاج اعتماداً') + '</b>' + L('It is above QAR 2,000. You will choose who approves it on the next step.', 'قيمته فوق 2,000 ر.ق. ستختار من يعتمده في الخطوة التالية.') + '</div></div>' : ''); }
  function approvalPanel() {
    const o = (v, t, sub) => '<label class="payopt"><input type="radio" name="route" data-w="route" value="' + v + '"' + (W.route === v ? ' checked' : '') + '><div class="grow"><b>' + t + '</b><small>' + sub + '</small></div></label>';
    return '<div class="note warn" style="margin-bottom:14px">' + ic('shield', 20) + '<div><b>' + L('Approval needed: above QAR 2,000', 'يلزم اعتماد: فوق 2,000 ر.ق') + '</b>' + L('Company policy asks a manager to approve requests above QAR 2,000. You are the Owner, so you can approve now or send it to a manager.', 'تشترط سياسة الشركة اعتماد المدير للطلبات فوق 2,000 ر.ق. بصفتك المالك يمكنك الاعتماد الآن أو إرسالها إلى مدير.') + '</div></div><div class="stack" style="margin-bottom:18px">' + o('self', L('I approve now', 'أعتمد الآن'), L('Continue to payment', 'تابع إلى الدفع')) + o('manager', L('Send to Ahmed Ibrahim (Manager)', 'أرسل إلى أحمد إبراهيم (مدير)'), L('We start after approval, then you pay', 'نبدأ بعد الاعتماد ثم تدفع')) + '</div>';
  }
  function wzPay() { const c = calc(); if (!needAppr(c)) return wzPayInner(); return approvalPanel() + (W.route === 'manager' ? '<div class="note">' + ic('clock', 18) + '<div>' + L('No payment now. After approval you get the invoice and can pay from Billing.', 'لا دفع الآن. بعد الاعتماد تصلك الفاتورة ويمكنك الدفع من صفحة الفواتير.') + '</div></div>' : wzPayInner()); }
  function wzReviewInner() {
    const c = calc(), s = c.s;
    return '<h2 style="font-size:20px;margin-bottom:14px">' + L('Review your request', 'راجع طلبك') + '</h2><dl class="kv" style="margin-bottom:18px"><dt>' + L('Service', 'الخدمة') + '</dt><dd>' + esc(I.pick(s)) + '</dd><dt>' + L('Authority', 'الجهة') + '</dt><dd>' + esc(I.pick(P.authorities[s.auth] || {})) + '</dd><dt>' + L('For', 'لـ') + '</dt><dd>' + esc(whoLine()) + '</dd><dt>' + L('Expected', 'المتوقع') + '</dt><dd>' + D(P.iso(s.days[0])) + ' – ' + D(P.iso(s.days[1])) + '</dd></dl>' +
      '<div class="fee"><div><span>' + L('Our fee', 'رسوم خدمتنا') + '<small>' + (s.bundle ? L('One invoice for ', 'فاتورة واحدة لـ ') + N(s.bundle.items.length) + L(' services', ' خدمات') : L('One invoice for all ', 'فاتورة واحدة لكل ') + N(c.qty)) + '</small></span><span class="num">' + M(c.our - c.disc) + '</span></div><div><span>' + L('Government fee (at cost)', 'الرسوم الحكومية (بالتكلفة)') + '<small>' + L('Receipt attached when paid', 'يُرفق الإيصال عند الدفع') + '</small></span><span class="num">' + M(c.gov) + '</span></div><div class="t"><span>' + L('Total to pay', 'المبلغ المطلوب') + '</span><span class="num">' + M(c.total) + '</span></div></div><div class="note" style="margin-top:14px">' + ic('shield', 18) + '<div>' + L('We submit on your behalf through authorised channels. Final government fees can vary slightly; any difference is settled at cost with a receipt.', 'نقدّم الطلب نيابةً عنك عبر القنوات المعتمدة. قد تختلف الرسوم الحكومية قليلاً، ويُسوّى الفرق بالتكلفة مع إيصال.') + '</div></div>';
  }
  function wzPayInner() {
    const c = calc(), enough = S.wallet >= c.total;
    const opt = (id, ttl, sub, dis) => '<label class="payopt"><input type="radio" name="pay" data-w="pay" value="' + id + '"' + (W.pay === id ? ' checked' : '') + (dis ? ' disabled' : '') + '><div class="grow"><b>' + ttl + '</b><small>' + sub + '</small></div></label>';
    return '<h2 style="font-size:20px;margin-bottom:14px">' + L('How would you like to pay?', 'كيف تفضّل الدفع؟') + '</h2><div class="stack">' + opt('wallet', L('Prepaid wallet', 'المحفظة المسبقة'), L('Balance ', 'الرصيد ') + M(S.wallet) + (enough ? ' · ' + L('after: ', 'بعد: ') + M(S.wallet - c.total) : ' · ' + L('not enough, top up first', 'غير كافٍ، عبّئ أولاً')), !enough) + opt('card', L('Card', 'بطاقة'), L('Visa or Mastercard (demo, nothing is charged)', 'فيزا أو ماستركارد (تجريبي، لا يُخصم شيء)')) + opt('bank', L('Bank transfer', 'تحويل بنكي'), L('We start when the transfer arrives', 'نبدأ عند وصول التحويل')) + '</div>' +
      (W.pay === 'card' ? '<form class="form-grid" style="margin-top:16px" data-form="wiz-card" novalidate><label class="field full"><span>' + L('Card number', 'رقم البطاقة') + '</span><input class="input" name="n" inputmode="numeric" autocomplete="off" placeholder="4242 4242 4242 4242" value="' + esc(W.card.n) + '" data-w="cn" dir="ltr"></label><label class="field"><span>' + L('Expiry (MM/YY)', 'الانتهاء (شهر/سنة)') + '</span><input class="input" name="e" placeholder="08/29" value="' + esc(W.card.e) + '" data-w="ce" dir="ltr"></label><label class="field"><span>CVC</span><input class="input" name="c" inputmode="numeric" placeholder="123" value="' + esc(W.card.c) + '" data-w="cc" dir="ltr"></label></form>' : '') +
      (W.pay === 'bank' ? '<div class="note" style="margin-top:16px">' + ic('building', 18) + '<div><b>' + L('Transfer details (sample)', 'بيانات التحويل (تجريبية)') + '</b><span dir="ltr" class="mono">QA00 DEMO 0000 0000 0000 0000 0000 0</span><br>' + L('Reference: use the request number shown after you confirm.', 'المرجع: استخدم رقم الطلب الذي يظهر بعد التأكيد.') + '</div></div>' : '') +
      (!enough ? '<div class="note warn" style="margin-top:14px">' + ic('wallet', 18) + '<div>' + L('Wallet balance is below the total.', 'رصيد المحفظة أقل من الإجمالي.') + ' <button class="linkbtn" data-act="topup">' + L('Top up wallet', 'تعبئة المحفظة') + '</button></div></div>' : '');
  }
  function wzDone() {
    const d = W.done;
    return '<div class="card pad"><div class="done-hero"><svg class="stamp-ok" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38" fill="var(--ok-bg)" stroke="var(--ok)" stroke-width="3"/><circle cx="42" cy="42" r="30" fill="none" stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="3 4"/><path d="m28 43 10 10 19-21" fill="none" stroke="var(--ok)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>' + (W.done.apr ? L('Sent for approval', 'أُرسل للموافقة') : L('Request sent', 'تم إرسال الطلب')) + '</h2><p class="muted" style="max-width:480px">' + L('Your reference is ', 'رقم مرجعك ') + '<b class="mono" style="color:var(--ink)">' + d.ref + '</b>. ' + esc(offName(P.company.officer)) + L(' will check the documents and update you on WhatsApp.', ' ستراجع المستندات وتُبلغك عبر واتساب.') + '</p><div class="row wrap" style="justify-content:center"><span class="chip ok">' + (d.apr ? L('Awaiting approval ', 'بانتظار الموافقة ') : d.paid ? L('Paid ', 'مدفوع ') : L('Awaiting transfer ', 'بانتظار التحويل ')) + M(d.total) + '</span><span class="chip info">' + L('Expected ', 'متوقع ') + D(d.eta) + '</span></div><div class="row wrap" style="justify-content:center;margin-top:8px"><a class="btn primary" href="#/requests/' + d.ref + '">' + L('Track this request', 'تتبّع هذا الطلب') + '</a><button class="btn ghost" data-act="wiz-again">' + L('Start another', 'ابدأ طلباً آخر') + '</button><a class="btn soft" href="#/overview">' + L('Back to overview', 'العودة للنظرة العامة') + '</a></div></div></div>';
  }
  function wizNext() {
    const s = curSvc(), c = calc();
    if (W.step === 0 && !s) { toast(L('Pick a service or a bundle to continue', 'اختر خدمة أو باقة للمتابعة'), 'warn'); return; }
    if (W.step === 1) {
      if (s.bundle && s.bundle.id === 'hire') { if (W.hire.n.trim().length < 3) { W.err = L('Enter the new employee\'s full name', 'أدخل الاسم الكامل للموظف الجديد'); paint(); return; } }
      else if (s.bundle && s.bundle.id === 'fleet') { if (!(W.units >= 1)) { W.err = L('Enter at least one vehicle', 'أدخل مركبة واحدة على الأقل'); paint(); return; } }
      else if (perEmp(s) && !W.emps.size) { W.err = L('Select at least one employee', 'اختر موظفاً واحداً على الأقل'); paint(); return; }
    }
    W.err = '';
    if (W.step === 4) {
      if (!(needAppr(c) && W.route === 'manager') && W.pay === 'wallet' && S.wallet < c.total) { toast(L('Wallet balance is too low', 'رصيد المحفظة غير كافٍ'), 'bad'); return; }
      if (W.pay === 'card' && !(needAppr(c) && W.route === 'manager')) { const f = $('form[data-form="wiz-card"]'); if (!checkForm(f, { n: { req: 1, fn: (v) => (v.replace(/\s/g, '').length < 15 ? L('Enter a valid card number', 'أدخل رقم بطاقة صحيحاً') : '') }, e: { req: 1, re: /^(0[1-9]|1[0-2])\s*\/\s*\d{2}$/, msg: L('Use MM/YY', 'استخدم شهر/سنة') }, c: { req: 1, re: /^\d{3,4}$/, msg: L('3 or 4 digits', '3 أو 4 أرقام') } })) return; }
      const apr = needAppr(c) && W.route === 'manager', ids = [...W.emps], ref = nextRef(), paid = !apr && W.pay !== 'bank', isH = s.bundle && s.bundle.id === 'hire', pe = perEmp(s) && !isH;
      const rq = { id: 'r' + (reqs.length + 1), ref, svc: s.id, who: pe ? ids[0] : 'company', forName: isH ? W.hire.n.trim() : '', bulk: pe && ids.length > 1 ? ids : null, stage: 1, status: apr ? 'approval' : 'in-progress', opened: P.iso(0), eta: P.iso(s.days[1] || 3), by: P.company.officer, fee: c.our - c.disc, gov: c.gov, paid, note: '', got: [], chat: [], rating: 0, comment: '' };
      reqs.unshift(rq); if (!apr) invs.unshift({ no: 'INV-2026-' + String(452 + reqs.length - 9).padStart(4, '0'), date: P.iso(0), items: svcName(s.id) + (ids.length > 1 ? ' ×' + ids.length : ''), fee: rq.fee, gov: rq.gov, status: paid ? 'paid' : 'unpaid' });
      if (!apr && W.pay === 'wallet') { S.wallet -= c.total; S.tx.unshift({ d: P.iso(0), t: { en: svcName(s.id), ar: svcName(s.id) }, a: -c.total }); }
      W.done = { ref, total: c.total, paid, eta: rq.eta, apr }; if (apr) approvals.unshift({ id: 'p' + (approvals.length + 1), t: { en: 'Request ' + ref + ': ' + svcName(s.id), ar: 'الطلب ' + ref + ': ' + svcName(s.id) }, by: 'Hamad Al-Kuwari', byAr: 'حمد الكواري', amt: c.total, need: 'Manager', status: 'pending', reqRef: ref }); W.step = 5; toast(L('Request ' + ref + ' created', 'تم إنشاء الطلب ' + ref)); window.scrollTo(0, 0); refresh(); return;
    }
    W.step++; window.scrollTo(0, 0); paint();
  }

  /* ---------- actions ---------- */
  const reqOf = (el) => reqs.find((r) => r.ref === el.dataset.ref);
  const list0 = () => { const l = $('#svclist'); if (l) l.innerHTML = svcListHtml(); };
  const modalOpen = () => layers.length && layers[layers.length - 1]._kind === 'md';
  const ACT = {
    close: () => closeLayer(),
    'rd-up': (el) => V.uploadDialog(el.dataset.id), 'rd-group': (el) => { S.rdGroup = el.dataset.g; refresh(); }, 'rd-f': (el) => { S.rdF = el.dataset.f; refresh(); }, 'upd-f': (el) => { S.updF = el.dataset.f; refresh(); }, 'upd-open': (el) => go('#/updates/' + el.dataset.id), 'upd-read-all': () => { UPDATES.forEach((u) => { u.read = true; }); toast(L('All updates marked as read', 'تم تحديد كل التحديثات كمقروءة')); refresh(); },
    'reset-demo': () => { try { sessionStorage.removeItem(SS); } catch (e) { /* ignore */ } location.reload(); },
    new: () => go('#/requests/new'),
    'co-pick': () => closeMenus(), 'co-add': () => toast(L('Multi-company accounts are coming soon', 'الحسابات متعددة الشركات قريباً'), 'warn'),
    help: () => toast(L('Opening WhatsApp with support (demo)', 'فتح واتساب مع الدعم (تجريبي)')), signout: () => toast(L('Sign out is disabled in the demo', 'تسجيل الخروج معطّل في العرض التجريبي'), 'warn'),
    'read-all': () => { P.notifications.forEach((n) => S.notifRead.add(n.id)); renderBell(); toast(L('All notifications marked as read', 'تم تحديد كل الإشعارات كمقروءة')); },
    'read-one': (el) => { S.notifRead.add(el.dataset.id); renderBell(); },
    'rd-pop': (el) => rdPop(el), remind: () => { closeRdPop(); toast(L('Reminder set 30 days before', 'تم ضبط تذكير قبل 30 يوماً')); },
    'cal-go': () => go('#/renewals'), 'cal-day': (el) => { S.calSel = S.calSel === +el.dataset.d ? null : +el.dataset.d; refresh(); }, 'cal-all': () => { S.calSel = null; refresh(); },
    'cal-prev': () => { S.cal.setMonth(S.cal.getMonth() - 1); S.calSel = null; refresh(); }, 'cal-next': () => { S.cal.setMonth(S.cal.getMonth() + 1); S.calSel = null; refresh(); }, 'cal-today': () => { S.cal = new Date(); S.cal.setDate(1); S.calSel = null; refresh(); },
    ics: (...a) => V.icsExport(...a),
    'bulk-renew': () => { const ids = emps.filter((e) => minDays(e) <= 30 && e.status !== 'new').map((e) => e.id); go('#/requests/new?svc=rp-renew&emp=' + ids.join(',')); },
    'add-emp': (...a) => V.addEmpDialog(...a), import: (...a) => V.importDialog(...a), 'ocr-sample': () => V.runOcr(), 'csv-sample': () => V.csvPreview(V.CSV_SAMPLE), 'csv-template': () => { download('proqatar-employees-template.csv', 'name,qid,nationality,title,qid_expiry\n', 'text/csv'); toast(L('Template downloaded', 'تم تنزيل القالب')); }, 'csv-go': (...a) => V.csvImport(...a),
    'open-req': (el) => go('#/requests/' + el.dataset.ref), 'open-emp': (el) => go('#/employees/' + el.dataset.id),
    'req-f': (el) => { S.reqF = el.dataset.f; refresh(); },
    receipt: () => toast(L('Government receipt downloaded (sample)', 'تم تنزيل إيصال الجهة الحكومية (تجريبي)')),
    'pay-req': (el) => { const r = reqOf(el); V.payDialog(reqTotal(r), r.ref + ' · ' + svcName(r.svc), () => { r.paid = true; const v = invs.find((x) => x.items.indexOf(whoName(r).split(' ')[0]) >= 0 && x.status === 'unpaid'); if (v) v.status = 'paid'; }); },
    rate: (el) => { const r = reqOf(el); r.rating = +el.dataset.v; repaintDrawer(); },
    fav: (el) => { const id = el.dataset.id; if (S.fav.has(id)) S.fav.delete(id); else S.fav.add(id); toast(S.fav.has(id) ? L('Added to favourites', 'أُضيفت إلى المفضلة') : L('Removed from favourites', 'أُزيلت من المفضلة')); refresh(); },
    'wiz-go': (el) => { W.step = +el.dataset.i; W.err = ''; paint(); }, 'wiz-back': () => { W.step = Math.max(0, W.step - 1); W.err = ''; paint(); }, 'wiz-next': wizNext,
    'wiz-cat': (el) => { W.cat = el.dataset.c; refresh(); }, 'wiz-pop': () => { W.pop = !W.pop; refresh(); }, 'wiz-az': () => { W.az = !W.az; refresh(); }, 'wiz-clear': () => { W.q = ''; W.auth = ''; W.pop = false; W.dur = 0; W.cat = 'all'; refresh(); },
    'wiz-svc': (el) => { W.mode = 'svc'; W.svc = el.dataset.id; W.bundle = null; refresh(); }, 'wiz-bundle': (el) => { W.mode = 'bundle'; W.bundle = el.dataset.id; W.svc = null; refresh(); },
    'wiz-all': (el) => { W.emps = new Set(el.dataset.v === '1' ? emps.map((e) => e.id) : []); paint(); }, 'wiz-exp': () => { W.emps = new Set(emps.filter((e) => minDays(e) <= 90 && e.status !== 'new').map((e) => e.id)); paint(); },
    'wiz-again': () => { initWiz({}); S.wizSig = location.hash; window.scrollTo(0, 0); paint(); },
    topup: (...a) => V.topupDialog(...a), 'tup-set': (el) => { const f = $('#tup'); f.elements.a.value = el.dataset.v; $$('[data-act="tup-set"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); },
    'pay-inv': (el) => { const v = invs.find((x) => x.no === el.dataset.no); if (modalOpen()) closeLayer(layers[layers.length - 1], true); V.payDialog(v.fee + v.gov, v.no, () => { v.status = 'paid'; }); },
    'pay-go': () => { const m = ($('input[name="pm"]:checked') || {}).value || 'card'; closeLayer(null, true); const cb = S.payCb; S.payCb = null; if (cb) cb(m); },
    'inv-open': (el) => V.invDialog(invs.find((x) => x.no === el.dataset.no)),
    'inv-csv': () => { download('proqatar-invoices.csv', 'invoice,date,description,our_fee,government_fee,total,status\n' + invs.map((v) => [v.no, v.date, csvEsc(v.items), v.fee, v.gov, v.fee + v.gov, v.status].join(',')).join('\n'), 'text/csv'); toast(L('Invoices exported', 'تم تصدير الفواتير')); },
    thread: (el) => { S.thread = el.dataset.k; refresh(); }, qr: (el) => V.sendChat(el.dataset.t), 'chat-att': () => V.sendChat(null, 'QID-scan.pdf'),
    'rep-csv': () => { const d = V.repData(); download('proqatar-cost-per-employee.csv', 'employee,cost_ytd_qar\n' + d.cost.map((c) => csvEsc(c.e.name) + ',' + c.v).join('\n'), 'text/csv'); toast(L('Report exported', 'تم تصدير التقرير')); }, print: () => window.print(),
    'ap-ok': (el) => { const a = approvals.find((x) => x.id === el.dataset.id); a.status = 'approved'; if (a.reqRef) { const q = reqs.find((x) => x.ref === a.reqRef); if (q) { q.status = 'in-progress'; invs.unshift({ no: 'INV-2026-' + String(452 + reqs.length - 9).padStart(4, '0'), date: P.iso(0), items: svcName(q.svc), fee: q.fee, gov: q.gov, status: 'unpaid' }); } } toast(L('Approved. ' + a.by + ' is notified.', 'تم الاعتماد. أُبلغ ' + a.byAr + '.')); refresh(); }, 'ap-no': (el) => V.rejectDialog(approvals.find((x) => x.id === el.dataset.id)), invite: (...a) => V.inviteDialog(...a),
    'set-tab': (el) => { S.setTab = el.dataset.t; refresh(); }, lang: (el) => I.set(el.dataset.l),
    toast: (el) => toast(el.dataset.m), copy: (el) => { try { navigator.clipboard.writeText(el.dataset.v); } catch (e) { /* ignore */ } toast(L('Link copied', 'تم نسخ الرابط')); },
    selflink: (el) => V.selfLinkDialog(empById(el.dataset.id)),
    'doc-view': (el) => { const d = docs.find((x) => x.id === el.dataset.id); modal(trF('docs', d.name), '<div class="paper" style="min-height:260px;display:grid;place-items:center;text-align:center"><div>' + ic('stamp', 44) + '<h3 style="margin-top:10px;font-size:18px">' + esc(trF('docs', d.name)) + '</h3><p class="muted small">' + L('Preview (sample). Expires ', 'معاينة (تجريبية). تنتهي ') + D(d.expiry) + '</p></div></div>', '<button class="btn primary" data-act="close">' + L('Close', 'إغلاق') + '</button>'); },
    'doc-dl': () => toast(L('Document downloaded (sample)', 'تم تنزيل المستند (تجريبي)')), 'doc-up': (...a) => V.docUpDialog(...a), sign: (el) => V.signDialog(auths.find((x) => x.id === el.dataset.id)),
    'emp-f': (el) => { S.empF = el.dataset.f; refresh(); }, 'emp-sort': (el) => { S.empSort = el.dataset.k; V.paintEmp(); },
    sel: (el) => { if (el.checked) S.sel.add(el.dataset.id); else S.sel.delete(el.dataset.id); V.paintEmp(); }, 'sel-all': (el) => { V.empRows().forEach((e) => { if (el.checked) S.sel.add(e.id); else S.sel.delete(e.id); }); V.paintEmp(); }, 'sel-clear': () => { S.sel.clear(); V.paintEmp(); },
    'bulk-qid': () => go('#/requests/new?svc=rp-renew&emp=' + [...S.sel].join(',')), 'bulk-hc': () => go('#/requests/new?svc=hc-renew&emp=' + [...S.sel].join(',')), 'bulk-pack': () => go('#/requests/new?bundle=renew-emp&emp=' + [...S.sel].join(',')),
    'jr-tab': (el) => { S.jr.tab = el.dataset.t; refresh(); }, 'jr-phase': (el) => { S.jr[el.dataset.k] = +el.dataset.i; refresh(); },
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]'); if (!t || t.tagName === 'INPUT') return;
    const fn = ACT[t.dataset.act]; if (!fn) return; if (t.tagName !== 'A') e.preventDefault();
    if (t.closest('label')) return; fn(t, e);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.tr-click')) { e.preventDefault(); e.target.click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('label[tabindex]')) { e.preventDefault(); const i = $('input', e.target); if (i) i.click(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.matches) return;
    if (t.matches('input[data-act="sel"], input[data-act="sel-all"]')) return ACT[t.dataset.act](t);
    if (t.matches('input[data-act="notif"]')) { NOTIF.on[t.dataset.k] = t.checked ? 1 : 0; toast(L('Alert preference saved', 'تم حفظ تفضيل التنبيه')); return; }
    if (t.matches('input[data-act="toast-sw"]')) { toast(L('Setting saved', 'تم حفظ الإعداد')); return; }
    if (t.id === 'empdept') { S.empDept = t.value; V.paintEmp(); return; }
    const w = t.dataset.w;
    if (w === 'auth') { W.auth = t.value; list0(); } else if (w === 'dur') { W.dur = +t.value; list0(); } else if (w === 'emp') { if (t.checked) W.emps.add(t.value); else W.emps.delete(t.value); W.err = ''; refresh(); }
    else if (w === 'pay') { W.pay = t.value; refresh(); } else if (w === 'route') { W.route = t.value; refresh(); } else if (w === 'hnat') W.hire.nat = t.value;
    else if (w === 'doc') { const f = t.files[0]; if (f) { W.got[t.dataset.k] = f.name; refresh(); toast(L('Uploaded ', 'تم رفع ') + f.name); } }
    else if (t.dataset.up) { const [ref, i] = t.dataset.up.split(':'), f = t.files[0]; if (f) uploaded(ref, i, f.name); }
    else if (t.dataset.ocr !== undefined) { if (t.files[0]) V.runOcr(t.files[0].name); }
    else if (t.dataset.csv !== undefined) { const f = t.files[0]; if (f) { const rd = new FileReader(); rd.onload = () => V.csvPreview(String(rd.result)); rd.readAsText(f); } }
    else if (t.dataset.docfile !== undefined) { const f = t.files[0]; if (f) $('#docfn').textContent = f.name; }
  });
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t.matches) return;
    if (t.id === 'reqq') { S.reqQ = t.value; $('#reqtbl').innerHTML = reqTable(); return; }
    if (t.id === 'empq') { S.empQ = t.value; V.paintEmp(); return; }
    if (t.name === 'sig' && $('#sigprev')) { $('#sigprev').textContent = t.value; return; }
    if (t.classList && t.classList.contains('invalid')) fieldErr(t, '');
    const w = t.dataset.w; if (!w) return;
    if (w === 'q') { W.q = t.value; list0(); } else if (w === 'hn') W.hire.n = t.value; else if (w === 'hj') W.hire.j = t.value; else if (w === 'units') W.units = Math.max(0, +t.value || 0);
    else if (w === 'cn') W.card.n = t.value; else if (w === 'ce') W.card.e = t.value; else if (w === 'cc') W.card.c = t.value;
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); const k = f.dataset.form;
    if (k === 'req-chat') { const r = reqOf(f), m = f.elements.m.value.trim(); if (!m) return; r.chat = r.chat.length ? r.chat : (r.note ? [{ me: 0, t: noteOf(r) }] : []); r.chat.push({ me: 1, t: m }); r.typing = true; repaintDrawer(); setTimeout(() => { r.typing = false; r.chat.push({ me: 0, t: L('Thanks, noted. I will update this request today.', 'شكراً، تم. سأحدّث هذا الطلب اليوم.') }); if (S.drawerId === 'r:' + r.ref) repaintDrawer(); }, 1300); }
    else if (k === 'rate') { const r = reqOf(f); if (!r.rating) { toast(L('Pick a star rating first', 'اختر عدد النجوم أولاً'), 'warn'); return; } r.rated = true; r.comment = f.elements.c.value; toast(L('Thank you for rating ' + r.ref, 'شكراً لتقييم ' + r.ref)); repaintDrawer(); }
    else if (k === 'add-emp') V.saveEmp(f);
    else if (k === 'sign') { if (!checkForm(f, { sig: { req: 1, re: /.{3,}/, msg: L('Type your full name', 'اكتب اسمك الكامل') } })) return; if (!f.elements.agree.checked) { toast(L('Please tick the agreement box', 'يرجى تأكيد الموافقة'), 'warn'); return; } const a = auths.find((x) => x.id === f.dataset.id); a.status = 'signed'; a.date = P.iso(0); closeLayer(); toast(L('Signed. ProQatar can now act for you.', 'تم التوقيع. يمكن لبرو قطر التصرّف نيابةً عنك.')); refresh(); }
    else if (k === 'doc-up') { if (!checkForm(f, { x: { req: 1 } })) return; docs.push({ id: 'd' + (docs.length + 1), name: f.elements.t.value, kind: 'company', expiry: f.elements.x.value, status: 'valid' }); closeLayer(); toast(L('Document saved to the vault', 'تم حفظ المستند في الخزنة')); refresh(); }
    else if (k === 'topup') { if (!checkForm(f, { a: { req: 1, re: /^\d{3,6}$/, msg: L('Enter an amount from 100 up', 'أدخل مبلغاً من 100 فأكثر') } })) return; const a = +f.elements.a.value; S.wallet += a; S.tx.unshift({ d: P.iso(0), t: { en: 'Top-up', ar: 'تعبئة' }, a }); closeLayer(); toast(L('Wallet topped up with ' + M(a), 'تمت تعبئة المحفظة بمبلغ ' + M(a))); refresh(); }
    else if (k === 'chat') { const m = f.elements.m.value.trim(); if (m) V.sendChat(m); }
    else if (k === 'invite') { if (!checkForm(f, { mail: { req: 1, re: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: L('Enter a valid e-mail', 'أدخل بريداً صحيحاً') } })) return; closeLayer(); toast(L('Invitation sent to ' + f.elements.mail.value, 'أُرسلت الدعوة إلى ' + f.elements.mail.value)); }
    else if (k === 'reject') { if (!checkForm(f, { r: { req: 1 } })) return; const a = approvals.find((x) => x.id === f.dataset.id); a.status = 'rejected'; a.reason = f.elements.r.value; if (a.reqRef) { const q = reqs.find((x) => x.ref === a.reqRef); if (q) { q.status = 'on-hold'; q.note = a.reason; } } closeLayer(); toast(L('Rejected. The reason was sent.', 'تم الرفض. أُرسل السبب.')); refresh(); }
    else if (k === 'profile') { if (!checkForm(f, { en: { req: 1 }, cr: { req: 1, re: /^\d{4,10}$/, msg: L('Digits only', 'أرقام فقط') }, mail: { req: 1, re: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: L('Enter a valid e-mail', 'أدخل بريداً صحيحاً') } })) return; toast(L('Company profile saved', 'تم حفظ ملف الشركة')); }
  });

  /* ---------- app switcher and boot ---------- */
  function renderApps() {
    const it = (href, icon, t, sub, cur) => '<a class="pm-item" href="' + href + '"' + (cur ? ' aria-current="true"' : '') + ' style="align-items:center"><span class="ni-dot ' + (cur ? 'ok' : 'info') + '">' + ic(icon, 17) + '</span><span class="grow"><p><b>' + t + '</b></p><small>' + sub + '</small></span>' + (cur ? ic('check', 16) : '') + '</a>';
    $('#appspop').innerHTML = '<div class="ph2"><span>' + L('One account, every view', 'حساب واحد، كل المنصة') + '</span></div>' + it('client.html', 'building', L('Company dashboard', 'لوحة الشركة'), L('You are here', 'أنت هنا'), 1) + it('personal.html', 'user', L('My personal view', 'عرضي الشخصي'), L('Individual mini dashboard', 'لوحة الأفراد المصغّرة')) + it('admin.html', 'shield', L('Staff console', 'لوحة الموظفين'), L('ProQatar team only (demo)', 'لفريق برو قطر فقط (تجريبي)')) + it('index.html', 'home', L('Public website', 'الموقع العام'), L('Services, pricing, tracking', 'الخدمات والأسعار والتتبّع'));
    $('#appl').textContent = L('Company', 'الشركة');
  }
  let booted = false;
  function rerender() { closeAllLayers(); S.drawerId = null; S.drawerEl = null; renderShell(); renderApps(); route(true); }
  function boot() { if (booted) return; booted = true; if (restore()) setTimeout(() => toast(L('Your demo session was restored. Use "Reset demo data" at the bottom to start over.', 'تمت استعادة جلستك التجريبية. استخدم "إعادة ضبط البيانات التجريبية" أسفل الصفحة للبدء من جديد.')), 600); renderShell(); renderApps(); route(true); }
  I.onChange(() => { if (!booted) boot(); else rerender(); });
  window.addEventListener('hashchange', () => route());
  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
  window.__PQ = { UPDATES, REQDOCS, rdName, rdOpen, updUnread, kpi, renderShell, drawerClosed, P, I, $, $$, ic, icm, isAr, L, esc, N, M, D, dl, loc, bundleOf, svc, svcName, docNm, dword, whenTxt, tone, urg, dchip, initials, avatar, AR, trF, nm, empById, off, offName, govFee, perEmp, emps, reqs, invs, docs, auths, S, approvals, team, ROLES, threads, unreadMsgs, toast, openLayer, closeLayer, head, modal, checkForm, fieldErr, KINDS, radarItems, itemName, itemShort, statusChip, csvEsc, download, go, reqTotal, nxRow, refresh, paint, repaintDrawer, VIEWS, SAMPLE_MONTHS, SAMPLE_COST, NOTIF, minDays, closeMenus, WBUNDLES, noteOf, whoName, needAction, svcRow, APPROVAL_LIMIT, V };
})();
