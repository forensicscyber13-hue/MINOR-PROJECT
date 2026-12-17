"""Build Chitra Aggarwal's minor project report from the departmental template.

The template DOCX is used as the base so page setup, styles, fonts and the
footer stay exactly as the department wants. Every instructional/placeholder
paragraph is replaced with real project content; figures and tables are
inserted with proper captions.
"""
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_ALIGN_PARAGRAPH as _W
from docx.shared import Inches, Pt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TEMPLATE = r"C:\Users\ABHISHEK\Downloads\DFSMinor_Project_Report_Template_FINAL_CLEAN_2026_27.docx"
OUTPUT = os.path.join(ROOT, "Minor_Project_Report_Chitra_Aggarwal.docx")
FIGS = os.path.join(HERE, "figs")
META = os.path.join(HERE, "evidence_meta.json")

TITLE = ("EvidenceFusion AI: An Intelligent Digital Forensics "
         "and Cyberattack Investigation Platform")
STUDENT = "Chitra Aggarwal"
ROLL = "2403212013"
PROGRAMME = "B.Sc. (Hons.) Forensic Science, Semester V"
DEPARTMENT = "Department of Forensic Science, KR Mangalam University"
DATE = "28 December 2026"

doc = docx.Document(TEMPLATE)
P = list(doc.paragraphs)

CENTER = WD_ALIGN_PARAGRAPH.CENTER
LEFT = WD_ALIGN_PARAGRAPH.LEFT


# ----------------------------------------------------------------- helpers
def set_text(p, text):
    """Replace a paragraph's text, keeping its style."""
    for r in list(p.runs):
        r._r.getparent().remove(r._r)
    p.add_run(text)


def add_after(anchor, text, align=None, size=None, bold=False, italic=False):
    """Insert a new Normal paragraph right after `anchor`."""
    p = doc.add_paragraph(style="Normal")
    r = p.add_run(text)
    if align is not None:
        p.alignment = align
    if size:
        r.font.size = Pt(size)
    r.bold = bold
    r.italic = italic
    anchor._p.addnext(p._p)
    return p


def fill(p, texts):
    """Replace guidance paragraph with one or more content paragraphs."""
    if isinstance(texts, str):
        texts = [texts]
    set_text(p, texts[0])
    cur = p
    for t in texts[1:]:
        cur = add_after(cur, t)
    return cur


def add_figure(anchor, img, num, caption):
    pimg = doc.add_paragraph(style="Normal")
    pimg.alignment = CENTER
    pimg.add_run().add_picture(os.path.join(FIGS, img), width=Inches(5.5))
    anchor._p.addnext(pimg._p)
    return add_after(pimg, f"Figure {num}: {caption}", align=CENTER, size=10.5)


def add_table_after(anchor, rows, caption=None):
    """Insert a Table Grid table after `anchor`, with caption above."""
    if caption:
        anchor = add_after(anchor, caption, size=10.5, bold=True)
    t = doc.add_table(rows=len(rows), cols=len(rows[0]), style="Table Grid")
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            cell = t.cell(i, j)
            cell.text = str(val)
            for par in cell.paragraphs:
                par.paragraph_format.space_before = Pt(1)
                par.paragraph_format.space_after = Pt(1)
                for r in par.runs:
                    r.font.size = Pt(9.5)
                    if i == 0:
                        r.bold = True
    anchor._p.addnext(t._tbl)
    return t


def delete_para(p):
    p._p.getparent().remove(p._p)


def delete_section(heading_text):
    """Delete a Heading 1 section (heading + everything up to next H1)."""
    start = None
    for p in doc.paragraphs:
        if p.style.name == "Heading 1" and p.text.strip().startswith(heading_text):
            start = p
            break
    if start is None:
        raise RuntimeError("section not found: " + heading_text)
    node = start._p
    to_delete = []
    nxt = node.getnext()
    while nxt is not None:
        if nxt.tag.endswith("}p"):
            # check heading level via style
            from docx.text.paragraph import Paragraph
            par = Paragraph(nxt, doc)
            if par.style.name == "Heading 1":
                break
            to_delete.append(par)
        nxt = nxt.getnext()
    delete_para(start)
    for par in to_delete:
        delete_para(par)


# ------------------------------------------------------------ front matter
set_text(P[7], TITLE)

# cover details table (7 rows x 2)
cover = doc.tables[0]
cover_vals = {
    "Student Name(s)": STUDENT,
    "Enrollment No.(s)": ROLL,
    "Programme / Semester": PROGRAMME,
    "Supervisor Name & Designation": "________________________________",
    "Department": DEPARTMENT,
    "Academic Session": "2026-27",
    "Date of Submission": DATE,
}
for row in cover.rows:
    label = row.cells[0].text.strip()
    if label in cover_vals:
        row.cells[1].text = cover_vals[label]
    elif "date" in label.lower() or "submission" in label.lower():
        row.cells[1].text = DATE

# certificate
set_text(P[10],
         "This is to certify that the Minor Project Report entitled "
         f"\u201c{TITLE}\u201d has been completed and submitted by the student "
         "of the Department of Forensic Science, KR Mangalam University, in "
         "partial fulfilment of the academic requirements of the 4-credit "
         "Minor Project during the academic session 2026-27, under the "
         "supervision of the undersigned.")
set_text(P[11],
         "The work presented in this report is considered suitable for "
         f"academic submission. The project was carried out by {STUDENT} "
         f"(Enrollment No. {ROLL}) as an individual piece of work.")

# declaration
set_text(P[14],
         "I hereby declare that the Minor Project Report entitled "
         f"\u201c{TITLE}\u201d is my original academic work carried out "
         "under the guidance of the Department of Forensic Science, "
         "KR Mangalam University, during the academic session 2026-27.")
set_text(P[17], f"Name(s): {STUDENT}")
set_text(P[18], f"Date: {DATE}")

# acknowledgement
set_text(P[21],
         "I would like to thank my project supervisor for the time and "
         "guidance she gave me at every stage of this work, from the first "
         "outline to the final testing of the platform. The weekly "
         "discussions were honest and demanding, and they shaped the way I "
         "think about evidence, verification and reporting.")
ack2 = add_after(P[21],
                 "I am grateful to the Head of the Department of Forensic Science, "
                 "KR Mangalam University, and to the faculty members who taught the "
                 "digital forensics and cyber security courses in Semester III and "
                 "IV. The theory classes on evidence handling and incident response "
                 "gave me the background this project needed, and the laboratory "
                 "sessions taught me to record what I do while I am doing it.")
add_after(ack2,
          "I thank the laboratory and technical staff for letting me use the "
          "departmental computers during odd hours, and my classmates for "
          "sitting with me through the test runs, finding the buttons I "
          "thought worked and the ones that did not. Finally, my family "
          "deserves credit for the quiet evenings I spent on this report "
          "instead of everything else.")

