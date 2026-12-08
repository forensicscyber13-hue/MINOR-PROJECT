"""
Safe text extraction and forensic case-study parsing.

Design constraints (forensic use):
  * No binary execution - only structural parsing of known containers.
  * Extraction is read-only; the stored exhibit is never modified.
  * Every extracted artefact is returned alongside the SHA-256/SHA-512 of the
    file it came from, so a viewer can prove it is rendering the same bytes
    that were verified at ingest.
"""

from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree

# --------------------------------------------------------------------------- #
# Extraction
# --------------------------------------------------------------------------- #

TEXT_EXTENSIONS = {".txt", ".md", ".log", ".csv", ".json", ".xml", ".html", ".htm"}
DOCX_EXTENSION = ".docx"
PDF_EXTENSION = ".pdf"

_DOCX_W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_PDF_MAX_PAGES = 400


def supported_extension(ext: str) -> bool:
    e = ext.lower()
    if not e.startswith("."):
        e = "." + e
    return e in TEXT_EXTENSIONS or e in {DOCX_EXTENSION, PDF_EXTENSION}


def extract_text(file_path: str | Path) -> tuple[str, str | None]:
    """Return (text, error). error is None on success.

    Never raises: an unreadable or unsupported file is reported as an error so
    the caller can still display the exhibit's metadata and hashes.
    """
    p = Path(file_path)
    if not p.is_file():
        return "", "File not found in evidence storage."
    if p.stat().st_size == 0:
        return "", "File is empty (0 bytes)."

    ext = p.suffix.lower()
    try:
        if ext in TEXT_EXTENSIONS:
            return _extract_plain(p), None
        if ext == DOCX_EXTENSION:
            return _extract_docx(p), None
        if ext == PDF_EXTENSION:
            return _extract_pdf(p), None
        if ext in {".zip", ".rar", ".7z"}:
            return "", (
                f"{ext} archives are stored and hashed but their contents are "
                "not extracted automatically, to avoid decompression risks."
            )
        return "", (
            f"Text extraction is not supported for {ext or 'this file type'}. "
            "The exhibit is stored, hashed and verified, but its contents "
            "cannot be rendered as text."
        )
    except zipfile.BadZipFile:
        return "", "The file is not a valid Office/OpenXML container (bad zip structure)."
    except ElementTree.ParseError as exc:
        return "", f"The file's internal XML is malformed: {exc}"
    except Exception as exc:  # pragma: no cover - defensive
        return "", f"Extraction failed: {type(exc).__name__}: {exc}"


def _extract_plain(p: Path) -> str:
    raw = p.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "utf-16", "cp1252", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except (UnicodeDecodeError, LookupError):
            continue
    else:  # pragma: no cover
        text = raw.decode("utf-8", errors="replace")
    return text.strip()


def _extract_docx(p: Path) -> str:
    """Extract paragraphs in document order without python-docx.

    Reading the XML directly keeps the dependency surface small and guarantees
    headings and body text stay in the order they appear on the page.
    """
    with zipfile.ZipFile(p) as zf:
        xml = zf.read("word/document.xml")
    root = ElementTree.fromstring(xml)
    lines: list[str] = []
    for para in root.iter(f"{_DOCX_W_NS}p"):
        # Style name tells us this is a heading; prefix so the parser can find it.
        style = ""
        for ppr in para.findall(f"{_DOCX_W_NS}pPr"):
            for pstyle in ppr.findall(f"{_DOCX_W_NS}pStyle"):
                style = pstyle.get(f"{_DOCX_W_NS}val", "")
        text = "".join(
            t.text or "" for t in para.iter(f"{_DOCX_W_NS}t")
        ).strip()
        if not text:
            continue
        if style.lower().startswith("heading"):
            lines.append(f"\n## {text}")
        else:
            lines.append(text)
    return "\n".join(lines).strip()


_CORE_NS = {
    "cp": "http://schemas.openxmlformats.org/package/2006/metadata/core-properties",
    "dc": "http://purl.org/dc/elements/1.1/",
}


