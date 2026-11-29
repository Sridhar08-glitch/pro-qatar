# Arabic & Legal Review Brief

This document is for the owner to send to two separate reviewers before the platform goes live:

- **Reviewer A** — a native Arabic speaker (preferably with legal/business background in Qatar)
- **Reviewer B** — a Qatari-licensed lawyer

---

## Part 1: Arabic Strings for Native Speaker Review

The file `web/messages/ar.json` contains all Arabic UI text. The sections below are the ones that carry legal, regulatory or formal weight. A translation error or unnatural phrasing in these areas could undermine trust or be legally significant.

### 1.1 Authentication — `auth.*`

These strings appear on the login, registration, password reset and invitation flows. They set the first tone with users and reference legal terms like "terms of use" and "privacy policy."

| Key | Arabic text |
|-----|-------------|
| `auth.register.terms` | أوافق على شروط الاستخدام وسياسة الخصوصية. |
| `auth.register.termsRequired` | يجب قبول الشروط للمتابعة. |

### 1.2 E-signature & Authorisation — `personal.sign.*` and `company.trust.sign.*`

These are the most legally sensitive strings on the platform. The user reads them before signing a binding document.

#### Personal (individual) flow — `personal.sign.*`

| Key | Arabic text |
|-----|-------------|
| `personal.sign.accept` | قرأت هذا النص وأفوّض برو قطر بالتصرف نيابةً عني في الخدمات التي أطلبها. |
| `personal.sign.lead` | وكالة رقمية تتيح لنا التقديم والاستلام نيابةً عنك. توقّع مرة واحدة وتسري سنة. |
| `personal.sign.title` | التفويض لبرو قطر |
| `personal.sign.sheetTitle` | توقيع التفويض |
| `personal.sign.textLabel` | نص التفويض |
| `personal.sign.readFirst` | اقرأ النص ثم وقّع أدناه. |
| `personal.sign.fingerprintHint` | تُرسل مع توقيعك لنثبت أن النص لم يتغيّر. |
| `personal.sign.notVerified` | فشل التحقق: السجل لا يطابق ما تم توقيعه. تواصل معنا. |
| `personal.sign.verified` | تم التحقق: لم يتغيّر شيء بعد التوقيع. |
| `personal.sign.declineText` | لن نتصرف نيابةً عنك حتى تفوّضنا. يمكنك طلبه مرة أخرى لاحقاً. |
| `personal.sign.declineTitle` | رفض هذا التفويض |
| `personal.sign.notAllowed` | أنت وحدك من يستطيع توقيع هذا التفويض. |
| `personal.sign.none` | لم تفوّض برو قطر بعد |
| `personal.sign.noneText` | اطلب الوكالة واقرأها ووقّعها هنا. ويمكنك رفضها. |

#### Company flow — `company.trust.sign.*`

| Key | Arabic text |
|-----|-------------|
| `company.trust.sign.accept` | أنا مخوّل بالتوقيع عن الشركة وأوافق على هذا المستند. |
| `company.trust.sign.title` | التفويضات والتوقيع الإلكتروني |
| `company.trust.sign.signTitle` | توقيع التفويض |
| `company.trust.sign.documentText` | النص الذي توقّعه |
| `company.trust.sign.legalNote` | يُنشأ النص المعتمد من اسم شركتك ورقم سجلها التجاري. |
| `company.trust.sign.emptyText` | اطلب وكالة أو تفويضاً ليتمكن برو قطر من التصرف نيابةً عن شركتك لدى الجهات المختصة. تقرأ النص وتوقّعه هنا. |
| `company.trust.sign.emptyTitle` | لا توجد تفويضات بعد |
| `company.trust.sign.kind.authorisation` | تفويض |
| `company.trust.sign.kind.poa` | وكالة |
| `company.trust.sign.kindDesc.authorisation` | تفويض عام للخدمات التي تطلبها عبر هذا الحساب. |
| `company.trust.sign.kindDesc.poa` | تتيح لبرو قطر ومعقّبيها تقديم الطلبات واستلام المستندات نيابةً عن شركتك لدى الجهات المختصة. |
| `company.trust.sign.requestDesc` | يجهّز برو قطر النص المعتمد لشركتك. تقرأه وتوقّعه في الخطوة التالية. |
| `company.trust.sign.readOnly` | يمكن لمالك الشركة أو مديرها فقط التوقيع. يمكنك هنا الاطلاع على حالة كل طلب. |
| `company.trust.sign.onlyOwner` | التوقيع لمالك الشركة أو مديرها فقط |
| `company.trust.sign.declineNote` | سيُبلَّغ برو قطر بأنك رفضت الطلب. يمكنك طلب تفويض جديد في أي وقت. |
| `company.trust.sign.signedToastText` | يمكن لبرو قطر الآن التصرف نيابةً عنك. سارية حتى {until}. |

