#!/usr/bin/env python3
"""Fetch per-paper citation counts from Google Scholar into data/citations.json.

Run by .github/workflows/update-citations.yml. Requires: pip install scholarly
Papers are matched to the site's publication list by normalised title.
"""

import json
import re
import sys
from datetime import date
from pathlib import Path

from scholarly import scholarly

SCHOLAR_ID = "h_TVJTIAAAAJ"
OUT = Path(__file__).resolve().parent.parent / "data" / "citations.json"


def norm(title: str) -> str:
    return re.sub(r"[^a-z0-9]", "", title.lower())


def main():
    scholarly.set_timeout(15)
    scholarly.set_retries(3)
    try:
        author = scholarly.fill(scholarly.search_author_id(SCHOLAR_ID), sections=["basics", "indices", "publications"])
    except Exception as exc:  # Scholar often rate-limits CI runners; keep the old file.
        print(f"Could not reach Google Scholar: {exc}")
        sys.exit(0)

    papers = {norm(p["bib"]["title"]): p.get("num_citations", 0) for p in author.get("publications", [])}
    data = {
        "updated": date.today().isoformat(),
        "total": author.get("citedby", sum(papers.values())),
        "hIndex": author.get("hindex"),
        "papers": dict(sorted(papers.items())),
    }

    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    if old.get("papers") == data["papers"] and old.get("total") == data["total"]:
        print("No change in citation counts.")
        return
    OUT.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Updated {len(papers)} papers, {data['total']} citations in total.")


if __name__ == "__main__":
    main()