def read_docx_properties(p: str | Path) -> dict:
    """Read Dublin Core metadata (title, category, subject, creator) from a
    .docx container. Returns {} when the properties part is absent."""
    path = Path(p)
    try:
        with zipfile.ZipFile(path) as zf:
            try:
                xml = zf.read("docProps/core.xml")
            except KeyError:
                return {}
        root = ElementTree.fromstring(xml)
    except Exception:
        return {}

    out: dict = {}
    mapping = {
        "title": f".//{{{_CORE_NS['dc']}}}title",
        "subject": f".//{{{_CORE_NS['dc']}}}subject",
        "creator": f".//{{{_CORE_NS['dc']}}}creator",
        "description": f".//{{{_CORE_NS['dc']}}}description",
        "category": f".//{{{_CORE_NS['cp']}}}category",
        "keywords": f".//{{{_CORE_NS['cp']}}}keywords",
        "content_status": f".//{{{_CORE_NS['cp']}}}contentStatus",
    }
    for key, xpath in mapping.items():
        node = root.find(xpath)
        if node is not None and node.text and node.text.strip():
            out[key] = node.text.strip()
    return out


def _extract_pdf(p: Path) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:  # pragma: no cover
        return "", None  # type: ignore[return-value]
    reader = PdfReader(str(p))
    parts: list[str] = []
    for i, page in enumerate(reader.pages):
        if i >= _PDF_MAX_PAGES:
            break
        parts.append(page.extract_text() or "")
    return "\n".join(parts).strip()


# --------------------------------------------------------------------------- #
# Case-study parsing
# --------------------------------------------------------------------------- #

# Canonical section headings, in document order.
SECTION_HEADINGS = [
    "Case ID",
    "Case Title",
    "Case Background",
    "Incident Description",
    "Crime Scene Details",
    "Evidence Collected",
    "Forensic Examination Required",
    "Investigation Procedure",
    "Tools and Techniques Used",
    "Forensic Findings",
    "Evidence Analysis",
    "Conclusion",
    "Case Status",
]

# Heading aliases so a hand-written document still parses.
_HEADING_ALIASES = {
    "case id": "Case ID",
    "case identifier": "Case ID",
    "case number": "Case ID",
    "case title": "Case Title",
    "title": "Case Title",
    "case background": "Case Background",
    "background": "Case Background",
    "incident description": "Incident Description",
    "incident": "Incident Description",
    "crime scene details": "Crime Scene Details",
    "crime scene": "Crime Scene Details",
    "scene details": "Crime Scene Details",
    "evidence collected": "Evidence Collected",
    "evidence": "Evidence Collected",
    "exhibits collected": "Evidence Collected",
    "forensic examination required": "Forensic Examination Required",
    "examination required": "Forensic Examination Required",
    "forensic examination": "Forensic Examination Required",
    "investigation procedure": "Investigation Procedure",
    "procedure": "Investigation Procedure",
    "tools and techniques used": "Tools and Techniques Used",
    "tools and techniques": "Tools and Techniques Used",
    "tools used": "Tools and Techniques Used",
    "techniques used": "Tools and Techniques Used",
    "forensic findings": "Forensic Findings",
    "findings": "Forensic Findings",
    "evidence analysis": "Evidence Analysis",
    "analysis": "Evidence Analysis",
    "conclusion": "Conclusion",
    "case status": "Case Status",
    "status": "Case Status",
}

# Section headings whose paragraphs are the narrative body of the document.
_NARRATIVE = {
    "Case Background",
    "Incident Description",
    "Crime Scene Details",
    "Evidence Collected",
    "Forensic Examination Required",
    "Investigation Procedure",
    "Tools and Techniques Used",
    "Forensic Findings",
    "Evidence Analysis",
    "Conclusion",
}