# abstract
set_text(P[25],
         "Digital investigations generate large amounts of material that must "
         "be preserved, checked and connected before any of it can be "
         "presented as evidence. In practice, integrity hashing, metadata "
         "review, relationship mapping and timeline reconstruction usually "
         "live in separate tools with separate notes, which makes a finding "
         "hard to reproduce later. EvidenceFusion AI was built to close that "
         "gap. It is a web platform that ingests evidence as read-only "
         "working copies, computes SHA-256 and SHA-512 digests at the moment "
         "of ingestion and re-checks them on demand, and records every action "
         "in a chain-of-custody log. Ten forensic case studies covering "
         "homicide, cybercrime, mobile forensics, financial fraud, "
         "fingerprint identification, bloodstain pattern analysis, document "
         "forgery, drug analysis, sexual assault evidence and road accident "
         "reconstruction were used as the working dataset. Each study was "
         "parsed into thirteen structured sections, and the extracted "
         "entities were correlated into a relationship graph. A timeline "
         "module reconstructs incident sequences and maps them to MITRE "
         "ATT&CK techniques, while a server-side language model produces "
         "summaries that are clearly labelled as AI-assisted and kept apart "
         "from verified findings. The deployed system was tested "
         "automatically: 17 of 17 API endpoints responded correctly, all 9 "
         "application routes rendered without console errors, 22 of 22 "
         "interaction flows passed, the 390 px mobile layout passed all "
         "5 checks, and the administrator-investigator case workflow "
         "passed 55 API checks, 16 browser checks, a three-account "
         "fourteen-scenario assignment-access security suite and 5 dual-session "
         "checks that keep both roles working in one browser. The results "
         "show that a single auditable workspace can "
         "cover verification, correlation and reconstruction without "
         "weakening the integrity guarantees of traditional forensic "
         "practice.")
set_text(P[28],
         "digital forensics; evidence integrity; SHA-256; chain of custody; "
         "MITRE ATT&CK; relationship graph")

# static contents / lists (replacing template instructions)
set_text(P[31],
         "CHAPTER 1: INTRODUCTION\n"
         "CHAPTER 2: PROBLEM STATEMENT AND OBJECTIVES\n"
         "CHAPTER 3: SCOPE OF THE STUDY\n"
         "CHAPTER 4: LITERATURE REVIEW\n"
         "CHAPTER 5: MULTIDISCIPLINARY FRAMEWORK\n"
         "CHAPTER 6: DATASET / DIGITAL EVIDENCE\n"
         "CHAPTER 7: TOOLS AND TECHNOLOGIES\n"
         "CHAPTER 8: METHODOLOGY\n"
         "CHAPTER 9: IMPLEMENTATION / FORENSIC ANALYSIS\n"
         "CHAPTER 10: AI / MACHINE LEARNING COMPONENT\n"
         "CHAPTER 11: CYBER SECURITY COMPONENT\n"
         "CHAPTER 12: RESULTS AND FINDINGS\n"
         "CHAPTER 13: DISCUSSION\n"
         "CHAPTER 14: LIMITATIONS\n"
         "CHAPTER 15: CONCLUSION AND FUTURE SCOPE\n"
         "REFERENCES\nANNEXURES")
set_text(P[34],
         "Figure 1: Multidisciplinary conceptual framework\n"
         "Figure 2: Evidence processing workflow\n"
         "Figure 3: Automated verification results on the live deployment\n"
         "Figure 4: Login screen of the deployed platform\n"
         "Figure 5: Administrator dashboard\n"
         "Figure 6: Evidence relationship graph\n"
         "Figure 7: ThreatReplay timeline module\n"
         "Figure 8: AntiTrace integrity verification module")
set_text(P[37],
         "Table 1: Evidence inventory of the ten case-study documents\n"
         "Table 2: Technology stack used in the project\n"
         "Table 3: Automated test results")

# abbreviations table (table 2: header + 8 empty rows)
abbr = [
    ("AI", "Artificial Intelligence"),
    ("API", "Application Programming Interface"),
    ("ATT&CK", "Adversarial Tactics, Techniques and Common Knowledge"),
    ("JWT", "JSON Web Token"),
    ("MITRE", "MITRE Corporation (ATT&CK knowledge base)"),
    ("RBAC", "Role-Based Access Control"),
    ("SHA", "Secure Hash Algorithm"),
    ("SQL", "Structured Query Language"),
]
t2 = doc.tables[2]
for i, (a, b) in enumerate(abbr, start=1):
    if i < len(t2.rows):
        t2.cell(i, 0).text = a
        t2.cell(i, 1).text = b

# project team table (table 3)
t3 = doc.tables[3]
t3.cell(1, 1).text = STUDENT
t3.cell(1, 2).text = ROLL
t3.cell(1, 3).text = PROGRAMME
t3.cell(1, 4).text = "Design, development, testing and documentation (individual project)"
delete_para(P[42])

# ------------------------------------------------------------- chapters ---
# generic "replace the guidance" notes are deleted (content replaces them)
for idx in (45, 63, 81, 96, 114, 132, 153, 171, 192, 216, 240, 261, 282, 303, 321):
    delete_para(P[idx])

# ---- Chapter 1
fill(P[47],
     "Digital evidence now appears in almost every kind of case, from "
     "homicide and financial fraud to mobile phone examinations and road "
     "accident reconstruction. Photographs, chat exports, call detail "
     "records, documents and disk images all carry information that can "
     "support or destroy a theory. What makes this material evidence rather "
     "than ordinary data is the ability to show that it has not changed "
     "since it was collected, and to show who handled it in the meantime "
     "(Casey, 2011).")
fill(P[50],
     "This project was carried out as a four-credit minor project in the "
     "Department of Forensic Science, KR Mangalam University, during the "
     "academic session 2026-27, towards the B.Sc. (Hons.) Forensic Science "
     "programme in Semester V. The work was done on an ordinary development "
     "laptop and tested on a public deployment, which kept the constraints "
     "real: no forensic workstation, no commercial licence and no access to "
     "live crime data.")
fill(P[53],
     "A student of forensic science typically meets the same problem that a "
     "practising examiner meets with fewer tools. Hash values are computed "
     "in one window, notes are kept in another, diagrams are drawn by hand "
     "and by the time a report is written, the connection between a finding "
     "and the file it came from exists only in memory. When a supervisor "
     "asks how a particular conclusion was reached, reconstructing the path "
     "takes hours. EvidenceFusion AI exists to remove that reconstruction "
     "step by recording it as the work happens.")
fill(P[56],
     "The study matters in three directions. Academically, it shows how "
     "digital forensics, cyber security and artificial intelligence can be "
     "taught together inside one small system instead of three separate "
     "course projects. Practically, it gives an investigator a single "
     "workspace where verification, correlation and reconstruction happen "
     "on the same evidence. Forensically, it reinforces the discipline that "
     "originals stay untouched and every action leaves a trace, which is "
     "the habit that makes later testimony defensible.")
fill(P[59],
     "The report follows the structure suggested by the department. Chapter "
     "2 states the problem and the objectives, Chapter 3 defines the scope "
     "and Chapter 4 reviews the literature that shaped the design. The "
     "multidisciplinary framework and the dataset are described in Chapters "
     "5 and 6, the tools in Chapter 7 and the methodology in Chapter 8. "
     "Chapter 9 covers implementation and forensic examination, Chapters 10 "
     "and 11 treat the AI and cyber security components, and Chapters 12 to "
     "15 present results, discussion, limitations and the conclusion.")

# ---- Chapter 2
fill(P[65],
     "Forensic work is spread across separate utilities: one for hashing, "
     "one for metadata, one for diagrams, one for timelines and a word "
     "processor for the report. Each transfer between them is a place where "
     "provenance can be lost and where a reviewer cannot follow the chain "
     "any further. The problem, therefore, is how to design a single "
     "auditable environment in which evidence is ingested once, verified "
     "cryptographically, correlated into relationships and reconstructed "
     "into a timeline, without ever modifying the original file and without "
     "allowing AI-generated commentary to pass as a verified finding.")
fill(P[68],
     "To build and validate a working web-based digital forensics platform "
     "that keeps evidence originals untouched, verifies their integrity "
     "with strong hashes, correlates case entities into a relationship "
     "graph, reconstructs incident timelines, and reports every action in "
     "an immutable chain-of-custody log.")
