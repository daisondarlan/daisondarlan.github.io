# daisondarlan.github.io

Personal research website of Daison Darlan: plain HTML, CSS and JavaScript, no build tools.

## Editing

| What | Where |
| --- | --- |
| Bio, research themes, projects, CV highlights, contact | `index.html` |
| Publications | `data/publications.bib` (add a BibTeX entry, see the notes at the top of the file) |
| Citation counts | `data/citations.json`, refreshed weekly from Google Scholar by a GitHub Action |
| Full CV | `assets/pdf/Curriculum_Vitae_Daison.pdf` |
| Photo | `assets/img/portrait.jpg` |
| Colours and type | `assets/css/site.css` (variables at the top) |

Pushing to `master` runs `.github/workflows/deploy.yml`, which turns the BibTeX file into
`data/publications.json` and publishes the site to the `gh-pages` branch.

## Preview locally

```bash
python3 bin/bib2json.py      # only needed after editing publications.bib
python3 -m http.server 8000  # then open http://localhost:8000
```

Fonts: Familjen Grotesk and Literata, self-hosted under the SIL Open Font License.
