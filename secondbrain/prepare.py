"""Verify this local kit and put its complete reading sequence in a fresh directory.
No dependencies, network activity or access to personal data. Run with python3 -I prepare.py.
"""
import hashlib
import json
from pathlib import Path
import re
import tempfile

root = Path(__file__).resolve().parent
names = ("README.md", "PROMPT.txt", "BUILD.md", "ACCEPTANCE.md", "REFERENCE.md",
         "START.md", "Second-Brain.html", "start.py", "03-Start.html", "prepare.py", "morning-check.cjs", "CONNECTIONS.md", "history.py", "history-check.py", "DAILY.md", "daily.py", "daily-check.py", "CHANGES.md")
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
if set(manifest["sha256"]) != set(names):
    raise SystemExit("The kit's file list changed. Check the published version.")
data = {}
for name in names:
    p = root / name
    if p.is_symlink() or not p.is_file():
        raise SystemExit("Missing or linked file: " + name)
    b = p.read_bytes()
    if hashlib.sha256(b).hexdigest() != manifest["sha256"][name]:
        raise SystemExit("Changed or incomplete file: " + name)
    data[name] = b.decode("utf-8")
parts = re.split(r"(?m)(?=^# [0-9]{2} · )", data["REFERENCE.md"])
if len(parts) != 19 or any(not part.startswith("# %02d · " % i)
                           for i, part in enumerate(parts[1:], 1)):
    raise SystemExit("Expected all 18 chapters in order.")
out = Path(tempfile.mkdtemp(prefix="reading-", dir=root))
index = []
for name in names:
    chunks = parts if name == "REFERENCE.md" else [data[name]]
    for chunk in chunks:
        path = "%02d-%s.txt" % (len(index) + 1, name)
        (out / path).write_text(chunk, encoding="utf-8")
        index.append("- [ ] %s | %s | decision ... | test ..." % (path, chunk.splitlines()[0][:70]))
(out / "CHECKLIST.md").write_text("\n".join(index) + "\n", encoding="utf-8")
print(manifest["version"], "verified", len(names), "files and 18 chapters.")
print("Read in order and record your decisions in", out / "CHECKLIST.md")
print("Review start.py, then run python3 -I start.py --check. Leave browser use to the owner.")
