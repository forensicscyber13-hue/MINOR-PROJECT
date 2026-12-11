"""Extract the newest user-pasted image from the OpenCode DB."""
import base64
import json
import sqlite3
import time
from pathlib import Path

DB = Path(r"C:\Users\ABHISHEK\.local\share\opencode\opencode.db")
OUT = Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\_logo_candidates")
OUT.mkdir(exist_ok=True)

db = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
cur = db.cursor()
cutoff = int(time.time() * 1000) - 48 * 3600 * 1000
cur.execute(
    "SELECT id, type, time_created, data FROM session_message "
    "WHERE time_created > ? AND data LIKE '%\"files\"%' ORDER BY time_created DESC",
    (cutoff,),
)
rows = cur.fetchall()
print(f"messages with files in last 48h: {len(rows)}")
for mid, typ, tc, data in rows:
    try:
        obj = json.loads(data)
    except Exception:
        continue
    text = (obj.get("text") or "").replace("\n", " ")[:60]
    for i, f in enumerate(obj.get("files") or []):
        if not isinstance(f, dict) or not f.get("data"):
            continue
        b64 = f["data"]
        if b64.startswith("data:"):
            b64 = b64.split(",", 1)[1]
        try:
            raw = base64.b64decode(b64)
        except Exception:
            continue
        mime = f.get("mime", "image/png")
        ext = (mime.split("/")[-1] or "png").split("+")[0].replace("jpeg", "jpg")
        out = OUT / f"latest_{tc}_{i}.{ext}"
        out.write_bytes(raw)
        print(f"SAVED {out.name} {len(raw)}B type={typ} text={text!r}")
