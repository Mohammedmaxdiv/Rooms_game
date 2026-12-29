import * as THREE from 'three';
import { AabbCollider } from '../maps/mapDefs';

export interface CameraTargetState {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
}

export interface CameraFollowConfig {
  isAiming: boolean;
  isSpectating: boolean;
  scopeFov: number;
  arenaHalfX: number;
  arenaHalfZ: number;
  colliders: readonly AabbCollider[];
  floorYAtCam?: number;
  strideBobPhase?: number;
  strideBobAmp?: number;
}

const WHISKER_OFFSETS: readonly [number, number][] = [
  [0, 0],
  [0.24, 0],
  [-0.24, 0],
  [0, 0.22],
  [0, -0.14],
];

/**
 * Fast zero-allocation Slab Ray-vs-AABB intersection returning distance t in [0, maxDist], or maxDist if missed.
 */
export function intersectRayAabbDistance(
  ox: number,
  oy: number,
  oz: number,
  invDx: number,
  invDy: number,
  invDz: number,
  maxDist: number,
  c: AabbCollider,
): number {
  const tx1 = (c.minX - ox) * invDx;
  const tx2 = (c.maxX - ox) * invDx;
  let tmin = tx1 < tx2 ? tx1 : tx2;
  let tmax = tx1 > tx2 ? tx1 : tx2;

  const ty1 = (c.minY - oy) * invDy;
  const ty2 = (c.maxY - oy) * invDy;
  const tyMin = ty1 < ty2 ? ty1 : ty2;
  const tyMax = ty1 > ty2 ? ty1 : ty2;
  if (tyMin > tmin) tmin = tyMin;
  if (tyMax < tmax) tmax = tyMax;

  const tz1 = (c.minZ - oz) * invDz;
  const tz2 = (c.maxZ - oz) * invDz;
  const tzMin = tz1 < tz2 ? tz1 : tz2;
  const tzMax = tz1 > tz2 ? tz1 : tz2;
  if (tzMin > tmin) tmin = tzMin;
  if (tzMax < tmax) tmax = tzMax;

  if (tmax < 0 || tmin > tmax || tmin > maxDist) return maxDist;
  return tmin > 0 ? tmin : 0;
}

function dampAngle(from: number, to: number, lambda: number, dt: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  const factor = 1 - Math.exp(-lambda * dt);
  return from + diff * factor;
}

/**
 * Independent Battle-Royale Third-Person Follow Camera Controller.
 * Features:
 * - Separated horizontal yaw & vertical pitch with Delta-Time exponential smoothing
 * - Zero per-frame heap allocations
 * - Analytical multi-whisker Ray-vs-AABB anti-clipping (instant pull-in, smooth pull-out)
 * - Smooth vertical follow damping across jumps/elevation changes & telescopic scope transition
 */
export class ThirdPersonCameraController {
  private smoothYaw = 0;
  private smoothPitch = 0;
  private backCurrent = 4.55;
  private smoothY = 2.0;
  private initialized = false;
  private lastTargetId = '';
  private lastSpectating = false;
  private shakeAmp = 0;

  private readonly lookTarget = new THREE.Vector3();

  public reset(): void {
    this.initialized = false;
    this.lastTargetId = '';
    this.shakeAmp = 0;
  }

  public addShake(intensity: number): void {
    this.shakeAmp = Math.min(0.28, Math.max(this.shakeAmp, intensity));
  }