#### E-signature unavailability notice — `company.money.docs.*`

| Key | Arabic text |
|-----|-------------|
| `company.money.docs.esignTitle` | التفويضات والتوقيع الإلكتروني |
| `company.money.docs.esignUnavailableTitle` | التوقيع الإلكتروني غير متاح بعد |
| `company.money.docs.esignUnavailableText` | لا يمكن جمع التفويضات الموقّعة عبر الإنترنت حالياً. ارفع التفويض الموقّع كمستند، أو اطلب من معقّبكم ترتيب التوقيع. |

### 1.3 Staff — Signature Management — `staff.signatures.*`

Staff-facing strings that describe how signatures work. The legal note is especially important.

| Key | Arabic text |
|-----|-------------|
| `staff.signatures.title` | التوقيعات الإلكترونية |
| `staff.signatures.sub` | مستندات يقرؤها العملاء ويوقعونها داخل التطبيق: التوكيل والتفويض وخطابات التعاقد. |
| `staff.signatures.legalNote` | يجب أن يراجع محامٍ الصياغة القياسية قبل استخدامها مع عملاء حقيقيين. |
| `staff.signatures.newHelp` | يقرأ العميل النص ويوقع في التطبيق. لا يوقع الموظفون نيابة عنه أبداً. |
| `staff.signatures.k_poa` | توكيل |
| `staff.signatures.k_authorisation` | تفويض |
| `staff.signatures.kh_poa` | نص قياسي بالإنجليزية والعربية يُنشأ من اسم العميل ورقم السجل التجاري. |
| `staff.signatures.kh_authorisation` | نص قياسي بالإنجليزية والعربية يُنشأ من اسم العميل ورقم السجل التجاري. |
| `staff.signatures.emptyText` | اطلب من عميل توقيع توكيل أو تفويض. يصله إشعار ويوقع في حسابه. |

### 1.4 Government Updates — `company.inbox.updates.*`, `staff.updates.*`, `site.updates.*`

These strings describe regulatory change notifications sent to clients. The language must be clear and unambiguous.

| Key | Arabic text |
|-----|-------------|
| `company.inbox.updates.emptyText` | عندما تغيّر جهة حكومية قاعدة تمسّك ستظهر هنا. |
| `company.inbox.updates.sub` | إعلانات تمسّ شركتك مع ما تغيّر وما نحتاجه منك. |
| `company.inbox.updates.severity.critical` | تأثير مرتفع |
| `company.inbox.updates.severity.important` | مهم |
| `staff.updates.publishWarning` | النشر ينشئ إصدار المتطلبات الجديد ويطلب المستندات من العملاء المتأثرين ويرسل الإشعارات. لا يمكن التراجع، بل السحب فقط. |
| `staff.updates.withdrawHelp` | السحب يبطل إصدارات المتطلبات التي أنشأها هذا التحديث ويعفي طلبات المستندات المفتوحة. يُبلَّغ العملاء. |
| `staff.updates.waiveHelp` | لم يعد على العميل رفع هذا المستند. يُسجَّل السبب في التدقيق. |
| `staff.updates.researchNote` | {n} من المسودات مصدرها بحث تغييرات قواعد 2025/2026. تحقق من كل منها لدى الجهة وأضف النص العربي واختر الجمهور قبل النشر. |

### 1.5 Compliance & Trust — `site.trust.*`, `company.money.docs.deleteText`

| Key | Arabic text |
|-----|-------------|
| `company.money.docs.deleteText` | يُزال من الخزنة ومن رادار الانتهاء. تُحفظ الملفات خلال مدة الاحتفاظ القانونية. |
| `site.trust.lead` | كيف يحمي المنتج بياناتك اليوم. لا ندّعي أي شهادة اعتماد. |
| `site.trust.policy.refund` | سياسة الاسترداد |
| `site.trust.policy.terms` | شروط الخدمة |
| `site.trust.policy.privacy` | سياسة الخصوصية |
| `site.faq.password.a` | لا. نعمل بتفويضك ومستنداتك، ولا نطلب كلمة مرور بوابتك الشخصية أبداً. |

### 1.6 Staff Shortcuts Description — `staff.shortcuts.sub`

| Key | Arabic text |
|-----|-------------|
| `staff.shortcuts.sub` | اضغط G ثم حرفاً للانتقال إلى شاشة. لا تعمل أثناء الكتابة في حقل. |

---

## Part 2: E-Signature Legal Templates for Lawyer Review

