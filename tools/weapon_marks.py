"""Trace the model atlas into small single-color quick-slot symbols.

The combat HUD can draw these paths even before the inventory art is fetched.
Trace at 2x resolution and simplify at a fraction of one display pixel.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 128, 36


def outline(img):
    pixels = img.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    occupied = {(x, y) for y in range(HEIGHT) for x in range(WIDTH) if pixels.getpixel((x, y)) >= 97}
    edges = {}
    for x, y in sorted(occupied):
        corners = [(x, y), (x+1, y), (x+1, y+1), (x, y+1)]
        for k, (dx, dy) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            if (x+dx, y+dy) not in occupied:
                edges.setdefault(corners[k], []).append(corners[(k+1) % 4])
    while edges:
        chain = [next(iter(edges))]
        while True:
            p = chain[-1]
            candidates = edges[p]
            q = candidates[0]
            if len(candidates) > 1 and len(chain) > 1:
                x, y = p
                dx, dy = x-chain[-2][0], y-chain[-2][1]
                if (x-dy, y+dx) in candidates:
                    q = (x-dy, y+dx)
            candidates.remove(q)
            if not candidates:
                del edges[p]
            chain.append(q)
            if q == chain[0]:
                break
        # Remove tiny perforations in the receiver and subpixel fragments.
        area = sum(a*d-b*c for (a,b),(c,d) in zip(chain,chain[1:]))
        if abs(area) > 18:
            yield chain


def simplify(points):
    if len(points) <= 2:
        return points
    x, y = points[0]
    dx, dy = points[-1][0]-x, points[-1][1]-y
    error, i = max((abs(dx*(b-y)-dy*(a-x)), i) for i,(a,b) in enumerate(points))
    if error**2 <= 1.0**2 * (dx*dx + dy*dy):
        return [points[0], points[-1]]
    return simplify(points[:i+1])[:-1] + simplify(points[i:])


def polygon(chain):
    x, y = chain[0]
    _, k = max(((a-x)**2+(b-y)**2, i) for i,(a,b) in enumerate(chain))
    points = simplify(chain[:k+1])[:-1]+simplify(chain[k:])[:-1]
    return points


def marks(sheet):
    source = sheet.getchannel('A')
    w, h = source.size
    assert w * 7 == h
    step = h // 21
    for i in range(12):
        row = source.crop((0, i*step, w, (i+1)*step))
        paths = [polygon(c) for c in outline(row)]
        assert paths and len(paths[0]) >= 3
        yield paths


def encode(paths):
    return ''.join('M'+' '.join(f'{x} {y}' for x,y in ring)+'z' for ring in paths)


def write(public):
    with Image.open(public/'assets/rack.png') as sheet:
        paths = [encode(p) for p in marks(sheet)]
    assert len(set(paths)) == 12
    src = public/'instruments.mjs'
    content = src.read_text(encoding='utf8')
    a = content.index('const silhouettes=[')
    b = content.index('const meleeMarks=', a)
    generated = 'const silhouettes=[\n '+',\n '.join(repr(p) for p in paths)+'\n]\n'
    changed = content[:a] + generated + content[b:]
    if content != changed:
        src.write_text(changed, encoding='utf8', newline='\n')


if __name__ == '__main__':
    write(ROOT/'public')
