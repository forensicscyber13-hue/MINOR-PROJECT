"""Professional PDF rendering of a generated 15-section report.

Uses ReportLab (platypus) to produce an A4 document that matches the
application's slate/cyan branding on a print-friendly light background:
    * cover header block with case number, report ID, version and status
    * a running page header (report title + case ID) and a footer with
      "Page X of Y" (two-pass NumberedCanvas), confidentiality line
    * numbered section headings, key/value tables, bullet lists, data
      tables with repeating headers and wrapped cells (long hashes are
      grouped so they never overflow the page), and tinted note boxes for
      Not Executed / Not Available / Not Applicable markers.

The PDF is a pure function of the stored `sections_json` — rendering it
never touches evidence and can be repeated for any stored version.
"""
import os
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as pdf_canvas
from reportlab.platypus import (
    BaseDocTemplate, Frame, KeepTogether, LongTable, PageTemplate,
    Paragraph, Spacer, Table, TableStyle,
)

# Application branding (slate + cyan) on a print-friendly light page
INK = colors.HexColor("#0f172a")        # slate-900 — headings / header band
PANEL = colors.HexColor("#1e293b")      # slate-800 — cover band
TEXT = colors.HexColor("#1e293b")
MUTED = colors.HexColor("#64748b")      # slate-500
ACCENT = colors.HexColor("#22d3ee")     # brand cyan
GRID = colors.HexColor("#cbd5e1")
HEAD_BG = colors.HexColor("#e2e8f0")    # slate-200
ZEBRA = colors.HexColor("#f8fafc")
NOTE_INFO_BG = colors.HexColor("#ecfeff")
NOTE_WARN_BG = colors.HexColor("#fef3c7")
NOTE_WARN_EDGE = colors.HexColor("#f59e0b")

PAGE_W, PAGE_H = A4
MARGIN = 18 * mm
FRAME_W = PAGE_W - 2 * MARGIN


# ---------------------------------------------------------------------------
# Cell formatting — long unbroken tokens (hashes, paths) must wrap
# ---------------------------------------------------------------------------

_HASH_RE = re.compile(r"^[0-9a-f]{32,}$")


def _wrap_token(text: str) -> str:
    """Group a 32+ char hex digest into readable 16-char chunks so it wraps."""
    if _HASH_RE.match(text):
        return " ".join(text[i:i + 16] for i in range(0, len(text), 16))
    return text


def _esc(text: str) -> str:
    return (str(text).replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;"))


def _para(text: str, style: ParagraphStyle) -> Paragraph:
    """Escape user content, then allow grouping for hashes inside runs."""
    out_lines = []
    for line in str(text).split("\n"):
        parts = line.split(" ")
        parts = [_wrap_token(_esc(p)) for p in parts]
        out_lines.append(" ".join(parts))
    return Paragraph("<br/>".join(out_lines) or "&nbsp;", style)


# ---------------------------------------------------------------------------
# Styles
# ---------------------------------------------------------------------------

def _styles() -> dict:
    base = getSampleStyleSheet()
    s = {
        "title": ParagraphStyle("rptTitle", parent=base["Title"],
                                fontName="Helvetica-Bold", fontSize=22,
                                leading=26, textColor=colors.white,
                                alignment=TA_LEFT, spaceAfter=4),
        "subtitle": ParagraphStyle("rptSub", parent=base["Normal"],
                                   fontName="Helvetica", fontSize=11,
                                   leading=15, textColor=colors.HexColor("#e2e8f0"),
                                   alignment=TA_LEFT),
        "h1": ParagraphStyle("rptH1", parent=base["Heading1"],
                             fontName="Helvetica-Bold", fontSize=13.5,
                             leading=17, textColor=INK,
                             spaceBefore=12, spaceAfter=6),
        "h2": ParagraphStyle("rptH2", parent=base["Heading2"],
                             fontName="Helvetica-Bold", fontSize=10.5,
                             leading=13, textColor=PANEL,
                             spaceBefore=7, spaceAfter=3),
        "body": ParagraphStyle("rptBody", parent=base["Normal"],
                               fontName="Helvetica", fontSize=9.3,
                               leading=13, textColor=TEXT, spaceAfter=5),
        "kv_label": ParagraphStyle("rptKvL", parent=base["Normal"],
                                   fontName="Helvetica-Bold", fontSize=9,
                                   leading=12, textColor=PANEL),
        "kv_value": ParagraphStyle("rptKvV", parent=base["Normal"],
                                   fontName="Helvetica", fontSize=9,
                                   leading=12, textColor=TEXT),
        "cell": ParagraphStyle("rptCell", parent=base["Normal"],
                               fontName="Helvetica", fontSize=7.6,
                               leading=9.6, textColor=TEXT),
        "cell_head": ParagraphStyle("rptCellH", parent=base["Normal"],
                                    fontName="Helvetica-Bold", fontSize=7.6,
                                    leading=9.6, textColor=INK),
        "bullet": ParagraphStyle("rptBullet", parent=base["Normal"],
                                 fontName="Helvetica", fontSize=9.3,
                                 leading=13, textColor=TEXT,
                                 leftIndent=12, bulletIndent=2,
                                 spaceAfter=3),
        "note": ParagraphStyle("rptNote", parent=base["Normal"],
                               fontName="Helvetica-Oblique", fontSize=9,
                               leading=12.5, textColor=TEXT),
        "small": ParagraphStyle("rptSmall", parent=base["Normal"],
                                fontName="Helvetica", fontSize=7.6,
                                leading=10, textColor=MUTED),
    }
    return s


# ---------------------------------------------------------------------------
# Page furniture — running header, footer with "Page X of Y"
# ---------------------------------------------------------------------------

class _NumberedCanvas(pdf_canvas.Canvas):
    """Second pass: stamp the total page count once it is known."""

    def __init__(self, *args, footer_left: str = "", **kwargs):
        super().__init__(*args, **kwargs)
        self._footer_left = footer_left
        self._saved_states = []

    def showPage(self):
        self._saved_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._saved_states)
        for state in self._saved_states:
            self.__dict__.update(state)
            self._draw_footer(total)
            super().showPage()
        super().save()

    def _draw_footer(self, total: int):
        self.saveState()
        self.setStrokeColor(GRID)
        self.setLineWidth(0.5)
        self.line(MARGIN, 13 * mm, PAGE_W - MARGIN, 13 * mm)
        self.setFont("Helvetica", 7.5)
        self.setFillColor(MUTED)
        self.drawString(MARGIN, 9 * mm, self._footer_left or "")
        self.drawRightString(PAGE_W - MARGIN, 9 * mm,
                             f"Page {self._pageNumber} of {total}")
        self.restoreState()