The following contract texts are generated dynamically by the backend (`backend/signatures/services.py`, function `default_document`). They are inserted verbatim into documents that clients sign. A lawyer must review and approve these before the platform goes live with real clients.

The placeholder variables (`{en_party}`, `{pen}`, `{months}`, `{scope_en}`, etc.) are filled at runtime from the client's company name, commercial registration number, and the platform's legal name.

**Important note in source code:** `"Built in bilingual texts. They are plain contract wording, NOT legal advice: have them reviewed before going live."`

---

### 2.1 Power of Attorney (POA) — English body

```
I, the undersigned, on behalf of {en_party}, appoint {pen} as our representative (PRO)
to submit, follow up and collect transactions with the government authorities of the
State of Qatar for the services we request through the ProQatar platform{: scope_en if provided}.

1. The representative may submit applications and documents, pay government fees on our
   behalf at cost against a receipt, and receive the resulting documents.
2. The representative may not sell, transfer or encumber any asset of ours, and may not
   act outside the services we request in the platform.
3. This authorisation is valid for {months} months from the date of signature unless we
   revoke it earlier in writing.
4. I confirm that I am authorised to sign for the party named above and that the details
   I give are correct.
```

**English title:** "Power of attorney for government transactions"

---

### 2.2 Power of Attorney (POA) — Arabic body

```
أنا الموقّع أدناه، نيابةً عن {ar_party}، أوكّل {par} ممثلاً (مندوب علاقات حكومية)
لتقديم ومتابعة واستلام المعاملات لدى الجهات الحكومية في دولة قطر للخدمات التي نطلبها
عبر منصة برو قطر{: scope_ar if provided}.

1. يحق للوكيل تقديم الطلبات والمستندات ودفع الرسوم الحكومية نيابةً عنا بالتكلفة
   مقابل إيصال، واستلام المستندات الناتجة.
2. لا يحق للوكيل بيع أي من أصولنا أو نقلها أو رهنها، ولا التصرف خارج الخدمات التي
   نطلبها في المنصة.
3. تسري هذه الوكالة لمدة {months} شهراً من تاريخ التوقيع ما لم نلغها كتابياً قبل ذلك.
4. أقرّ بأنني مخوّل بالتوقيع عن الجهة المذكورة أعلاه وأن البيانات التي أقدمها صحيحة.
```

**Arabic title:** "وكالة لإنجاز المعاملات الحكومية"

---

### 2.3 Authorisation — English body

```
On behalf of {en_party}, I authorise {pen} to access the documents and information we
upload to the ProQatar platform and to use them only to prepare and submit the transactions
we request{: scope_en if provided}.

This authorisation is valid for {months} months from the date of signature unless
withdrawn in writing.
```

**English title:** "Authorisation to {pen}"

---

### 2.4 Authorisation — Arabic body

```
نيابةً عن {ar_party}، أفوّض {par} بالاطلاع على المستندات والمعلومات التي نرفعها إلى
منصة برو قطر واستخدامها فقط لإعداد وتقديم المعاملات التي نطلبها{: scope_ar if provided}.

يسري هذا التفويض لمدة {months} شهراً من تاريخ التوقيع ما لم يُسحب كتابياً.
```

**Arabic title:** "تفويض إلى {par}"

---

### 2.5 Questions for the Lawyer

Please advise on the following:

1. Is the POA wording sufficient to authorise a PRO agent to submit and collect government transactions in Qatar on behalf of a commercial entity?
2. Does the authorisation wording adequately limit the scope to prevent misuse (clause 2 of POA)?
3. Is "months from the date of signature" a valid duration mechanism under Qatari law, or does a specific end date need to be stated?
4. Must the POA be notarised or attested before Qatari government authorities will accept it?
5. Is electronic signature (a drawn or typed signature captured in a web app with SHA-256 hash) legally valid for this type of document in Qatar?
6. The Arabic title uses "وكالة" (tawkeel/agency). Is this the correct legal term for this type of PRO authorisation?
7. Should the platform's legal name in Arabic ("برو قطر") match the commercial registration name exactly?

---

## Part 3: Review Checklist

- [ ] Native speaker review of all Arabic strings in Part 1 is complete
- [ ] Any corrections have been applied to `web/messages/ar.json`
- [ ] Lawyer review of POA template (Sections 2.1 and 2.2) is complete
- [ ] Lawyer review of Authorisation template (Sections 2.3 and 2.4) is complete
- [ ] Lawyer questions in Section 2.5 have been answered and acted upon
- [ ] Any corrections to legal templates have been applied to `backend/signatures/services.py` (function `default_document`)
- [ ] Owner has confirmed both reviews are complete before allowing real clients to sign
