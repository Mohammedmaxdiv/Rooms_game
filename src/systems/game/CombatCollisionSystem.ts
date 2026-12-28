import * as THREE from 'three';
import {
  MeshBVH,
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';

/**
 * Extensible BVH-accelerated combat collision system powered by three-mesh-bvh.
 * Designed to scale cleanly to dozens of weapons (hitscan, projectile, melee arcs like swords)
 * and 100+ skills (ray, sphere AoE, cone, capsule sweep) while enforcing physically solid
 * Red Barrier walls that block bullets and projectiles BOTH from inside->outside and outside->inside.
 */

let bvhPatched = false;
export function ensureThreeMeshBvhPatched(): void {
  if (bvhPatched) return;
  bvhPatched = true;
  (THREE.BufferGeometry.prototype as unknown as { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree =
    computeBoundsTree;
  (THREE.BufferGeometry.prototype as unknown as { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree =
    disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

export type CombatShapeKind = 'ray' | 'melee_arc' | 'sphere' | 'cone' | 'capsule';

export interface CombatQueryDescriptor {
  id: string;
  kind: CombatShapeKind;
  origin: THREE.Vector3;
  direction?: THREE.Vector3;
  range: number;
  radius?: number;
  halfAngleRad?: number;
  team: 'alpha' | 'bravo';
  blockedByRedBarrier?: boolean;
}

export interface RedBarrierWallSpec {
  id: string;
  team: 'alpha' | 'bravo';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface BarrierHitResult {
  hit: boolean;
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  wallId: string;
}

const _tmpRay = new THREE.Ray();
const _tmpHitPt = new THREE.Vector3();
const _tmpBox = new THREE.Box3();
const _tmpNorm = new THREE.Vector3();

/**
 * Builds BVH-indexed solid thin perimeter walls for the Red Room barrier cube.
 * Using 4 thin double-sided perimeter walls (+ top slab) ensures BOTH:
 * - bullets fired from INSIDE -> OUTSIDE hit the wall cleanly and stop,
 * - bullets fired from OUTSIDE -> INSIDE hit the wall cleanly and stop.
 */
export class CombatCollisionSystem {
  private readonly barrierMeshes: THREE.Mesh[] = [];
  private readonly barrierWalls: RedBarrierWallSpec[] = [];
  private readonly barrierMat: THREE.MeshBasicMaterial;
  private barrierActive = false;

  private readonly _raycaster = new THREE.Raycaster();
  private readonly _skillRegistry = new Map<string, CombatQueryDescriptor>();

  constructor(private readonly scene: THREE.Scene) {
    ensureThreeMeshBvhPatched();
    this.barrierMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    });
  }

  public get active(): boolean {
    return this.barrierActive;
  }

  public get wallMeshes(): readonly THREE.Mesh[] {
    return this.barrierActive ? this.barrierMeshes : [];
  }

  public get wallBoxes(): readonly RedBarrierWallSpec[] {
    return this.barrierActive ? this.barrierWalls : [];
  }

  /**
   * Registers a weapon or skill hit volume descriptor in the generic extensible registry.
   * Supports dozens of weapons (hitscan / melee sword arcs) and 100+ future skills.
   */
  public registerCombatShape(desc: CombatQueryDescriptor): void {
    this._skillRegistry.set(desc.id, desc);
  }

  public getCombatShape(id: string): CombatQueryDescriptor | undefined {
    return this._skillRegistry.get(id);
  }

  /**
   * Builds 4 thin BVH perimeter walls (+ roof slab) around a team spawn box.
   */
  public buildRedBarrierCube(
    team: 'alpha' | 'bravo',
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number; baseY: number },
    height: number,
  ): void {
    const t = 0.28; // solid wall thickness so fast projectiles never tunnel
    const minY = bounds.baseY - 0.5;
    const maxY = bounds.baseY + height;
    const w = Math.max(1, bounds.maxX - bounds.minX);
    const d = Math.max(1, bounds.maxZ - bounds.minZ);
    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5;
    const cy = (minY + maxY) * 0.5;

    const specs: { id: string; px: number; py: number; pz: number; sx: number; sy: number; sz: number }[] = [
      // North wall (-Z)
      { id: `${team}_red_n`, px: cx, py: cy, pz: bounds.minZ, sx: w + t, sy: maxY - minY, sz: t },
      // South wall (+Z)
      { id: `${team}_red_s`, px: cx, py: cy, pz: bounds.maxZ, sx: w + t, sy: maxY - minY, sz: t },
      // West wall (-X)
      { id: `${team}_red_w`, px: bounds.minX, py: cy, pz: cz, sx: t, sy: maxY - minY, sz: d + t },
      // East wall (+X)
      { id: `${team}_red_e`, px: bounds.maxX, py: cy, pz: cz, sx: t, sy: maxY - minY, sz: d + t },
      // Top roof slab (stops arcing shots / grenades / sky shots exiting cube)
      { id: `${team}_red_top`, px: cx, py: maxY, pz: cz, sx: w + t, sy: t, sz: d + t },
    ];

    for (const s of specs) {
      const geo = new THREE.BoxGeometry(s.sx, s.sy, s.sz);
      // Build real three-mesh-bvh bounds tree on every barrier wall
      const bvhGeo = geo as THREE.BufferGeometry & { boundsTree?: MeshBVH };
      bvhGeo.boundsTree = new MeshBVH(geo);
      const mesh = new THREE.Mesh(geo, this.barrierMat);
      mesh.position.set(s.px, s.py, s.pz);
      mesh.updateMatrixWorld(true);
      mesh.userData.isRedBarrier = true;
      mesh.userData.barrierId = s.id;
      mesh.userData.barrierTeam = team;
      this.scene.add(mesh);
      this.barrierMeshes.push(mesh);

      this.barrierWalls.push({
        id: s.id,
        team,
        minX: s.px - s.sx * 0.5,
        maxX: s.px + s.sx * 0.5,
        minY: s.py - s.sy * 0.5,
        maxY: s.py + s.sy * 0.5,
        minZ: s.pz - s.sz * 0.5,
        maxZ: s.pz + s.sz * 0.5,
      });
    }
    this.barrierActive = true;
  }

  public setRedBarrierActive(active: boolean): void {
    this.barrierActive = active && this.barrierMeshes.length > 0;
  }

  /**
   * Fast BVH-backed ray test strictly against the active Red Barrier walls.
   * Stops bullets both from inside -> outside AND outside -> inside.
   */
  public raycastRedBarrier(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number,
  ): BarrierHitResult | null {
    if (!this.barrierActive || this.barrierMeshes.length === 0) return null;
    this._raycaster.set(origin, direction);
    this._raycaster.near = 0.01;
    this._raycaster.far = maxDist;
    const hits = this._raycaster.intersectObjects(this.barrierMeshes, false);
    if (hits.length === 0) return null;
    const first = hits[0];
    return {
      hit: true,
      distance: first.distance,
      point: first.point.clone(),
      normal: first.face ? first.face.normal.clone() : new THREE.Vector3(0, 1, 0),
      wallId: String(first.object.userData.barrierId ?? ''),
    };
  }

  /**
   * Zero-allocation segment-vs-barrier test for analytical checks (LOS / melee / skill sweep).
   */
  public segmentBlockedByRedBarrier(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number,
  ): boolean {
    if (!this.barrierActive || this.barrierWalls.length === 0) return false;
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const segLen = Math.hypot(dx, dy, dz);
    if (segLen < 0.05) return false;
    _tmpRay.origin.set(ox, oy, oz);
    _tmpRay.direction.set(dx / segLen, dy / segLen, dz / segLen);
    for (let i = 0; i < this.barrierWalls.length; i++) {
      const w = this.barrierWalls[i];
      _tmpBox.min.set(w.minX, w.minY, w.minZ);
      _tmpBox.max.set(w.maxX, w.maxY, w.maxZ);
      const hit = _tmpRay.intersectBox(_tmpBox, _tmpHitPt);
      if (hit) {
        const hitDist = _tmpHitPt.distanceTo(_tmpRay.origin);
        if (hitDist > 0.005 && hitDist < segLen - 0.01) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Generic extensible target check for swords/melee arcs & AoE/cone/sphere skills.
   * Respects Red Barrier solid blocking automatically.
   */
  public testCombatShapeAgainstPoint(
    shape: CombatQueryDescriptor,
    targetPos: THREE.Vector3,
  ): boolean {
    const dx = targetPos.x - shape.origin.x;
    const dy = targetPos.y - shape.origin.y;
    const dz = targetPos.z - shape.origin.z;
    const dist = Math.hypot(dx, dy, dz);

    if (shape.kind === 'sphere') {
      const r = shape.radius ?? shape.range;
      if (dist > r) return false;
    } else if (shape.kind === 'melee_arc' || shape.kind === 'cone') {
      if (dist > shape.range) return false;
      if (shape.direction && dist > 0.05) {
        _tmpNorm.set(dx / dist, dy / dist, dz / dist);
        const dot = _tmpNorm.dot(shape.direction);
        const maxAngle = shape.halfAngleRad ?? Math.PI * 0.35;
        if (Math.acos(Math.max(-1, Math.min(1, dot))) > maxAngle) return false;
      }
    } else {
      if (dist > shape.range) return false;
    }

    if (shape.blockedByRedBarrier !== false && this.barrierActive) {
      if (
        this.segmentBlockedByRedBarrier(
          shape.origin.x,
          shape.origin.y,
          shape.origin.z,
          targetPos.x,
          targetPos.y,
          targetPos.z,
        )
      ) {
        return false;
      }
    }
    return true;
  }

  public dispose(): void {
    for (const m of this.barrierMeshes) {
      this.scene.remove(m);
      const bvhGeo = m.geometry as THREE.BufferGeometry & { disposeBoundsTree?: () => void };
      if (typeof bvhGeo.disposeBoundsTree === 'function') {
        try { bvhGeo.disposeBoundsTree(); } catch { /* noop */ }
      }
      m.geometry.dispose();
    }
    this.barrierMeshes.length = 0;
    this.barrierWalls.length = 0;
    this.barrierMat.dispose();
    this._skillRegistry.clear();
    this.barrierActive = false;
  }
}
