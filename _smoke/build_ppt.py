"""Build the minor-project PPT from the departmental template.

Template: 21 slides (1 cover + 19 numbered sections + guidelines), all "Blank"
layout with TextBox title / accent bar / body TextBox 3 / footer / page number.
We replace instructional body text with real content, add figures where the
template asks for visuals, delete the guidelines slide, renumber the visual
slide (template skips 20).
"""
import copy
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

TEMPLATE = r"C:\Users\ABHISHEK\Downloads\DFS_Project_PPT_Template_2026_27.pptx"
OUTPUT = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_PPT_Chitra_Aggarwal.pptx"
FIGS = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\_smoke\figs"

DARK = RGBColor(0x23, 0x23, 0x23)
BLUE = RGBColor(0x1F, 0x4E, 0x79)
GRAY = RGBColor(0x64, 0x64, 0x64)
FONT = "Times New Roman"

prs = Presentation(TEMPLATE)


# ----------------------------------------------------------------- helpers
def _clear_runs(p_el, para):
    for r in list(para.runs):
        r._r.getparent().remove(r._r)
    for tag in ("a:br", "a:fld"):
        for el in p_el.findall(qn(tag)):
            p_el.remove(el)


def set_lines(shape, lines, default_size=20):
    """Replace a text frame's paragraphs, cloning the last template paragraph
    when more lines are needed (preserves pPr spacing/indent defaults).

    lines: str, or (text, size_pt, bold, color) tuples.
    """
    tf = shape.text_frame
    tx = tf._txBody
    ps = tx.findall(qn("a:p"))
    tmpl = copy.deepcopy(ps[-1])
    while len(tx.findall(qn("a:p"))) < len(lines):
        tx.append(copy.deepcopy(tmpl))
    ps = tx.findall(qn("a:p"))
    for extra in ps[len(lines):]:
        tx.remove(extra)

    for p_el, line in zip(tx.findall(qn("a:p")), lines):
        if isinstance(line, str):
            text, size, bold, color = line, default_size, False, DARK
        else:
            text = line[0]
            size = line[1] if len(line) > 1 and line[1] else default_size
            bold = line[2] if len(line) > 2 else False
            color = line[3] if len(line) > 3 and line[3] else DARK
        para = next(p for p in tf.paragraphs if p._p is p_el)
        _clear_runs(p_el, para)
        run = para.add_run()
        run.text = text
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.name = FONT
        run.font.color.rgb = color


def retext(shape, text):
    """Replace text keeping the first run's original formatting."""
    tf = shape.text_frame
    for p in list(tf.paragraphs)[1:]:
        p._p.getparent().remove(p._p)
    para = tf.paragraphs[0]
    if para.runs:
        para.runs[0].text = text
        for r in para.runs[1:]:
            r._r.getparent().remove(r._r)
    else:
        run = para.add_run()
        run.text = text


def by_name(slide, name):
    for sh in slide.shapes:
        if sh.name == name:
            return sh
    raise KeyError(f"{name} not on slide")


def img_size(path):
    with Image.open(path) as im:
        return im.size


def add_picture_fit(slide, path, box_x, box_y, box_w, box_h):
    """Insert a picture centred inside the given box, aspect preserved."""
    px, py = img_size(path)
    aspect = px / py
    w, h = box_w, box_w / aspect
    if h > box_h:
        h, w = box_h, box_h * aspect
    left = Inches(box_x + (box_w - w) / 2)
    top = Inches(box_y + (box_h - h) / 2)
    return slide.shapes.add_picture(path, left, top, Inches(w), Inches(h))


def add_caption(slide, text, x, y, w, h, size=11, color=GRAY, bold=False):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.name = FONT
    r.font.color.rgb = color
    return tb


def side_image(slide, body, fig_name, caption):
    """Shrink the body text to the left column and place a figure right."""
    body.width = Inches(6.0)
    path = f"{FIGS}\\{fig_name}"
    add_picture_fit(slide, path, 7.05, 1.70, 5.50, 3.60)
    add_caption(slide, caption, 7.05, 5.45, 5.50, 0.70)


# ------------------------------------------------------------- slide 1 cover
s = prs.slides[0]
retext(by_name(s, "TextBox 7"),
       "PROJECT TITLE: EvidenceFusion AI \u2014 Digital Evidence Integrity "
       "& Verification Platform")
