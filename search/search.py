
# Exact-cover searches on the kite grid (appended to polykite/core.py namespace)
import math, itertools

# ---------- Algorithm X with primary + secondary items (Knuth; dict form after A. Assaf) ----------
def algx(rows, primary, secondary=(), max_solutions=None, max_depth=None):
    """rows: dict name -> list of items. Every primary item covered exactly once,
    secondary at most once. Yields lists of row names."""
    items = set(primary) | set(secondary)
    X = {it: set() for it in items}
    for r, its in rows.items():
        for it in its:
            if it in X: X[it].add(r)
    prim = set(primary)
    sol = []; found = [0]
    def select(r):
        cols = []
        for j in rows[r]:
            if j not in X: continue
            for i in X[j]:
                for k in rows[i]:
                    if k != j and k in X: X[k].discard(i)
            cols.append((j, X.pop(j)))
        return cols
    def deselect(r, cols):
        for j, s in reversed(cols):
            X[j] = s
            for i in s:
                for k in rows[i]:
                    if k != j and k in X: X[k].add(i)
    def solve():
        live = [c for c in prim if c in X]
        if not live:
            found[0] += 1; yield list(sol); return
        if max_depth is not None and len(sol) >= max_depth: return
        c = min(live, key=lambda c: len(X[c]))
        for r in list(X[c]):
            sol.append(r); cols = select(r)
            yield from solve()
            deselect(r, cols); sol.pop()
            if max_solutions and found[0] >= max_solutions: return
    yield from solve()

def placements_covering(shape_orients, target_kites):
    """All placements (translations of the given orientations) that cover at least one target kite."""
    out = {}
    tk = set(target_kites)
    for oi, (o, rf) in enumerate(shape_orients):
        for t in tk:
            for (di, dj, k) in o:
                if k != t[2]: continue
                ks = tuple(sorted((di + t[0] - di_, dj + t[1] - dj_, kk) for (di_, dj_, kk) in o)) if False else None
                i0, j0 = t[0] - di, t[1] - dj
                ks = tuple(sorted((a + i0, b + j0, kk) for (a, b, kk) in o))
                out[ks] = rf
    return out   # kites tuple -> (r, f)

# ---------- 1. Disk covering (finite certificate of non-tiling) ----------
def disk(R, c=(0.0, 0.0)):
    ks = []
    hi, hj = lochex(*c); span = int(R / 3) + 3
    for i in range(hi - span, hi + span + 1):
        for j in range(hj - span - 3, hj + span + 4):
            for k in range(6):
                x, y = kcen(i, j, k)
                if math.hypot(x - c[0], y - c[1]) <= R: ks.append((i, j, k))
    return ks

def disk_cover(shape, R, hands=(0,), c=(0.0, 0.0)):
    """Is there a set of non-overlapping copies (given hands) covering every kite with centre within R of c?"""
    O = orients(shape, hands)
    target = disk(R, c)
    P = placements_covering(O, target)
    rows = {n: list(ks) for n, ks in enumerate(P.keys())}
    prim = target
    sec = set(q for ks in P for q in ks) - set(prim)
    for s in algx(rows, prim, sec, max_solutions=1):
        return [list(P.keys())[n] for n in s]
    return None

# ---------- 2. Periodic tilings: exact cover of the torus Z^2 / L ----------
def hnf_sublattices(n):
    """Sublattices of the hexagon-centre lattice Z^2 of index n, as (p, q, r): basis (p,q),(0,r), p*r=n, 0<=q<r."""
    out = []
    for p in range(1, n + 1):
        if n % p: continue
        r = n // p
        for q in range(r): out.append((p, q, r))
    return out

def red(i, j, L):
    p, q, r = L
    t = i // p
    return (i - t * p, (j - t * q) % r)

def torus_rows(shape, L, hands):
    p, q, r = L
    reps = [(a, b) for a in range(p) for b in range(r)]
    rows = {}
    for oi, (o, rf) in enumerate(orients(shape, hands)):
        for (a, b) in reps:
            img = [red(x + a, y + b, L) + (k,) for (x, y, k) in o]
            if len(set(img)) != len(img): continue   # copy overlaps its own translate
            key = (oi, a, b)
            rows[key] = img
    cells = [(a, b, k) for (a, b) in reps for k in range(6)]
    return rows, cells

