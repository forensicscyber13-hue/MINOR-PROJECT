"""Aggregate the per-document parsed graphs to size the merged EvidenceFusion view."""
import json
import urllib.request

BASE = "https://evidencefusion-api-6ggi.onrender.com"


def post(path, payload, token=None):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json",
                 **({"Authorization": "Bearer " + token} if token else {})},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)


def get(path, token):
    req = urllib.request.Request(BASE + path, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)


tok = post("/auth/login", {"username": "admin", "password": "Admin@123"})["access_token"]
evidence = get("/evidence/1", tok)
print("evidence files:", len(evidence))

type_counts = {}
edge_kinds = {}
tech_docs = {}   # full tool text -> set of document case numbers
total_nodes = total_edges = 0
docs_with_graph = 0

for ev in evidence:
    c = get(f"/evidence/{ev['id']}/content", tok)
    g = c.get("graph")
    if not g:
        print("  no graph for", ev["id"], ev["original_filename"][:40])
        continue
    docs_with_graph += 1
    total_nodes += len(g["nodes"])
    total_edges += len(g["edges"])
    case_no = ev["original_filename"].split("_")[0]
    for n in g["nodes"]:
        type_counts[n["type"]] = type_counts.get(n["type"], 0) + 1
        if n["type"] == "technique":
            tech_docs.setdefault(n["meta"], set()).add(case_no)
    for e in g["edges"]:
        edge_kinds[e["kind"]] = edge_kinds.get(e["kind"], 0) + 1

print("docs with graph:", docs_with_graph)
print("raw merged nodes:", total_nodes, "edges:", total_edges)
print("node types:", type_counts)
print("edge kinds:", edge_kinds)
print("unique tools (deduped by full text):", len(tech_docs))
shared = sorted(((len(v), k) for k, v in tech_docs.items() if len(v) > 1), reverse=True)
print("tools used in >1 document:", len(shared))
for n, k in shared[:8]:
    print("   ", n, "docs:", k[:70])
