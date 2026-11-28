/* Demo data for the PRO services designs. Everything here is made up: names, numbers, fees and companies are placeholders.
   Dates are relative to today so expiry warnings always look current. Load with <script src="assets/data.js"></script>. */
(function () {
  const DAY = 86400000;
  const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
  const daysLeft = (dateStr) => Math.round((new Date(dateStr + "T00:00:00") - new Date(new Date().toISOString().slice(0, 10) + "T00:00:00")) / DAY);

  const brand = {
    name: "ProQatar", // placeholder brand: replace with the real one
    tagline: { en: "Every government service for your business, handled.", ar: "كل الخدمات الحكومية لأعمالك، نتولاها عنك." },
    phone: "+974 4400 0000", whatsapp: "+974 5500 0000", email: "hello@proqatar.example", address: { en: "West Bay, Doha, Qatar", ar: "الخليج الغربي، الدوحة، قطر" },
    disclaimer: {
      en: "ProQatar is a private PRO service provider. It is not a government entity and is not affiliated with any ministry. Government fees are paid at cost, with receipts.",
      ar: "برو قطر مزوّد خاص لخدمات المعقّبين، وليست جهة حكومية ولا تتبع أي وزارة. تُسدَّد الرسوم الحكومية بالتكلفة الفعلية مع الإيصالات.",
    },
  };

  const authorities = {
    MOCI: { en: "Ministry of Commerce and Industry", ar: "وزارة التجارة والصناعة" },
    MOL: { en: "Ministry of Labour", ar: "وزارة العمل" },
    MOI: { en: "Ministry of Interior", ar: "وزارة الداخلية" },
    MOPH: { en: "Ministry of Public Health", ar: "وزارة الصحة العامة" },
    MOFA: { en: "Ministry of Foreign Affairs", ar: "وزارة الخارجية" },
    GTA: { en: "General Tax Authority", ar: "الهيئة العامة للضرائب" },
    MOM: { en: "Ministry of Municipality", ar: "وزارة البلدية" },
    QFC: { en: "Qatar Financial Centre", ar: "مركز قطر للمال" },
    QCC: { en: "Qatar Chamber", ar: "غرفة قطر" },
  };

  const categories = [
    { id: "company", en: "Company setup and licences", ar: "تأسيس الشركات والتراخيص", icon: "building" },
    { id: "labour", en: "Labour and employment", ar: "العمل والتوظيف", icon: "briefcase" },
    { id: "residence", en: "Residence and visas", ar: "الإقامة والتأشيرات", icon: "id" },
    { id: "health", en: "Health cards and medical", ar: "البطاقة الصحية والفحص الطبي", icon: "heart" },
    { id: "documents", en: "Documents and attestation", ar: "المستندات والتصديق", icon: "stamp" },
    { id: "personal", en: "Driving and vehicles", ar: "الرخص والمركبات", icon: "car" },
  ];

  // Indicative timings and sample fees only. "fee" = our service fee in QAR (sample); government fees are charged at cost.
  const services = [
    { id: "cr-new", cat: "company", en: "New commercial registration (CR)", ar: "سجل تجاري جديد", auth: "MOCI", days: [3, 7], fee: 1500, co: true, pe: false, popular: true, docs: ["Owner passport and QID", "Lease contract", "Trade name approval", "Activity details"] },
    { id: "trade-name", cat: "company", en: "Trade name reservation", ar: "حجز اسم تجاري", auth: "MOCI", days: [1, 2], fee: 250, co: true, pe: false, docs: ["Owner QID", "Three name options"] },
    { id: "cl-renew", cat: "company", en: "Commercial licence renewal", ar: "تجديد الرخصة التجارية", auth: "MOCI", days: [2, 5], fee: 450, co: true, pe: false, popular: true, docs: ["Current licence", "Lease contract", "Establishment card"] },
    { id: "cr-amend", cat: "company", en: "Amend CR (activity, partner, address)", ar: "تعديل السجل التجاري", auth: "MOCI", days: [3, 8], fee: 700, co: true, pe: false, docs: ["Current CR", "Amendment details", "Partner IDs"] },
    { id: "est-card", cat: "company", en: "Establishment card issue / renewal", ar: "بطاقة المنشأة", auth: "MOI", days: [2, 4], fee: 400, co: true, pe: false, popular: true, docs: ["CR and licence", "Authorised signatory QID"] },
    { id: "tax-card", cat: "company", en: "Tax card registration", ar: "البطاقة الضريبية", auth: "GTA", days: [3, 6], fee: 600, co: true, pe: false, docs: ["CR", "Establishment card", "Financial details"] },
    { id: "chamber", cat: "company", en: "Qatar Chamber membership", ar: "عضوية غرفة قطر", auth: "QCC", days: [1, 3], fee: 300, co: true, pe: false, docs: ["CR", "Licence"] },
    { id: "municipal", cat: "company", en: "Municipal and civil defence approvals", ar: "موافقات البلدية والدفاع المدني", auth: "MOM", days: [5, 14], fee: 900, co: true, pe: false, docs: ["Floor plan", "Lease contract", "Activity details"] },
    { id: "qfc", cat: "company", en: "QFC company set-up support", ar: "دعم تأسيس شركة في مركز قطر للمال", auth: "QFC", days: [10, 30], fee: 4500, co: true, pe: false, docs: ["Shareholder documents", "Business plan", "Office details"] },

    { id: "work-visa", cat: "labour", en: "New employee work visa", ar: "تأشيرة عمل لموظف جديد", auth: "MOL", days: [7, 21], fee: 650, co: true, pe: false, popular: true, docs: ["Signed contract", "Passport copy", "Photo", "Establishment card"] },
    { id: "contract-auth", cat: "labour", en: "Employment contract authentication", ar: "توثيق عقد العمل", auth: "MOL", days: [1, 3], fee: 120, co: true, pe: false, docs: ["Contract", "Employee QID"] },
    { id: "transfer", cat: "labour", en: "Change of employer (transfer)", ar: "نقل كفالة / تغيير صاحب العمل", auth: "MOL", days: [5, 12], fee: 500, co: true, pe: false, docs: ["New contract", "Employee QID", "Establishment card"] },
    { id: "wps", cat: "labour", en: "Wage Protection System file support", ar: "دعم ملف نظام حماية الأجور", auth: "MOL", days: [1, 2], fee: 200, co: true, pe: false, docs: ["Payroll sheet", "Bank details"] },

    { id: "rp-new", cat: "residence", en: "Residence permit (QID) issue", ar: "إصدار الإقامة (بطاقة الهوية)", auth: "MOI", days: [5, 10], fee: 350, co: true, pe: true, popular: true, docs: ["Entry stamp", "Medical result", "Passport", "Photo"] },
    { id: "rp-renew", cat: "residence", en: "Residence permit (QID) renewal", ar: "تجديد الإقامة (بطاقة الهوية)", auth: "MOI", days: [2, 5], fee: 250, co: true, pe: true, popular: true, docs: ["Current QID", "Passport", "Health card"] },
    { id: "family-visa", cat: "residence", en: "Family residence visa", ar: "تأشيرة إقامة عائلية", auth: "MOI", days: [7, 20], fee: 600, co: false, pe: true, docs: ["Sponsor QID and salary certificate", "Marriage or birth certificate (attested)", "Passports"] },
    { id: "visit-visa", cat: "residence", en: "Business or visit visa", ar: "تأشيرة زيارة أو عمل", auth: "MOI", days: [2, 5], fee: 300, co: true, pe: true, docs: ["Passport copy", "Invitation letter"] },

    { id: "health-card", cat: "health", en: "Health card issue / renewal", ar: "إصدار / تجديد البطاقة الصحية", auth: "MOPH", days: [1, 3], fee: 150, co: true, pe: true, popular: true, docs: ["QID", "Photo"] },
    { id: "medical", cat: "health", en: "Medical fitness test booking", ar: "حجز الفحص الطبي", auth: "MOPH", days: [1, 3], fee: 200, co: true, pe: true, docs: ["Passport", "Entry stamp"] },

    { id: "attest", cat: "documents", en: "Document attestation", ar: "تصديق المستندات", auth: "MOFA", days: [2, 6], fee: 180, co: true, pe: true, docs: ["Original document", "Passport copy"] },
    { id: "translate", cat: "documents", en: "Legal translation", ar: "ترجمة قانونية", auth: "MOFA", days: [1, 3], fee: 120, co: true, pe: true, docs: ["Document to translate"] },
    { id: "poa", cat: "documents", en: "Power of attorney and sponsorship papers", ar: "وكالة وأوراق الكفالة", auth: "MOFA", days: [1, 3], fee: 220, co: true, pe: true, docs: ["Applicant QID", "Draft text"] },

    { id: "dl", cat: "personal", en: "Driving licence issue / renewal", ar: "إصدار / تجديد رخصة القيادة", auth: "MOI", days: [2, 7], fee: 300, co: false, pe: true, docs: ["QID", "Eye test", "Photo"] },
    { id: "veh-reg", cat: "personal", en: "Vehicle registration (Istimara) renewal", ar: "تجديد استمارة المركبة", auth: "MOI", days: [1, 2], fee: 150, co: true, pe: true, docs: ["Istimara", "Insurance", "Inspection"] },
  ];

  const stages = [
    { id: 1, en: "Request received", ar: "تم استلام الطلب" },
    { id: 2, en: "Documents check", ar: "مراجعة المستندات" },
    { id: 3, en: "Submitted to authority", ar: "تم التقديم للجهة" },
    { id: 4, en: "In process at authority", ar: "قيد المعالجة" },
    { id: 5, en: "Approved and ready", ar: "جاهز ومعتمد" },
    { id: 6, en: "Delivered and closed", ar: "تم التسليم" },
  ];
  // status values: needs-docs | in-progress | waiting | ready | done | on-hold
  const statuses = {
    "needs-docs": { en: "Documents needed", ar: "مطلوب مستندات", tone: "warn" },
    "in-progress": { en: "In progress", ar: "قيد التنفيذ", tone: "info" },
    waiting: { en: "Waiting for authority", ar: "بانتظار الجهة", tone: "info" },
    ready: { en: "Ready for collection", ar: "جاهز للاستلام", tone: "ok" },
    done: { en: "Completed", ar: "مكتمل", tone: "ok" },
    "on-hold": { en: "On hold", ar: "معلّق", tone: "bad" },
  };

  const officers = [
    { id: "o1", name: "Fatima Al-Mansouri", ar: "فاطمة المنصوري", initials: "FM", role: { en: "Senior PRO officer", ar: "معقّب أول" }, hue: 340 },
    { id: "o2", name: "Omar Haddad", ar: "عمر حداد", initials: "OH", role: { en: "PRO officer", ar: "معقّب" }, hue: 210 },
    { id: "o3", name: "Priya Nair", ar: "بريا ناير", initials: "PN", role: { en: "Labour specialist", ar: "أخصائية العمل" }, hue: 150 },
    { id: "o4", name: "Khalid Al-Sulaiti", ar: "خالد السليطي", initials: "KS", role: { en: "Licensing specialist", ar: "أخصائي التراخيص" }, hue: 30 },
    { id: "o5", name: "Mariam Yousef", ar: "مريم يوسف", initials: "MY", role: { en: "Customer care", ar: "خدمة العملاء" }, hue: 270 },
  ];

  // The demo client company shown in the company dashboard.
  const company = {
    id: "c-001", name: "Demo Trading W.L.L.", ar: "ديمو للتجارة ذ.م.م", plan: "business-care", officer: "o1", since: iso(-420),
    cr: { no: "123456", expiry: iso(94) }, licence: { no: "L-778120", expiry: iso(41) }, establishment: { no: "E-224411", expiry: iso(212) },
    tax: { no: "T-90551", expiry: iso(310) }, chamber: { no: "QC-30981", expiry: iso(18) },
    contact: { name: "Hamad Al-Kuwari", ar: "حمد الكواري", role: "Managing director", phone: "+974 5555 0123", email: "hamad@demo-trading.example" },
    address: { en: "Building 14, Street 230, Industrial Area, Doha", ar: "مبنى 14، شارع 230، المنطقة الصناعية، الدوحة" },
    compliance: 82, wallet: 4250, walletCurrency: "QAR",
  };

  // Employees of the demo company. QID/passport numbers are fake and partly masked.
  const emp = (id, name, ar, title, nat, dept, qid, qidExp, ppExp, hcExp, wp, status, phone) =>
    ({ id, name, ar, title, nat, dept, qid, qidExpiry: iso(qidExp), passportExpiry: iso(ppExp), healthExpiry: iso(hcExp), workPermit: wp, status, phone });
  const employees = [
    emp("e01", "Ahmed Ibrahim", "أحمد إبراهيم", "Operations manager", "Egypt", "Operations", "2840•••••12", 9, 640, 31, "valid", "active", "+974 5512 0001"),
    emp("e02", "Sanjay Kumar", "سانجاي كومار", "Warehouse supervisor", "India", "Logistics", "2851•••••07", 58, 410, 58, "valid", "active", "+974 5512 0002"),
    emp("e03", "Maria Santos", "ماريا سانتوس", "Accountant", "Philippines", "Finance", "2863•••••44", 127, 902, 127, "valid", "active", "+974 5512 0003"),
    emp("e04", "Rahim Uddin", "رحيم الدين", "Driver", "Bangladesh", "Logistics", "2870•••••31", -6, 330, -6, "expired", "action", "+974 5512 0004"),
    emp("e05", "Nasser Al-Thani", "ناصر آل ثاني", "Sales executive", "Qatar", "Sales", "2910•••••88", 1400, 1500, 900, "valid", "active", "+974 5512 0005"),
    emp("e06", "Joseph Mathew", "جوزيف ماثيو", "Site engineer", "India", "Projects", "2845•••••63", 23, 260, 23, "valid", "active", "+974 5512 0006"),
    emp("e07", "Layla Hassan", "ليلى حسن", "HR coordinator", "Jordan", "HR", "2879•••••15", 301, 1100, 301, "valid", "active", "+974 5512 0007"),
    emp("e08", "Ali Raza", "علي رضا", "Technician", "Pakistan", "Operations", "2866•••••52", 74, 120, 74, "valid", "active", "+974 5512 0008"),
    emp("e09", "Grace Wanjiru", "غريس وانجيرو", "Receptionist", "Kenya", "Admin", "2881•••••29", 188, 750, 188, "valid", "active", "+974 5512 0009"),
    emp("e10", "Tariq Mahmoud", "طارق محمود", "Procurement officer", "Egypt", "Procurement", "2858•••••70", 15, 530, 15, "valid", "active", "+974 5512 0010"),
    emp("e11", "Dinesh Perera", "دينيش بيريرا", "Warehouse assistant", "Sri Lanka", "Logistics", "2874•••••96", 240, 610, 240, "pending", "new", "+974 5512 0011"),
    emp("e12", "Yusuf Demir", "يوسف دمير", "Marketing specialist", "Turkey", "Sales", "2886•••••38", 366, 880, 366, "valid", "active", "+974 5512 0012"),
  ];

  // Requests of the demo company. stage 1..6, status from `statuses`. `by` is the officer id.
  const req = (id, ref, svc, who, stage, status, opened, eta, by, fee, gov, paid, note) =>
    ({ id, ref, svc, who, stage, status, opened: iso(-opened), eta: iso(eta), by, fee, gov, paid, note });
  const requests = [
    req("r01", "PQ-24817", "rp-renew", "e04", 2, "needs-docs", 2, 5, "o2", 250, 300, false, "Passport copy is blurred. Please upload a clear photo."),
    req("r02", "PQ-24790", "work-visa", "e11", 4, "waiting", 9, 6, "o3", 650, 500, true, "Approved by the labour office, waiting for the visa slip."),
    req("r03", "PQ-24771", "cl-renew", "company", 3, "in-progress", 5, 3, "o4", 450, 2000, true, "Submitted. The inspector visit is not needed."),
    req("r04", "PQ-24755", "hc-new", "e06", 5, "ready", 4, 0, "o2", 150, 100, true, "Card is ready. Delivery to your office tomorrow morning."),
    req("r05", "PQ-24702", "rp-renew", "e10", 4, "waiting", 6, 2, "o2", 250, 300, true, ""),
    req("r06", "PQ-24688", "chamber-renew", "company", 2, "needs-docs", 3, 4, "o4", 300, 1500, false, "We need the signed membership form."),
    req("r07", "PQ-24610", "transfer", "e08", 6, "done", 18, -3, "o3", 500, 0, true, ""),
    req("r08", "PQ-24577", "contract-auth", "e12", 6, "done", 22, -12, "o3", 120, 50, true, ""),
    req("r09", "PQ-24832", "rp-renew", "e01", 1, "in-progress", 0, 6, "o2", 250, 300, false, "Request received today. We will start with the document check."),
  ];

  const invoices = [
    { no: "INV-2026-0451", date: iso(-2), items: "Residence renewal (Rahim Uddin)", fee: 250, gov: 300, status: "unpaid" },
    { no: "INV-2026-0447", date: iso(-9), items: "Work visa (Dinesh Perera)", fee: 650, gov: 500, status: "paid" },
    { no: "INV-2026-0440", date: iso(-5), items: "Commercial licence renewal", fee: 450, gov: 2000, status: "paid" },
    { no: "INV-2026-0432", date: iso(-4), items: "Health card (Joseph Mathew)", fee: 150, gov: 100, status: "paid" },
    { no: "INV-2026-0419", date: iso(-18), items: "Employer transfer (Ali Raza)", fee: 500, gov: 0, status: "paid" },
    { no: "INV-2026-0402", date: iso(-22), items: "Contract authentication (Yusuf Demir)", fee: 120, gov: 50, status: "paid" },
  ];

  const documents = [
    { id: "d1", name: "Commercial registration", kind: "company", expiry: company.cr.expiry, status: "valid" },
    { id: "d2", name: "Commercial licence", kind: "company", expiry: company.licence.expiry, status: "expiring" },
    { id: "d3", name: "Establishment card", kind: "company", expiry: company.establishment.expiry, status: "valid" },
    { id: "d4", name: "Tax card", kind: "company", expiry: company.tax.expiry, status: "valid" },
    { id: "d5", name: "Qatar Chamber certificate", kind: "company", expiry: company.chamber.expiry, status: "expiring" },
    { id: "d6", name: "Lease contract", kind: "company", expiry: iso(150), status: "valid" },
    { id: "d7", name: "Authorised signatory QID", kind: "company", expiry: iso(310), status: "valid" },
    { id: "d8", name: "Power of attorney to ProQatar", kind: "company", expiry: iso(520), status: "valid" },
  ];

  const notifications = [
    { id: "n1", tone: "bad", en: "Rahim Uddin's QID and health card expired 6 days ago", ar: "انتهت بطاقة رحيم الدين وبطاقته الصحية منذ 6 أيام", when: "09:12" },
    { id: "n2", tone: "warn", en: "Ahmed Ibrahim's QID expires in 9 days: renew now", ar: "تنتهي إقامة أحمد إبراهيم بعد 9 أيام: جدّد الآن", when: "08:40" },
    { id: "n3", tone: "warn", en: "Qatar Chamber certificate expires in 18 days", ar: "تنتهي شهادة غرفة قطر بعد 18 يوماً", when: "Yesterday" },
    { id: "n4", tone: "ok", en: "Health card for Joseph Mathew is ready", ar: "البطاقة الصحية لجوزيف ماثيو جاهزة", when: "Yesterday" },
    { id: "n5", tone: "info", en: "Fatima uploaded the receipt for your licence renewal", ar: "رفعت فاطمة إيصال تجديد الرخصة", when: "2 days ago" },
  ];

  const plans = [
    { id: "payg", en: "Pay as you go", ar: "الدفع عند الطلب", price: 0, unit: { en: "per request", ar: "لكل طلب" }, points: { en: ["Pick any service", "Our fee plus government fees at cost", "Track every step online", "WhatsApp updates"], ar: ["اختر أي خدمة", "رسومنا مع الرسوم الحكومية بالتكلفة", "تابع كل خطوة عبر الإنترنت", "تحديثات واتساب"] } },
    { id: "business-care", en: "Business Care", ar: "رعاية الأعمال", price: 750, unit: { en: "per month", ar: "شهرياً" }, popular: true, points: { en: ["A dedicated PRO officer", "Expiry radar for every employee", "Up to 10 requests a month", "Compliance report each month", "Priority handling"], ar: ["معقّب مخصص لك", "رادار انتهاء الوثائق لكل موظف", "حتى 10 طلبات شهرياً", "تقرير امتثال شهري", "أولوية في المعالجة"] } },
    { id: "enterprise", en: "Enterprise", ar: "المؤسسات", price: null, unit: { en: "custom", ar: "حسب الاتفاق" }, points: { en: ["Unlimited requests", "On-site PRO desk", "Approval workflows and roles", "API and reports for finance", "Account manager"], ar: ["طلبات غير محدودة", "مكتب معقّب في موقعكم", "سير موافقات وصلاحيات", "تقارير وواجهة برمجة للمالية", "مدير حساب"] } },
  ];

  // Admin view: all client companies.
  const co = (id, name, plan, employees, open, nextExpiry, outstanding, officer, score, sinceDays, city) =>
    ({ id, name, plan, employees, open, nextExpiry, outstanding, officer, score, since: iso(-sinceDays), city });
  const clients = [
    co("c-001", "Demo Trading W.L.L.", "business-care", 12, 9, -6, 250, "o1", 82, 420, "Doha"),
    co("c-002", "Gulf Horizon Contracting", "enterprise", 148, 31, 3, 18400, "o3", 71, 910, "Doha"),
    co("c-003", "Pearl Logistics Co.", "business-care", 46, 12, 7, 2200, "o2", 88, 610, "Al Wakrah"),
    co("c-004", "Sidra Catering Services", "payg", 21, 4, 12, 0, "o2", 76, 150, "Doha"),
    co("c-005", "Alnoor Medical Supplies", "business-care", 18, 3, 25, 0, "o1", 93, 380, "Doha"),
    co("c-006", "Barwa Interiors W.L.L.", "payg", 9, 2, 40, 650, "o4", 90, 95, "Doha"),
    co("c-007", "Lusail Tech Partners", "business-care", 27, 8, 5, 980, "o3", 69, 275, "Lusail"),
    co("c-008", "Desert Rose Trading", "payg", 6, 1, 61, 0, "o5", 95, 60, "Doha"),
    co("c-009", "Qatar Green Farms", "business-care", 34, 6, 14, 1100, "o4", 84, 520, "Al Khor"),
    co("c-010", "Corniche Hospitality Group", "enterprise", 212, 44, 2, 26750, "o3", 64, 1200, "Doha"),
    co("c-011", "Falcon Auto Services", "payg", 14, 2, 33, 0, "o5", 87, 120, "Doha"),
    co("c-012", "Nile Valley Consulting", "payg", 5, 1, 88, 0, "o5", 97, 30, "Doha"),
  ];

  window.PRO = { iso, daysLeft, brand, authorities, categories, services, stages, statuses, officers, company, employees, requests, invoices, documents, notifications, plans, clients };
})();
