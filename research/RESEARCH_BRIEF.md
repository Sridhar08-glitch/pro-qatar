# Research brief: REAL, CURRENT Qatar government service data (fees, required documents, process)

Today is 26 November 2026. The product ProQatar (a PRO services company) needs the REAL, UP-TO-DATE government fee, required documents, validity and process for each service in its catalogue. The current numbers in `C:\hope\pro-qatar-design\assets\catalog.js` are SAMPLES and must be replaced by researched facts, each with its source.

## Your job
For every service assigned to you (list in your task message; the catalogue is `catalog.js`), research the OFFICIAL current information on the live web and write structured results. You may also discover services missing from the catalogue or services that no longer exist, or that changed name, authority or process; report those too.

## Sources (in this order of trust)
1. **Official**: the Hukoomi portal (hukoomi.gov.qa, the Qatar government service portal), and the ministry/authority sites: Ministry of Interior (moi.gov.qa, Metrash2 service pages), Ministry of Labour, Ministry of Commerce and Industry (moci.gov.qa), Ministry of Public Health (moph.gov.qa) and PHCC/HMC health card pages, General Tax Authority (gta.gov.qa / Dhareeba), Ministry of Municipality, Ministry of Justice (moj.gov.qa), Ministry of Foreign Affairs (mofa.gov.qa), Ministry of Education and Higher Education, Qatar Chamber, QFC, Qatar Free Zones Authority, General Authority of Customs, Civil Defence, Kahramaa, Ministry of Environment and Climate Change, GRSIA. Ministries were reorganised in recent years (for example the Labour ministry and the municipality/environment ministries): confirm the CURRENT authority names and website addresses.
2. **Secondary cross-checks only**: law firms, PRO/typing centre price lists, expat guides, news. Use them to cross-check and to find what the official page does not say, never as the only source for a fee. Mark them as secondary.
Never invent a fee, a document or a duration. If you cannot find it, say so. If sources disagree, record both and explain.

## How to research
- Load the web tools first if they are deferred: ToolSearch with query "select:WebSearch,WebFetch". The search tool is US-only and returns many listicles: prefer opening the official pages with WebFetch (try the Hukoomi service page for each service, which usually lists fees, required documents, steps, and duration). Some official pages are JavaScript-rendered or block automated access: try alternatives (English and Arabic versions, PDF circulars, the authority's own "services guide", news announcements of fee changes, the ministry's decisions in the Official Gazette / Al Meezan).
- Record the exact URL and the date you retrieved it (26 Nov 2026). Quote nothing at length (short facts only, in your own words); do not copy large passages of copyrighted text.
- Be careful with: fee components (application fee, issuance fee, fine, express fee, typing centre fee, medical fee, translation fee), validity periods (1, 2, 3, 5 years), nationality or category variations, who the applicant is (employer vs employee vs sponsor), whether the service moved to an online-only channel (Metrash2, Hukoomi, authority portals), and whether a "Tasheel"/service-centre fee applies.
- Distinguish: **government fee** (paid to the authority), **third-party fees** (medical test centre, translation, courier), and our service fee (NOT researched: it is the company's own price; leave it out).
- Arabic: record the official Arabic service name where available.

## Output (one JSON file per category: `C:\hope\ProQatar\research\<category>.json`, plus `<category>.md` summary)
A JSON object `{ "category": "...", "retrieved_on": "2026-11-26", "services": [ ... ] }`. Each service (use the catalogue `id`):
```json
{
  "id": "rp-renew",
  "official_name": { "en": "...", "ar": "..." },
  "authority": "MOI",
  "authority_current_name": { "en": "...", "ar": "..." },
  "status": "active | renamed | merged | online_only | discontinued | unclear",
  "channel": "Metrash2 app | Hukoomi | authority portal | service centre | other",
  "applicant": "employer | employee | sponsor | company | individual",
  "government_fees": [ { "label": "...", "amount_qar": 0, "unit": "per application | per year | per person | ...", "conditions": "...", "source": 1 } ],
  "third_party_fees": [ { "label": "...", "amount_qar": 0, "notes": "...", "source": 2 } ],
  "validity": "e.g. 5 years",
  "processing_time": { "official": "e.g. 3 working days", "typical_days": [3, 5] },
  "required_documents": [ { "key": "passport", "name_en": "...", "name_ar": "...", "notes": "...", "mandatory": true, "source": 1 } ],
  "steps": [ "short step", "..." ],
  "conditions_and_exceptions": [ "..." ],
  "penalties_for_late_renewal": "...",
  "sources": [ { "n": 1, "url": "...", "type": "official | secondary", "title": "...", "retrieved_on": "2026-11-26", "language": "en|ar" } ],
  "confidence": "high | medium | low | unverified",
  "confidence_reason": "why",
  "needs_human_verification": ["what exactly to confirm with the authority"],
  "changes_vs_catalogue": "differences versus the catalogue entry (documents added or removed, authority change, duration)"
}
```
Use `null` for anything you could not establish: NEVER guess a number. `confidence`: high only when an official page states it in 2025 or 2026 and nothing contradicts it; medium when official but older or only partly stated, or when two good secondary sources agree; low when only secondary; unverified when not found.
Also add at the end of the JSON a `"missing_services"` array (services you found that the catalogue lacks, with the same schema) and a `"catalogue_corrections"` array.
The markdown summary lists per service: confidence, the headline fee, key documents, and the open verification questions, plus a short note on the quality of the sources.

## Rules
Work only in `C:\hope\ProQatar\research\`. Do not edit other files. Add no tool, brand or author attribution anywhere. Do not publish or send anything. Finish with an honest short report: how many services you covered, the confidence breakdown, what blocked you, and what a human must still verify.