def _header_footer(canvas, doc, meta: dict):
    """Running header on every page after the cover block."""
    canvas.saveState()
    # Header band
    canvas.setFillColor(PANEL)
    canvas.rect(0, PAGE_H - 14 * mm, PAGE_W, 14 * mm, stroke=0, fill=1)
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 8.5)
    canvas.drawString(MARGIN, PAGE_H - 9.2 * mm,
                      "EVIDENCEFUSION AI  ·  FORENSIC EXAMINATION REPORT")
    canvas.setFont("Helvetica", 8.5)
    canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 9.2 * mm,
                           meta.get("case_number", ""))
    # Accent rule under the band
    canvas.setStrokeColor(ACCENT)
    canvas.setLineWidth(1.4)
    canvas.line(0, PAGE_H - 14 * mm, PAGE_W, PAGE_H - 14 * mm)
    canvas.restoreState()


# ---------------------------------------------------------------------------
# Block -> flowable
# ---------------------------------------------------------------------------

def _blocks_to_flowables(blocks: list[dict], s: dict) -> list:
    flow: list = []
    for block in blocks or []:
        btype = block.get("type")
        if btype == "kv":
            table = Table(
                [[_para(_wrap_token(str(block.get("label", ""))), s["kv_label"]),
                  _para(str(block.get("value", "")), s["kv_value"])]],
                colWidths=[52 * mm, FRAME_W - 52 * mm],
            )
            table.setStyle(TableStyle([
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, GRID),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ]))
            flow.append(table)
            flow.append(Spacer(1, 1.5 * mm))
        elif btype == "p":
            flow.append(_para(block.get("text", ""), s["body"]))
        elif btype == "ul":
            label = block.get("label")
            items = block.get("items") or []
            if label:
                flow.append(_para(label, s["h2"]))
            for item in items:
                flow.append(Paragraph(_wrap_html(item), s["bullet"],
                                      bulletText="•"))
        elif btype == "table":
            flow.append(_table(block, s))
            flow.append(Spacer(1, 3 * mm))
        elif btype == "note":
            tone = block.get("tone", "info")
            bg = NOTE_WARN_BG if tone == "warn" else NOTE_INFO_BG
            edge = NOTE_WARN_EDGE if tone == "warn" else ACCENT
            note_table = Table(
                [[_para(block.get("text", ""), s["note"])]],
                colWidths=[FRAME_W],
            )
            note_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), bg),
                ("LINEBEFORE", (0, 0), (0, -1), 2.5, edge),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]))
            flow.append(note_table)
            flow.append(Spacer(1, 3 * mm))
    return flow


def _wrap_html(text: str) -> str:
    out = []
    for line in str(text).split("\n"):
        parts = [_wrap_token(_esc(p)) for p in line.split(" ")]
        out.append(" ".join(parts))
    return "<br/>".join(out) or "&nbsp;"