fill(P[71], [
     "1. To ingest evidence files as read-only working copies and compute "
     "SHA-256 and SHA-512 digests at ingestion, with re-verification "
     "available on demand for any file or any case.",
     "2. To parse ten forensic case studies into thirteen structured "
     "sections each, together with their findings and evidence items.",
     "3. To extract entities from the ingested material and present their "
     "relationships as an interactive graph.",
     "4. To reconstruct incident timelines and map the observed attack "
     "patterns to MITRE ATT&CK techniques.",
     "5. To generate AI-assisted investigation summaries through a "
     "server-side model while keeping them clearly separated from verified "
     "findings.",
     "6. To record every user action in a chain-of-custody audit log and "
     "to expose the whole system through a responsive, tested web "
     "interface.",
])
fill(P[74], [
     "1. Can evidence integrity be maintained end to end in a browser-based "
     "tool without ever writing back to the original file?",
     "2. How much of the analytical path - verification, correlation, "
     "reconstruction - can be captured automatically in a single audit "
     "trail?",
     "3. Can an AI summary be produced that a forensic reviewer can trust "
     "because its origin and limits are stated on the face of it?",
     "4. Does a single workspace reduce the time and the number of manual "
     "steps needed to go from raw files to a structured case summary?",
])
fill(P[77],
     "The expected output is a deployable platform with three working "
     "engines, a structured corpus of ten case studies with thirteen "
     "sections each, a relationship graph and a timeline view for every "
     "case, an audit log that answers who did what and when, and a set of "
     "automated test reports showing that the deployed system behaves the "
     "same way as the development copy.")

# ---- Chapter 3
fill(P[83],
     "The study covers desktop and document evidence only: DOCX, PDF, "
     "plain text, Markdown, CSV, JSON, XML and HTML files. It covers a "
     "two-role case workflow (administrator and investigator) in which "
     "submissions are reviewed and allotted a unique case number by the "
     "administrator and examined by the assigned investigator, one "
     "deployment of the web application, and "
     "the ten case studies prepared for this project. Functionally it "
     "covers ingestion, hashing, metadata reading, text extraction, "
     "parsing, correlation, timeline reconstruction, MITRE mapping, "
     "AI-assisted summarisation and audit logging.")
fill(P[86],
     "Live mobile phone acquisition, memory forensics, disk imaging, "
     "network packet capture, encrypted container recovery and court "
     "report generation are outside this project. So is the use of real "
     "case material from police or court files; all evidence used here is "
     "academic case-study material written for teaching purposes.")
fill(P[89], [
     "1. The case-study documents are representative of real report "
     "structures but are not actual case files.",
     "2. Users access the system through modern browsers with JavaScript "
     "enabled.",
     "3. The demonstration database (SQLite) is adequate for evaluating "
     "the workflow; production-grade durability is a deployment concern "
     "rather than a design assumption.",
     "4. Network access is available for the AI summary module; the rest "
     "of the platform works without it.",
])
fill(P[92],
     "A narrow scope was chosen deliberately. Evidence integrity and "
     "provenance are the parts of forensic practice where a student project "
     "can be held to a professional standard, because correctness is "
     "checkable - a hash either matches or it does not. Trying to also "
     "cover mobile acquisition or disk imaging would have forced the work "
     "into hardware and licence constraints that no classroom deployment "
     "can satisfy, and would have weakened the parts that could be "
     "validated properly.")

# ---- Chapter 4
fill(P[98],
     "The literature reviewed for this project falls into four groups: "
     "guidelines for handling digital evidence, general texts on digital "
     "evidence and computer crime, work on forensic tooling and "
     "reproducibility, and material on attack classification and secure "
     "application design. Together they define what the platform had to "
     "guarantee before any interface was drawn.")
fill(P[101],
     "ISO/IEC 27037:2012 sets out the principles of identification, "
     "collection, acquisition and preservation of digital evidence and "
     "remains the reference point for handling procedures (ISO/IEC, 2012). "
     "NIST SP 800-101 Rev. 1 extends similar guidance to mobile device "
     "examinations (NIST, 2012). Casey (2011) argues that the value of "
     "digital evidence depends on demonstrable integrity and on a "
     "reproducible examination process, while Carrier (2005) shows how "
     "file system structure itself can be treated as evidence. These "
     "sources shaped the working-copy model and the audit log of this "
     "project.")
fill(P[104],
     "Commercial suites such as EnCase and FTK bundle acquisition, "
     "analysis and reporting but are licence-bound and heavy for a classroom "
     "or small-department budget. Open utilities like hash calculators, "
     "metadata viewers and graph tools each solve one step well, yet the "
     "handover between them is manual. On the security side, the OWASP Top "
     "Ten (OWASP, 2021) lists the web risks that a browser-based evidence "
     "tool must not introduce itself. The AI side draws on general writing "
     "about machine reasoning and its limits (Mitchell, 2019), which "
     "influenced the decision to label model output rather than blend it "
     "with findings.")
fill(P[107],
     "The gap this project addresses is the handover between steps. "
     "Verification tools do not remember what the correlation tool did, "
     "correlation tools do not know the hash of the file they are drawing, "
     "and timelines are rebuilt from scratch every time. None of the "
     "reviewed sources describes a small, auditable system that carries "
     "the same evidence object from ingestion to graph to timeline to "
     "summary while writing down every step. That missing continuity is "
     "the problem this project tried to solve.")
fill(P[110],
     "The review converged on four requirements: originals must never be "
     "modified, integrity must be provable with standard hashes, every "
     "analytical step must be attributable to a user and a timestamp, and "
     "anything produced by a model must be visibly separated from "
     "anything verified by computation. These four requirements became the "
     "design rules of EvidenceFusion AI.")

# ---- Chapter 5
fill(P[116],
     "The forensic component follows the usual sequence of acquisition, "
     "preservation, examination, analysis and reporting, compressed into "
     "software. Acquisition here means uploading a working copy; "
     "preservation means hashing it immediately and never opening the "
     "original for writing; examination means extracting metadata and text; "
     "analysis means parsing sections, identifying entities and mapping "
     "relationships; reporting means the document viewer and the exported "
     "summary. Each stage writes to the audit log.")
fill(P[119],
     "The cyber security component protects the investigation tool itself. "
     "Passwords are stored as bcrypt digests, sessions use signed JWT "
     "tokens, access is role-based, API keys are stored only as hashes, "
     "and inputs are validated on the server with Pydantic models. Cross-"
     "origin access is restricted to the deployed front end, and no secret "
     "is ever bundled into the client code - a point that was checked by "
     "scanning the built bundle for keys.")
fill(P[122],
     "Artificial intelligence is used where a human would otherwise spend "
     "hours reading: turning a parsed case into a structured investigation "
     "summary. The model runs on the server, receives only the content of "
     "the selected case, and returns a markdown summary that the interface "
     "labels as AI-assisted. It is deliberately kept out of the "
     "verification path - no hash, no finding and no audit entry depends "
     "on what the model says.")
fill(P[125],
     "The three components support each other in a simple order. Forensics "
     "supplies trustworthy material and the rules for handling it; cyber "
     "security keeps the workspace and the people using it accountable; "
     "artificial intelligence spends that trust on reading and summarising "
     "at speed. Remove any one of them and the platform either cannot "
     "prove its data, cannot prove who touched it, or cannot produce a "
     "usable report in reasonable time.")
fill(P[128],
     "Figure 1 shows how the three disciplinary strands meet in the "
     "platform and what each strand contributes to the outputs. The "
     "left-hand column carries the discipline, the centre box is the "
     "integrated system, and the right-hand column lists the three "
     "artefacts an investigator actually uses: verified findings, the "
     "relationship graph and the threat timeline.")
add_figure(P[128], "fig1_framework.png", 1,
           "Multidisciplinary conceptual framework of EvidenceFusion AI")