def periodic_tilings(shape, n, hands, max_per_lattice=1):
    res = []
    if (6 * n) % len(shape): return res
    for L in hnf_sublattices(n):
        rows, cells = torus_rows(shape, L, hands)
        for s in algx(rows, cells, (), max_solutions=max_per_lattice):
            res.append((L, [rows[k] for k in s], [k for k in s]))
    return res

def unfold(L, tiles_mod, orients_list, keys, span=4):
    """Expand a torus tiling into a patch of the plane: list of kite-tuples."""
    p, q, r = L
    out = set()
    for key in keys:
        oi, a, b = key
        o = orients_list[oi][0]
        for m in range(-span, span + 1):
            for n_ in range(-span, span + 1):
                i0 = a + m * p; j0 = b + m * q + n_ * r
                out.add(tuple(sorted((x + i0, y + j0, k) for (x, y, k) in o)))
    return out

# ---------- 3. Symmetry of a periodic tiling ----------
def grid_rotation_centres(L):
    """Candidate rotation centres within one period: hex centres (6), hex vertices (3), edge midpoints of the hex lattice (2)."""
    p, q, r = L
    pts = []
    for a in range(p):
        for b in range(r):
            cx, cy = hexc(a, b)
            pts.append(((cx, cy), 6))
            for d in range(6):
                t = math.radians(60 * d)
                pts.append(((cx + 2 * math.cos(t), cy + 2 * math.sin(t)), 3))
                t2 = math.radians(60 * d + 30)
                pts.append(((cx + S3 * math.cos(t2), cy + S3 * math.sin(t2)), 2))
    return pts

def tile_map(tiles):
    m = {}
    for t in tiles:
        for q in t: m[q] = t
    return m

def rotation_ok(tiles, tmap, c, deg, near):
    for t in near:
        img = tuple(sorted(lockite(*rot_pt(kcen(*q), c, deg)) for q in t))
        if tmap.get(img[0]) != img: return False
    return True

def reflection_ok(tiles, tmap, c, axis_deg, near):
    a = math.radians(axis_deg)
    def refl(p):
        x, y = p[0] - c[0], p[1] - c[1]
        ca, sa = math.cos(2 * a), math.sin(2 * a)
        return (c[0] + x * ca + y * sa, c[1] + x * sa - y * ca)
    for t in near:
        img = tuple(sorted(lockite(*refl(kcen(*q))) for q in t))
        if tmap.get(img[0]) != img: return False
    return True

def symmetry_report(tiles):
    tmap = tile_map(tiles)
    def near_tiles(c, R=14):
        return [t for t in tiles if math.hypot(kcen(*t[0])[0] - c[0], kcen(*t[0])[1] - c[1]) < R]
    return tmap, near_tiles

# ---------- 4. First coronas ----------
def vertex_angles(ks):
    ang = {}
    for q in ks:
        for v, a in zip(kverts(q), KANG): ang[v] = ang.get(v, 0) + a
    return ang

KITES_AT_VERTEX = {}
def kites_at(v):
    """All grid kites having v as a vertex."""
    if v in KITES_AT_VERTEX: return KITES_AT_VERTEX[v]
    i, j = lochex(*v); out = []
    for a in range(i - 2, i + 3):
        for b in range(j - 3, j + 4):
            for k in range(6):
                if v in kverts((a, b, k)): out.append((a, b, k))
    KITES_AT_VERTEX[v] = out; return out

def first_coronas(shape, hands, kmax=14, want_all=True):
    seed = [tuple(q) for q in shape]
    S = set(seed)
    sv = set(v for q in seed for v in kverts(q))
    required = sorted(set(q for v in sv for q in kites_at(v)) - S)
    O = orients(shape, hands)
    P = placements_covering(O, required)
    P = {ks: rf for ks, rf in P.items() if not (set(ks) & S)}
    keys = list(P.keys())
    rows = {n: list(ks) for n, ks in enumerate(keys)}
    sec = set(q for ks in keys for q in ks) - set(required)
    for k in range(1, kmax + 1):
        sols = []
        for s in algx(rows, required, sec, max_depth=k):
            if len(s) == k: sols.append([keys[n] for n in s])
        good = [s for s in sols if boundary_cycles(seed + [q for t in s for q in t]) == 1]
        if good:
            return k, good, [P[t][1] for t in good[0]], len(sols)
    return None, [], [], 0
