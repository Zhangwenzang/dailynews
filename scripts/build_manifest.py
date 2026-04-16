#!/usr/bin/env python3
"""Scan daily digest .md files and build a self-contained index.html viewer."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).parent.parent  # scripts/ -> project root
PATTERN = re.compile(r"^(\d{4}-\d{2}-\d{2})\.md$")
TEMPLATE = ROOT / "index.html"
OUTPUT = ROOT / "digest.html"
MARKED_JS = ROOT / "vendor" / "marked.min.js"

# Collect all digest MD files with content
entries = []
for md_file in sorted(ROOT.rglob("*.md")):
    m = PATTERN.match(md_file.name)
    if not m:
        continue
    rel_path = md_file.relative_to(ROOT)
    week_match = re.search(r"week-(\d+)", str(rel_path))
    entries.append({
        "date": m.group(1),
        "week": int(week_match.group(1)) if week_match else 0,
        "content": md_file.read_text(encoding="utf-8"),
    })

entries.sort(key=lambda e: e["date"])

# Read template and inject data
template_html = TEMPLATE.read_text(encoding="utf-8")

# Replace the placeholder with embedded data
data_json = json.dumps(entries, ensure_ascii=False)
injected = template_html.replace(
    "/*__DIGEST_DATA__*/",
    f"const DIGEST_DATA = {data_json};",
)

# Inline marked.js to avoid CDN dependency
if MARKED_JS.exists():
    marked_code = MARKED_JS.read_text(encoding="utf-8")
    injected = injected.replace("MARKED_PLACEHOLDER", marked_code)
else:
    print(f"[WARNING] {MARKED_JS} not found, marked.js will not be inlined")

OUTPUT.write_text(injected, encoding="utf-8")
print(f"Generated digest.html with {len(entries)} entries ({OUTPUT.stat().st_size // 1024}KB)")
for e in entries:
    print(f"  {e['date']}  (week-{e['week']})")
