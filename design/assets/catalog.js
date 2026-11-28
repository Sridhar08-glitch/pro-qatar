/* The COMPLETE PRO service catalogue for Qatar (demo, best effort). Load AFTER data.js:
     <script src="assets/data.js"></script><script src="assets/catalog.js"></script>
   It REPLACES PRO.services / PRO.categories / PRO.authorities with the full lists and adds PRO.docs, PRO.flows, PRO.bundles, PRO.lifecycles, PRO.modules.
   Fees ("fee", QAR) and durations ("days") are SAMPLE / INDICATIVE only. Government fees are always "at cost, with receipt".
   Rules change: a real service desk must verify requirements with the authority before quoting. */
(function () {
  const PRO = window.PRO || (window.PRO = {});

  PRO.authorities = Object.assign({}, PRO.authorities, {
    MOJ: { en: "Ministry of Justice", ar: "وزارة العدل" },
    MECC: { en: "Ministry of Environment and Climate Change", ar: "وزارة البيئة والتغير المناخي" },
    MOEHE: { en: "Ministry of Education and Higher Education", ar: "وزارة التعليم والتعليم العالي" },
    GAC: { en: "General Authority of Customs", ar: "الهيئة العامة للجمارك" },
    CD: { en: "Civil Defence", ar: "الدفاع المدني" },
    KM: { en: "Kahramaa", ar: "كهرماء" },
    GRSIA: { en: "General Retirement and Social Insurance Authority", ar: "الهيئة العامة للتقاعد والتأمينات الاجتماعية" },
    QFZ: { en: "Qatar Free Zones Authority", ar: "هيئة المناطق الحرة في قطر" },
    PRO: { en: "ProQatar service desk", ar: "مكتب خدمات برو قطر" },
  });

  PRO.categories = [
    { id: "company", icon: "building", en: "Company formation and commercial registration", ar: "تأسيس الشركات والسجل التجاري" },
    { id: "licences", icon: "stamp", en: "Licences, permits and approvals", ar: "التراخيص والتصاريح والموافقات" },
    { id: "tax", icon: "receipt", en: "Tax, finance and social insurance", ar: "الضرائب والمالية والتأمينات" },
    { id: "labour", icon: "briefcase", en: "Labour and employment", ar: "العمل والتوظيف" },
    { id: "residence", icon: "id", en: "Residence and visas", ar: "الإقامة والتأشيرات" },
    { id: "health", icon: "heart", en: "Health cards and medical", ar: "البطاقة الصحية والفحوص الطبية" },
    { id: "documents", icon: "file", en: "Documents, attestation and legal", ar: "المستندات والتصديق والشؤون القانونية" },
    { id: "vehicles", icon: "car", en: "Driving licences and vehicles", ar: "رخص القيادة والمركبات" },
    { id: "property", icon: "home", en: "Property and utilities", ar: "العقارات والخدمات" },
    { id: "support", icon: "shield", en: "Ongoing PRO support and compliance", ar: "الدعم المستمر والامتثال" },
  ];

  // Document dictionary: services list keys, the UI shows bilingual names.
  const DOC = {
    passport: ["Passport copy (valid 6+ months)", "نسخة جواز السفر (سارية 6 أشهر فأكثر)"],
    qid: ["QID copy (front and back)", "نسخة بطاقة الهوية (وجهان)"],
    photo: ["Passport-size photo, white background", "صورة شخصية بخلفية بيضاء"],
    form: ["Signed application form", "نموذج الطلب موقّعاً"],
    cr: ["Commercial registration and licence", "السجل التجاري والرخصة"],
    est: ["Establishment card", "بطاقة المنشأة"],
    signatory: ["Authorised signatory QID and authorisation", "هوية المفوّض بالتوقيع والتفويض"],
    lease: ["Lease contract (registered)", "عقد الإيجار (موثّق)"],
    poa: ["Power of attorney to ProQatar", "وكالة لصالح برو قطر"],
    contract: ["Signed employment contract", "عقد العمل موقّعاً"],
    offer: ["Offer letter and job description", "عرض العمل والوصف الوظيفي"],
    cert: ["Educational / professional certificates (attested)", "الشهادات العلمية والمهنية (مصدّقة)"],
    medical: ["Medical fitness result", "نتيجة الفحص الطبي"],
    entry: ["Entry stamp / visa copy", "ختم الدخول / نسخة التأشيرة"],
    nameopts: ["Three trade name options", "ثلاثة خيارات للاسم التجاري"],
    activity: ["Business activity details", "تفاصيل النشاط التجاري"],
    owner: ["Owners' passports and QIDs", "جوازات وهويات الملاك"],
    moa: ["Memorandum and articles of association", "عقد التأسيس والنظام الأساسي"],
    floor: ["Floor plan and site photos", "مخطط الموقع وصور المكان"],
    insurance: ["Insurance certificate", "شهادة التأمين"],
    istimara: ["Vehicle registration (Istimara)", "استمارة المركبة"],
    inspection: ["Vehicle inspection certificate", "شهادة فحص المركبة"],
    eye: ["Eye test certificate", "شهادة فحص النظر"],
    licence: ["Existing driving licence", "رخصة القيادة الحالية"],
    marriage: ["Marriage certificate (attested)", "عقد الزواج (مصدّق)"],
    birth: ["Birth certificate (attested)", "شهادة الميلاد (مصدّقة)"],
    salary: ["Sponsor salary certificate", "شهادة راتب الكفيل"],
    original: ["Original document", "المستند الأصلي"],
    payroll: ["Payroll sheet and bank details", "كشف الرواتب وبيانات البنك"],
    fin: ["Financial statements", "القوائم المالية"],
    invite: ["Invitation letter", "خطاب الدعوة"],
    noc: ["No-objection letter from current employer", "خطاب عدم ممانعة من صاحب العمل الحالي"],
    settle: ["Final settlement calculation", "احتساب مستحقات نهاية الخدمة"],
    bank: ["Bank reference letter", "خطاب مرجع من البنك"],
    police: ["Fingerprints / police form", "نموذج البصمات / الشرطة"],
    plan: ["Business plan", "خطة العمل"],
    parents: ["Parents' passports and proof of relation", "جوازات الوالدين وإثبات القرابة"],
    utility: ["Property ownership or lease proof", "إثبات الملكية أو الإيجار"],
  };
  PRO.docs = Object.fromEntries(Object.entries(DOC).map(([k, v]) => [k, { en: v[0], ar: v[1] }]));

  // [id, cat, authority, [min days, max days], our fee (sample QAR), flow, company?, individual?, popular?, en, ar, docs[]]
  const S = (id, cat, auth, days, fee, flow, co, pe, popular, en, ar, docs) => ({ id, cat, auth, days, fee, flow, co, pe, popular: !!popular, en, ar, docs });
  PRO.services = [
    // --- Company formation and commercial registration
    S("trade-name", "company", "MOCI", [1, 2], 250, "company", 1, 0, 0, "Trade name reservation", "حجز الاسم التجاري", ["owner", "nameopts"]),
    S("cr-llc", "company", "MOCI", [4, 10], 1800, "company", 1, 0, 1, "New LLC (W.L.L.) commercial registration", "سجل تجاري لشركة ذات مسؤولية محدودة", ["owner", "moa", "lease", "activity", "poa"]),
    S("cr-sole", "company", "MOCI", [3, 7], 1200, "company", 1, 0, 0, "Sole proprietorship commercial registration", "سجل تجاري لمؤسسة فردية", ["owner", "lease", "activity"]),
    S("cr-branch", "company", "MOCI", [7, 21], 3200, "company", 1, 0, 0, "Foreign company branch registration", "تسجيل فرع شركة أجنبية", ["moa", "owner", "lease", "poa"]),
    S("cr-partner", "company", "MOCI", [3, 8], 900, "company", 1, 0, 0, "Partner / shareholder change", "تغيير الشركاء / المساهمين", ["moa", "owner", "poa"]),
    S("cr-activity", "company", "MOCI", [2, 6], 650, "company", 1, 0, 0, "Add or change business activity", "إضافة أو تعديل النشاط التجاري", ["cr", "activity"]),
    S("cr-capital", "company", "MOCI", [3, 8], 800, "company", 1, 0, 0, "Capital increase or decrease", "زيادة أو تخفيض رأس المال", ["cr", "moa", "bank"]),
    S("cr-address", "company", "MOCI", [2, 5], 550, "company", 1, 0, 0, "Change registered address", "تغيير العنوان المسجّل", ["cr", "lease"]),
    S("cr-name", "company", "MOCI", [3, 7], 700, "company", 1, 0, 0, "Change trade name", "تغيير الاسم التجاري", ["cr", "nameopts"]),
    S("cr-manager", "company", "MOCI", [2, 5], 600, "company", 1, 0, 0, "Change manager / authorised signatory", "تغيير المدير / المفوّض بالتوقيع", ["cr", "signatory", "poa"]),
    S("cr-renew", "company", "MOCI", [1, 3], 450, "company", 1, 0, 1, "Commercial registration (CR) renewal", "تجديد السجل التجاري", ["cr", "lease"]),
    S("cr-extract", "company", "MOCI", [1, 1], 120, "company", 1, 0, 0, "CR extract and certificates", "مستخرج السجل التجاري وشهاداته", ["cr", "signatory"]),
    S("moa", "company", "MOJ", [2, 5], 1100, "company", 1, 0, 0, "Articles of association drafting and notarisation", "صياغة وتوثيق عقد التأسيس", ["owner", "activity"]),
    S("qfc-setup", "company", "QFC", [10, 30], 4500, "company", 1, 0, 0, "QFC company set-up support", "دعم تأسيس شركة في مركز قطر للمال", ["owner", "plan", "moa"]),
    S("qfz-setup", "company", "QFZ", [10, 30], 4200, "company", 1, 0, 0, "Qatar Free Zones company set-up support", "دعم تأسيس شركة في المناطق الحرة", ["owner", "plan", "moa"]),
    S("liquidation", "company", "MOCI", [14, 45], 3500, "company", 1, 0, 0, "Company liquidation and CR cancellation", "تصفية الشركة وإلغاء السجل التجاري", ["cr", "moa", "fin", "poa"]),
    // --- Licences, permits and approvals
    S("cl-new", "licences", "MOCI", [2, 6], 900, "company", 1, 0, 1, "Commercial licence issue", "إصدار الرخصة التجارية", ["cr", "lease", "est"]),
    S("cl-renew", "licences", "MOCI", [2, 5], 450, "company", 1, 0, 1, "Commercial licence renewal", "تجديد الرخصة التجارية", ["cr", "lease", "est"]),
    S("cl-amend", "licences", "MOCI", [2, 6], 600, "company", 1, 0, 0, "Licence amendment (activity, address)", "تعديل الرخصة التجارية", ["cr", "activity", "lease"]),
    S("est-new", "licences", "MOI", [2, 5], 450, "company", 1, 0, 1, "Establishment card issue", "إصدار بطاقة المنشأة", ["cr", "signatory"]),
    S("est-renew", "licences", "MOI", [1, 3], 350, "company", 1, 0, 1, "Establishment card renewal", "تجديد بطاقة المنشأة", ["cr", "signatory"]),
    S("chamber-new", "licences", "QCC", [1, 3], 320, "company", 1, 0, 0, "Qatar Chamber membership", "عضوية غرفة قطر", ["cr"]),
    S("chamber-renew", "licences", "QCC", [1, 2], 250, "company", 1, 0, 1, "Qatar Chamber renewal", "تجديد عضوية غرفة قطر", ["cr"]),
    S("municipal", "licences", "MOM", [5, 14], 950, "company", 1, 0, 0, "Municipal licence for premises", "ترخيص البلدية للموقع", ["lease", "floor", "activity"]),
    S("civil-defence", "licences", "CD", [5, 14], 850, "company", 1, 0, 0, "Civil defence approval", "موافقة الدفاع المدني", ["floor", "lease"]),
    S("signboard", "licences", "MOM", [4, 10], 600, "company", 1, 0, 0, "Signboard permit", "تصريح لوحة المحل", ["cr", "floor"]),
    S("food-licence", "licences", "MOPH", [7, 21], 1200, "company", 1, 0, 0, "Food activity licence and inspection", "ترخيص الأنشطة الغذائية والتفتيش", ["cr", "floor", "activity"]),
    S("health-facility", "licences", "MOPH", [14, 60], 3800, "company", 1, 0, 0, "Healthcare facility licence", "ترخيص منشأة صحية", ["cr", "floor", "plan"]),
    S("import-export", "licences", "GAC", [3, 8], 700, "company", 1, 0, 0, "Importer / exporter customs registration", "تسجيل مستورد / مصدّر في الجمارك", ["cr", "signatory"]),
    S("agency", "licences", "MOCI", [7, 20], 1500, "company", 1, 0, 0, "Commercial agency registration", "تسجيل وكالة تجارية", ["cr", "moa", "poa"]),
    S("industrial", "licences", "MOCI", [10, 30], 2600, "company", 1, 0, 0, "Industrial licence", "ترخيص صناعي", ["cr", "plan", "floor"]),
    S("env-permit", "licences", "MECC", [10, 30], 2200, "company", 1, 0, 0, "Environmental permit", "تصريح بيئي", ["cr", "floor", "activity"]),
    // --- Tax, finance and social insurance
    S("tax-reg", "tax", "GTA", [3, 6], 650, "company", 1, 0, 1, "Tax registration and tax card", "التسجيل الضريبي والبطاقة الضريبية", ["cr", "est", "fin"]),
    S("tax-return", "tax", "GTA", [3, 10], 1600, "company", 1, 0, 1, "Annual tax return filing", "تقديم الإقرار الضريبي السنوي", ["fin", "cr"]),
    S("wht", "tax", "GTA", [1, 3], 350, "company", 1, 0, 0, "Withholding tax filing", "تقديم إقرار الضريبة المقتطعة", ["fin"]),
    S("audit", "tax", "PRO", [10, 30], 3500, "company", 1, 0, 0, "Audited financial statements (partner auditor)", "القوائم المالية المدققة (مدقق شريك)", ["fin", "bank"]),
    S("grsia", "tax", "GRSIA", [2, 5], 400, "company", 1, 0, 0, "Social insurance registration for Qatari staff", "تسجيل الموظفين القطريين في التأمينات", ["cr", "contract"]),
    S("bank-intro", "tax", "PRO", [3, 7], 500, "company", 1, 0, 0, "Bank account opening support", "دعم فتح حساب بنكي", ["cr", "owner", "moa"]),
    // --- Labour and employment
    S("mol-file", "labour", "MOL", [2, 5], 450, "labour", 1, 0, 0, "Register establishment with the Ministry of Labour", "تسجيل المنشأة في وزارة العمل", ["cr", "est", "signatory"]),
    S("recruit", "labour", "MOL", [5, 14], 700, "labour", 1, 0, 1, "Recruitment approval / work visa quota", "موافقة الاستقدام / حصة التأشيرات", ["cr", "est", "offer"]),
    S("work-visa", "labour", "MOL", [7, 21], 650, "labour", 1, 0, 1, "New employee work visa", "تأشيرة عمل لموظف جديد", ["contract", "passport", "photo", "est"]),
    S("contract-auth", "labour", "MOL", [1, 3], 150, "labour", 1, 0, 1, "Employment contract authentication", "توثيق عقد العمل", ["contract", "qid"]),
    S("contract-amend", "labour", "MOL", [1, 4], 200, "labour", 1, 0, 0, "Contract amendment", "تعديل عقد العمل", ["contract", "qid"]),
    S("transfer", "labour", "MOL", [5, 12], 500, "labour", 1, 0, 0, "Change of employer (transfer)", "نقل العامل / تغيير صاحب العمل", ["contract", "qid", "est", "noc"]),
    S("noc", "labour", "MOL", [1, 4], 250, "labour", 1, 0, 0, "No-objection certificate", "شهادة عدم ممانعة", ["contract", "qid"]),
    S("wps", "labour", "MOL", [1, 3], 300, "labour", 1, 0, 0, "Wage Protection System set-up and monthly file", "إعداد نظام حماية الأجور والملف الشهري", ["payroll", "bank"]),
    S("cancel-wp", "labour", "MOL", [2, 6], 300, "labour", 1, 0, 0, "Work permit cancellation", "إلغاء تصريح العمل", ["qid", "contract"]),
    S("eosb", "labour", "MOL", [2, 7], 350, "labour", 1, 0, 0, "End-of-service settlement paperwork", "إجراءات مستحقات نهاية الخدمة", ["settle", "contract"]),
    S("labour-case", "labour", "MOL", [3, 20], 800, "labour", 1, 0, 0, "Labour dispute / complaint support", "دعم الشكاوى والنزاعات العمالية", ["contract", "qid"]),
    S("domestic", "labour", "MOL", [10, 30], 900, "labour", 0, 1, 0, "Domestic worker recruitment and contract", "استقدام عاملة منزلية وعقد العمل", ["qid", "salary", "form"]),
    S("absconding", "labour", "MOI", [1, 3], 250, "labour", 1, 0, 0, "Absconding report / withdrawal", "بلاغ تغيّب / سحب البلاغ", ["qid", "contract"]),
    // --- Residence and visas
    S("rp-new", "residence", "MOI", [5, 10], 350, "residence", 1, 1, 1, "Residence permit (QID) issue", "إصدار الإقامة (بطاقة الهوية)", ["entry", "medical", "passport", "photo"]),
    S("rp-renew", "residence", "MOI", [1, 4], 250, "residence", 1, 1, 1, "Residence permit (QID) renewal", "تجديد الإقامة (بطاقة الهوية)", ["qid", "passport"]),
    S("rp-cancel", "residence", "MOI", [1, 4], 250, "residence", 1, 1, 0, "Residence cancellation", "إلغاء الإقامة", ["qid", "passport"]),
    S("rp-transfer", "residence", "MOI", [3, 7], 350, "residence", 1, 1, 0, "Residence transfer to a new sponsor", "نقل الإقامة إلى كفيل جديد", ["qid", "passport", "contract"]),
    S("rp-profession", "residence", "MOI", [2, 5], 300, "residence", 1, 1, 0, "Profession amendment on residence", "تعديل المهنة في الإقامة", ["qid", "contract", "cert"]),
    S("rp-replace", "residence", "MOI", [2, 5], 250, "residence", 1, 1, 0, "Lost or damaged QID replacement", "بدل فاقد / تالف للهوية", ["passport", "photo", "form"]),
    S("rp-passport", "residence", "MOI", [1, 3], 200, "residence", 1, 1, 0, "Update passport details on residence", "تحديث بيانات الجواز في الإقامة", ["qid", "passport"]),
    S("family-visa", "residence", "MOI", [7, 20], 600, "residence", 0, 1, 1, "Family residence visa (spouse and children)", "تأشيرة إقامة عائلية (زوج وأبناء)", ["salary", "marriage", "birth", "passport"]),
    S("parents-visa", "residence", "MOI", [7, 25], 650, "residence", 0, 1, 0, "Parents' residence / long-stay visa", "تأشيرة إقامة / مكوث للوالدين", ["salary", "parents", "passport"]),
    S("family-renew", "residence", "MOI", [2, 6], 300, "residence", 0, 1, 1, "Family residence renewal", "تجديد الإقامة العائلية", ["qid", "passport"]),
    S("domestic-visa", "residence", "MOI", [5, 14], 500, "residence", 0, 1, 0, "Domestic worker visa and residence", "تأشيرة وإقامة عاملة منزلية", ["passport", "salary", "contract"]),
    S("visit-family", "residence", "MOI", [1, 4], 300, "residence", 0, 1, 1, "Family visit visa", "تأشيرة زيارة عائلية", ["passport", "salary", "invite"]),
    S("visit-business", "residence", "MOI", [2, 5], 350, "residence", 1, 0, 0, "Business visit visa", "تأشيرة زيارة عمل", ["passport", "invite", "cr"]),
    S("visa-extend", "residence", "MOI", [1, 3], 250, "residence", 1, 1, 0, "Visit visa extension", "تمديد تأشيرة الزيارة", ["passport", "entry"]),
    S("reentry", "residence", "MOI", [1, 2], 150, "residence", 1, 1, 0, "Re-entry permit", "تصريح عودة", ["qid", "passport"]),
    S("exit-permit", "residence", "MOI", [1, 3], 200, "residence", 1, 1, 0, "Exit permit support (where required)", "دعم تصريح الخروج (عند الحاجة)", ["qid", "contract"]),
    // --- Health cards and medical
    S("hc-new", "health", "MOPH", [1, 3], 150, "health", 1, 1, 1, "Health card issue", "إصدار البطاقة الصحية", ["qid", "photo"]),
    S("hc-renew", "health", "MOPH", [1, 2], 120, "health", 1, 1, 1, "Health card renewal", "تجديد البطاقة الصحية", ["qid"]),
    S("hc-replace", "health", "MOPH", [1, 3], 120, "health", 1, 1, 0, "Health card replacement", "بدل فاقد للبطاقة الصحية", ["qid", "form"]),
    S("medical-fit", "health", "MOPH", [1, 3], 220, "health", 1, 1, 1, "Medical fitness test booking and follow-up", "حجز الفحص الطبي ومتابعته", ["passport", "entry"]),
    S("vaccine", "health", "MOPH", [1, 2], 100, "health", 1, 1, 0, "Vaccination certificate", "شهادة التطعيم", ["qid"]),
    S("practitioner", "health", "MOPH", [14, 60], 1500, "health", 1, 1, 0, "Healthcare practitioner licence", "ترخيص مزاولة مهنة صحية", ["cert", "passport", "photo"]),
    // --- Documents, attestation and legal
    S("attest-mofa", "documents", "MOFA", [2, 6], 200, "documents", 1, 1, 1, "Document attestation (Foreign Affairs)", "تصديق المستندات (وزارة الخارجية)", ["original", "passport"]),
    S("attest-embassy", "documents", "MOFA", [3, 10], 260, "documents", 1, 1, 0, "Embassy attestation", "تصديق السفارة", ["original", "passport"]),
    S("attest-chamber", "documents", "QCC", [1, 3], 180, "documents", 1, 0, 0, "Commercial documents attestation (Chamber)", "تصديق المستندات التجارية (الغرفة)", ["original", "cr"]),
    S("translate", "documents", "PRO", [1, 3], 140, "documents", 1, 1, 1, "Certified legal translation", "ترجمة قانونية معتمدة", ["original"]),
    S("notarise", "documents", "MOJ", [1, 3], 250, "documents", 1, 1, 0, "Notarisation of documents", "توثيق المستندات", ["original", "qid"]),
    S("poa", "documents", "MOJ", [1, 3], 260, "documents", 1, 1, 1, "Power of attorney", "وكالة قانونية", ["qid", "form"]),
    S("good-conduct", "documents", "MOI", [3, 7], 250, "documents", 1, 1, 0, "Certificate of good conduct", "شهادة حسن سيرة وسلوك", ["qid", "passport", "police"]),
    S("edu-equiv", "documents", "MOEHE", [10, 30], 600, "documents", 0, 1, 0, "Degree equivalency", "معادلة الشهادات", ["cert", "passport"]),
    S("marriage", "documents", "MOJ", [2, 6], 300, "documents", 0, 1, 0, "Marriage certificate registration / attestation", "تسجيل / تصديق عقد الزواج", ["passport", "original"]),
    S("birth", "documents", "MOPH", [2, 6], 250, "documents", 0, 1, 0, "Birth certificate registration", "تسجيل شهادة الميلاد", ["passport", "original"]),
    S("salary-cert", "documents", "PRO", [1, 2], 100, "documents", 1, 1, 0, "Salary and employment certificates", "شهادات الراتب والتوظيف", ["contract", "qid"]),
    // --- Driving licences and vehicles
    S("dl-new", "vehicles", "MOI", [4, 12], 350, "documents", 0, 1, 0, "Driving licence issue", "إصدار رخصة قيادة", ["qid", "eye", "photo"]),
    S("dl-renew", "vehicles", "MOI", [1, 3], 200, "documents", 0, 1, 1, "Driving licence renewal", "تجديد رخصة القيادة", ["qid", "licence", "eye"]),
    S("dl-convert", "vehicles", "MOI", [3, 10], 400, "documents", 0, 1, 0, "Convert a foreign driving licence", "تحويل رخصة قيادة أجنبية", ["qid", "licence", "eye", "photo"]),
    S("dl-replace", "vehicles", "MOI", [1, 3], 200, "documents", 0, 1, 0, "Driving licence replacement", "بدل فاقد لرخصة القيادة", ["qid", "form"]),
    S("veh-new", "vehicles", "MOI", [2, 5], 300, "documents", 1, 1, 0, "New vehicle registration", "تسجيل مركبة جديدة", ["qid", "insurance", "original"]),
    S("veh-renew", "vehicles", "MOI", [1, 2], 150, "documents", 1, 1, 1, "Vehicle registration (Istimara) renewal", "تجديد استمارة المركبة", ["istimara", "insurance", "inspection"]),
    S("veh-transfer", "vehicles", "MOI", [1, 3], 250, "documents", 1, 1, 0, "Vehicle ownership transfer", "نقل ملكية مركبة", ["istimara", "qid", "insurance"]),
    S("veh-inspect", "vehicles", "MOI", [1, 1], 80, "documents", 1, 1, 0, "Vehicle inspection booking", "حجز فحص المركبة", ["istimara"]),
    S("fines", "vehicles", "MOI", [1, 1], 60, "documents", 1, 1, 0, "Traffic fines inquiry and payment", "الاستعلام عن المخالفات المرورية وسدادها", ["qid"]),
    S("fleet-renew", "vehicles", "MOI", [2, 6], 90, "documents", 1, 0, 0, "Company fleet renewal (per vehicle)", "تجديد أسطول الشركة (لكل مركبة)", ["istimara", "insurance", "inspection"]),
    // --- Property and utilities
    S("ejari", "property", "MOM", [1, 3], 200, "documents", 1, 1, 0, "Tenancy contract registration (Ejari)", "تسجيل عقد الإيجار (إيجاري)", ["lease", "qid"]),
    S("kahramaa", "property", "KM", [3, 10], 300, "documents", 1, 1, 0, "Electricity and water connection (Kahramaa)", "توصيل الكهرباء والماء (كهرماء)", ["lease", "qid", "utility"]),
    // --- Ongoing PRO support and compliance
    S("annual-pro", "support", "PRO", [0, 0], 750, "documents", 1, 0, 1, "Annual PRO contract (monthly retainer)", "عقد معقّب سنوي (اشتراك شهري)", ["cr", "poa"]),
    S("doc-control", "support", "PRO", [0, 0], 300, "documents", 1, 0, 0, "Document control and expiry tracking", "إدارة المستندات ومتابعة انتهاء الصلاحية", ["cr", "poa"]),
    S("audit-compliance", "support", "PRO", [3, 10], 1800, "documents", 1, 0, 0, "Compliance health check", "فحص الامتثال", ["cr", "est"]),
    S("courier", "support", "PRO", [1, 1], 40, "documents", 1, 1, 0, "Document courier and delivery", "توصيل المستندات والبطاقات", ["form"]),
    S("typing", "support", "PRO", [1, 1], 60, "documents", 1, 1, 0, "Forms typing and preparation", "طباعة وتجهيز النماذج", ["form"]),
    S("on-site", "support", "PRO", [0, 0], 4200, "documents", 1, 0, 0, "On-site PRO desk (monthly)", "مكتب معقّب في موقع الشركة (شهري)", ["cr", "poa"]),
  ];

  // Stage labels per workflow. Always six stages (matching PRO.stages ids 1..6) with service-specific wording.
  const F = (arr) => arr.map(([en, ar], i) => ({ id: i + 1, en, ar }));
  PRO.flows = {
    company: F([["Request received", "تم استلام الطلب"], ["Documents and name check", "مراجعة المستندات والاسم"], ["Submitted to the ministry portal", "تم التقديم على بوابة الوزارة"], ["Ministry review and payment", "مراجعة الوزارة والسداد"], ["Certificate issued", "صدور الشهادة"], ["Delivered and closed", "تم التسليم"]]),
    labour: F([["Request received", "تم استلام الطلب"], ["Contract and documents check", "مراجعة العقد والمستندات"], ["Submitted to Ministry of Labour", "تم التقديم لوزارة العمل"], ["Labour approval", "موافقة وزارة العمل"], ["Permit / visa issued", "صدور التصريح / التأشيرة"], ["Delivered and closed", "تم التسليم"]]),
    residence: F([["Request received", "تم استلام الطلب"], ["Passport and medical check", "مراجعة الجواز والفحص الطبي"], ["Submitted to Interior", "تم التقديم لوزارة الداخلية"], ["Biometrics and approval", "البصمة والموافقة"], ["QID printed and ready", "طباعة الهوية وجاهزيتها"], ["Delivered and closed", "تم التسليم"]]),
    health: F([["Request received", "تم استلام الطلب"], ["QID and photo check", "مراجعة الهوية والصورة"], ["Submitted to health authority", "تم التقديم لجهة الصحة"], ["Authority processing", "قيد المعالجة"], ["Card ready", "البطاقة جاهزة"], ["Delivered and closed", "تم التسليم"]]),
    documents: F([["Request received", "تم استلام الطلب"], ["Documents check", "مراجعة المستندات"], ["Submitted to the authority", "تم التقديم للجهة"], ["In process at the authority", "قيد المعالجة"], ["Approved and ready", "جاهز ومعتمد"], ["Delivered and closed", "تم التسليم"]]),
  };

  PRO.bundles = [
    { id: "launch", icon: "building", en: "Launch Pack: start your company", ar: "باقة الانطلاق: ابدأ شركتك", items: ["trade-name", "moa", "cr-llc", "cl-new", "est-new", "tax-reg", "chamber-new", "mol-file", "bank-intro"], discount: 10, days: [14, 30] },
    { id: "hire", icon: "briefcase", en: "New employee onboarding", ar: "باقة تعيين موظف جديد", items: ["recruit", "work-visa", "medical-fit", "rp-new", "hc-new", "contract-auth", "wps"], discount: 8, days: [14, 30] },
    { id: "renew-emp", icon: "refresh", en: "Employee renewal pack", ar: "باقة تجديد موظف", items: ["rp-renew", "hc-renew", "contract-amend"], discount: 5, days: [2, 6] },
    { id: "exit", icon: "flag", en: "Employee exit pack", ar: "باقة إنهاء خدمة موظف", items: ["eosb", "cancel-wp", "rp-cancel"], discount: 5, days: [3, 8] },
    { id: "family", icon: "users", en: "Family sponsorship pack", ar: "باقة استقدام العائلة", items: ["attest-mofa", "translate", "family-visa", "medical-fit", "rp-new", "hc-new"], discount: 8, days: [14, 35] },
    { id: "annual", icon: "calendar", en: "Annual company renewal pack", ar: "باقة التجديد السنوي للشركة", items: ["cr-renew", "cl-renew", "est-renew", "chamber-renew", "tax-return"], discount: 10, days: [5, 12] },
    { id: "fleet", icon: "car", en: "Fleet renewal pack", ar: "باقة تجديد الأسطول", items: ["veh-inspect", "veh-renew", "fines"], discount: 5, days: [2, 5] },
  ];

  PRO.lifecycles = {
    company: [
      { id: "start", en: "Start", ar: "التأسيس", items: ["trade-name", "moa", "cr-llc", "cl-new", "est-new", "tax-reg", "chamber-new", "mol-file", "ejari", "bank-intro"] },
      { id: "operate", en: "Operate", ar: "التشغيل", items: ["municipal", "civil-defence", "signboard", "wps", "veh-new", "kahramaa", "wht"] },
      { id: "renew", en: "Renew every year", ar: "التجديد السنوي", items: ["cr-renew", "cl-renew", "est-renew", "chamber-renew", "tax-return", "fleet-renew"] },
      { id: "grow", en: "Grow and change", ar: "النمو والتعديل", items: ["cr-activity", "cr-partner", "cr-capital", "cr-address", "cr-name", "cr-manager", "cr-branch", "import-export", "agency", "industrial"] },
      { id: "close", en: "Close", ar: "الإغلاق", items: ["liquidation"] },
    ],
    employee: [
      { id: "recruit", en: "Recruit", ar: "الاستقدام", items: ["recruit", "work-visa", "contract-auth"] },
      { id: "arrive", en: "Arrive and settle", ar: "الوصول والاستقرار", items: ["medical-fit", "rp-new", "hc-new", "wps", "ejari"] },
      { id: "renew", en: "Renew", ar: "التجديد", items: ["rp-renew", "hc-renew", "contract-amend", "rp-passport", "dl-renew"] },
      { id: "move", en: "Change", ar: "التغيير والنقل", items: ["transfer", "noc", "rp-transfer", "rp-profession", "family-visa"] },
      { id: "exit", en: "Exit", ar: "إنهاء الخدمة", items: ["cancel-wp", "rp-cancel", "eosb", "exit-permit", "labour-case"] },
    ],
  };

  // The modules of the one platform ("single software for every activity").
  PRO.modules = [
    { id: "catalogue", icon: "file", en: "Service catalogue", ar: "كتالوج الخدمات", text: { en: "100+ services with fees, timings, required documents and workflows.", ar: "أكثر من 100 خدمة برسومها ومددها ومستنداتها وسير عملها." } },
    { id: "workflow", icon: "flag", en: "Request workflow engine", ar: "محرك سير الطلبات", text: { en: "Six-stage tracking, checklists, SLA timers, escalations and bulk updates.", ar: "تتبّع من ست مراحل وقوائم تحقق ومؤقتات اتفاقية الخدمة وتصعيد وتحديث جماعي." } },
    { id: "vault", icon: "lock", en: "Document vault and OCR", ar: "خزنة المستندات والقراءة الآلية", text: { en: "Encrypted storage, auto-filled forms from ID photos, version history.", ar: "تخزين مشفّر وتعبئة تلقائية من صور الهوية وسجل للإصدارات." } },
    { id: "employees", icon: "users", en: "Employee lifecycle", ar: "دورة حياة الموظف", text: { en: "From recruitment to exit: every permit, card and contract in one profile.", ar: "من الاستقدام حتى إنهاء الخدمة: كل تصريح وبطاقة وعقد في ملف واحد." } },
    { id: "radar", icon: "bell", en: "Expiry radar", ar: "رادار انتهاء الصلاحية", text: { en: "Automatic 90/60/30/7-day alerts and one-click renewals.", ar: "تنبيهات تلقائية قبل 90/60/30/7 أيام وتجديد بنقرة." } },
    { id: "finance", icon: "wallet", en: "Finance and fee ledger", ar: "المالية وسجل الرسوم", text: { en: "Invoices, prepaid wallet, government fees at cost with receipts.", ar: "فواتير ومحفظة مسبقة الدفع ورسوم حكومية بالتكلفة مع الإيصالات." } },
    { id: "comms", icon: "chat", en: "Communications", ar: "التواصل", text: { en: "WhatsApp, e-mail and SMS updates, chat with the officer, templates.", ar: "تحديثات واتساب وبريد ورسائل ومحادثة مع المعقّب وقوالب جاهزة." } },
    { id: "team", icon: "shield", en: "Teams, roles and approvals", ar: "الفرق والصلاحيات والموافقات", text: { en: "HR requests, manager approves, finance pays; full audit log.", ar: "الموارد البشرية تطلب، المدير يعتمد، المالية تدفع، مع سجل تدقيق كامل." } },
    { id: "reports", icon: "chart", en: "Reports and analytics", ar: "التقارير والتحليلات", text: { en: "Compliance score, cost per employee, revenue, SLA and satisfaction.", ar: "درجة الامتثال وتكلفة الموظف والإيرادات واتفاقية الخدمة والرضا." } },
    { id: "partners", icon: "link", en: "Partners and referrals", ar: "الشركاء والإحالات", text: { en: "Accountants, law firms and landlords refer clients and earn commission.", ar: "المحاسبون والمكاتب القانونية والملاك يحيلون العملاء ويكسبون عمولة." } },
  ];

  // Helpers for pages
  PRO.serviceById = (id) => PRO.services.find((s) => s.id === id);
  PRO.servicesOf = (cat) => PRO.services.filter((s) => s.cat === cat);
  PRO.bundleTotal = (b) => { const sum = b.items.reduce((n, id) => n + ((PRO.serviceById(id) || {}).fee || 0), 0); return { sum, net: Math.round(sum * (1 - b.discount / 100)) }; };
  PRO.flowFor = (svc) => PRO.flows[(svc && svc.flow) || "documents"] || PRO.flows.documents;
  PRO.catalogCount = PRO.services.length;
})();