retext(by_name(s, "TextBox 8"),
       "Chitra Aggarwal  |  2403212013  |  B.Sc. (Hons.) Forensic Science, "
       "Semester V  |  Supervisor: ______________")

# ------------------------------------------------- slides 2-19: body content
CONTENT = {
    1: [  # 2. PROJECT OVERVIEW
        "Project Title: EvidenceFusion AI \u2014 Digital Evidence Integrity, "
        "Correlation and Verification Platform",
        "Student Name(s): Chitra Aggarwal",
        "Enrollment No.(s): 2403212013",
        "Programme / Semester: B.Sc. (Hons.) Forensic Science, Semester V",
        "Supervisor: ____________________________________________",
        "Submission Date: 28 December 2026",
        "Live deployment: minor-project-8i9f.netlify.app (frontend) backed "
        "by a REST API on Render",
    ],
    2: [  # 3. BACKGROUND & INTRODUCTION
        "Digital evidence now appears in almost every case type: chat "
        "exports, call detail records, documents, images and disk images.",
        "Its evidentiary value rests on integrity \u2014 provable that it has "
        "not changed since collection, and attributable to who handled it "
        "(Casey, 2011).",
        "In practice the path from collection to report is split across "
        "separate tools; each handover is manual and rarely recorded.",
        "This project addresses that path in one browser-based platform, "
        "without ever modifying the original evidence.",
    ],
    3: [  # 4. PROBLEM STATEMENT
        "Existing workflows treat acquisition, correlation, timeline "
        "reconstruction and reporting as separate, disconnected steps.",
        "Correlation output does not retain the hash of the files it was "
        "built from, and timelines are rebuilt from scratch each time.",
        "Consequence: findings are difficult to reproduce, audit, or defend "
        "when challenged.",
        "Measurable goal: carry one evidence object from ingestion to "
        "summary with every step logged \u2014 SHA-256/512, user, timestamp.",
    ],
    4: [  # 5. AIM & OBJECTIVES
        ("Aim: design and implement a web platform that preserves "
         "digital-evidence integrity from ingestion to report.", 20, True),
        "Objective 1: ingest case-study documents with SHA-256/512 hashing "
        "and read-only originals.",
        "Objective 2: visualise entity relationships and event timelines "
        "from verified metadata.",
        "Objective 3: keep AI-generated summaries visibly separate from "
        "verified findings.",
        "Objective 4: validate the workflow with automated test suites on "
        "the live deployment.",
    ],
    5: [  # 6. LITERATURE REVIEW
        "ISO/IEC 27037:2012 defines identification, collection, acquisition "
        "and preservation of digital evidence.",
        "NIST SP 800-101 Rev. 1 extends comparable guidance to mobile "
        "device examination (NIST, 2012).",
        "Casey (2011) ties evidentiary value to demonstrable integrity and "
        "a reproducible process; Carrier (2005) shows file system structure "
        "itself is evidence.",
        "Gap: no small, auditable system carries the same evidence object "
        "from ingestion to graph, timeline and summary while writing down "
        "every step.",
    ],
    6: [  # 7. MULTIDISCIPLINARY APPROACH
        "Digital Forensics: acquisition, preservation, examination and "
        "analysis; chain of custody recorded for every action.",
        "Cyber Security: authentication, role-based access, server-side "
        "secrets and OWASP Top Ten controls.",
        "AI/ML: Gemini-based report summarisation, labelled as model output "
        "and separated from verified results.",
        "Forensics defines what must be provable, security keeps the "
        "platform trustworthy, AI accelerates reading \u2014 without "
        "touching evidence.",
    ],
    7: [  # 8. DATASET / DIGITAL EVIDENCE
        "Source: ten synthetic case-study documents seeded automatically at "
        "first boot (case FC-LIVE-20261208).",
        "Type: investigative reports (PDF/DOCX/TXT) across forensic, cyber "
        "and financial categories.",
        "Acquisition: deterministic seed script \u2014 identical documents "
        "on every fresh deployment.",
        "Integrity: SHA-256 recorded at ingestion; originals stored "
        "read-only and never modified.",
        "Ethics: demonstration data only \u2014 no real case files and no "
        "personal data.",
    ],
    8: [  # 9. TOOLS & TECHNOLOGIES
        "Frontend: React 18 + Vite + Tailwind CSS; Cytoscape.js for "
        "graphs; Plotly.js for timelines.",
        "Backend: FastAPI, Pydantic and SQLAlchemy with SQLite; Python 3.10.",
        "AI: Google Gemini API, called only from the server; the key never "
        "reaches the browser.",
        "Storage: Cloudflare R2 for evidence objects.",
        "Deployment: Netlify (frontend) and Render (API); version-controlled "
        "on GitHub.",
    ],
    9: [  # 10. METHODOLOGY / WORKFLOW
        "Ingest \u2192 hash (SHA-256/512) \u2192 store immutable original "
        "\u2192 extract metadata.",
        "Correlate \u2192 relationship graph (Cytoscape) and event timeline "
        "(Plotly).",
        "Verify \u2192 recompute hashes on demand; log user, time and action "
        "for each step.",
        "Summarise \u2192 Gemini draft, stored separately and labelled as AI "
        "output.",
        "Report \u2192 export findings with hashes and audit trail attached.",
    ],
    10: [  # 11. IMPLEMENTATION / FORENSIC ANALYSIS
        "Two roles: investigator submits, administrator reviews, allots a "
        "unique case number and assigns \u2014 JWT auth with server-side "
        "role checks.",
        "Evidence uploaded once and referenced everywhere; originals never "
        "rewritten.",
        "Audit log gives an end-to-end chain-of-custody view for each case.",
        "Live deployment validated automatically: 17 API, 9 route, 22 "
        "interaction, 5 mobile and 5 dual-session checks \u2014 all "
        "passing.",
    ],
    11: [  # 12. AI / MACHINE LEARNING COMPONENT
        "Role: draft summaries of case reports to speed reading \u2014 never "
        "to determine findings.",
        "Model: Google Gemini, invoked through the backend; the API key "
        "stays server-side.",
        "Flow: report text in \u2192 structured summary out, stored as a "
        "separate labelled artefact.",
        "Grounding: every summary is checked against its source document "
        "and must cite it.",
        "Forensic relevance: model output is visibly separated from "
        "hash-verified results in the interface.",
    ],
    12: [  # 13. CYBER SECURITY COMPONENT
        "Threats: tampering with evidence, unauthorised case access, secrets "
        "leaking into the client bundle.",
        "Controls: JWT sessions pinned per browser tab, role-based "
        "access, HTTPS, secrets confined to the server.",
        "Evidence at rest: read-only originals plus hash verification detect "
        "any alteration.",
        "Finding: OWASP Top Ten checks passed; no secrets in the frontend "
        "build; every action is attributable.",
    ],
    13: [  # 14. RESULTS & FINDINGS
        "Live suites: 17/17 API, 10/10 routes, 22/22 interactions, 5/5 "
        "mobile, 5/5 dual-session \u2014 all pass.",
        "Workflow suites: 55 API + 16 browser checks of submit \u2192 "
        "review \u2192 assign, plus a 3-account \u00d7 14-scenario "
        "assignment-access security suite \u2014 all pass.",
        "Hash verification: 10/10 case-study documents match their "
        "recorded SHA-256; the seed restores data after each redeploy.",
        "Key findings: integrity is provable, the workflow is reproducible, "
        "and AI output stays separable.",
    ],
    14: [  # 15. DISCUSSION
        "Results match the literature: integrity must be provable at every "
        "step (Casey, 2011; ISO/IEC, 2012).",
        "The contribution is continuity \u2014 one evidence object carried "
        "across modules instead of re-keyed between tools.",
        "Reliability: hashes give binary, checkable answers that need no "
        "interpretation.",
        "Validity: conclusions are limited to the ten-document "
        "demonstration dataset.",
    ],
    15: [  # 16. LIMITATIONS
        "Dataset: ten synthetic documents; no real casework, a deliberate "
        "ethical choice.",
        "Storage: SQLite suits demonstration scale, not production-grade "
        "multi-user durability.",
        "AI module: the cloud model needs network access; the rest of the "
        "platform works without it.",
        "Scope: no disk imaging or mobile acquisition \u2014 constrained by "
        "classroom hardware and licences.",
    ],
    16: [  # 17. CONCLUSION & FUTURE SCOPE
        "A working platform demonstrates forensic integrity end to end, "
        "verified by automated tests.",
        "Contribution: continuity of one evidence object plus a visible "
        "chain of custody in a browser tool.",
        "Future scope: larger datasets, offline-capable AI models, more "
        "artefact types, multi-user deployment.",
        ("Takeaway: integrity is a property a student project can build "
         "for \u2014 and prove.", 20, True),
    ],
    17: [  # 18. REFERENCES (APA 7th)
        "Casey, E. (2011). Digital evidence and computer crime (3rd ed.). "
        "Academic Press.",
        "Carrier, B. D. (2005). File system forensic analysis. "
        "Addison-Wesley.",
        "ISO/IEC. (2012). ISO/IEC 27037:2012: Guidelines for identification, "
        "collection, acquisition and preservation of digital evidence. ISO.",
        "NIST. (2012). Guidelines on mobile device forensics "
        "(NIST SP 800-101 Rev. 1). NIST.",
        "OWASP. (2021). OWASP Top Ten. https://owasp.org/www-project-top-ten/",
        "Google. (2024). Gemini API documentation. "
        "https://ai.google.dev/",
        "Mitchell, M. (2019). Artificial intelligence: A guide for thinking "
        "humans. Farrar, Straus and Giroux.",
    ],
    18: [  # 19. THANK YOU / QUESTIONS
        ("Thank You", 32, True, BLUE),
        ("Questions & Discussion", 22, False, DARK),
        ("Student(s): Chitra Aggarwal \u2014 2403212013", 18, False, DARK),
        ("Supervisor: ______________________________________", 18, False, DARK),
    ],
}

