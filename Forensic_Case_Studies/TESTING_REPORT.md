# Forensic Case Studies — Testing Report

**Date:** 2026-12-08
**Application:** EvidenceFusion AI (`minor-project-nsxk`)
**Scope:** 10 fictional forensic case-study documents → created, ingested, parsed, graphed and displayed end-to-end.

## What was tested (and how)

| Layer | Method |
|---|---|
| Document generation | `Forensic_Case_Studies/generate_cases.py` (python-docx) → 10 `.docx` + `Master_Index.csv` + `Master_Index.docx` |
| Offline parse | `test_documents.py` — extraction, 13-section parse, category, findings, conclusion, graph |
| API end-to-end | `test_api.py` — login → case → multipart upload → `GET /evidence/{id}/content` |
| Web UI end-to-end | Real browser: case selection → file chosen through the actual `<input type=file>` → **Ingest** button → evidence table row → **View** button → DocumentViewer (Overview / Full Document / Relationship Graph / Raw Text tabs) |
| Mobile | 390 × 844 viewport: no horizontal overflow, dialog fits, tabs usable, graph renders |
| Console | Captured during full sweep: **0 errors / 0 warnings** |

Two independent upload paths were verified for all 10 files:
1. **API** — `POST /evidence/{case_id}/upload` (multipart) → 10/10 HTTP 200.
2. **Web UI** — browser file input + Ingest button into case `FC-UI-TEST-20261208` (case id 4) → table rows 1 → 10, each with `Ingested … as a working copy` confirmation.

## Testing report table

| Case ID | Case Title | File Created | Uploaded | Processed | Displayed | Final Status |
|---|---|---|---|---|---|---|
| FC-2026-001 | Homicide of a Night-Shift Supervisor at a Riverside Warehouse | Yes (41,659 B) | Yes (API + UI) | Yes — 13/13 sections, 8 items, 7 findings, graph 27n/27e | Yes — Case ID, title, category, status, findings, conclusion, hash `2f7c46ec…` | **PASS** |
| FC-2026-002 | Ransomware Infiltration of a Regional Hospital Network | Yes (41,178 B) | Yes (API + UI) | Yes — 13/13, 9 items, 7 findings, graph 26n/25e | Yes — all fields + hash `38222207…` | **PASS** |
| FC-2026-003 | Deleted Message Recovery in an Extortion Investigation | Yes (40,740 B) | Yes (API + UI) | Yes — 13/13, 8 items, 7 findings, graph 24n/24e | Yes — all fields + hash `b29d1de2…` | **PASS** |
| FC-2026-004 | Embezzlement Through Fictitious Vendor Accounts | Yes (40,857 B) | Yes (API + UI) | Yes — 13/13, 9 items, 7 findings, graph 25n/24e | Yes — all fields + hash `eb1a446e…` | **PASS** |
| FC-2026-005 | Latent Fingerprint Identification on a Safe Burglary | Yes (40,840 B) | Yes (API + UI) | Yes — 13/13, 9 items, 9 findings, graph 27n/29e | Yes — all fields + hash `55e30210…` | **PASS** |
| FC-2026-006 | Blunt-Force Trauma Reconstruction in a Domestic Homicide | Yes (41,081 B) | Yes (API + UI) | Yes — 13/13, 8 items, 8 findings, graph 25n/25e | Yes — all fields + hash `f116b2c5…` | **PASS** |
| FC-2026-007 | Forged Land-Title Deeds in a Property Fraud Ring | Yes (40,889 B) | Yes (API + UI) | Yes — 13/13, 9 items, 7 findings, graph 25n/28e | Yes — all fields + hash `42d4d4f9…` | **PASS** |
| FC-2026-008 | Clandestine Synthesis Laboratory in an Abandoned Farmhouse | Yes (40,916 B) | Yes (API + UI) | Yes — 13/13, 9 items, 8 findings, graph 26n/29e | Yes — all fields + hash `08789075…` | **PASS** |
| FC-2026-009 | Sexual Assault Forensic Medical Kit Examination | Yes (41,035 B) | Yes (API + UI) | Yes — 13/13, 7 items, 8 findings, graph 23n/23e | Yes — all fields + hash `e7e8a3c4…` | **PASS** |
| FC-2026-010 | Fatal Two-Vehicle Collision at a Rural Intersection | Yes (41,216 B) | Yes (API + UI) | Yes — 13/13, 9 items, 9 findings, graph 27n/30e | Yes — all fields + hash `ec272d86…` | **PASS** |