  public update(
    camera: THREE.PerspectiveCamera,
    target: CameraTargetState,
    cfg: CameraFollowConfig,
    dt: number,
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.0001), 0.05);
    const aim = cfg.isAiming && !cfg.isSpectating;

    const desiredBackDist = aim
      ? cfg.scopeFov <= 24
        ? 1.95
        : cfg.scopeFov <= 32
          ? 1.65
          : 1.72
      : cfg.isSpectating
        ? 4.65
        : 3.25;
    // Keep camera on the SAME right shoulder between hipfire and ADS (no violent sideways jump!)
    const sideOffset = aim
      ? cfg.scopeFov <= 24
        ? 0.42
        : cfg.scopeFov <= 32
          ? 0.46
          : 0.48
      : 0.62;
    const camHeight = aim
      ? target.crouching
        ? 1.24
        : 1.52
      : target.crouching
        ? 1.44
        : 1.90;

    // Tighter 54° hipfire FOV makes mid/long-range enemies & heads ~35-45% larger and crisper on phones
    const targetFov = aim ? cfg.scopeFov : 54;
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 32, safeDt);
      camera.updateProjectionMatrix();
    }

    const targetSwitched =
      !this.initialized ||
      this.lastTargetId !== target.id ||
      this.lastSpectating !== cfg.isSpectating;

    if (targetSwitched) {
      this.smoothYaw = target.yaw;
      this.smoothPitch = target.pitch;
      this.backCurrent = desiredBackDist;
      this.smoothY = target.y + camHeight;
      this.initialized = true;
      this.lastTargetId = target.id;
      this.lastSpectating = cfg.isSpectating;
    } else {
      // 1:1 direct immediate response to touch input (zero delay, stops instantly on release)
      this.smoothYaw = target.yaw;
      this.smoothPitch = target.pitch;
    }

    const sinYaw = Math.sin(this.smoothYaw);
    const cosYaw = Math.cos(this.smoothYaw);
    const sinPitch = Math.sin(this.smoothPitch);

    const pivotX = target.x + cosYaw * (aim ? 0.2 : 0.22);
    const pivotY = target.y + (target.crouching ? 1.24 : 1.58);
    const pivotZ = target.z - sinYaw * (aim ? 0.2 : 0.22);

    const idealCx = target.x - sinYaw * desiredBackDist + cosYaw * sideOffset;
    const idealCz = target.z - cosYaw * desiredBackDist - sinYaw * sideOffset;
    const idealCy = target.y + camHeight - sinPitch * (aim ? 0.36 : 1.15);

    let targetBackDist = desiredBackDist;

    const dirX = idealCx - pivotX;
    const dirY = idealCy - pivotY;
    const dirZ = idealCz - pivotZ;
    const totalLen = Math.hypot(dirX, dirY, dirZ);

    if (totalLen > 0.25) {
      const ndx = dirX / totalLen;
      const ndy = dirY / totalLen;
      const ndz = dirZ / totalLen;
      const invDx = Math.abs(ndx) > 1e-6 ? 1 / ndx : 1e9;
      const invDy = Math.abs(ndy) > 1e-6 ? 1 / ndy : 1e9;
      const invDz = Math.abs(ndz) > 1e-6 ? 1 / ndz : 1e9;

      let bestSafeLen = totalLen;
      const cols = cfg.colliders;
      const colCount = cols.length;
      const testRange = desiredBackDist + 3.0;
      const minSafe = aim ? 0.42 : 0.45;

      for (let w = 0; w < WHISKER_OFFSETS.length; w++) {
        const offR = WHISKER_OFFSETS[w][0];
        const offU = WHISKER_OFFSETS[w][1];
        const ox = pivotX + cosYaw * offR;
        const oy = pivotY + offU;
        const oz = pivotZ - sinYaw * offR;

        for (let i = 0; i < colCount; i++) {
          const c = cols[i];
          if (c.disabled || c.blocksBullets === false || c.maxY - c.minY < 0.35) continue;
          // High-performance proximity pre-filter: skip colliders outside whisker envelope
          if (
            ox < c.minX - testRange ||
            ox > c.maxX + testRange ||
            oz < c.minZ - testRange ||
            oz > c.maxZ + testRange
          ) {
            continue;
          }
          const hitDist = intersectRayAabbDistance(ox, oy, oz, invDx, invDy, invDz, bestSafeLen, c);
          if (hitDist < bestSafeLen) {
            const candidate = Math.max(minSafe, hitDist - 0.24);
            if (candidate < bestSafeLen) {
              bestSafeLen = candidate;
            }
          }
        }
      }
      targetBackDist = (bestSafeLen / totalLen) * desiredBackDist;
    }

    // Snap inward immediately to prevent clipping; recover outward swiftly
    if (targetBackDist < this.backCurrent) {
      this.backCurrent = targetBackDist;
    } else {
      this.backCurrent = THREE.MathUtils.damp(this.backCurrent, targetBackDist, 36, safeDt);
    }

    const ratio = desiredBackDist > 0.01 ? this.backCurrent / desiredBackDist : 1;
    let cx = target.x - sinYaw * this.backCurrent + cosYaw * sideOffset * ratio;
    let cz = target.z - cosYaw * this.backCurrent - sinYaw * sideOffset * ratio;
    let cy =
      target.y +
      (aim ? camHeight : 1.56 + (camHeight - 1.56) * ratio) -
      sinPitch * (aim ? 0.36 * ratio : 1.15 * ratio);

    const boundX = Math.max(1, cfg.arenaHalfX - 0.28);
    const boundZ = Math.max(1, cfg.arenaHalfZ - 0.28);
    if (cx < -boundX) cx = -boundX;
    else if (cx > boundX) cx = boundX;
    if (cz < -boundZ) cz = -boundZ;
    else if (cz > boundZ) cz = boundZ;

    const minFloorY = Math.max(target.y + 0.56, (cfg.floorYAtCam ?? 0) + 0.36);
    if (cy < minFloorY) cy = minFloorY;

    this.smoothY = cy;
    camera.position.set(cx, cy, cz);

    if (aim) {
      // Exact spherical forward ray from camera eye: rock-steady optical aim matching crosshair 1:1
      const cosPitch = Math.cos(this.smoothPitch);
      this.lookTarget.set(
        camera.position.x + sinYaw * cosPitch * 40,
        camera.position.y + sinPitch * 40,
        camera.position.z + cosYaw * cosPitch * 40,
      );
    } else {
      // Long 38m convergence removes close/mid parallax error so reticle lines up tightly with bullets
      const cosPitch = Math.cos(this.smoothPitch);
      this.lookTarget.set(
        target.x + sinYaw * cosPitch * 38 + cosYaw * sideOffset * 0.22,
        this.smoothY - (camHeight - 1.50) + sinPitch * 38,
        target.z + cosYaw * cosPitch * 38 - sinYaw * sideOffset * 0.22,
      );
    }
    camera.lookAt(this.lookTarget);

    if (!aim && !cfg.isSpectating && cfg.strideBobAmp && cfg.strideBobAmp > 0.001) {
      const ph = cfg.strideBobPhase ?? 0;
      const bobY = Math.sin(ph * 2) * cfg.strideBobAmp;
      const bobX = Math.cos(ph) * cfg.strideBobAmp * 0.48;
      camera.position.y += bobY;
      camera.position.x += bobX * cosYaw;
      camera.position.z -= bobX * sinYaw;
    }

    if (this.shakeAmp > 0.001) {
      // Keep scope rock-steady while scoping; full tactile shake in hipfire
      const shakeScale = aim ? 0.22 : 1.0;
      const sx = (Math.random() - 0.5) * 2 * this.shakeAmp * shakeScale;
      const sy = (Math.random() - 0.5) * 2 * this.shakeAmp * 0.85 * shakeScale;
      camera.position.x += sx * cosYaw;
      camera.position.z -= sx * sinYaw;
      camera.position.y += sy;
      this.shakeAmp = Math.max(0, this.shakeAmp - safeDt * 1.45);
    }
  }
}
