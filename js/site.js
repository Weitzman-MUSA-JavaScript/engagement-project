// Loads the analysis grid (data/site_grid.json) and offers small helpers
// for moving between grid cells and site coordinates.

export async function loadSite(url = 'data/site_grid.json') {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Could not load ${url} (${resp.status})`);
  }
  const grid = await resp.json();
  let landmarks = [];
  try {
    const lm = await fetch('data/landmarks.json');
    if (lm.ok) {
      landmarks = await lm.json();
    }
  } catch {
    // Landmarks are optional.
  }
  return makeSite(grid, landmarks);
}

export function makeSite(grid, landmarks = []) {
  const { cols, rows, cellSize, x0, y0 } = grid;
  const count = cols * rows;
  const valid = new Uint8Array(count);
  const z = grid.layers.z;
  for (let i = 0; i < count; i += 1) {
    valid[i] = z[i] === null ? 0 : 1;
  }

  // Bounding box of the cells that have data, for "north part of the site".
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i += 1) {
    if (valid[i]) {
      const x = x0 + ((i % cols) + 0.5) * cellSize;
      const y = y0 + (Math.floor(i / cols) + 0.5) * cellSize;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  const site = {
    ...grid,
    landmarks,
    count,
    valid,
    // Square feet (or square metres) per cell.
    cellArea: cellSize * cellSize,
    layer(name) {
      return grid.layers[name];
    },
    hasLayer(name) {
      return Boolean(grid.layers[name]);
    },
    cellAt(x, y) {
      const c = Math.floor((x - x0) / cellSize);
      const r = Math.floor((y - y0) / cellSize);
      if (c < 0 || r < 0 || c >= cols || r >= rows) {
        return -1;
      }
      const i = r * cols + c;
      return valid[i] ? i : -1;
    },
    center(i) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return [x0 + (c + 0.5) * cellSize, y0 + (r + 0.5) * cellSize];
    },
    neighbors(i, diagonal = false) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const out = [];
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if ((dr || dc) && (diagonal || !(dr && dc))) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) {
              out.push(rr * cols + cc);
            }
          }
        }
      }
      return out;
    },
    // Where a cell is, in words: near a named landmark (within about
    // 400 ft / 120 m) or else which part of the site it is in.
    describe(i) {
      const [x, y] = site.center(i);
      const reach = grid.units === 'm' ? 120 : 400;
      let near = null;
      let best = reach * reach;
      for (const lm of landmarks) {
        const d = (lm.x - x) ** 2 + (lm.y - y) ** 2;
        if (d <= best) {
          best = d;
          near = lm;
        }
      }
      if (near) {
        return `near ${near.name}`;
      }
      const fx = (x - minX) / Math.max(1, maxX - minX);
      const fy = (y - minY) / Math.max(1, maxY - minY);
      let ns = '';
      if (fy > 2 / 3) {
        ns = 'north';
      } else if (fy < 1 / 3) {
        ns = 'south';
      }
      let ew = '';
      if (fx > 2 / 3) {
        ew = 'east';
      } else if (fx < 1 / 3) {
        ew = 'west';
      }
      const dir = [ns, ew].filter(Boolean).join('-');
      return dir ? `${dir} part of the site` : 'middle of the site';
    },
    // Format an area in the site's units: acres for feet, hectares for metres.
    formatArea(cells) {
      const area = cells * cellSize * cellSize;
      if (grid.units === 'm') {
        return area >= 5000 ? `${(area / 10000).toFixed(2)} ha` : `${Math.round(area)} m²`;
      }
      return area >= 10890 ? `${(area / 43560).toFixed(2)} acres` : `${Math.round(area).toLocaleString()} sq ft`;
    },
  };
  return site;
}