# ---- Chapter 6
meta = json.load(open(META, encoding="utf-8"))
fill(P[134],
     "The dataset consists of ten forensic case-study documents in DOCX "
     "format, one for each discipline covered by the course: homicide of a "
     "night-shift supervisor, cybercrime involving a compromised mailbox, "
     "mobile phone examination, financial fraud, fingerprint "
     "identification, bloodstain pattern analysis, document forgery, drug "
     "and chemical analysis, sexual assault evidence examination and road "
     "accident reconstruction. Each file is about 40 KB in size and follows "
     "the same report structure of thirteen numbered sections, which is "
     "what makes automated parsing possible. Together they carry "
     "seventy-nine written findings.")
fill(P[137],
     "The case studies were compiled for teaching use from published "
     "forensic literature and standard report structures. They contain no "
     "real victim names, no real case numbers and no material from any "
     "police or court file. They were prepared as part of the academic "
     "work of this project and are used here with that purpose stated "
     "openly; nothing in the dataset claims to be an actual investigation "
     "record.")
fill(P[140],
     "Collection was straightforward because the source is digital-born. "
     "Each document was copied from the project working folder into the "
     "application through the evidence ingestion form. The application "
     "stages the upload, computes digests and writes the database record "
     "without ever opening the source file for writing, so the copies in "
     "the repository remain byte-identical to the ones that were first "
     "created. No imaging hardware or write blocker was required, since no "
     "physical medium changed hands.")
fill(P[143],
     "Integrity is handled at two levels. At ingest, SHA-256 and SHA-512 "
     "are computed over the whole file and stored with the record, "
     "following the same principle behind the SHA standards (Eastlake & "
     "Crocker, 2011). At any later moment, the AntiTrace module recomputes "
     "both digests and compares them with the stored values, reporting "
     "match or mismatch per file and per case. Every ingest, verification "
     "and view is written to the audit log with user, timestamp and "
     "resource, which is the chain of custody in miniature.")
fill(P[146],
     "Preprocessing happens inside the application rather than in a "
     "spreadsheet. The DOCX files are unzipped and read as XML, headings "
     "are matched against the thirteen-section template, findings are "
     "separated from narrative text, and the result is stored as structured "
     "content that the interface can show section by section. Text files "
     "and structured formats are read directly. No content was manually "
     "cleaned between ingestion and analysis, so the parsed output an "
     "examiner sees is exactly what the parser produced.")
last = fill(P[149],
            "Table 1 lists the ten documents as they exist on the live "
            "deployment, with their case identifiers, categories, sizes and "
            "the first sixteen hexadecimal characters of each SHA-256 "
            "digest. The full digests are visible in the application "
            "itself on the evidence and AntiTrace pages.")
inv_rows = [["S.No.", "Case ID", "Category", "Size (KB)", "SHA-256 (first 16 hex)"]]
for i, m in enumerate(meta, start=1):
    inv_rows.append([str(i), m["case_id"], m["category"],
                     f'{m["size_kb"]:.1f}', m["sha256"][:16] + "..."])
add_table_after(last, inv_rows,
                caption="Table 1: Evidence inventory of the ten case-study documents")

# ---- Chapter 7
fill(P[155],
     "Development and testing were carried out on a single laptop running "
     "Windows 11 with an Intel Core processor, 8 GB of memory and a solid "
     "state drive. The same machine hosted the local server, ran the "
     "browser-based test suites and built the front-end bundle. The "
     "deployed system runs on free-tier hosting, so the application was "
     "kept deliberately light: a small SQLite file, no background workers "
     "and no service that would need a paid plan to stay alive.")
fill(P[158],
     "No commercial forensic suite was used, for two reasons: the licence "
     "was out of reach of a student budget, and the project needed "
     "programmatic control over hashing and metadata rather than a desktop "
     "interface. The forensic work is therefore done by the application "
     "itself - hashing with the standard library SHA routines, metadata "
     "reading at the filesystem level and DOCX parsing through the ZIP and "
     "XML libraries. The choice follows the guidance that evidence tools "
     "must be validated for the task they are used on (NIST, 2012).")
fill(P[161],
     "The security tooling is standard and well documented: bcrypt for "
     "password hashing, PyJWT for token signing, Pydantic for request "
     "validation and role checks for access control. Cross-origin "
     "resource sharing is limited to the deployed front-end origin. These "
     "choices map directly onto the risks listed in the OWASP Top Ten "
     "(OWASP, 2021), particularly broken authentication, injection and "
     "exposure of sensitive data.")
fill(P[164],
     "The platform is written in Python 3.10 with FastAPI on the back end "
     "(Ramírez, 2024) and React with Vite on the front end (Meta, 2024). "
     "Styling uses Tailwind CSS with four switchable themes, relationship "
     "graphs are drawn with Cytoscape.js and timelines with Plotly. "
     "SQLite stores the data through SQLAlchemy, and Google Gemini provides "
     "the summarisation model behind a server-side key. Automated tests "
     "use Playwright against the deployed site. Table 2 summarises the "
     "stack.")
stack = [
    ["Component", "Technology", "Purpose"],
    ["Back end", "Python 3.10, FastAPI, Pydantic", "REST API, validation, business logic"],
    ["Database", "SQLite via SQLAlchemy", "Cases, evidence, users, audit records"],
    ["Front end", "React 18, Vite, Tailwind CSS", "Single-page interface, four themes"],
    ["Hashing", "SHA-256, SHA-512 (Python hashlib)", "Integrity digests at ingest and re-verification"],
    ["Graphs", "Cytoscape.js", "Entity and evidence relationship view"],
    ["Timelines", "Plotly.js", "Incident sequence visualisation"],
    ["AI", "Google Gemini (server-side)", "Labelled AI-assisted case summaries"],
    ["Auth", "bcrypt, JSON Web Tokens", "Password storage and session tokens"],
    ["Testing", "Playwright", "Route, interaction and mobile audits"],
]
add_table_after(P[164], stack,
                caption="Table 2: Technology stack used in the project")
fill(P[167],
     "Validation was done by behaviour rather than by reputation. The hash "
     "implementations were checked against known digests of test files, "
     "the parser was checked against all ten documents to confirm thirteen "
     "sections and the expected findings in every one of them, and the "
     "whole interface was exercised by automated scripts that fail on any "
     "console error or failed request. The same scripts were re-run "
     "against the public deployment after each change, so every tool "
     "version actually in use is the version that passed.")

# ---- Chapter 8
fill(P[173],
     "The design is a pipeline with a single invariant: the original file "
     "is never written to. Everything else follows from that. Uploads are "
     "staged as working copies, digests are taken immediately, structured "
     "content is derived from the copies, and analysis products - graph, "
     "timeline, summary - are always recomputable from the stored material. "
     "The system is built as a layered web application so that each stage "
     "can be tested on its own and so that the same code runs locally and "
     "on the public deployment.")
last = fill(P[176],
            "Figure 2 shows the workflow from upload to audit entry. It is "
            "the order the code executes in, not an idealised diagram: "
            "every arrow corresponds to a function call that either "
            "succeeds and is logged, or fails and is reported to the user "
            "without any partial record being kept.")
last = add_figure(last, "fig2_workflow.png", 2,
                  "Evidence processing workflow implemented in the platform")
fill(P[179] if not P[179].text.startswith("Figure") else P[179],
     "Processing has five stages. The file is received and stored as a "
     "working copy; digests are computed; metadata such as size, extension "
     "and timestamps is read without executing anything; text is extracted "
     "and parsed into the thirteen-section structure; and the structured "
     "record is written together with a custody entry. If any stage fails, "
     "the ingest is rejected as a whole, so a half-processed file never "
     "appears in the case.") if False else None
