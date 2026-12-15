import type { DoorEntity, TileType, Vec2 } from './types';

export interface NavGrid {
  width: number;
  height: number;
  tiles: TileType[][];
  doorMap: Map<number, DoorEntity>;
}

export function buildDoorMap(width: number, doors: DoorEntity[]): Map<number, DoorEntity> {
  const m = new Map<number, DoorEntity>();
  for (const d of doors) {
    m.set(d.y * width + d.x, d);
  }
  return m;
}

export function isCellSolid(grid: NavGrid, gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= grid.width || gy >= grid.height) return true;
  const t = grid.tiles[gy][gx];
  if (t === 1 || t === 2) return true;
  if (t === 4) {
    const door = grid.doorMap.get(gy * grid.width + gx);
    return door ? !door.open : true;
  }
  return false;
}

export function isCellOpaque(grid: NavGrid, gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= grid.width || gy >= grid.height) return true;
  const t = grid.tiles[gy][gx];
  if (t === 1 || t === 2) return true;
  if (t === 4) {
    const door = grid.doorMap.get(gy * grid.width + gx);
    return door ? door.openProgress < 0.65 : true;
  }
  return false;
}

/** Fast Amanatides-Woo DDA grid raycast returning distance hit in tile units */
export function castRay(
  grid: NavGrid,
  ox: number,
  oy: number,
  angle: number,
  maxDist: number
): Vec2 {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  let mapX = Math.floor(ox);
  let mapY = Math.floor(oy);

  if (isCellOpaque(grid, mapX, mapY)) {
    return { x: ox, y: oy };
  }

  const deltaDistX = dx === 0 ? 1e9 : Math.abs(1 / dx);
  const deltaDistY = dy === 0 ? 1e9 : Math.abs(1 / dy);

  let stepX = 0;
  let stepY = 0;
  let sideDistX = 0;
  let sideDistY = 0;

  if (dx < 0) {
    stepX = -1;
    sideDistX = (ox - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1.0 - ox) * deltaDistX;
  }

  if (dy < 0) {
    stepY = -1;
    sideDistY = (oy - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1.0 - oy) * deltaDistY;
  }

  let dist = 0;
  let steps = 0;
  const maxSteps = Math.ceil(maxDist * 2.4) + 4;

  while (dist < maxDist && steps < maxSteps) {
    steps++;
    if (sideDistX < sideDistY) {
      dist = sideDistX;
      sideDistX += deltaDistX;
      mapX += stepX;
    } else {
      dist = sideDistY;
      sideDistY += deltaDistY;
      mapY += stepY;
    }

    if (dist >= maxDist) {
      return { x: ox + dx * maxDist, y: oy + dy * maxDist };
    }

    if (isCellOpaque(grid, mapX, mapY)) {
      return { x: ox + dx * dist, y: oy + dy * dist };
    }
  }

  return { x: ox + dx * maxDist, y: oy + dy * maxDist };
}

export function hasLineOfSight(
  grid: NavGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return true;
  const hit = castRay(grid, x0, y0, Math.atan2(dy, dx), dist);
  const hitDist = Math.hypot(hit.x - x0, hit.y - y0);
  return hitDist >= dist - 0.08;
}

/** Check wide clearance for entity circle so string-pulled paths do not hug wall corners too tightly */
export function hasWalkClearance(
  grid: NavGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius = 0.27
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.04) return true;
  const nx = (-dy / dist) * radius;
  const ny = (dx / dist) * radius;
  const steps = Math.max(2, Math.ceil(dist * 4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    if (
      isCellSolid(grid, Math.floor(px), Math.floor(py)) ||
      isCellSolid(grid, Math.floor(px + nx), Math.floor(py + ny)) ||
      isCellSolid(grid, Math.floor(px - nx), Math.floor(py - ny))
    ) {
      return false;
    }
  }
  return true;
}

/** Build raycasted volumetric cone polygon in world tile coordinates */
export function computeVisionCone(
  grid: NavGrid,
  ox: number,
  oy: number,
  facing: number,
  halfAngle: number,
  range: number,
  segments = 24
): Vec2[] {
  const pts: Vec2[] = [];
  const start = facing - halfAngle;
  const span = halfAngle * 2;
  for (let i = 0; i <= segments; i++) {
    const a = start + (span * i) / segments;
    pts.push(castRay(grid, ox, oy, a, range));
  }
  return pts;
}