**Totals: 10/10 created · 10/10 uploaded (both paths) · 10/10 processed · 10/10 displayed · 10/10 PASS.**

All 13 required sections were present in every document:
Case ID, Case Title, Case Background, Incident Description, Crime Scene Details,
Evidence Collected, Forensic Examination Required, Investigation Procedure,
Tools and Techniques Used, Forensic Findings, Evidence Analysis, Conclusion, Case Status.

## Bugs found during testing and fixed

1. **Wrong category on 3 documents** — the parser inferred category from the whole body text, so generic words ("document", "mobile") leaked in. Fixed by reading the DOCX author metadata (`docProps/core.xml → cp:category`) first, then title, then body, with specific-first keyword ordering. Retested: 10/10 categories correct.
2. **Graph legend counts wrong** (`Case · 27, Evidence · 0`) — the legend read a mismatched counts key. Fixed by counting node types directly from the node list. Verified: `Case · 1, Evidence · 8, Finding · 7, Technique · 11`.
3. **Dead "View" button** — previously did nothing. Wired to a new `DocumentViewer` modal (Overview / Full Document / Relationship Graph / Raw Extracted Text).

## Non-case-study fallback (verified)

`Master_Index_upload_probe.csv` (arbitrary text, not a case study) was uploaded through the UI:
the viewer shows a clear notice — *"Text was extracted successfully, but this file does not follow the forensic case-study structure…"* — and still renders the complete raw text. No crash, no blank screen.

## Limitations (honest disclosure)

1. **The deployed (live) site does not have these features yet.** The new backend endpoint `GET /evidence/{id}/content` currently returns **404 on Render** (`https://evidencefusion-api-6ggi.onrender.com`) because the backend has not been redeployed, and the Netlify frontend still serves the previous build. All results above were produced against the **local** build (`http://127.0.0.1:8000`, backend + `frontend/dist` served together). Making it live requires a backend redeploy (git push → Render) and a frontend deploy (drag-drop `frontend/dist` or a Netlify build).
2. **Render free tier uses ephemeral storage** — uploaded files live on the instance disk and may be lost on redeploy/restart. Records and hashes survive in SQLite only while the disk persists. This is a pre-existing platform limitation, not specific to these case studies.
3. **Text extraction limits:** `.docx`/`.pdf`/plain text only. Archives (`.zip`, `.rar`, `.7z`) are stored, hashed and verified but deliberately not decompressed (decompression-bomb risk). PDFs beyond 400 pages are truncated. Extracted text sent to the browser is capped at 60,000 characters (truncation is flagged in the UI).
4. **Documents are fictional.** No real people, places, agencies or events. Any resemblance is coincidental.
5. **Duplicate content is allowed by design** — the same file can be ingested into more than one case (each ingest records its own custody entry). The test data therefore contains case 3 (`FC-DEMO-20261208`) and case 4 (`FC-UI-TEST-20261208`) each holding all 10 documents, plus one CSV probe file in case 3.
6. **No document delete endpoint exists** in the current API, so test evidence rows were left in place rather than removed destructively.

## Reproduction

```powershell
# 1. regenerate documents
C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe Forensic_Case_Studies\generate_cases.py

# 2. offline parse check (10/10)
C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe test_documents.py

# 3. API end-to-end (backend running on 127.0.0.1:8000)
C:\Users\ABHISHEK\AppData\Local\Programs\Python\Python310\python.exe test_api.py
```

Artifacts: `api_test_report.json` (machine-readable per-file results),
`Forensic_Case_Studies/Master_Index.csv` (Case ID, Title, Filename, Category, Status).
