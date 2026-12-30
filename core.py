
import math
S3 = math.sqrt(3); D = math.pi/180
def hexc(i,j): return (3*i, S3*i + 2*S3*j)
def kpoly(i,j,k):
    cx,cy = hexc(i,j); p = lambda r,a:(cx+r*math.cos(a*D), cy+r*math.sin(a*D))
    return [(cx,cy), p(S3,60*k-30), p(2,60*k), p(S3,60*k+30)]
KANG = [60,90,120,90]   # interior angle at each kite vertex
def kcen(i,j,k):
    cx,cy = hexc(i,j); return (cx+1.25*math.cos(60*k*D), cy+1.25*math.sin(60*k*D))
def lochex(x,y):
    best=None; bd=1e18; i0=round(x/3)
    for i in range(i0-1,i0+2):
        j0=round((y-S3*i)/(2*S3))
        for j in range(j0-1,j0+2):
            cx,cy=hexc(i,j); d=(x-cx)**2+(y-cy)**2
            if d<bd: bd=d; best=(i,j)
    return best
def lockite(x,y):
    i,j=lochex(x,y); cx,cy=hexc(i,j); a=math.degrees(math.atan2(y-cy,x-cx))
    return (i,j,round(a/60)%6)
def rot_pt(p,c,deg):
    a=deg*D; x,y=p[0]-c[0],p[1]-c[1]
    return (c[0]+x*math.cos(a)-y*math.sin(a), c[1]+x*math.sin(a)+y*math.cos(a))
def xf(q,r,f):
    x,y=kcen(*q)
    if f: y=-y
    return lockite(*rot_pt((x,y),(0,0),60*r))
def norm(ks):
    l=sorted(ks); i0,j0=l[0][0],l[0][1]; return tuple((i-i0,j-j0,k) for i,j,k in l)
def orients(ks, hands=(0,1)):
    out={}
    for f in hands:
        for r in range(6):
            n=norm([xf(q,r,f) for q in ks])
            out.setdefault(n,(r,f))
    return [(n,rf) for n,rf in out.items()]
def canon(ks): return min(norm([xf(q,r,f) for q in ks]) for f in (0,1) for r in range(6))
def rp(p): return (round(p[0],3)+0.0, round(p[1],3)+0.0)
def kverts(q): return [rp(p) for p in kpoly(*q)]
_NB={}
def nbrs(q):
    if q in _NB: return _NB[q]
    P=kpoly(*q); C=kcen(*q); out=[]
    for e in range(4):
        a=P[e]; b=P[(e+1)%4]; m=((a[0]+b[0])/2,(a[1]+b[1])/2); d=(m[0]-C[0],m[1]-C[1]); L=math.hypot(*d)
        out.append(lockite(m[0]+d[0]/L*.08, m[1]+d[1]/L*.08))
    _NB[q]=out; return out
def boundary_segments(ks):
    segs={}
    for q in ks:
        v=kverts(q)
        for e in range(4):
            s=tuple(sorted([v[e],v[(e+1)%4]])); segs[s]=segs.get(s,0)+1
    return [s for s,n in segs.items() if n==1], segs
def boundary_cycles(ks):
    bd,_=boundary_segments(ks); adj={}
    for a,b in bd: adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
    if any(len(v)!=2 for v in adj.values()): return None
    seen=set(); cyc=0
    for s in adj:
        if s in seen: continue
        cyc+=1; stack=[s]
        while stack:
            u=stack.pop()
            if u in seen: continue
            seen.add(u); stack.extend(adj[u])
    return cyc
def degseq(ks):
    bd,segs=boundary_segments(ks)
    deg={}
    for s in segs:
        for v in s: deg[v]=deg.get(v,0)+1
    adj={}
    for a,b in bd: adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
    if any(len(v)!=2 for v in adj.values()): return None
    start=bd[0][0]; cyc=[start]; prev=None; cur=start
    while True:
        n=adj[cur][0] if prev is None else [x for x in adj[cur] if x!=prev][0]
        if n==start: break
        prev,cur=cur,n; cyc.append(n)
    if len(cyc)!=len(adj): return None
    return [deg[v] for v in cyc]
def cyc_match(seq,target):
    n=len(target)
    if len(seq)!=n: return False
    for s in (seq,seq[::-1]):
        for r in range(n):
            if s[r:]+s[:r]==target: return True
    return False
