"""Checks a procedure file against the SHA-256 an audit record pinned, across later edits.

An audit record pins the SHA-256 of each procedure file it followed. When one of those files is
edited later, procedure-changes.json next to this script records the edit with its exact
reverse edit. matches_audited() undoes the recorded edits, newest first, until the bytes either
reach the pinned hash or no recorded edit applies.

Historical validators under docs/audits/harnesses/ share this check. Command line, for validators written in JavaScript:

    python3 -B test/audits/procedure_changes.py <path> <pinned-sha256>

exits 0 when the file at <path> is the pinned version or recovers it, and 1 otherwise.
"""

import hashlib
import json
import sys
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
CHANGES = Path(__file__).with_name("procedure-changes.json")


def _sha256(data):
    return hashlib.sha256(data).hexdigest()


def _undo(data, edit):
    current = edit["current"].encode()
    if data.count(current) != 1:
        return None
    return data.replace(current, edit["audited"].encode())


def matches_audited(path, pinned_sha256):
    """True when the file at path is the pinned version or recorded edits recover it."""
    path = Path(path).resolve()
    name = path.relative_to(REPOSITORY).as_posix()
    # The version 1 records still identify the procedure by its original path.
    if name in ("docs/FULL_AUDIT_GUIDE.md", "docs/dev/FULL_AUDIT_GUIDE.md"):
        path = REPOSITORY / "docs/dev/FULL_AUDIT_GUIDE.md"
        name = "docs/FULL_AUDIT_GUIDE.md"
    data = path.read_bytes()
    changes = [item for item in json.loads(CHANGES.read_text())["changes"] if item["file"] == name]
    while _sha256(data) != pinned_sha256:
        change = next((item for item in changes if item["currentSha256"] == _sha256(data)), None)
        if change is None:
            return False
        changes.remove(change)
        data = _undo(data, change["reverseEdit"])
        if data is None or _sha256(data) != change["auditedSha256"]:
            return False
    return True


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python3 -B test/audits/procedure_changes.py <path> <pinned-sha256>")
    sys.exit(0 if matches_audited(sys.argv[1], sys.argv[2]) else 1)
