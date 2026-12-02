"""Pull analysis values out of a Rhino .3dm file as CSVs for prepare_grid.py.

Reads the per-cell sun hours that the studio sun script stores as JSON user
text ("SunAnalysis") on its result meshes, and optionally the terrain mesh
from a named layer. Also reports the model units and any Earth anchor point.

Usage:
  pip install rhino3dm
  python3 scripts/extract_3dm.py model.3dm --out exports/
  python3 scripts/extract_3dm.py model.3dm --out exports/ --terrain-layer terrain
  python3 scripts/extract_3dm.py model.3dm --out exports/ --run SunDaily_2026-12-01_183012_123456
"""

import argparse
import json
import os

import rhino3dm

UNIT_NAMES = {2: 'mm', 3: 'cm', 4: 'm', 8: 'in', 9: 'ft'}


def layer_path(model, index):
    try:
        return model.Layers[index].FullPath
    except Exception:
        return ''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('model')
    ap.add_argument('--out', default='exports')
    ap.add_argument('--run', help='sun run layer to use (default: the most recent)')
    ap.add_argument('--terrain-layer', help='layer holding the terrain mesh, to export elevation.csv')
    args = ap.parse_args()

    model = rhino3dm.File3dm.Read(args.model)
    if model is None:
        raise SystemExit(f'Could not read {args.model}')
    os.makedirs(args.out, exist_ok=True)

    units = model.Settings.ModelUnitSystem
    print(f'Model units: {UNIT_NAMES.get(int(units), str(units))}')
    anchor = model.Settings.EarthAnchorPoint
    if anchor and abs(anchor.EarthBasepointLatitude) <= 90 and abs(anchor.EarthBasepointLongitude) <= 180 \
            and (anchor.EarthBasepointLatitude or anchor.EarthBasepointLongitude):
        print(f'Earth anchor: lat {anchor.EarthBasepointLatitude}, lon {anchor.EarthBasepointLongitude} '
              f'at model point {anchor.ModelBasePoint}')

    # Sun cells, grouped by the run layer they were written to.
    runs = {}
    terrain_faces = []
    for obj in model.Objects:
        attrs = obj.Attributes
        path = layer_path(model, attrs.LayerIndex)
        text = attrs.GetUserString('SunAnalysis')
        if text:
            try:
                data = json.loads(text)
            except ValueError:
                data = {}
            if data.get('cells'):
                run = path.split('::')[0]
                entry = runs.setdefault(run, {'meta': data, 'cells': []})
                entry['cells'].extend(data['cells'])
        if args.terrain_layer and path.split('::')[-1] == args.terrain_layer:
            geo = obj.Geometry
            if isinstance(geo, rhino3dm.Mesh):
                v = geo.Vertices
                for k in range(geo.Faces.Count):
                    f = geo.Faces[k]
                    ids = [f[0], f[1], f[2]] if f[2] == f[3] else [f[0], f[1], f[2], f[3]]
                    pts = [v[i] for i in ids]
                    terrain_faces.append((sum(p.X for p in pts) / len(pts),
                                          sum(p.Y for p in pts) / len(pts),
                                          sum(p.Z for p in pts) / len(pts)))

    if runs:
        print('Sun runs found:')
        for name, entry in sorted(runs.items()):
            m = entry['meta']
            print(f'  {name}: date {m.get("date")}, window {m.get("window", "Day")}, '
                  f'{len(entry["cells"])} cells, grid {m.get("grid_metres")} m')
        name = args.run or sorted(runs)[-1]
        if name not in runs:
            raise SystemExit(f'No sun run called {name}')
        window = runs[name]['meta'].get('window', 'Day')
        col = {'Morning': 'sun_morning', 'Afternoon': 'sun_afternoon'}.get(window, 'sun')
        path = os.path.join(args.out, f'{col}.csv')
        with open(path, 'w') as f:
            f.write(f'x,y,z,{col}\n')
            for x, y, z, h in runs[name]['cells']:
                f.write(f'{x:.3f},{y:.3f},{z:.3f},{h}\n')
        print(f'Wrote {path} from {name}')
    else:
        print('No sun analysis results (SunAnalysis user text) found in this file.')

    if args.terrain_layer:
        if not terrain_faces:
            raise SystemExit(f'No mesh found on layer "{args.terrain_layer}"')
        path = os.path.join(args.out, 'elevation.csv')
        with open(path, 'w') as f:
            f.write('x,y,z,elevation\n')
            for x, y, z in terrain_faces:
                f.write(f'{x:.3f},{y:.3f},{z:.3f},{z:.3f}\n')
        print(f'Wrote {path} ({len(terrain_faces)} face centres)')


if __name__ == '__main__':
    main()