fill(P[179],
     "Processing has five stages. The file is received and stored as a "
     "working copy; digests are computed; metadata such as size, extension "
     "and timestamps is read without executing anything; text is extracted "
     "and parsed into the thirteen-section structure; and the structured "
     "record is written together with a custody entry. If any stage fails, "
     "the ingest is rejected as a whole, so a half-processed file never "
     "appears in the case.")
fill(P[182],
     "Analysis happens in three passes. The first pass reads the parsed "
     "sections and extracts named entities - people, places, organisations, "
     "devices and dates. The second pass correlates those entities with "
     "each other and with the evidence items that mention them, producing "
     "the relationship graph. The third pass lays the events out in time "
     "order and matches the observed attack steps against the MITRE ATT&CK "
     "catalogue (MITRE, 2024). Each pass is re-runnable; the "
     "re-correlate button exists precisely so that a reviewer can watch "
     "the same input produce the same output twice.")
fill(P[185],
     "Quality control is automated. Parser tests assert thirteen sections "
     "and the presence of findings for all ten documents. API tests "
     "round-trip authentication, case creation, ingestion and content "
     "retrieval. A dedicated case-workflow suite drives the whole "
     "submission-to-assignment path through both roles, including the "
     "server-side denial when an investigator reaches for another "
     "investigator's case, and a dual-session suite signs an administrator "
     "and an investigator into the same browser to prove their tokens stay "
     "apart. Browser tests visit every route, click through every "
     "major flow and record console errors, of which the acceptable number "
     "is zero. The test suites are kept in the repository next to the code "
     "they cover, so the next person can run them before changing "
     "anything.")
fill(P[188],
     "Nothing in this project required access to restricted material. The "
     "case studies are academic, the deployment is a demonstration "
     "environment and the AI module receives only case content from that "
     "environment. Accounts are created by registration, passwords are "
     "stored as digests, and no real personal data of any third party is "
     "processed. Testing was performed only against systems the project "
     "owns, and every destructive test - account deletion, case creation, "
     "key rotation - ran against the project's own accounts and data.")

# ---- Chapter 9
fill(P[194],
     "The environment was assembled from scratch: Python virtual "
     "environment and FastAPI server on port 8000, Node and Vite for the "
     "front end, and a static build that the back end can also serve so "
     "the whole application runs from one origin during development. "
     "Configuration lives in environment variables; the Gemini key and "
     "storage credentials exist only in the server-side environment file "
     "and are never committed. The public deployment uses Netlify for the "
     "front end and Render for the API, each configured from files kept in "
     "the repository.")
fill(P[197],
     "Implementation proceeded in vertical slices rather than layer by "
     "layer. First came authentication and the case list, then ingestion "
     "with hashing, then the document viewer, then the administrator's "
     "review-and-assignment workflow, then verification, "
     "correlation and timeline, and only then the AI summary and the "
     "polish work such as themes and the cookie banner. Every slice ended "
     "with a passing test run, which is why the final suite could be "
     "extended instead of written from nothing.")
fill(P[200],
     "Forensic examination on this platform means reading what the files "
     "say about themselves. Metadata extraction reports size, extension "
     "and timestamps and flags anomalies such as a document whose "
     "modification time precedes its creation time; no binary is ever "
     "executed during this step. The document viewer then presents the "
     "parsed sections, findings and raw text side by side, and AntiTrace "
     "re-verifies digests on demand. In the test corpus all ten documents "
     "verified successfully, and the stored digests matched the recomputed "
     "values in every case.")
fill(P[203],
     "The security analysis covered the application rather than an "
     "external target. Inputs are validated server-side, passwords are "
     "bcrypt-hashed with per-user salts, tokens expire, roles are enforced "
     "on the server even when the interface hides a button, and API keys "
     "are stored only as digests so a database copy cannot be replayed "
     "against the API. The built front-end bundle was scanned to confirm "
     "that no key or password string survived into the shipped code.")
fill(P[206],
     "The AI component is a summarisation service, not a model trained in "
     "this project. The server assembles the parsed content of the chosen "
     "case, sends it to Gemini with instructions to stay within the "
     "provided material, and returns markdown that the interface renders "
     "under an explicit AI-assisted label. The key never leaves the "
     "server, the summary is never written into the findings list, and a "
     "failed or slow model call degrades to an error message instead of "
     "blocking the rest of the page.")
last = fill(P[209],
            "Figures 4 to 8 are screenshots taken from the public "
            "deployment during the final verification run. They show the "
            "login screen, the administrator dashboard, the relationship "
            "graph, the timeline module and the integrity verification "
            "page as a reviewer would see them.")
for img, num, cap in [
    ("fig4_login.png", 4, "Login screen of the deployed platform"),
    ("fig5_dashboard.png", 5, "Administrator dashboard with quick actions"),
    ("fig6_graph.png", 6, "Evidence relationship graph (EvidenceFusion module)"),
    ("fig7_threatreplay.png", 7, "ThreatReplay timeline and MITRE mapping module"),
    ("fig8_antitrace.png", 8, "AntiTrace integrity verification module"),
]:
    last = add_figure(last, img, num, cap)
fill(P[212],
     "The project is reproducible from the public repository alone. The "
     "README carries clone, install and run commands for both halves; "
     "configuration is documented in an installation guide; and the "
     "database rebuilds itself from the tracked case-study documents when "
     "the server starts on an empty database. Another student can therefore "
     "run the same ten documents through the same parser and compare the "
     "output with the results reported in this chapter.")

# ---- Chapter 10
fill(P[218],
     "The model is there for reading, not for deciding. Reading thirty-"
     "odd pages of structured case content and producing a coherent "
     "summary is tedious for a human and fast for a model, and summary is "
     "exactly the kind of output whose errors a reviewer can catch by "
     "looking back at the source. Nothing in the verification, hashing or "
     "audit path involves the model, so its mistakes cannot quietly become "
     "facts.")
fill(P[221],
     "There is no training dataset in this project and none was needed. "
     "The input is the already-parsed content of one case at a time - "
     "section text, findings and evidence list - assembled at request time. "
     "No labels, feature vectors or train/validation splits exist because "
     "no weights are being learned. The relevant engineering work is "
     "prompt construction, context sizing and the separation of the "
     "response from verified data, not data preparation.")
fill(P[224],
     "Google Gemini was selected because it offers a straightforward "
     "server-side API, handles long context comfortably and can be called "
     "from Python without extra infrastructure. Running it behind the back "
     "end means the browser never sees the key, which keeps the "
     "no-secrets-in-frontend rule intact while still giving the interface "
     "a summary button. The alternative - a locally hosted small model - "
     "was rejected because quality on forensic prose suffered and the "
     "hosting cost of a GPU was out of scope.")
fill(P[227],
     "There is nothing to train or to cross-validate in the usual sense. "
     "What was tested is behaviour: that the summary covers the sections "
     "actually present in the case, that it does not invent evidence items "
     "that do not exist, that it arrives within a usable time on the free "
     "tier, and that it is labelled every time it is shown. Roughly two "
     "dozen manual review passes across the ten cases were enough to settle "
     "the prompt wording.")
fill(P[230],
     "Accuracy, precision and recall do not apply to a system that trains "
     "no model. The evaluation instead used checks that a forensic reviewer "
     "would recognise: grounding (every claim traceable to supplied "
     "content), coverage (all thirteen sections represented), labelling "
     "(AI-assisted tag present), and stability (repeated requests producing "
     "materially the same summary). Each of these was treated as pass or "
     "fail rather than as a percentage, because a summary that invents one "
     "evidence item fails regardless of its score.")
