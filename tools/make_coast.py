"""
Makes apps/web/src/features/passport/components/coast.ts from Natural Earth's 1:10m land
data (public domain), in the TopoJSON packaging of the npm package world-atlas 2.0.2.

  python3 tools/make_coast.py path/to/land-10m.json

It keeps only stretches of India's coastline: no country or state borders, so the map
never draws a boundary that Survey of India maps would have to settle.
"""
import json
import sys

OUT = "apps/web/src/features/passport/components/coast.ts"
WINDOWS = {
    # name: (lon min, lon max, lat min, lat max)
    "SOUTH_COAST": (73.5, 81.0, 7.5, 14.6),
    "EAST_COAST": (80.8, 86.5, 16.6, 20.2),
}
TOLERANCE = 0.015  # degrees


def main_land_ring(path):
    topo = json.load(open(path))
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]

    def arc(i):
        x = y = 0
        out = []
        for dx, dy in topo["arcs"][i if i >= 0 else ~i]:
            x, y = x + dx, y + dy
            out.append((x * sx + tx, y * sy + ty))
        return out if i >= 0 else out[::-1]

    rings = []
    for geometry in topo["objects"]["land"]["geometries"]:
        for polygon in geometry["arcs"]:
            ring = []
            for i in polygon[0]:
                ring += arc(i)[1 if ring else 0 :]
            rings.append(ring)
    return max(rings, key=len)  # Africa, Europe and Asia are one ring


def simplify(points, tol):
    if len(points) < 3:
        return points
    (x1, y1), (x2, y2) = points[0], points[-1]
    length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5 or 1e-9
    far, index = 0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        d = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / length
        if d > far:
            far, index = d, i
    if far <= tol:
        return [points[0], points[-1]]
    return simplify(points[: index + 1], tol)[:-1] + simplify(points[index:], tol)


def longest_run(ring, box):
    lon0, lon1, lat0, lat1 = box
    runs, run = [], []
    for x, y in ring:
        if lon0 < x < lon1 and lat0 < y < lat1:
            run.append((x, y))
        elif run:
            runs.append(run)
            run = []
    if run:
        runs.append(run)
    return max(runs, key=len)


def main():
    ring = main_land_ring(sys.argv[1])
    lines = [
        "/*",
        " * Stretches of India's coastline as [longitude, latitude], made by tools/make_coast.py",
        " * from Natural Earth's public domain 1:10m land data. Coast only: no borders. Do not edit.",
        " */",
        "type Points = readonly (readonly [number, number])[];",
        "",
    ]
    for name, box in WINDOWS.items():
        points = simplify(longest_run(ring, box), TOLERANCE)
        body = ", ".join(f"[{x:.2f}, {y:.2f}]" for x, y in points)
        lines += ["// prettier-ignore", f"export const {name}: Points = [{body}];", ""]
        print(name, len(points), points[0], points[-1])
    open(OUT, "w").write("\n".join(lines))


main()