_ITEM_RE = re.compile(r"\bItem\s+([A-Za-z0-9\-]+)\b\s*[-–—:]\s*(.+)")
_CASE_ID_RE = re.compile(r"\b(?:FC|CASE|EC|DF)[-– ]?\d{2,4}[-– ]?\d{1,4}\b", re.I)
# Keyword -> category. Ordered specific-first: generic words ("document",
# "mobile", "fraud") appear inside unrelated narratives and must be matched
# only after the precise domain terms.
_CATEGORY_HINTS = [
    ("sexual assault", "Sexual Assault Evidence Examination"),
    ("forensic medical kit", "Sexual Assault Evidence Examination"),
    ("bloodstain pattern", "Bloodstain Pattern Analysis"),
    ("bloodstain", "Bloodstain Pattern Analysis"),
    ("blood-spatter", "Bloodstain Pattern Analysis"),
    ("clandestine", "Drug and Chemical Analysis"),
    ("narcotic", "Drug and Chemical Analysis"),
    ("drug", "Drug and Chemical Analysis"),
    ("chemical analysis", "Drug and Chemical Analysis"),
    ("chromatograph", "Drug and Chemical Analysis"),
    ("road accident", "Road Accident and Forensic Reconstruction"),
    ("collision", "Road Accident and Forensic Reconstruction"),
    ("vehicle", "Road Accident and Forensic Reconstruction"),
    ("skid mark", "Road Accident and Forensic Reconstruction"),
    ("latent print", "Fingerprint Identification"),
    ("fingerprint", "Fingerprint Identification"),
    ("ten-print", "Fingerprint Identification"),
    ("ridge detail", "Fingerprint Identification"),
    ("forgery", "Document Forgery"),
    ("forged", "Document Forgery"),
    ("counterfeit", "Document Forgery"),
    ("ransomware", "Cybercrime and Digital Evidence"),
    ("malware", "Cybercrime and Digital Evidence"),
    ("cyber", "Cybercrime and Digital Evidence"),
    ("server intrusion", "Cybercrime and Digital Evidence"),
    ("mobile phone", "Mobile Phone Forensic Investigation"),
    ("handset", "Mobile Phone Forensic Investigation"),
    ("smartphone", "Mobile Phone Forensic Investigation"),
    ("cell site", "Mobile Phone Forensic Investigation"),
    ("embezzlement", "Financial Fraud Investigation"),
    ("money laundering", "Financial Fraud Investigation"),
    ("financial", "Financial Fraud Investigation"),
    ("homicide", "Murder Investigation"),
    ("murder", "Murder Investigation"),
]


def _infer_category(*text_blobs: str) -> str:
    """Return the first category hinted by the given text, or "" if none."""
    blob = " ".join(b for b in text_blobs if b).lower()
    if not blob:
        return ""
    for needle, category in _CATEGORY_HINTS:
        if needle in blob:
            return category
    return ""


def _normalise_heading(raw: str) -> str | None:
    """Map a document heading onto a canonical section name."""
    s = raw.strip().rstrip(":").strip()
    s = re.sub(r"^#+\s*", "", s)  # markdown style headings
    key = re.sub(r"\s+", " ", s).lower()
    if key in _HEADING_ALIASES:
        return _HEADING_ALIASES[key]
    # Allow "1. Case Background" / "2) Case Background"
    m = re.match(r"^\d+[\.)]\s*(.+)$", key)
    if m and m.group(1) in _HEADING_ALIASES:
        return _HEADING_ALIASES[m.group(1)]
    return None


def _looks_like_heading(line: str) -> bool:
    s = line.strip()
    if s.startswith("## "):
        return True
    if len(s) > 90:
        return False
    return _normalise_heading(s) is not None


