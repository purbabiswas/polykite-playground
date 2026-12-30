# Changelog

## 0.2.2 — 2026-12-30
- Added `search/`: the exact-cover scripts and results behind the preprint on one-handed polykite tilings.
- Author ORCID in `CITATION.cff`.

## 0.2.1 — 2026-11-11
- Rotate and Mirror now turn the tile you just placed, skipping orientations that overlap.
- The selected tile's icon shows the current orientation, so the change is visible on phones.

## 0.2.0 — 2026-11-11
- Operation log, seeds and step-capped search, so every patch can be regenerated exactly.
- Copy record / Load record with fingerprint check.
- Coronas now count tiles touching at a corner as well as along an edge; a ring is closed when tiles fill 360° around every corner of the inner rings.
- Grow extends the patch outward instead of refilling the same disk.
- Corona counts shown on the board.

## 0.1.0 — 2026-11-11
- First version: five polykites on the kite grid, placement, Grow, coronas, supertiles with lattice fill, polykite drawing, SVG copy.
