# Polykite Playground

An interactive tool for the five polykites studied in Jungck & Biswas (2025): the hat, turtle, hare, red squirrel and gray squirrel. Everything runs in the browser from one file, `index.html`.

## What it does

- **Place** any of the five tiles or their mirror images on the kite grid (deltoidal trihexagonal tiling), with rotation by 60°.
- **Grow** a patch: a backtracking search covers a disk with the chosen tile, with an option to allow only one handedness (homochiral).
- **Corona** mode: pick a seed tile and see its coronas ring by ring, with tile counts, the surround number, and whether each ring closes.
- **Supertiles**: select a group of tiles, save it, place copies, and repeat it on a lattice to test periodic tilings.
- **Draw** new polykites kite by kite.
- Copy the current patch as SVG.
- Export and replay a **record** of every step, so any patch can be regenerated exactly.

## Reproducibility

Every change to the board is logged. A Grow run stores its tile, handedness setting, disk radius and center, random seed and step cap. The search stops at a fixed number of steps rather than a time limit, so the same seed always gives the same patch on any computer. Runs that do hit the time limit are flagged as not reproducible.

**Copy record** exports one JSON file with the operation log, the shape definitions used, the final tiles, and a fingerprint (a hash of the tile set). **Load record** replays the log on an empty board and checks the fingerprint. When you report a patch, publish its record with it.

## How the shapes were obtained

Every polykite with up to 10 kites was enumerated, and its boundary vertex-degree cycle was compared with Table 1 of the paper. Each tile has exactly one match: red squirrel (6 kites), gray squirrel (7), hat (8), hare (9), turtle (10).

## Search scripts

`search/` holds the Python code behind the preprint *One-handed tilings by five polykite unitiles* (P. Biswas, 2026): `core.py` (kite-grid geometry), `search.py` (Algorithm X, disk certificates, periodic tilings on the torus, coronas), `shapes.json` (the five tiles as kite lists) and `results.json` (every number reported in the paper).

## Run it

Open `index.html` in a browser, or enable GitHub Pages for this repository (Settings → Pages → deploy from the `main` branch).

To edit, change the files in `src/` and run `python3 build.py`, which rebuilds `index.html`.

## Credits

- Hat and turtle: D. Smith, J. S. Myers, C. S. Kaplan, C. Goodman-Strauss, "An aperiodic monotile", *Combinatorial Theory* 4 (2024).
- Hare and squirrels, degree cycles and classification: J. R. Jungck and P. Biswas, "Graph Theoretic Analyses of Tessellations of Five Aperiodic Polykite Unitiles", *Mathematics* 13 (2025) 2982. https://doi.org/10.3390/math13182982

## Authorship and funding

Polykite Playground is free, open-source software: anyone may use, share and modify it under the MIT license. It was developed independently by Purba Biswas (ORCID [0009-0001-2026-4228](https://orcid.org/0009-0001-2026-4228)), outside any funded research project and outside her teaching duties, and received no external or university research funding. Parts of the code were written with the help of an AI assistant (Claude, Anthropic); the research design, shape analysis and feature choices are the author's.

## License

MIT. See `LICENSE`. If you use this tool in research, please cite it using `CITATION.cff`.