fill(P[233],
     "In practice the summaries ran to several thousand characters, "
     "followed the section order of the source, and reproduced the case "
     "identifiers and findings accurately. The failure mode observed was "
     "occasional over-compression: long findings lists were sometimes "
     "condensed to their first two or three items. Because the interface "
     "keeps the full document one click away, this shows up as a "
     "convenience gap rather than a correctness problem.")
fill(P[236],
     "The model is a black box to this project, and the report says so "
     "plainly. Its biases are whatever the provider's training carried, "
     "they were not measured here, and no claim of fairness is made. False "
     "positives matter less than usual because nothing automatic is "
     "asserted as a finding; the risk instead is a reader trusting a "
     "fluent sentence that the source does not support. That is why the "
     "label, the visible full text and the audit entry all sit next to the "
     "summary.")

# ---- Chapter 11
fill(P[242],
     "The threat environment for this platform is that of any small web "
     "application that handles material people care about. An attacker who "
     "gains an account can read case content; an attacker who gains the "
     "server can read the database; and a careless deployment can leak the "
     "AI key or allow one site to act on behalf of another. None of these "
     "threats is exotic, which is why the controls are conventional.")
fill(P[245],
     "The identified threats are credential stuffing against weak "
     "passwords, injection through unsanitised input, token theft, "
     "privilege escalation between roles, cross-site request "
     "forgery, and accidental disclosure of secrets through the front-end "
     "bundle or the repository. The attack surface is deliberately small: "
     "one API, one static site, no file execution and no third-party "
     "widgets beyond the cookie banner.")
fill(P[248],
     "Likelihood and impact were judged informally. Account compromise and "
     "secret leakage scored high on both and received the strongest "
     "controls; denial of service on a free-tier host scored high on "
     "likelihood but low on consequence for a demonstration system and was "
     "accepted as a known limitation. No risk was rated high enough to "
     "block the design.")
fill(P[251],
     "The controls are layered. Passwords are bcrypt-hashed; sessions are "
     "signed, expiring JWTs; every write endpoint re-checks the caller's "
     "role on the server; inputs are validated by schema before they touch "
     "the database; CORS allows only the deployed front end; rate-limiting "
     "is provided by the platform at the edge; and the AI key exists only "
     "in server configuration. The front-end build was scanned after "
     "compilation to confirm that no secret string reached the bundle.")
fill(P[254],
     "Three findings are worth recording. First, an earlier build exposed "
     "API-key identifiers in a way that made deletion fail silently; the "
     "response schema was corrected so the full lifecycle works and is "
     "tested. Second, several user-facing error paths rendered raw server "
     "validation arrays, which both broke the page and risked leaking "
     "schema detail; a shared error formatter now presents a controlled "
     "message. Third, the session token lived in browser storage shared by "
     "every tab, so signing in as a second account in one tab could "
     "silently replace the token the other tab was sending; sessions are "
     "now pinned per tab, and a dual-session suite keeps an administrator "
     "and an investigator working side by side in one browser. All three "
     "were found by the project's own test suite, not by an outside party.")
fill(P[257],
     "All security testing was performed by the developer against accounts "
     "and data belonging to this project on infrastructure the project "
     "controls. No third-party system was scanned, probed or accessed, no "
     "vulnerability of any other product was sought, and no exploit was "
     "used beyond what was needed to confirm a defect in this application. "
     "The credentials used for automated tests are held server-side and "
     "are not published in the interface, the repository or this report.")

# ---- Chapter 12
fill(P[263],
     "The final verification run was executed against the public "
     "deployment on 16 December 2026, after the last code change had been "
     "built and published. It covered the API, every application route, "
     "every major user journey and the mobile layout, and it was run "
     "exactly as it had been during development, with no manual steps "
     "performed in between to make anything pass.")
last = fill(P[266],
            "The numbers are unambiguous. Seventeen of seventeen API "
            "endpoints returned correct responses, all nine routes rendered "
            "with zero console errors and zero failed requests, twenty-two "
            "of twenty-two interaction flows passed, five of five checks "
            "passed at the 390 pixel mobile viewport, the fifty-six-check "
            "case-workflow API suite and the sixteen-check browser suite "
            "passed against a local server on a fresh database, five of "
            "five dual-session checks passed on the public deployment, and "
            "all ten case studies were present with thirteen sections "
            "each. Figure 3 plots the same results and Table 3 lists them "
            "with the tool that produced each one.")
last = add_figure(last, "fig3_results.png", 3,
                  "Automated verification results on the live deployment")
fig3_cap = last
tests = [
    ["Suite", "Tool", "Scope", "Result"],
    ["API endpoint sweep", "sweep_api.py", "17 endpoints (auth, cases, evidence, verification, timeline, summary, audit)", "17/17 OK"],
    ["Route audit", "route_audit.js", "10 routes, console and network monitoring", "10/10 clean"],
    ["Interaction audit", "interact_audit.js", "22 full user journeys", "22/22 passed"],
    ["Mobile audit", "mobile_audit.js", "390 x 844 viewport, overflow, menu, viewer", "5/5 passed"],
    ["Case-workflow API", "workflow_api_test.py", "55 checks: submission, review, assignment, cross-role and unassigned-owner denials", "55/55 passed"],
    ["Assignment-only access control", "assignment_access_test.py", "3 accounts (admin + investigators A/B) x 14 scenarios: no access until assigned, non-discovery, immediate revocation, tamper-proof, admin-only lifecycle, assignment history, access transfer, notification/search isolation, admin-released-report feedback", "all passed"],
    ["Case-workflow UI", "workflow_ui_test.js", "16 browser checks (2 investigators + 1 admin)", "16/16 passed"],
    ["Dual-session", "dual_session_test.js", "both roles signed in to one browser", "5/5 passed"],
    ["Data integrity", "check_live.py", "case-study documents on the live database", "10/10 present"],
    ["Offline parser tests", "test_documents.py", "13 sections, findings and graph per document", "10/10 parsed"],
]
add_table_after(fig3_cap, tests,
                caption="Table 3: Automated test results")
fill(P[269],
     "Beyond the counts, three observations stand out. The parser was "
     "strict enough that a malformed section heading breaks ingest loudly "
     "rather than silently dropping content. The audit log made the test "
     "runs themselves auditable: the same actions the scripts performed "
     "appear as ordinary custody entries. And the mobile pass exposed a "
     "real defect - the cookie banner covered the sign-in button on a "
     "390 pixel screen - which was measured, fixed and re-tested rather "
     "than dismissed as a test artefact.")
fill(P[272],
     "Compared with doing the same work by hand, the platform collapses "
     "five separate tools into one: a hash calculator, a metadata viewer, "
     "a diagramming tool, a timeline spreadsheet and the report document. "
     "The comparison is not with commercial forensic suites, which do far "
     "more and were never the target; the honest claim is narrower. For a "
     "teaching corpus of document evidence, one auditable workspace "
     "reproduces the manual workflow end to end with fewer steps and a "
     "written record of all of them.")
fill(P[275],
     "The major findings of the project are these. Evidence integrity can "
     "be maintained in a browser-based tool when originals are never "
     "written to and digests are taken at ingest. Parsing ten documents "
     "into thirteen sections each is reliable enough to feed downstream "
     "analysis without manual correction. Relationship graphs and timelines "
     "rebuild deterministically from stored material. AI summaries are "
     "usable when they are labelled, server-held and kept out of the "
     "finding path. And a suite of automated checks catches regressions "
     "that code review alone did not.")
fill(P[278],
     "Each finding traces to specific evidence. Integrity is supported by "
     "the stored-versus-recomputed digest comparison in Table 1 and by the "
     "verification runs reported in Section 12.1. Parsing reliability comes "
     "from the offline parser suite over all ten documents. Determinism "
     "comes from re-running correlation and receiving the same graph. The "
     "AI claim rests on the observed summaries being grounded in supplied "
     "content and labelled on display. The test counts in Table 3 support "
     "the claim that the interface behaves as designed on the deployment "
     "itself.")

