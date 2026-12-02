"""Turn site-analysis exports into the grid the web app reads.

Input: one CSV per analysis layer, exported from Grasshopper, with columns
``x, y, z, <layer name>`` (one row per analysis point, e.g. mesh face centers).
Recognised layer names: slope, aspect, sun (or sun_morning / sun_afternoon),
wind, runoff. Missing slope/aspect are derived from the z values.

Output (in ./data):
  site_grid.json  regular grid of every layer, plus summary statistics
  terrain.png     hillshade of the terrain, used as a basemap

Optional extras:
  --plan plan.png --plan-bounds X0 Y0 X1 Y1
      a site plan exported from Rhino (Print > Image file > Window), drawn
      under the analysis; the bounds are its lower-left and upper-right corners
      in model coordinates and may reach beyond the analysed mesh.
  --ref X,Y,LAT,LON  (once or twice)
      a model point and the same point's latitude/longitude (e.g. from Google
      Maps), so the site can be shown on satellite imagery. Assumes model +Y
      points north; a second point is used to check scale and rotation.

Usage:
  python3 scripts/prepare_grid.py --csv-dir exports/ --cell 20 --units ft
  python3 scripts/prepare_grid.py --demo      # simulated site, for testing
"""

import argparse
import csv
import heapq
import json
import math
import os
import shutil

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import find_contours

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, 'data')
LAYER_DECIMALS = {'slope': 1, 'aspect': 0, 'sun': 2, 'sun_morning': 2,
                  'sun_afternoon': 2, 'wind': 2, 'runoff': 1, 'z': 1}


def read_csv(path):
    """Return (name, xyz array, values array) for one exported layer."""
    with open(path, newline='') as f:
        reader = csv.reader(f)
        header = [h.strip().lower() for h in next(reader)]
        rows = [r for r in reader if len(r) >= 4 and r[3].strip() not in ('', 'None', 'nan')]
    name = header[3]
    arr = np.array([[float(v) for v in r[:4]] for r in rows])
    return name, arr[:, :3], arr[:, 3]


def demo_points(seed=7):
    """Simulate a ~27-acre site (1300 x 900 ft) at the foot of a mesa.

    Ground falls from west (mesa side) to east, with a knoll in the north,
    a wash crossing the middle and a north-facing band along the south edge.
    """
    rng = np.random.default_rng(seed)
    xs, ys = np.meshgrid(np.arange(5, 1300, 10.0), np.arange(5, 900, 10.0))
    x = xs.ravel() + rng.uniform(-3, 3, xs.size)
    y = ys.ravel() + rng.uniform(-3, 3, ys.size)

    def elevation(x, y):
        z = 6000 - 0.022 * x
        z += 22 * np.exp(-((x - 640) ** 2 + (y - 650) ** 2) / (2 * 170 ** 2))
        z += 10 / (1 + np.exp((y - 170) / 45))
        wash_y = 390 + 45 * np.sin(x / 210)
        z -= 5 * np.exp(-((y - wash_y) ** 2) / (2 * 28 ** 2))
        z += 1.2 * np.sin(x / 57) * np.cos(y / 73)
        return z

    z = elevation(x, y)
    return x, y, z, elevation


def grid_spec(points, cell):
    x0, y0 = np.floor(points[:, 0].min()), np.floor(points[:, 1].min())
    x1, y1 = np.ceil(points[:, 0].max()), np.ceil(points[:, 1].max())
    cols = int(math.ceil((x1 - x0) / cell))
    rows = int(math.ceil((y1 - y0) / cell))
    return x0, y0, cols, rows


