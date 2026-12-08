import re
from pathlib import Path

src = Path("generate_cases.py").read_text(encoding="utf-8")
m = re.search(r'"title": "(\w+) Synthesis Laboratory', src)
if m:
    word = m.group(1)
    print("word found:", word)
    print("chars:", list(word))
    # canonical correct spelling
    correct = "c" + "l" + "a" + "n" + "d" + "e" + "s" + "t" + "i" + "n" + "e"
    print("expected:", correct)
    print("MATCH:", word.lower() == correct)
else:
    print("title not found")

# also confirm no leftover non-ascii
bad = sorted(set(re.findall(r"[^\x00-\x7F]", src)))
print("non-ascii:", bad)