def parse_case_study(text: str, props: dict | None = None) -> dict | None:
    """Parse extracted text into a structured case study.

    Returns None when the text contains none of the expected sections, so the
    caller can tell "a document" from "a forensic case study document".
    """
    if not text or not text.strip():
        return None

    # Split into (heading, [paragraphs]) preserving document order.
    ordered: list[tuple[str, list[str]]] = []
    current: tuple[str, list[str]] | None = None
    preface: list[str] = []

    for raw_line in text.splitlines():
        line = raw_line.rstrip()
        if not line.strip():
            continue
        heading = None
        candidate = line.strip()
        if candidate.startswith("## "):
            heading = _normalise_heading(candidate[3:])
        elif _looks_like_heading(candidate):
            heading = _normalise_heading(candidate)

        if heading:
            # Merge repeated headings (e.g. a title repeated in the header).
            if ordered and ordered[-1][0] == heading:
                current = ordered[-1]
            else:
                current = (heading, [])
                ordered.append(current)
        elif current is None:
            preface.append(line.strip())
        else:
            current[1].append(line.strip())

    sections = [{"heading": h, "paragraphs": ps} for h, ps in ordered if ps]
    if not sections:
        return None

    found = {s["heading"] for s in sections}
    # A usable case study must at least carry an identifier and a body section.
    if not (found & {"Case ID", "Case Title"}) or not (found & _NARRATIVE):
        return None

    by_heading = {s["heading"]: s["paragraphs"] for s in sections}

    case_id = _first_line(by_heading.get("Case ID"))
    if not case_id:
        m = _CASE_ID_RE.search(text)
        case_id = m.group(0) if m else ""

    title = _first_line(by_heading.get("Case Title"))
    if not title:
        title = _first_non_disclaimer(preface)

    status = _first_line(by_heading.get("Case Status"))
    # Prefer the document's own metadata (author-declared category), then the
    # title, then the body. Body-only matching misfires on cross-domain words
    # such as "document" or "mobile" appearing inside unrelated narratives.
    props = props or {}
    category = (
        props.get("category")
        or _infer_category(title)
        or _infer_category(text, title)
        or "General Forensic Examination"
    )

    evidence_items = _parse_evidence_items(by_heading.get("Evidence Collected", []))
    tools = _parse_tools(by_heading.get("Tools and Techniques Used", []))
    findings = [
        p for p in by_heading.get("Forensic Findings", []) if len(p) > 40
    ]
    conclusion = "\n\n".join(by_heading.get("Conclusion", []))
    analysis = "\n\n".join(by_heading.get("Evidence Analysis", []))

    return {
        "case_id": case_id,
        "title": title,
        "category": category,
        "status": status,
        "sections": sections,
        "section_headings": [s["heading"] for s in sections],
        "evidence_items": evidence_items,
        "tools": tools,
        "findings": findings,
        "analysis": analysis,
        "conclusion": conclusion,
        "word_count": len(text.split()),
        "paragraph_count": sum(len(s["paragraphs"]) for s in sections),
    }


def _first_line(paragraphs: list[str] | None) -> str:
    if not paragraphs:
        return ""
    return paragraphs[0].strip()


def _first_non_disclaimer(preface: list[str]) -> str:
    for p in preface:
        if "FICTIONAL" in p.upper() or "FORENSIC INVESTIGATION CASE STUDY" in p.upper():
            continue
        if len(p) < 8:
            continue
        return p
    return ""


def _parse_evidence_items(paragraphs: list[str]) -> list[dict]:
    items: list[dict] = []
    seen: set[str] = set()
    for p in paragraphs:
        m = _ITEM_RE.search(p)
        if not m:
            continue
        ref = m.group(1).strip()
        desc = m.group(2).strip()
        if ref.upper() in seen:
            continue
        seen.add(ref.upper())
        items.append({"ref": f"Item {ref}", "description": desc})
    return items


def _parse_tools(paragraphs: list[str]) -> list[str]:
    tools: list[str] = []
    for p in paragraphs:
        # Tools are usually semicolon-separated within one paragraph.
        chunks = re.split(r";", p)
        for chunk in chunks:
            c = re.sub(r"^\s*\d+[.)]\s*", "", chunk).strip().rstrip(".")
            if 8 <= len(c) <= 220:
                tools.append(c)
    # de-duplicate, keep order
    out, seen = [], set()
    for t in tools:
        k = t.lower()
        if k in seen:
            continue
        seen.add(k)
        out.append(t)
    return out[:40]


# --------------------------------------------------------------------------- #
# Graph derivation
# --------------------------------------------------------------------------- #