def bin_to_grid(xyz, values, x0, y0, cols, rows, cell, circular=False):
    """Average point values into cells; fill small gaps from the nearest point."""
    ci = np.clip(((xyz[:, 0] - x0) // cell).astype(int), 0, cols - 1)
    ri = np.clip(((xyz[:, 1] - y0) // cell).astype(int), 0, rows - 1)
    idx = ri * cols + ci
    n = np.bincount(idx, minlength=rows * cols)
    if circular:  # average angles through their unit vectors
        s = np.bincount(idx, np.sin(np.radians(values)), rows * cols)
        c = np.bincount(idx, np.cos(np.radians(values)), rows * cols)
        out = np.degrees(np.arctan2(s, c)) % 360
    else:
        out = np.bincount(idx, values, rows * cols) / np.maximum(n, 1)
    out[n == 0] = np.nan

    empty = np.where(n == 0)[0]
    if empty.size:
        tree = cKDTree(xyz[:, :2])
        cx = x0 + (empty % cols + 0.5) * cell
        cy = y0 + (empty // cols + 0.5) * cell
        dist, nearest = tree.query(np.c_[cx, cy])
        close = dist <= cell * 1.5
        out[empty[close]] = values[nearest[close]]
    return out.reshape(rows, cols)


def fill_nearest(grid, inside):
    """Fill empty cells inside the site from the nearest filled cell."""
    good = inside & ~np.isnan(grid)
    gy, gx = np.nonzero(good)
    ey, ex = np.nonzero(inside & np.isnan(grid))
    if gy.size and ey.size:
        _, idx = cKDTree(np.c_[gx, gy]).query(np.c_[ex, ey])
        grid[ey, ex] = grid[gy[idx], gx[idx]]
    return grid


def slope_aspect(z, cell):
    """Slope in percent and aspect in degrees clockwise from north (downslope)."""
    dzdy, dzdx = np.gradient(z, cell)  # rows run south -> north
    slope = np.hypot(dzdx, dzdy) * 100
    aspect = np.degrees(np.arctan2(-dzdx, -dzdy)) % 360
    return slope, aspect


def fill_depressions(z, eps=1e-3):
    """Priority-flood depression filling, so water crosses pits and flats
    instead of stopping in them. Edges of the terrain act as outlets."""
    rows, cols = z.shape
    nan = np.isnan(z)
    filled = z.copy()
    closed = nan.copy()
    edge = ~nan & binary_dilation(nan, structure=np.ones((3, 3)), border_value=1)
    heap = [(float(z[r, c]), int(r), int(c)) for r, c in zip(*np.nonzero(edge))]
    heapq.heapify(heap)
    closed |= edge
    while heap:
        h, r, c = heapq.heappop(heap)
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                rr, cc = r + dr, c + dc
                if (dr or dc) and 0 <= rr < rows and 0 <= cc < cols and not closed[rr, cc]:
                    closed[rr, cc] = True
                    filled[rr, cc] = max(z[rr, cc], h + eps)
                    heapq.heappush(heap, (float(filled[rr, cc]), rr, cc))
    return filled


def flow_accumulation(z):
    """D8 flow accumulation on the depression-filled terrain: number of
    upstream cells draining through each cell."""
    rows, cols = z.shape
    acc = np.ones_like(z)
    filled = fill_depressions(z)
    filled = np.where(np.isnan(filled), np.inf, filled)
    order = np.argsort(filled, axis=None)[::-1]
    for flat in order:
        r, c = divmod(flat, cols)
        if not np.isfinite(filled[r, c]):
            continue
        best, target = 0.0, None
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                rr, cc = r + dr, c + dc
                if (dr or dc) and 0 <= rr < rows and 0 <= cc < cols and np.isfinite(filled[rr, cc]):
                    drop = (filled[r, c] - filled[rr, cc]) / math.hypot(dr, dc)
                    if drop > best:
                        best, target = drop, (rr, cc)
        if target:
            acc[target] += acc[r, c]
    acc[np.isnan(z)] = np.nan
    return acc


def demo_layers(cell):
    x, y, z_pts, elevation = demo_points()
    xyz = np.c_[x, y, z_pts]
    x0, y0, cols, rows = grid_spec(xyz, cell)
    z = bin_to_grid(xyz, z_pts, x0, y0, cols, rows, cell)
    slope, aspect = slope_aspect(z, cell)
    gy, gx = np.mgrid[0:rows, 0:cols]
    cx, cy = x0 + (gx + 0.5) * cell, y0 + (gy + 0.5) * cell
    rng = np.random.default_rng(3)

    # Hours of direct sun on a summer day: south-facing slopes gain,
    # north-facing slopes lose, the knoll shades ground just north-east of it.
    southness = np.cos(np.radians(aspect - 180)) * np.clip(slope / 8, 0, 1)
    knoll_shade = 2.2 * np.exp(-((cx - 760) ** 2 + (cy - 820) ** 2) / (2 * 110 ** 2))
    nursery_shade = 3.0 * np.exp(-((cx - 300) ** 2 + (cy - 300) ** 2) / (2 * 70 ** 2))
    sun = 10.8 + 1.6 * southness - knoll_shade - nursery_shade + rng.normal(0, 0.15, z.shape)

    # Wind speed (m/s) from the south-west: higher ground and open
    # south-west faces are exposed; the wash and the knoll's lee are sheltered.
    zn = (z - np.nanmin(z)) / (np.nanmax(z) - np.nanmin(z))
    facing_wind = np.cos(np.radians(aspect - 225)) * np.clip(slope / 8, 0, 1)
    lee = 1.7 * np.exp(-((cx - 900) ** 2 + (cy - 600) ** 2) / (2 * 110 ** 2))
    wind = 2.4 + 2.6 * zn + 0.9 * facing_wind - lee + rng.normal(0, 0.12, z.shape)
    wind = np.clip(wind, 0.5, None)

    runoff = flow_accumulation(z)

    layers = {'z': z, 'slope': slope, 'aspect': aspect, 'sun': sun,
              'wind': wind, 'runoff': runoff}
    return layers, (x0, y0, cols, rows)


def point_in_polygon(px, py, poly):
    """Vectorised even-odd test for arrays of points against one ring."""
    inside = np.zeros(px.shape, dtype=bool)
    n = len(poly)
    for k in range(n):
        ax, ay = poly[k]
        bx, by = poly[(k + 1) % n]
        crosses = ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / ((by - ay) or 1e-12) + ax)
        inside ^= crosses
    return inside


def csv_layers(csv_dir, cell, boundary=None, pad=0.0):
    """Grid every exported layer on the full terrain, derive slope, aspect and
    runoff there (so runoff includes the whole upstream area), then crop to
    the site boundary if one is given."""
    loaded = {}
    for fname in sorted(os.listdir(csv_dir)):
        if fname.lower().endswith('.csv'):
            name, xyz, vals = read_csv(os.path.join(csv_dir, fname))
            loaded[name] = (xyz, vals)
            print(f'  read {fname}: layer "{name}", {len(vals)} points')
    if not loaded:
        raise SystemExit(f'No CSV files found in {csv_dir}')

    elev = loaded.pop('elevation', None) or loaded.pop('z', None)
    ground = elev[0] if elev else np.vstack([xyz for xyz, _ in loaded.values()])
    fx0, fy0, fcols, frows = grid_spec(ground, cell)
    zfull = bin_to_grid(ground, ground[:, 2], fx0, fy0, fcols, frows, cell)
    terrain_mask = ~np.isnan(zfull)
    full = {'z': zfull}
    for name, (xyz, vals) in loaded.items():
        grid = bin_to_grid(xyz, vals, fx0, fy0, fcols, frows, cell, circular=(name == 'aspect'))
        grid[~terrain_mask] = np.nan
        full[name] = grid
    slope, aspect = slope_aspect(zfull, cell)
    full.setdefault('slope', slope)
    full.setdefault('aspect', aspect)
    if 'runoff' not in full:
        print('  computing runoff (flow accumulation) on the full terrain...')
        full['runoff'] = flow_accumulation(zfull)

    context = {'z': zfull, 'spec': (fx0, fy0, fcols, frows)}
    if boundary is None:
        site_mask = terrain_mask
        c0, r0, c1, r1 = 0, 0, fcols, frows
    else:
        bx = [p[0] for p in boundary]
        by = [p[1] for p in boundary]
        c0 = max(0, int((min(bx) - pad - fx0) // cell))
        r0 = max(0, int((min(by) - pad - fy0) // cell))
        c1 = min(fcols, int(math.ceil((max(bx) + pad - fx0) / cell)))
        r1 = min(frows, int(math.ceil((max(by) + pad - fy0) / cell)))
        gy, gx = np.mgrid[0:frows, 0:fcols]
        cx, cy = fx0 + (gx + 0.5) * cell, fy0 + (gy + 0.5) * cell
        site_mask = terrain_mask & point_in_polygon(cx, cy, boundary)
        print(f'  site boundary keeps {int(site_mask.sum())} of {int(terrain_mask.sum())} terrain cells')

    layers = {}
    for name, grid in full.items():
        g = np.where(site_mask, grid, np.nan)[r0:r1, c0:c1]
        inside = site_mask[r0:r1, c0:c1]
        if np.isnan(g[inside]).any():  # fill cells an analysis missed
            g = fill_nearest(g, inside)
        layers[name] = g
    spec = (fx0 + c0 * cell, fy0 + r0 * cell, c1 - c0, r1 - r0)
    return layers, spec, context


def hillshade(z, cell, azimuth=315, altitude=45):
    dzdy, dzdx = np.gradient(np.nan_to_num(z, nan=np.nanmean(z)), cell)
    slope = np.arctan(np.hypot(dzdx, dzdy) * 2.5)
    aspect = np.arctan2(-dzdx, dzdy)
    az, alt = np.radians(360 - azimuth + 90), np.radians(altitude)
    shade = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
    return np.clip(shade, 0, 1)


def draw_contours(img, z, scale, rows):
    """Draw contour lines on the terrain image; every fifth line is darker."""
    zf = np.where(np.isnan(z), np.nanmean(z), z)
    zs = gaussian_filter(zf, 1.0)
    lo, hi = np.nanmin(z), np.nanmax(z)
    raw = (hi - lo) / 14
    step = min((1, 2, 5, 10, 20, 50), key=lambda v: abs(v - raw))
    draw = ImageDraw.Draw(img, 'RGBA')
    level = math.ceil(lo / step) * step
    while level < hi:
        index = round(level / step) % 5 == 0
        for path in find_contours(zs, level):
            pts = [((c + 0.5) * scale, (rows - (r + 0.5)) * scale) for r, c in path]
            if len(pts) > 1:
                draw.line(pts, fill=(92, 70, 45, 170 if index else 90), width=2 if index else 1)
        level += step


def outline_rings(mask, x0, y0, cell):
    """Boundary of the analysed area as rings of model coordinates."""
    padded = np.pad(mask.astype(float), 1)
    rings = []
    for path in find_contours(padded, 0.5):
        ring = [[round(float(x0 + (c - 1 + 0.5) * cell), 2), round(float(y0 + (r - 1 + 0.5) * cell), 2)]
                for r, c in path[::2]]
        if len(ring) > 3:
            rings.append(ring)
    return rings


def georef(refs, units):
    """Anchor the model on the globe from one or two reference points."""
    m_per_unit = 0.3048 if units == 'ft' else 1.0
    pts = [[float(v) for v in r.split(',')] for r in refs]
    # Anchor at the mean of the reference points, keeping the model's own
    # scale, so a picking error is shared between the points.
    x, y, lat, lon = [sum(p[k] for p in pts) / len(pts) for k in range(4)]
    geo = {'x': x, 'y': y, 'lat': lat, 'lon': lon, 'metersPerUnit': m_per_unit}
    if len(pts) > 1:
        x, y, lat, lon = pts[0]
        x2, y2, lat2, lon2 = pts[1]
        model_d = math.hypot(x2 - x, y2 - y) * m_per_unit
        east = (lon2 - lon) * 111320 * math.cos(math.radians(lat))
        north = (lat2 - lat) * 111320
        true_d = math.hypot(east, north)
        rot = math.degrees(math.atan2(east, north) - math.atan2(x2 - x, y2 - y))
        rot = (rot + 180) % 360 - 180
        print(f'  reference check: model distance {model_d:.1f} m vs map {true_d:.1f} m, '
              f'rotation {rot:+.1f} deg')
        if abs(rot) > 3:
            print('  WARNING: model north differs from true north by more than 3 degrees; '
                  'rotate the model or the exports so +Y points north.')
        geo['check'] = {'modelMeters': round(model_d, 1), 'mapMeters': round(true_d, 1), 'rotationDeg': round(rot, 1)}
    return geo


def write_outputs(layers, spec, cell, units, source, plan=None, refs=None, context=None, boundary=None):
    x0, y0, cols, rows = spec
    mask = ~np.isnan(layers['z'])
    os.makedirs(DATA_DIR, exist_ok=True)

    # Terrain basemap: warm hillshade with contours, north up (image row 0 =
    # north edge). With a context grid it covers the whole terrain model.
    tz, (tx0, ty0, tcols, trows) = (context['z'], context['spec']) if context else (layers['z'], spec)
    tmask = ~np.isnan(tz)
    shade = hillshade(tz, cell)
    tone = (0.55 + 0.45 * shade)[::-1]
    rgb = np.dstack([235 * tone, 222 * tone, 196 * tone]).astype(np.uint8)
    alpha = np.where(tmask[::-1], 255, 0).astype(np.uint8)
    img = Image.fromarray(np.dstack([rgb, alpha]), 'RGBA')
    scale = max(1, int(round(1600 / tcols)))
    img = img.resize((tcols * scale, trows * scale), Image.BICUBIC)
    base = img.convert('RGB')
    draw_contours(base, tz, scale, trows)
    base.putalpha(img.getchannel('A'))
    base.save(os.path.join(DATA_DIR, 'terrain.png'), optimize=True)

    out_layers, stats = {}, {}
    for name, grid in layers.items():
        dec = LAYER_DECIMALS.get(name, 2)
        vals = grid.ravel()
        out_layers[name] = [None if np.isnan(v) else round(float(v), dec) for v in vals]
        good = vals[~np.isnan(vals)]
        stats[name] = {k: round(float(np.percentile(good, p)), dec)
                       for k, p in (('min', 0), ('p10', 10), ('p25', 25), ('p40', 40),
                                    ('p50', 50), ('p60', 60), ('p75', 75), ('p90', 90),
                                    ('max', 100))}

    grid_json = {
        'source': source,
        'units': units,
        'cellSize': cell,
        'x0': float(x0), 'y0': float(y0), 'cols': cols, 'rows': rows,
        'bounds': [float(x0), float(y0), float(x0 + cols * cell), float(y0 + rows * cell)],
        'layers': out_layers,
        'stats': stats,
        'outline': [[[round(float(px), 2), round(float(py), 2)] for px, py in boundary]] if boundary else outline_rings(mask, x0, y0, cell),
        'terrain': {'file': 'data/terrain.png',
                    'bounds': [float(tx0), float(ty0), float(tx0 + tcols * cell), float(ty0 + trows * cell)]},
    }
    if plan:
        src, bounds = plan
        ext = os.path.splitext(src)[1].lower() or '.png'
        shutil.copyfile(src, os.path.join(DATA_DIR, 'plan' + ext))
        grid_json['plan'] = {'file': 'data/plan' + ext, 'bounds': [float(b) for b in bounds]}
    if refs:
        grid_json['geo'] = georef(refs, units)
    path = os.path.join(DATA_DIR, 'site_grid.json')
    with open(path, 'w') as f:
        json.dump(grid_json, f, separators=(',', ':'))
    print(f'Wrote {path} ({os.path.getsize(path) / 1024:.0f} KB): '
          f'{cols} x {rows} cells of {cell} {units}, layers {sorted(out_layers)}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--csv-dir', help='folder of exported CSV layers')
    ap.add_argument('--cell', type=float, default=20, help='grid cell size in model units')
    ap.add_argument('--units', default='ft', choices=['ft', 'm'])
    ap.add_argument('--demo', action='store_true', help='build a simulated site instead')
    ap.add_argument('--plan', help='site plan image exported from Rhino')
    ap.add_argument('--plan-bounds', nargs=4, type=float, metavar=('X0', 'Y0', 'X1', 'Y1'),
                    help='model coordinates of the plan image corners')
    ap.add_argument('--ref', action='append', metavar='X,Y,LAT,LON',
                    help='model point and its latitude/longitude (give once or twice)')
    ap.add_argument('--boundary', help='CSV of x,y vertices of the site boundary; the map shows the whole terrain, '
                    'but only cells inside the boundary can host classes')
    ap.add_argument('--site-rect', nargs=4, type=float, metavar=('X0', 'Y0', 'X1', 'Y1'),
                    help='rectangular site boundary instead of --boundary')
    args = ap.parse_args()
    plan = (args.plan, args.plan_bounds) if args.plan else None
    if args.plan and not args.plan_bounds:
        ap.error('--plan needs --plan-bounds')

    if args.demo:
        layers, spec = demo_layers(args.cell)
        write_outputs(layers, spec, args.cell, args.units, 'simulated', plan, args.ref)
    elif args.csv_dir:
        boundary = None
        if args.boundary:
            pts = np.genfromtxt(args.boundary, delimiter=',', names=None)
            pts = pts[~np.isnan(pts).any(axis=1)] if pts.ndim == 2 else pts
            boundary = [(float(p[0]), float(p[1])) for p in pts]
        elif args.site_rect:
            a, b, c, d = args.site_rect
            boundary = [(a, b), (c, b), (c, d), (a, d)]
        layers, spec, context = csv_layers(args.csv_dir, args.cell, boundary)
        write_outputs(layers, spec, args.cell, args.units, 'studio analysis', plan, args.ref, context, boundary)
    else:
        ap.error('give --csv-dir or --demo')


if __name__ == '__main__':
    main()
