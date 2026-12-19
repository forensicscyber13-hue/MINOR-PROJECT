import os

from sqlalchemy.orm import Session
from app import models
from app.utils import hash_utils, metadata_extractor
from app.config import settings


def verify_integrity(db: Session, evidence_id: int) -> dict:
    """Re-compute hashes of the stored working copy and compare against stored hashes.
    Never modifies the original evidence."""
    ev = db.query(models.Evidence).filter(models.Evidence.id == evidence_id).first()
    if not ev:
        raise ValueError("Evidence not found")

    path = ev.storage_path
    # The stored working copy can be gone (ephemeral disks, manual cleanup):
    # report that honestly instead of crashing with an unhandled 500.
    if not path or not os.path.isfile(path):
        meta = {}
        if ev.metadata_json:
            import json
            try:
                meta = json.loads(ev.metadata_json)
            except Exception:
                meta = {}
        return {
            "evidence_id": evidence_id,
            "original_filename": ev.original_filename,
            "stored_sha256": ev.sha256,
            "stored_sha512": ev.sha512,
            "computed_sha256": "",
            "computed_sha512": "",
            "integrity_valid": False,
            "anomaly_detected": False,
            "details": "Stored working copy is no longer present on disk — "
                       "hashes cannot be re-verified (recorded hashes remain).",
            "anomalies": ["stored file missing on disk"],
        }
    computed = hash_utils.compute_file_hashes(path)

    stored_sha256 = ev.sha256
    stored_sha512 = ev.sha512

    sha256_valid = (stored_sha256 == computed["sha256"]) if stored_sha256 else False
    sha512_valid = (stored_sha512 == computed["sha512"]) if stored_sha512 else False
    integrity_valid = sha256_valid and sha512_valid

    # Metadata anomaly check
    meta = {}
    if ev.metadata_json:
        import json
        try:
            meta = json.loads(ev.metadata_json)
        except Exception:
            meta = {}
    anomalies = metadata_extractor.detect_anomalies(meta)
    anomaly_detected = len(anomalies) > 0

    details = (
        f"SHA-256: {'valid' if sha256_valid else 'MISMATCH'} | "
        f"SHA-512: {'valid' if sha512_valid else 'MISMATCH'} | "
        f"Anomalies: {len(anomalies)}"
    )

    return {
        "evidence_id": evidence_id,
        "original_filename": ev.original_filename,
        "stored_sha256": stored_sha256,
        "stored_sha512": stored_sha512,
        "computed_sha256": computed["sha256"],
        "computed_sha512": computed["sha512"],
        "integrity_valid": integrity_valid,
        "anomaly_detected": anomaly_detected,
        "details": details,
        "anomalies": anomalies,
    }


def run_anti_trace_on_case(db: Session, case_id: int) -> list[dict]:
    results = []
    evidence_items = db.query(models.Evidence).filter(models.Evidence.case_id == case_id).all()
    for ev in evidence_items:
        results.append(verify_integrity(db, ev.id))
    return results