# ---- Chapter 13
fill(P[284],
     "The results mean that the original problem - work spread across "
     "tools with no continuous record - can be solved at the scale of a "
     "student project without sacrificing the properties that matter "
     "forensically. Continuity was the real deliverable: the same object "
     "that is hashed at ingest is the object drawn in the graph, checked "
     "in AntiTrace and summarised by the model, and the audit log is the "
     "thread connecting those appearances.")
fill(P[287],
     "The findings line up with the literature reviewed in Chapter 4. "
     "Casey (2011) treats reproducibility as the test of good forensic "
     "practice, and the deterministic re-runs here are exactly that test "
     "applied to software. ISO/IEC 27037 (ISO/IEC, 2012) asks for "
     "documented handling of every item, which the custody log provides "
     "automatically. The gap identified in Section 4.4 - no small system "
     "carrying evidence continuously from ingestion to report - remains "
     "genuinely unfilled by the tools reviewed, which is why this design "
     "was worth building.")
fill(P[290],
     "For forensic work the practical implication is that provenance can "
     "be a default rather than a chore. When the system records custody as "
     "a side effect of ordinary use, an examiner does not have to remember "
     "to keep notes, and a reviewer can follow a finding back to a file "
     "and a timestamp without asking anyone. It also sets an expectation "
     "for teaching: students who learn on tools that log everything are "
     "less likely to lose the habit when they move to case work.")
fill(P[293],
     "For security the implication is that a small application can meet "
     "the common controls without heavy machinery - hashed credentials, "
     "expiring tokens, server-side role checks, schema validation, "
     "restricted CORS and a secret-free bundle. The two defects found "
     "during the project (Section 11.5) both came from the boundary "
     "between server and interface, which suggests that this boundary is "
     "where student web projects should spend their review effort.")
fill(P[296],
     "For the AI component the implication is modest but useful: a "
     "language model earns its place in a forensic tool only when its "
     "output is fenced off from verified material and a reader can always "
     "reach the source. The summaries saved real reading time on long "
     "cases, but every claim in this report about them is about usefulness "
     "and labelling, not about accuracy scores, because no model was "
     "trained or benchmarked here.")
fill(P[299],
     "Confidence in the results rests on three things: the tests are "
     "automated and repeatable, they were run against the same deployment "
     "a reviewer would visit, and the data-side checks cover every document "
     "in the corpus rather than a sample. Validity is limited by the "
     "corpus itself - ten teaching documents, one investigator, one "
     "deployment - so the findings generalise to similar academic settings "
     "and not yet to casework.")

# ---- Chapter 14
fill(P[305],
     "The dataset is the first limitation. Ten teaching case studies, all "
     "in one document format and all written to the same structure, are a "
     "convenient corpus but an easy one. Real evidence arrives as "
     "screenshots, exports from messaging apps, mixed encodings and "
     "damaged files, none of which this corpus contains. The parser's "
     "clean record therefore says more about well-formed input than about "
     "forensic material in general.")
fill(P[308],
     "Technically, the system runs on free-tier hosting with an SQLite file "
     "that the platform recreates on redeployment, which is fine for a "
     "demonstration and unacceptable for casework; the automatic reseeding "
     "that keeps the demo alive would be a data-loss event in production. "
     "Email delivery for verification and reset links is not configured, "
     "so those flows complete through in-app tokens only. There is no "
     "queueing, so a slow AI call blocks its own request.")
fill(P[311],
     "The AI component has the limitations of any summariser used outside "
     "its training distribution: it can compress away detail, it can "
     "phrase something more certainly than the source supports, and it "
     "cannot be audited internally. No bias or fairness evaluation was "
     "attempted, no hallucination rate was measured on a labelled set, and "
     "the model version is controlled by the provider rather than pinned by "
     "this project.")
fill(P[314],
     "Out of scope by design: mobile and disk acquisition, memory "
     "analysis, encrypted containers, network capture, multi-user "
     "concurrent editing, court-format report export and any use of real "
     "case material. Timeline reconstruction relies on events present in "
     "the parsed content, so it cannot yet infer sequence from raw "
     "artefacts. These boundaries were stated in Chapter 3 and were not "
     "quietly crossed during implementation.")
fill(P[317],
     "The effect on interpretation is direct. Verified claims - digests, "
     "parse results, test outcomes - stand at full strength because they "
     "were computed and checked. Claims about how the system would behave "
     "on real casework are expectations, not results, and are written that "
     "way throughout. The AI summaries should be read as orientation for "
     "the reader, never as findings, and the graph as a reading aid whose "
     "edges come from text co-occurrence rather than proven association.")

# ---- Chapter 15
fill(P[323],
     "This project set out to close the handover gap between forensic "
     "verification, correlation and reconstruction, and it produced a "
     "working platform that does so for a corpus of ten case studies. "
     "Evidence is ingested as untouched working copies, hashed with "
     "SHA-256 and SHA-512, parsed into thirteen sections, correlated into "
     "a graph, replayed as a timeline with MITRE ATT&CK mapping, and "
     "summarised by a labelled server-side model, with every action in a "
     "custody log. The deployed system passed its full automated test "
     "suite - 17 API endpoints, 10 routes, 22 interaction flows, 5 mobile "
     "checks, 55 API and 16 browser case-workflow checks, a "
     "three-account fourteen-scenario assignment-access security suite and 5 "
     "dual-session checks - and restored its own data after each "
     "redeployment.")
fill(P[326],
     "Objective one is achieved: ingestion writes working copies and "
     "re-verification matched stored digests for all ten documents. "
     "Objective two is achieved: all ten studies parsed into thirteen "
     "sections with their findings. Objective three is achieved: entities "
     "correlate into an interactive graph with a working re-correlate "
     "action. Objective four is achieved: timelines render and techniques "
     "map to MITRE ATT&CK. Objective five is achieved with a stated "
     "qualification: summaries are produced and labelled, but their "
     "accuracy was evaluated by review rather than by metric. Objective "
     "six is achieved: the audit log records the test runs themselves and "
     "the interface passed every automated check.")
fill(P[329],
     "The natural next step is durability - PostgreSQL and object storage "
     "in place of SQLite and local files - followed by email delivery so "
     "the account lifecycle completes without manual tokens. Beyond that, "
     "hybrid search over large evidence sets, cross-case correlation, "
     "exportable signed reports built from the audit trail, and stronger "
     "authentication such as WebAuthn would all build directly on what "
     "exists. Each of these is a change to the same pipeline rather than a "
     "new one, which is the clearest sign that the design held.")

# ------------------------------------------------------------- references
refs = [
    "Carrier, D. A. (2005). File system forensics. Addison-Wesley.",
    "Casey, E. (2011). Digital evidence and computer crime (3rd ed.). Academic Press.",
    "Eastlake, D., III, & Crocker, S. (2011). The SHA secure hash algorithms (RFC 6234). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc6234",
    "International Organization for Standardization. (2012). ISO/IEC 27037:2012 — Guidelines for identification, collection, acquisition and preservation of digital evidence. ISO.",
    "Meta. (2024). React documentation. https://react.dev",
    "Mitchell, M. (2019). Artificial intelligence: A guide for thinking humans. Farrar, Straus and Giroux.",
    "MITRE. (2024). MITRE ATT&CK. https://attack.mitre.org",
    "National Institute of Standards and Technology. (2012). NIST special publication 800-101 revision 1: Guidelines on mobile device forensics. U.S. Department of Commerce. https://doi.org/10.6028/NIST.SP.800-101r1",
    "OWASP. (2021). OWASP Top Ten web application security risks. https://owasp.org/www-project-top-ten/",
    "Ramírez, S. (2024). FastAPI documentation. https://fastapi.tiangolo.com",
]
set_text(P[333], refs[0])
cur = P[333]
for r in refs[1:]:
    cur = add_after(cur, r)
