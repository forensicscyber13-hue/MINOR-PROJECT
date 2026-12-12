"""Detect blank pages in the report using Word COM pagination."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import win32com.client  # pywin32

PATH = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_Report_Chitra_Aggarwal.docx"
WD_ACTIVE_END_PAGE = 3

word = win32com.client.DispatchEx("Word.Application")
word.Visible = False
word.DisplayAlerts = 0
doc = word.Documents.Open(PATH, ReadOnly=True)
try:
    total = doc.ComputeStatistics(2)          # wdStatisticPages
    content_pages = set()
    h1_pages = []
    for p in doc.Paragraphs:
        try:
            page = p.Range.Information(WD_ACTIVE_END_PAGE)
        except Exception:
            continue
        txt = (p.Range.Text or "").strip().replace("\x07", "").strip()
        if txt or p.Range.InlineShapes.Count:
            content_pages.add(page)
            if p.Style.NameLocal.startswith("Heading 1") and txt:
                h1_pages.append((page, txt[:50]))
    blanks = [n for n in range(1, total + 1) if n not in content_pages]
    print(f"total pages: {total}")
    print(f"blank pages: {blanks if blanks else 'NONE'}")
    print("chapter start pages:")
    for pg, t in h1_pages:
        print(f"  p{pg:>3}  {t}")
finally:
    doc.Close(False)
    word.Quit()
