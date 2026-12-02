import os
import shutil
import mimetypes
from pathlib import Path
from .hash_utils import compute_file_hashes


def ensure_dir(path: str | Path):
    Path(path).mkdir(parents=True, exist_ok=True)


def safe_filename(filename: str) -> str:
    """Return a safe filesystem name (strip directory components)."""
    return os.path.basename(filename or "unknown")


def detect_mime(file_path: str | Path) -> str | None:
    mime, _ = mimetypes.guess_type(str(file_path))
    return mime


def stage_upload(source_path: str | Path, upload_root: str | Path) -> str:
    """Copy an uploaded file into a staging area without modifying the original.
    Returns the absolute path of the staged copy."""
    upload_root = Path(upload_root)
    ensure_dir(upload_root)
    src = Path(source_path)
    dest = upload_root / safe_filename(src.name)
    # Avoid clobbering: add suffix if exists
    if dest.exists():
        stem = src.stem
        suffix = src.suffix
        i = 1
        while dest.exists():
            dest = upload_root / f"{stem}_{i}{suffix}"
            i += 1
    shutil.copy2(str(src), str(dest))  # copy2 preserves metadata; we still hash separately
    return str(dest.resolve())


def promote_to_evidence(staged_path: str | Path, evidence_root: str | Path, case_id: int) -> dict:
    """Move a staged file into private evidence storage as a working copy.
    Returns dict with stored_path, stored_filename, size, mime, hashes."""
    evidence_root = Path(evidence_root)
    case_dir = evidence_root / f"case_{case_id}"
    ensure_dir(case_dir)

    src = Path(staged_path)
    stored_name = safe_filename(src.name)
    dest = case_dir / stored_name
    if dest.exists():
        stem = src.stem
        suffix = src.suffix
        i = 1
        while dest.exists():
            dest = case_dir / f"{stem}_{i}{suffix}"
            i += 1

    shutil.move(str(src), str(dest))
    dest = Path(dest)

    size = dest.stat().st_size
    mime = detect_mime(dest)
    hashes = compute_file_hashes(str(dest))

    return {
        "stored_path": str(dest.resolve()),
        "stored_filename": dest.name,
        "file_size": size,
        "mime_type": mime,
        "sha256": hashes["sha256"],
        "sha512": hashes["sha512"],
    }