for idx, lines in CONTENT.items():
    slide = prs.slides[idx]
    body = by_name(slide, "TextBox 3")
    size = 16 if idx == 17 else 20   # references run smaller to fit
    set_lines(body, lines, default_size=size)

# ------------------------------------------- side figures on 7/10/11/14
side_image(prs.slides[6], by_name(prs.slides[6], "TextBox 3"),
           "fig1_framework.png",
           "Figure 1. Multidisciplinary conceptual framework")
side_image(prs.slides[9], by_name(prs.slides[9], "TextBox 3"),
           "fig2_workflow.png",
           "Figure 2. Evidence processing workflow")
side_image(prs.slides[10], by_name(prs.slides[10], "TextBox 3"),
           "fig5_dashboard.png",
           "Figure 5. Administrator dashboard")
side_image(prs.slides[13], by_name(prs.slides[13], "TextBox 3"),
           "fig3_results.png",
           "Figure 3. Automated verification results on the live deployment")

# ------------------------------------- slide 20: visual / evidence highlights
s20 = prs.slides[19]
retext(by_name(s20, "TextBox 1"), "20. VISUAL / EVIDENCE HIGHLIGHTS")
retext(by_name(s20, "TextBox 11"), "20")

BOXES = [
    ("Rectangle 3", "TextBox 4", "fig6_graph.png",
     "Figure 6. Evidence relationship graph"),
    ("Rectangle 5", "TextBox 6", "fig7_threatreplay.png",
     "Figure 7. ThreatReplay timeline module"),
    ("Rectangle 7", "TextBox 8", "fig8_antitrace.png",
     "Figure 8. AntiTrace integrity verification module"),
]
for rect_name, ph_name, fig, cap in BOXES:
    rect = by_name(s20, rect_name)
    x = rect.left / 914400
    y = rect.top / 914400
    w = rect.width / 914400
    h = rect.height / 914400
    add_picture_fit(s20, f"{FIGS}\\{fig}", x + 0.10, y + 0.20,
                    w - 0.20, h - 1.10)
    ph = by_name(s20, ph_name)
    ph.top = Inches(y + h - 0.85)
    ph.height = Inches(0.75)
    set_lines(ph, [(cap, 11, False, DARK)])

retext(by_name(s20, "TextBox 9"),
       "Figures 6\u20138. Evidence relationship graph (left), ThreatReplay "
       "timeline (middle) and AntiTrace integrity verification (right) "
       "\u2014 all running on the live deployment.")

# ------------------------------------- delete the guidelines slide (last)
sldIdLst = prs.slides._sldIdLst
last = list(sldIdLst)[-1]
rId = last.get(qn("r:id"))
prs.part.drop_rel(rId)
sldIdLst.remove(last)

prs.save(OUTPUT)
print(f"saved: {OUTPUT}")
print(f"slides: {len(prs.slides)}")
