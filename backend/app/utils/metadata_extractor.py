import os
import json
from datetime import datetime
from pathlib import Path


def extract_metadata(file_path: str | Path) -> dict:
    """Extract basic filesystem metadata without executing or parsing internals
    of suspicious binaries. Safe for forensic use."""
    p = Path(file_path)
    stat = p.stat()
    return {
        "filename": p.name,
        "size_bytes": stat.st_size,
        "created_at": datetime.fromtimestamp(stat.st_ctime).isoformat(),
        "modified_at": datetime.fromtimestamp(stat.st_mtime).isoformat(),
        "accessed_at": datetime.fromtimestamp(stat.st_atime).isoformat(),
        "is_file": p.is_file(),
        "extension": p.suffix.lower(),
    }


def detect_anomalies(metadata: dict) -> list:
    """Heuristic metadata anomaly detection (non-definitive, flagged for review)."""
    anomalies = []
    try:
        created = datetime.fromisoformat(metadata["created_at"])
        modified = datetime.fromisoformat(metadata["modified_at"])
        if created > modified:
            anomalies.append("Creation time is after modification time (possible timestamp manipulation).")
    except Exception:
        anomalies.append("Unable to parse timestamps for anomaly comparison.")
    if metadata.get("size_bytes", 0) == 0:
        anomalies.append("File is empty (0 bytes).")
    return anomalies
