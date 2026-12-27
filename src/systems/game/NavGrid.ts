import { AabbCollider } from '../maps/mapDefs';
import { getTerrainSlopeInfo } from '../maps/terrainHeightMap';
import { MapId } from '../../shared/types/lobby';

export interface NavPoint {
  x: number;
  z: number;
}

export type IslandPoiKind = 'city' | 'warehouse' | 'hills' | 'mountain' | 'coast';

/**
 * Lightweight zero-allocation-friendly A* grid NavMesh built from terrain slope data
 * and static architectural colliders. Guides AI bots cleanly across terrain slopes,
 * around buildings, up hills/mountain ridges, and inward toward the shrinking zone.
 */
export class NavGrid {
  private readonly cols: number;
  private readonly rows: number;
  private readonly cellSize: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cost: Float32Array; // Infinity = blocked, >= 1 = walkable penalty

  // Reusable scratch buffers for zero-GC A* searches
  private readonly gScore: Float32Array;
  private readonly fScore: Float32Array;
  private readonly cameFrom: Int32Array;
  private readonly state: Uint8Array; // 0=unvisited, 1=open, 2=closed
  private readonly openList: Int32Array;

  public readonly mapId: MapId;
  public readonly sniperVantages: NavPoint[] = [];
  public readonly poiAnchors: { kind: IslandPoiKind; x: number; z: number }[] = [];

  constructor(mapId: MapId, halfX: number, halfZ: number, colliders: AabbCollider[]) {
    this.mapId = mapId;
    const spanX = halfX * 2;
    const spanZ = halfZ * 2;
    this.cellSize = mapId === 'battle_island' ? 5.0 : Math.max(2.5, Math.min(4.0, Math.max(spanX, spanZ) / 36));
    this.cols = Math.max(8, Math.ceil(spanX / this.cellSize));
    this.rows = Math.max(8, Math.ceil(spanZ / this.cellSize));
    this.minX = -halfX;
    this.minZ = -halfZ;

    const total = this.cols * this.rows;
    this.cost = new Float32Array(total);
    this.gScore = new Float32Array(total);
    this.fScore = new Float32Array(total);
    this.cameFrom = new Int32Array(total);
    this.state = new Uint8Array(total);
    this.openList = new Int32Array(total);

    for (let r = 0; r < this.rows; r++) {
      const z = this.minZ + (r + 0.5) * this.cellSize;
      for (let c = 0; c < this.cols; c++) {
        const x = this.minX + (c + 0.5) * this.cellSize;
        const idx = r * this.cols + c;
        const slope = getTerrainSlopeInfo(mapId, x, z);

        if (mapId === 'battle_island' && (slope.zone === 'water' || slope.slopeDeg > 44)) {
          this.cost[idx] = Infinity;
          continue;
        }

        // Prefer flat & gentle slopes, penalize steep climbs
        let cellCost = 1.0;
        if (slope.slopeDeg > 30) cellCost = 2.6;
        else if (slope.slopeDeg > 15) cellCost = 1.5;

        // Check static ground-level solid obstacles (skip floors/ramps/stairs/disabled doors/windows)
        const baseY = slope.height;
        const pad = 0.65;
        let blocked = false;
        for (let i = 0; i < colliders.length; i++) {
          const col = colliders[i];
          if (col.disabled || col.isWalkableTop) continue;
          const heightSpan = col.maxY - col.minY;
          if (heightSpan < 1.2) continue;
          if (col.minY > baseY + 1.8 || col.maxY < baseY + 0.8) continue;
          if (x > col.minX - pad && x < col.maxX + pad && z > col.minZ - pad && z < col.maxZ + pad) {
            // Wide doorway interiors or warehouse bays remain traversable at slightly higher cost
            const w = col.maxX - col.minX;
            const d = col.maxZ - col.minZ;
            if (Math.min(w, d) < 1.1) {
              cellCost = Math.max(cellCost, 2.2);
            } else {
              blocked = true;
              break;
            }
          }
        }
        this.cost[idx] = blocked ? Infinity : cellCost;
      }
    }

    if (mapId === 'battle_island') {
      this.sniperVantages.push(
        { x: -68, z: -98 },  // NW mountain watch tower ridge
        { x: 84, z: -96 },   // NE mountain peak outpost
        { x: -96, z: 4 },    // West hill ridge
        { x: 36, z: 90 },    // South bay watch tower
        { x: 18, z: 24 },    // City 3-story vantage
      );
      this.poiAnchors.push(
        { kind: 'warehouse', x: 88, z: -4 },
        { kind: 'warehouse', x: 96, z: 6 },
        { kind: 'city', x: 0, z: 0 },
        { kind: 'city', x: -18, z: 18 },
        { kind: 'city', x: 18, z: -18 },
        { kind: 'hills', x: -80, z: -26 },
        { kind: 'hills', x: -96, z: 4 },
        { kind: 'mountain', x: -68, z: -98 },
        { kind: 'mountain', x: 84, z: -96 },
        { kind: 'coast', x: -36, z: 90 },
        { kind: 'coast', x: 36, z: 90 },
      );
    } else {
      const r = Math.min(halfX, halfZ) * 0.55;
      this.sniperVantages.push(
        { x: -r, z: -r * 0.5 },
        { x: r, z: r * 0.5 },
        { x: 0, z: -r },
        { x: 0, z: r },
      );
      this.poiAnchors.push(
        { kind: 'city', x: 0, z: 0 },
        { kind: 'hills', x: -r * 0.7, z: 0 },
        { kind: 'hills', x: r * 0.7, z: 0 },
      );
    }
  }

