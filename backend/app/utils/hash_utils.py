import hashlib


def compute_file_hashes(file_path: str) -> dict:
    """Compute SHA-256 and SHA-512 of a file without modifying it."""
    sha256 = hashlib.sha256()
    sha512 = hashlib.sha512()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            sha256.update(chunk)
            sha512.update(chunk)
    return {"sha256": sha256.hexdigest(), "sha512": sha512.hexdigest()}


def compute_hash_of_bytes(data: bytes) -> dict:
    sha256 = hashlib.sha256(data)
    sha512 = hashlib.sha512(data)
    return {"sha256": sha256.hexdigest(), "sha512": sha512.hexdigest()}