def _table(block: dict, s: dict) -> LongTable:
    headers = block.get("headers") or []
    rows = block.get("rows") or []
    n_cols = max([len(headers)] + [len(r) for r in rows]) if (headers or rows) else 1

    def norm(row):
        cells = [("" if c is None else str(c)) for c in row]
        cells += [""] * (n_cols - len(cells))
        return cells

    data = [[_para(h, s["cell_head"]) for h in norm(headers)]] if headers else []
    for row in rows:
        data.append([_para(c, s["cell"]) for c in norm(row)])

    avail = FRAME_W
    if n_cols == 1:
        widths = [avail]
    else:
        # Heuristic weights: first columns narrower, detail columns wider
        weights = []
        for i in range(n_cols):
            header = headers[i].lower() if i < len(headers) else ""
            if any(k in header for k in ("detail", "description", "record",
                                         "result", "note", "limitation",
                                         "processing", "observation", "value")):
                weights.append(2.4)
            elif any(k in header for k in ("hash", "verification")):
                weights.append(2.0)
            else:
                weights.append(1.0)
        total_w = sum(weights)
        widths = [avail * w / total_w for w in weights]

    table = LongTable(data, colWidths=widths, repeatRows=1 if headers else 0)
    style_cmds = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, GRID),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]
    if headers:
        style_cmds += [
            ("BACKGROUND", (0, 0), (-1, 0), HEAD_BG),
            ("LINEBELOW", (0, 0), (-1, 0), 0.8, INK),
        ]
        for i in range(1, len(data)):
            if i % 2 == 0:
                style_cmds.append(("BACKGROUND", (0, i), (-1, i), ZEBRA))
    table.setStyle(TableStyle(style_cmds))
    return table


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def render_report_pdf(sections: list[dict], meta: dict, out_path: str) -> dict:
    """Render `sections` to `out_path`; returns file stats (size, sha)."""
    from app.utils.hash_utils import compute_file_hashes

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    s = _styles()

    doc = BaseDocTemplate(
        out_path, pagesize=A4,
        leftMargin=MARGIN, rightMargin=MARGIN,
        topMargin=19 * mm, bottomMargin=17 * mm,
        title=meta.get("title", "Forensic Examination Report"),
        author="EvidenceFusion AI",
        subject=f"Forensic report for {meta.get('case_number', '')}",
    )
    frame = Frame(MARGIN, 17 * mm, FRAME_W, PAGE_H - 19 * mm - 17 * mm,
                  leftPadding=0, rightPadding=0,
                  topPadding=0, bottomPadding=0)
    doc.addPageTemplates([
        PageTemplate(id="main", frames=[frame],
                     onPage=lambda c, d: _header_footer(c, d, meta)),
    ])

    story = []

    # ---- Cover block (first page) ----
    cover = Table(
        [[_para(meta.get("report_title", "Forensic Examination Report"), s["title"])],
         [_para(f"Case {meta.get('case_number', '')} — {meta.get('case_title', '')}",
                s["subtitle"])],
         [_para(f"Report {meta.get('report_id_text', '')} · Version "
                f"{meta.get('version', 1)} · Status: "
                f"{meta.get('status', '').replace('_', ' ').title()}",
                s["subtitle"])]],
        colWidths=[FRAME_W],
    )
    cover.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PANEL),
        ("LINEBELOW", (0, -1), (-1, -1), 2, ACCENT),
        ("TOPPADDING", (0, 0), (-1, 0), 12),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 12),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    story.append(cover)
    story.append(Spacer(1, 3 * mm))

    meta_rows = [
        ["Case ID", meta.get("case_number", ""), "Report ID",
         meta.get("report_id_text", "")],
        ["Prepared by", meta.get("prepared_by", "Not Available"),
         "Generated", meta.get("generated_at", "Not Available")],
        ["Status", str(meta.get("status", "")).replace("_", " ").title(),
         "Version", f"v{meta.get('version', 1)}"],
    ]
    meta_table = Table(
        [[_para(_wrap_token(c), s["kv_label"] if i % 2 == 0 else s["kv_value"])
          for i, c in enumerate(row)] for row in meta_rows],
        colWidths=[26 * mm, (FRAME_W - 52 * mm) / 2 + 12 * mm,
                   26 * mm, (FRAME_W - 52 * mm) / 2 - 12 * mm],
    )
    meta_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, GRID),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 4 * mm))

    # ---- Sections ----
    for section in sections:
        heading = Paragraph(_esc(section.get("title", "")), s["h1"])
        rule = Table([[""]], colWidths=[FRAME_W], rowHeights=[1.4])
        rule.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), ACCENT)]))
        story.append(KeepTogether([heading, rule, Spacer(1, 2 * mm)]))
        story.extend(_blocks_to_flowables(section.get("blocks") or [], s))

    # Footer stamp via two-pass canvas
    footer_left = (
        f"{meta.get('report_id_text', '')} · v{meta.get('version', 1)} · "
        f"{meta.get('case_number', '')} · Confidential — EvidenceFusion AI"
    )
    doc.build(story, canvasmaker=lambda *a, **k: _NumberedCanvas(
        *a, footer_left=footer_left, **k))

    hashes = compute_file_hashes(out_path)
    return {
        "path": out_path,
        "file_size": os.path.getsize(out_path),
        "sha256": hashes["sha256"],
        "sha512": hashes["sha512"],
        "mime_type": "application/pdf",
    }
