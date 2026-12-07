#!/usr/bin/env python3
"""Convert data/publications.bib into data/publications.json for the website.

Standard library only, so it runs anywhere (locally or in GitHub Actions):
    python3 bin/bib2json.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIB = ROOT / "data" / "publications.bib"
OUT = ROOT / "data" / "publications.json"


def strip_comments(text: str) -> str:
    return "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("%"))


def read_value(body: str, i: int):
    """Read a braced or quoted BibTeX value starting at body[i]; return (value, next_index)."""
    while body[i].isspace():
        i += 1
    if body[i] == "{":
        depth, j = 0, i
        while True:
            if body[j] == "{":
                depth += 1
            elif body[j] == "}":
                depth -= 1
                if depth == 0:
                    return body[i + 1 : j], j + 1
            j += 1
    if body[i] == '"':
        j = body.index('"', i + 1)
        return body[i + 1 : j], j + 1
    m = re.match(r"[^,\s}]+", body[i:])
    return m.group(0), i + m.end()


def parse(text: str):
    entries = []
    for m in re.finditer(r"@(\w+)\s*\{\s*([^,\s]+)\s*,", text):
        kind, key = m.group(1).lower(), m.group(2)
        i = m.end()
        fields = {}
        while True:
            fm = re.compile(r"\s*(\w+)\s*=\s*").match(text, i)
            if not fm:
                break
            value, i = read_value(text, fm.end())
            fields[fm.group(1).lower()] = re.sub(r"\s+", " ", value).strip()
            cm = re.compile(r"\s*,?").match(text, i)
            i = cm.end()
        entries.append((kind, key, fields))
    return entries


def clean(s: str) -> str:
    s = s.replace("--", "–")
    return re.sub(r"[{}]", "", s)


def main():
    pubs = []
    for kind, key, f in parse(strip_comments(BIB.read_text(encoding="utf-8"))):
        authors = [clean(a.strip()) for a in f.get("author", "").split(" and ") if a.strip()]
        doi = f.get("doi", "")
        pubs.append(
            {
                "key": key,
                "type": "conference" if kind == "inproceedings" else "journal",
                "title": clean(f.get("title", "")),
                "authors": authors,
                "venue": clean(f.get("journal") or f.get("booktitle") or ""),
                "volume": f.get("volume", ""),
                "pages": clean(f.get("pages", "")),
                "year": int(f.get("year", 0)),
                "doi": doi,
                "url": f.get("url") or (f"https://doi.org/{doi}" if doi else ""),
                "code": f.get("code", ""),
                "topics": [t.strip() for t in f.get("topics", "").split(",") if t.strip()],
                "firstAuthor": f.get("firstauthor", "").lower() == "true",
                "coFirst": f.get("cofirst", "").lower() == "true",
            }
        )
    pubs.sort(key=lambda p: -p["year"])
    OUT.write_text(json.dumps(pubs, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(pubs)} publications to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