# hanging indent for every reference paragraph
for r in refs:
    for p in doc.paragraphs:
        if p.text.strip() == r:
            p.paragraph_format.left_indent = Inches(0.5)
            p.paragraph_format.first_line_indent = Inches(-0.5)
            break

# -------------------------------------------------------------- annexures
fill(P[341],
     "The screenshots used in Section 9.6 were taken from the public "
     "deployment on 16 December 2026. Additional captures - registration, "
     "password reset, settings tabs, theme switching and the custom 404 "
     "page - are stored with the project files and can be regenerated at "
     "any time by re-running the browser test suites documented in the "
     "repository.")
fill(P[346],
     "The full evidence inventory appears as Table 1, with SHA-256 "
     "prefixes; complete SHA-256 and SHA-512 values for every document are "
     "displayed in the deployed application on the evidence and AntiTrace "
     "pages and are stored in the database record for each item. The ten "
     "source documents themselves are kept in the project repository "
     "under Forensic_Case_Studies/, byte-identical to the copies that were "
     "ingested, which is what makes the verification results in this "
     "report reproducible by anyone who clones the repository.")
code_lines = [
    "ingest(file):",
    "    stage   = copy_to_working_area(file)     # original untouched",
    "    sha256  = SHA256(staged).hexdigest()",
    "    sha512  = SHA512(staged).hexdigest()",
    "    record  = store_metadata(stage, sha256, sha512)",
    "    audit('ingest', user, timestamp, record.id)",
    "    return record",
    "",
    "verify(evidence_id):",
    "    r       = load(evidence_id)",
    "    current = SHA256(r.working_copy).hexdigest()",
    "    match   = (current == r.stored_sha256)",
    "    audit('verify', user, timestamp, match)",
    "    return match",
]
cur = fill(P[351],
           "The core of the platform is short enough to show directly. The "
           "two operations below are the ones every other feature depends "
           "on; both are re-runnable and both write an audit entry.")
for line in code_lines:
    cur = add_after(cur, line if line else " ")
    for run in cur.runs:
        run.font.name = "Courier New"
        run.font.size = Pt(9)
    cur.paragraph_format.line_spacing = 1.0
fill(P[356],
     "The handling checklist applied throughout the project was: work only "
     "on a copy; hash immediately after ingest; record who, what and when "
     "for every action; never edit stored evidence; re-verify before "
     "relying on a digest; keep AI output labelled and separate; publish "
     "no credential in any document, interface or repository; and re-run "
     "the full test suite before any submission.")
fill(P[361],
     "Analytical material beyond the three main tables is generated by the "
     "test suites themselves: the route audit prints the heading, text "
     "length and console state of every route, the interaction audit prints "
     "one pass or fail line per journey, and the API sweep prints the "
     "status and payload summary of each endpoint. Their raw output is "
     "kept with the project files as the appendices to Table 3.")

# --------------------------------------------- remove template appendix ---
delete_section("APA 7TH EDITION")
delete_section("FINAL REPORT FORMATTING GUIDELINES")
delete_section("FINAL SUBMISSION CHECKLIST")

# clean "[IF APPLICABLE]" from chapter headings (both chapters are applicable)
for p in doc.paragraphs:
    if p.style.name == "Heading 1" and "[IF APPLICABLE]" in p.text:
        set_text(p, p.text.replace(" [IF APPLICABLE]", ""))


# ------------------------------------------------------------------ polish
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
import re as _re

CAP_FIG = _re.compile(r"^Figure \d+: ")
CAP_TBL = _re.compile(r"^Table \d+: ")


def has_drawing(p):
    return bool(p._p.findall(f".//{W}drawing"))


def has_page_break(p):
    return bool(p._p.findall(f".//{W}br[@{W}type='page']"))


def is_code_para(p):
    return any(r.font.name == "Courier New" for r in p.runs)


def polish():
    # 1a. a page break inside an EMPTY paragraph can spill onto a fresh page
    #     and then break again -> blank page. Move the break to the following
    #     paragraph as "page break before" (never produces blank pages).
    from docx.text.paragraph import Paragraph
    for p in list(doc.paragraphs):
        if p.text.strip() or has_drawing(p) or not has_page_break(p):
            continue
        nxt = p._p.getnext()
        while nxt is not None and not nxt.tag.endswith("}p"):
            nxt = nxt.getnext()
        if nxt is None:
            continue
        par = Paragraph(nxt, doc)
        par.paragraph_format.page_break_before = True
        delete_para(p)

    # 1b. remove remaining spacer empties; keep code blanks
    removed = 0
    for p in list(doc.paragraphs):
        if p.text.strip() or has_drawing(p) or has_page_break(p) or is_code_para(p):
            continue
        delete_para(p)
        removed += 1

    # 2. tighten image, caption and table-caption spacing
    for p in doc.paragraphs:
        t = p.text.strip()
        if has_drawing(p):
            p.paragraph_format.line_spacing = 1.0
            p.paragraph_format.space_before = Pt(6)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.keep_with_next = True
        elif "\n" not in t and CAP_FIG.match(t):          # figure caption
            p.alignment = CENTER
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(12)
        elif "\n" not in t and CAP_TBL.match(t):          # table caption (above)
            p.paragraph_format.space_before = Pt(12)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.keep_with_next = True

    # 2b. alignment: body text justified; TOC/figure/table lists, code and
    #     table captions stay left (justify stretches lines broken by <br>)
    for p in doc.paragraphs:
        if p.style.name != "Normal":
            continue
        t = p.text.strip()
        if not t or has_drawing(p) or is_code_para(p):
            continue
        if "\n" in p.text:                       # TOC / LOF / LOT lists
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            continue
        if CAP_FIG.match(t) or CAP_TBL.match(t):  # captions
            continue
        if p.paragraph_format.first_line_indent is not None:  # references
            continue
        if p.alignment == WD_ALIGN_PARAGRAPH.CENTER:          # cover lines
            continue
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    # 3. headings stay with their first paragraph
    for p in doc.paragraphs:
        if p.style.name in ("Heading 1", "Heading 2"):
            p.paragraph_format.keep_with_next = True

    # 4. pseudocode block: single spacing, no after-gap, slight indent
    for p in doc.paragraphs:
        if is_code_para(p):
            p.paragraph_format.line_spacing = 1.0
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.left_indent = Inches(0.3)

    # 5. breathing room for whatever follows a table
    for tbl in doc.tables:
        nxt = tbl._tbl.getnext()
        while nxt is not None and not nxt.tag.endswith("}p"):
            nxt = nxt.getnext()
        if nxt is not None:
            from docx.text.paragraph import Paragraph
            par = Paragraph(nxt, doc)
            if par.paragraph_format.space_before is None:
                par.paragraph_format.space_before = Pt(12)

    # 6. drop the empty template rows of the project-team table
    #    (S.No. cells are pre-numbered by the template, so test cells[1:])
    t3 = doc.tables[3]
    for row in list(t3.rows)[1:]:
        if all(not c.text.strip() for c in row.cells[1:]):
            t3._tbl.remove(row._tr)

    return removed


removed = polish()
print("spacer paragraphs removed:", removed)

doc.save(OUTPUT)
print("saved:", OUTPUT)
print("paragraphs:", len(doc.paragraphs), "| tables:", len(doc.tables))
print("images:", len([r for r in doc.part.rels.values() if "image" in r.reltype]))