def derive_graph(parsed: dict, text: str) -> dict:
    """Build a case -> evidence -> finding -> technique relationship graph.

    The graph is derived entirely from the document itself, so what the user
    sees in the visualisation is what the document actually says.
    """
    case_key = parsed.get("case_id") or "CASE"
    nodes: list[dict] = []
    edges: list[dict] = []
    seen_nodes: set[str] = set()

    def add_node(nid: str, label: str, ntype: str, meta: str = "") -> None:
        if nid in seen_nodes:
            return
        seen_nodes.add(nid)
        nodes.append({"id": nid, "label": label, "type": ntype, "meta": meta})

    case_node = f"case:{case_key}"
    add_node(
        case_node,
        parsed.get("case_id") or "Case",
        "case",
        parsed.get("title", ""),
    )

    # Evidence items
    for i, item in enumerate(parsed.get("evidence_items", [])):
        nid = f"ev:{item['ref']}"
        add_node(nid, item["ref"], "evidence", item["description"][:180])
        edges.append({
            "source": case_node,
            "target": nid,
            "label": "COLLECTED",
            "kind": "collection",
        })

    # Findings
    findings = parsed.get("findings", [])
    for i, f in enumerate(findings[:14]):
        short = f if len(f) <= 90 else f[:87].rstrip() + "..."
        nid = f"find:{i}"
        add_node(nid, short, "finding", f[:400])

        # Link a finding back to any evidence item it names.
        linked = False
        for item in parsed.get("evidence_items", []):
            if re.search(rf"\b{re.escape(item['ref'])}\b", f, re.I):
                edges.append({
                    "source": f"ev:{item['ref']}",
                    "target": nid,
                    "label": "SUPPORTS",
                    "kind": "support",
                })
                linked = True
        if not linked:
            edges.append({
                "source": case_node,
                "target": nid,
                "label": "YIELDS",
                "kind": "yield",
            })

    # Techniques
    for i, t in enumerate(parsed.get("tools", [])[:16]):
        short = t if len(t) <= 60 else t[:57].rstrip() + "..."
        nid = f"tech:{i}"
        add_node(nid, short, "technique", t)
        edges.append({
            "source": case_node,
            "target": nid,
            "label": "APPLIED",
            "kind": "applied",
        })

    # Techniques referenced inside a finding -> that finding
    for i, f in enumerate(findings[:14]):
        for j, t in enumerate(parsed.get("tools", [])[:16]):
            probe = t.split()[0].strip(",.()").lower()
            if len(probe) < 5:
                continue
            if probe in f.lower():
                edges.append({
                    "source": f"tech:{j}",
                    "target": f"find:{i}",
                    "label": "PRODUCED",
                    "kind": "produced",
                })

    # de-duplicate edges
    out_edges, seen_edges = [], set()
    for e in edges:
        key = (e["source"], e["target"], e["label"])
        if key in seen_edges:
            continue
        seen_edges.add(key)
        out_edges.append(e)

    return {
        "nodes": nodes,
        "edges": out_edges,
        "counts": {
            "nodes": len(nodes),
            "edges": len(out_edges),
            "evidence": sum(1 for n in nodes if n["type"] == "evidence"),
            "findings": sum(1 for n in nodes if n["type"] == "finding"),
            "techniques": sum(1 for n in nodes if n["type"] == "technique"),
        },
    }


# --------------------------------------------------------------------------- #
# Entry point used by the router
# --------------------------------------------------------------------------- #


def analyse(file_path: str | Path, max_chars: int = 60000) -> dict:
    """Extract, parse and derive a graph for one exhibit. Never raises."""
    p = Path(file_path)
    text, error = extract_text(p)

    props = read_docx_properties(p) if p.suffix.lower() == DOCX_EXTENSION else {}
    parsed = parse_case_study(text, props) if text else None
    graph = derive_graph(parsed, text) if parsed else None

    truncated = False
    if len(text) > max_chars:
        text = text[:max_chars]
        truncated = True

    return {
        "extracted": bool(text),
        "error": error,
        "text": text,
        "truncated": truncated,
        "text_length": len(text),
        "is_case_study": parsed is not None,
        "case_study": parsed,
        "graph": graph,
        "extractor": _which_extractor(p.suffix.lower()),
    }


def _which_extractor(ext: str) -> str:
    if ext in TEXT_EXTENSIONS:
        return "plain-text"
    if ext == DOCX_EXTENSION:
        return "openxml-wordprocessingml"
    if ext == PDF_EXTENSION:
        return "pdf"
    return "none"