  private worldToCell(x: number, z: number): [number, number] {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    return [c, r];
  }

  private cellToWorld(c: number, r: number): NavPoint {
    return {
      x: this.minX + (c + 0.5) * this.cellSize,
      z: this.minZ + (r + 0.5) * this.cellSize,
    };
  }

  private findNearestWalkable(c: number, r: number): number {
    const startIdx = r * this.cols + c;
    if (Number.isFinite(this.cost[startIdx])) return startIdx;
    for (let rad = 1; rad <= 4; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const ni = nr * this.cols + nc;
          if (Number.isFinite(this.cost[ni])) return ni;
        }
      }
    }
    return startIdx;
  }

  /**
   * Computes a lightweight A* path of world waypoints from (sx, sz) to (tx, tz).
   * Always returns at least one waypoint (clamped destination) and caps iterations
   * so multiple bots never spike frame time.
   */
  public findPath(sx: number, sz: number, tx: number, tz: number, maxIter = 240): NavPoint[] {
    const [sc0, sr0] = this.worldToCell(sx, sz);
    const [tc0, tr0] = this.worldToCell(tx, tz);
    const startIdx = this.findNearestWalkable(sc0, sr0);
    const goalIdx = this.findNearestWalkable(tc0, tr0);
    if (startIdx === goalIdx) return [{ x: tx, z: tz }];

    const gc = goalIdx % this.cols;
    const gr = Math.floor(goalIdx / this.cols);

    this.state.fill(0);
    this.cameFrom.fill(-1);
    let openCount = 0;

    this.gScore[startIdx] = 0;
    const sc = startIdx % this.cols;
    const sr = Math.floor(startIdx / this.cols);
    this.fScore[startIdx] = Math.hypot(gc - sc, gr - sr);
    this.state[startIdx] = 1;
    this.openList[openCount++] = startIdx;

    let bestIdx = startIdx;
    let bestH = this.fScore[startIdx];
    let iter = 0;

    while (openCount > 0 && iter < maxIter) {
      iter++;
      // Pop node with smallest fScore
      let pickPos = 0;
      let current = this.openList[0];
      let lowestF = this.fScore[current];
      for (let i = 1; i < openCount; i++) {
        const cand = this.openList[i];
        if (this.fScore[cand] < lowestF) {
          lowestF = this.fScore[cand];
          current = cand;
          pickPos = i;
        }
      }
      this.openList[pickPos] = this.openList[--openCount];
      this.state[current] = 2;

      if (current === goalIdx) {
        bestIdx = goalIdx;
        break;
      }

      const cc = current % this.cols;
      const cr = Math.floor(current / this.cols);
      const hCur = Math.hypot(gc - cc, gr - cr);
      if (hCur < bestH) {
        bestH = hCur;
        bestIdx = current;
      }

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dc === 0 && dr === 0) continue;
          const nc = cc + dc;
          const nr = cr + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const ni = nr * this.cols + nc;
          if (this.state[ni] === 2) continue;
          const cellCost = this.cost[ni];
          if (!Number.isFinite(cellCost)) continue;
          const stepDist = dc !== 0 && dr !== 0 ? 1.414 : 1.0;
          const tentativeG = this.gScore[current] + stepDist * cellCost;
          if (this.state[ni] !== 1 || tentativeG < this.gScore[ni]) {
            this.cameFrom[ni] = current;
            this.gScore[ni] = tentativeG;
            this.fScore[ni] = tentativeG + Math.hypot(gc - nc, gr - nr);
            if (this.state[ni] !== 1) {
              this.state[ni] = 1;
              this.openList[openCount++] = ni;
            }
          }
        }
      }
    }

    const rev: NavPoint[] = [];
    let cur = bestIdx;
    let guard = 0;
    while (cur !== -1 && cur !== startIdx && guard < 80) {
      guard++;
      const c = cur % this.cols;
      const r = Math.floor(cur / this.cols);
      rev.push(this.cellToWorld(c, r));
      cur = this.cameFrom[cur];
    }
    rev.reverse();
    if (rev.length === 0) {
      return [{ x: tx, z: tz }];
    }
    if (bestIdx === goalIdx) {
      rev[rev.length - 1] = { x: tx, z: tz };
    }
    return rev;
  }
}
