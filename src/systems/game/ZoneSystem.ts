import * as THREE from 'three';
import { MapId } from '../../shared/types/lobby';

export interface ZoneStateSnapshot {
  centerX: number;
  centerZ: number;
  currentRadius: number;
  targetRadius: number;
  stage: number;
  timeToNextShrinkSec: number;
  isShrinking: boolean;
  damagePerSec: number;
}

const SHRINK_INTERVAL_SEC = 120; // shrinks every 2 minutes
const SHRINK_DURATION_SEC = 26;  // smooth visual/physical contraction window
const SHRINK_RATIO = 0.75;       // reduces diameter by 25% each phase
const MIN_FINAL_RADIUS = 8;

const STAGE_DAMAGE_PER_SEC = [2, 5, 10, 20];

/**
 * Shrinking Battle Royale safe zone controller:
 * - Starts at 250m diameter (radius 125m) on battle_island, scaled proportionally on smaller arenas.
 * - Shrinks every 120s by 25% diameter with escalating outside-zone damage (2/5/10/20 HP/s).
 * - Renders a clean, translucent cyan/crimson storm cylinder wall in Three.js.
 */
export class ZoneSystem {
  public centerX = 0;
  public centerZ = 0;
  public currentRadius: number;
  public targetRadius: number;
  public stage = 1;
  public phaseTimerSec = SHRINK_INTERVAL_SEC;
  public isShrinking = false;
  public damagePerSec = STAGE_DAMAGE_PER_SEC[0];

  private readonly initialRadius: number;
  private startRadiusAtShrink: number;
  private shrinkElapsed = 0;
  private readonly wallMesh: THREE.Mesh;
  private readonly wallMat: THREE.MeshBasicMaterial;
  private readonly wallGeo: THREE.CylinderGeometry;
  private readonly ringMesh: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene, mapId: MapId, arenaHalfSize: number) {
    this.scene = scene;
    // Exact spec: 250m diameter (125m radius) on battle_island; proportional on smaller rooms
    this.initialRadius =
      mapId === 'battle_island' ? 125 : Math.max(24, arenaHalfSize * 1.45);
    this.currentRadius = this.initialRadius;
    this.targetRadius = Math.max(MIN_FINAL_RADIUS, this.initialRadius * SHRINK_RATIO);
    this.startRadiusAtShrink = this.initialRadius;

    this.wallGeo = new THREE.CylinderGeometry(1, 1, 95, 48, 1, true);
    this.wallMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.wallMesh = new THREE.Mesh(this.wallGeo, this.wallMat);
    this.wallMesh.position.set(this.centerX, 42, this.centerZ);
    this.wallMesh.scale.set(this.currentRadius, 1, this.currentRadius);
    this.wallMesh.renderOrder = 3;
    scene.add(this.wallMesh);

    this.ringGeo = new THREE.RingGeometry(0.985, 1.0, 64);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ringMesh.position.set(this.centerX, 0.25, this.centerZ);
    this.ringMesh.scale.set(this.currentRadius, 1, this.currentRadius);
    scene.add(this.ringMesh);
  }

  public reset(): void {
    this.centerX = 0;
    this.centerZ = 0;
    this.stage = 1;
    this.currentRadius = this.initialRadius;
    this.targetRadius = Math.max(MIN_FINAL_RADIUS, this.initialRadius * SHRINK_RATIO);
    this.startRadiusAtShrink = this.initialRadius;
    this.phaseTimerSec = SHRINK_INTERVAL_SEC;
    this.isShrinking = false;
    this.shrinkElapsed = 0;
    this.damagePerSec = STAGE_DAMAGE_PER_SEC[0];
    this.syncMeshes();
  }

  public step(dt: number): void {
    if (!this.isShrinking) {
      this.phaseTimerSec = Math.max(0, this.phaseTimerSec - dt);
      if (this.phaseTimerSec <= 0 && this.currentRadius > MIN_FINAL_RADIUS + 0.5) {
        this.isShrinking = true;
        this.shrinkElapsed = 0;
        this.startRadiusAtShrink = this.currentRadius;
        this.targetRadius = Math.max(MIN_FINAL_RADIUS, this.currentRadius * SHRINK_RATIO);
      }
    } else {
      this.shrinkElapsed += dt;
      const t = Math.min(1, this.shrinkElapsed / SHRINK_DURATION_SEC);
      this.currentRadius =
        this.startRadiusAtShrink + (this.targetRadius - this.startRadiusAtShrink) * t;
      if (t >= 1) {
        this.isShrinking = false;
        this.stage = Math.min(6, this.stage + 1);
        this.phaseTimerSec = SHRINK_INTERVAL_SEC;
        this.targetRadius = Math.max(MIN_FINAL_RADIUS, this.currentRadius * SHRINK_RATIO);
        const dmgIdx = Math.min(STAGE_DAMAGE_PER_SEC.length - 1, this.stage - 1);
        this.damagePerSec = STAGE_DAMAGE_PER_SEC[dmgIdx];
      }
    }
    this.syncMeshes();
  }

  private syncMeshes(): void {
    const r = Math.max(1, this.currentRadius);
    this.wallMesh.position.set(this.centerX, 42, this.centerZ);
    this.wallMesh.scale.set(r, 1, r);
    this.ringMesh.position.set(this.centerX, 0.28, this.centerZ);
    this.ringMesh.scale.set(r, 1, r);
    const isDanger = this.isShrinking || this.stage >= 3;
    this.wallMat.color.set(isDanger ? '#f43f5e' : '#22d3ee');
    this.wallMat.opacity = isDanger ? 0.19 : 0.13;
    this.ringMat.color.set(isDanger ? '#fb7185' : '#67e8f9');
  }

  public isOutside(x: number, z: number): boolean {
    const dx = x - this.centerX;
    const dz = z - this.centerZ;
    return dx * dx + dz * dz > this.currentRadius * this.currentRadius;
  }

  public distOutside(x: number, z: number): number {
    const d = Math.hypot(x - this.centerX, z - this.centerZ);
    return Math.max(0, d - this.currentRadius);
  }

  public getSnapshot(): ZoneStateSnapshot {
    return {
      centerX: this.centerX,
      centerZ: this.centerZ,
      currentRadius: this.currentRadius,
      targetRadius: this.targetRadius,
      stage: this.stage,
      timeToNextShrinkSec: this.isShrinking
        ? Math.max(0, SHRINK_DURATION_SEC - this.shrinkElapsed)
        : this.phaseTimerSec,
      isShrinking: this.isShrinking,
      damagePerSec: this.damagePerSec,
    };
  }

  public dispose(): void {
    this.scene.remove(this.wallMesh);
    this.scene.remove(this.ringMesh);
    this.wallGeo.dispose();
    this.wallMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
