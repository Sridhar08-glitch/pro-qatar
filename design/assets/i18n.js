/* English / Arabic switch for the ProQatar designs. Usage:
     <script src="assets/data.js"></script><script src="assets/i18n.js"></script>
     <span data-i18n="nav.services">Services</span>           text
     <input data-i18n-attr="placeholder:search.ph">             attributes ("attr:key; attr2:key2")
   Pages add their own words with PRO_I18N.add({ en: { "my.key": "Hello" }, ar: { "my.key": "مرحباً" } }).
   Anything with data-en / data-ar attributes is also switched. PRO_I18N.onChange(fn) runs after every switch (re-render dynamic parts there).
   The language is remembered in localStorage (wrapped in try/catch: it may be unavailable). Direction follows the language (ar = rtl). */
(function () {
  const dict = {
    en: {
      "nav.services": "Services", "nav.pricing": "Pricing", "nav.how": "How it works", "nav.track": "Track a request", "nav.contact": "Contact", "nav.login": "Sign in", "nav.start": "Get started",
      "dash.overview": "Overview", "dash.requests": "Requests", "dash.employees": "Employees", "dash.documents": "Documents", "dash.billing": "Billing", "dash.messages": "Messages", "dash.calendar": "Renewals", "dash.reports": "Reports", "dash.settings": "Settings",
      "common.search": "Search", "common.all": "All", "common.new": "New request", "common.view": "View", "common.renew": "Renew", "common.upload": "Upload", "common.download": "Download", "common.pay": "Pay now", "common.save": "Save", "common.cancel": "Cancel", "common.status": "Status", "common.days": "days", "common.expired": "Expired", "common.today": "Today", "common.close": "Close",
      "lang.switch": "العربية", "theme.toggle": "Theme",
    },
    ar: {
      "nav.services": "الخدمات", "nav.pricing": "الأسعار", "nav.how": "كيف نعمل", "nav.track": "تتبّع طلبك", "nav.contact": "اتصل بنا", "nav.login": "تسجيل الدخول", "nav.start": "ابدأ الآن",
      "dash.overview": "نظرة عامة", "dash.requests": "الطلبات", "dash.employees": "الموظفون", "dash.documents": "المستندات", "dash.billing": "الفواتير", "dash.messages": "الرسائل", "dash.calendar": "التجديدات", "dash.reports": "التقارير", "dash.settings": "الإعدادات",
      "common.search": "بحث", "common.all": "الكل", "common.new": "طلب جديد", "common.view": "عرض", "common.renew": "تجديد", "common.upload": "رفع", "common.download": "تنزيل", "common.pay": "ادفع الآن", "common.save": "حفظ", "common.cancel": "إلغاء", "common.status": "الحالة", "common.days": "يوم", "common.expired": "منتهية", "common.today": "اليوم", "common.close": "إغلاق",
      "lang.switch": "English", "theme.toggle": "المظهر",
    },
  };
  const listeners = [];
  let lang = "en";
  try { const saved = localStorage.getItem("pro-lang"); if (saved === "ar" || saved === "en") lang = saved; } catch (e) { /* storage unavailable */ }

  const t = (key, fallback) => (dict[lang] && dict[lang][key]) || (dict.en && dict.en[key]) || fallback || key;
  const pick = (obj) => (obj && (obj[lang] || obj.en)) || "";            // pick({en, ar}) for data objects
  const num = (n) => new Intl.NumberFormat(lang === "ar" ? "ar-QA" : "en-GB").format(n);
  const money = (n) => (lang === "ar" ? num(n) + " ر.ق" : "QAR " + num(n));
  const date = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(lang === "ar" ? "ar-QA" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

  function apply(root) {
    root = root || document;
    root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n"), el.textContent); });
    root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
      el.getAttribute("data-i18n-attr").split(";").forEach((pair) => {
        const [attr, key] = pair.split(":").map((s) => s.trim()); if (attr && key) el.setAttribute(attr, t(key, el.getAttribute(attr) || ""));
      });
    });
    root.querySelectorAll("[data-en],[data-ar]").forEach((el) => { const v = el.getAttribute("data-" + lang) || el.getAttribute("data-en"); if (v != null) el.textContent = v; });
    document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-lang-label]").forEach((el) => { el.textContent = t("lang.switch"); });
  }
  function set(next) {
    lang = next === "ar" ? "ar" : "en";
    try { localStorage.setItem("pro-lang", lang); } catch (e) { /* ignore */ }
    apply(); listeners.forEach((fn) => { try { fn(lang); } catch (e) { console.error(e); } });
  }
  function add(extra) { Object.keys(extra).forEach((l) => { dict[l] = Object.assign(dict[l] || {}, extra[l]); }); apply(); }
  function wire() {
    document.querySelectorAll("[data-lang-toggle]").forEach((b) => b.addEventListener("click", () => set(lang === "ar" ? "en" : "ar")));
    document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.addEventListener("click", () => {
      const r = document.documentElement; const cur = r.getAttribute("data-theme");
      const dark = cur ? cur === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      r.setAttribute("data-theme", dark ? "light" : "dark");
    }));
    apply(); listeners.forEach((fn) => { try { fn(lang); } catch (e) { console.error(e); } });
  }
  window.PRO_I18N = { t, pick, num, money, date, set, add, apply, onChange: (fn) => listeners.push(fn), get lang() { return lang; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();