/** Find nearest walkable tile center if user tapped directly onto a wall face */
export function findNearestWalkable(grid: NavGrid, wx: number, wy: number): Vec2 | null {
  const sx = Math.max(0, Math.min(grid.width - 1, Math.floor(wx)));
  const sy = Math.max(0, Math.min(grid.height - 1, Math.floor(wy)));
  if (!isCellSolid(grid, sx, sy)) {
    return {
      x: Math.max(sx + 0.28, Math.min(sx + 0.72, wx)),
      y: Math.max(sy + 0.28, Math.min(sy + 0.72, wy)),
    };
  }
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (let r = 1; r <= 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = sx + dx;
        const cy = sy + dy;
        if (!isCellSolid(grid, cx, cy)) {
          const tx = cx + 0.5;
          const ty = cy + 0.5;
          const d = (tx - wx) ** 2 + (ty - wy) ** 2;
          if (d < bestD) {
            bestD = d;
            best = { x: tx, y: ty };
          }
        }
      }
    }
    if (best) return best;
  }
  return null;
}

const DIRS = [
  { dx: 1, dy: 0, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 1, cost: 1.414 },
  { dx: -1, dy: 1, cost: 1.414 },
  { dx: 1, dy: -1, cost: 1.414 },
  { dx: -1, dy: -1, cost: 1.414 },
];

/** Compact grid A* + string-pull smoothing */
export function findPath(
  grid: NavGrid,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): Vec2[] {
  const goal = findNearestWalkable(grid, goalX, goalY);
  if (!goal) return [];

  if (hasWalkClearance(grid, startX, startY, goal.x, goal.y, 0.29)) {
    return [goal];
  }

  const w = grid.width;
  const h = grid.height;
  const total = w * h;
  const sx = Math.max(0, Math.min(w - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(h - 1, Math.floor(startY)));
  const gx = Math.floor(goal.x);
  const gy = Math.floor(goal.y);

  const startIdx = sy * w + sx;
  const goalIdx = gy * w + gx;
  if (startIdx === goalIdx) return [goal];

  const gScore = new Float32Array(total);
  gScore.fill(1e9);
  const fScore = new Float32Array(total);
  fScore.fill(1e9);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);
  const open: number[] = [startIdx];

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gy - sy);
  inOpen[startIdx] = 1;

  while (open.length > 0) {
    let bestPos = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      const f = fScore[open[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }

    const current = open[bestPos];
    open.splice(bestPos, 1);
    inOpen[current] = 0;

    if (current === goalIdx) {
      const raw: Vec2[] = [];
      let cur = current;
      while (cur !== -1 && cur !== startIdx) {
        const cx = cur % w;
        const cy = (cur - cx) / w;
        raw.push({ x: cx + 0.5, y: cy + 0.5 });
        cur = cameFrom[cur];
      }
      raw.reverse();
      if (raw.length > 0) {
        raw[raw.length - 1] = goal;
      }
      return smoothPath(grid, { x: startX, y: startY }, raw);
    }

    closed[current] = 1;
    const cx = current % w;
    const cy = (current - cx) / w;

    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (isCellSolid(grid, nx, ny)) continue;
      // Prevent diagonal corner squeeze
      if (d.dx !== 0 && d.dy !== 0) {
        if (isCellSolid(grid, cx + d.dx, cy) || isCellSolid(grid, cx, cy + d.dy)) {
          continue;
        }
      }
      const nIdx = ny * w + nx;
      if (closed[nIdx]) continue;
      const tentativeG = gScore[current] + d.cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(gx - nx, gy - ny);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  return [];
}

function smoothPath(grid: NavGrid, origin: Vec2, pts: Vec2[]): Vec2[] {
  if (pts.length <= 1) return pts;
  const result: Vec2[] = [];
  let anchor = origin;
  let i = 0;
  while (i < pts.length) {
    let farthest = i;
    for (let j = pts.length - 1; j > i; j--) {
      if (hasWalkClearance(grid, anchor.x, anchor.y, pts[j].x, pts[j].y, 0.29)) {
        farthest = j;
        break;
      }
    }
    result.push(pts[farthest]);
    anchor = pts[farthest];
    i = farthest + 1;
  }
  return result;
}
