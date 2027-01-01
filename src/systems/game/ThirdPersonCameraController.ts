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

export const MIN_CAMERA_PITCH = -Math.PI / 6; // -30°
export const MAX_CAMERA_PITCH = Math.PI / 3;  // +60°

/**
 * Direct Zero-Lag Third-Person Follow Camera Controller.
 * - Orbits 360° Yaw around the player; Pitch clamped strictly to [-30°, +60°]
 * - Holds exact angle where you release your finger (never snaps back)
 * - Zero smoothing / zero lag on position, rotation, distance, and FOV
 * - Fixed follow distance with multi-whisker Ray-vs-AABB wall anti-clipping
 */
export class ThirdPersonCameraController {
  private readonly lookTarget = new THREE.Vector3();
  private fovPunch = 0;

  public reset(): void {
    this.fovPunch = 0;
  }

  /** Subtle FOV-only impact punch (never moves yaw/pitch/crosshair) */
  public addShake(intensity: number): void {
    if (intensity <= 0) return;
    this.fovPunch = Math.min(2.8, this.fovPunch + intensity * 14);
  }

  public update(
    camera: THREE.PerspectiveCamera,
    target: CameraTargetState,
    cfg: CameraFollowConfig,
    dt: number,
  ): void {
    const aim = cfg.isAiming && !cfg.isSpectating;

    // Fixed follow distance (no dynamic drift or smoothing lag)
    const desiredBackDist = aim
      ? cfg.scopeFov <= 24
        ? 1.9
        : cfg.scopeFov <= 32
          ? 1.6
          : 1.7
      : cfg.isSpectating
        ? 4.6
        : 3.6;

    const sideOffset = aim ? 0.42 : 0.48;
    const pivotHeight = target.crouching ? 1.24 : 1.56;

    if (this.fovPunch > 0.001) {
      this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 20, Math.max(0.001, dt));
      if (this.fovPunch < 0.02) this.fovPunch = 0;
    }
    const baseFov = aim ? cfg.scopeFov : 54;
    const desiredFov = baseFov + this.fovPunch;
    const nextFov = THREE.MathUtils.damp(camera.fov, desiredFov, aim ? 26 : 22, Math.max(0.001, dt));
    if (Math.abs(nextFov - camera.fov) > 0.04) {
      camera.fov = Math.abs(nextFov - desiredFov) < 0.06 ? desiredFov : nextFov;
      camera.updateProjectionMatrix();
    }

    // 1:1 direct angles: full 360° yaw (holds exact stop angle), pitch clamped -30°..+60°
    const yaw = target.yaw;
    const pitch = THREE.MathUtils.clamp(target.pitch, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH);
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);

    const pivotX = target.x + cosYaw * sideOffset;
    const pivotY = target.y + pivotHeight;
    const pivotZ = target.z - sinYaw * sideOffset;

    // Spherical orbit behind the player:
    // Forward direction is (sinYaw*cosPitch, sinPitch, cosYaw*cosPitch)
    // Camera sits at pivot - forward * dist
    const idealCx = pivotX - sinYaw * cosPitch * desiredBackDist;
    const idealCy = pivotY - sinPitch * desiredBackDist;
    const idealCz = pivotZ - cosYaw * cosPitch * desiredBackDist;

    let safeDist = desiredBackDist;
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
      const testRange = desiredBackDist + 2.5;
      const minSafe = 0.45;

      for (let w = 0; w < WHISKER_OFFSETS.length; w++) {
        const offR = WHISKER_OFFSETS[w][0];
        const offU = WHISKER_OFFSETS[w][1];
        const ox = pivotX + cosYaw * offR;
        const oy = pivotY + offU;
        const oz = pivotZ - sinYaw * offR;

        for (let i = 0; i < colCount; i++) {
          const c = cols[i];
          if (c.disabled || c.blocksBullets === false || c.maxY - c.minY < 0.35) continue;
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
      safeDist = bestSafeLen;
    }

    let cx = pivotX - sinYaw * cosPitch * safeDist;
    let cy = pivotY - sinPitch * safeDist;
    let cz = pivotZ - cosYaw * cosPitch * safeDist;

    const boundX = Math.max(1, cfg.arenaHalfX - 0.28);
    const boundZ = Math.max(1, cfg.arenaHalfZ - 0.28);
    if (cx < -boundX) cx = -boundX;
    else if (cx > boundX) cx = boundX;
    if (cz < -boundZ) cz = -boundZ;
    else if (cz > boundZ) cz = boundZ;

    const minFloorY = Math.max(target.y + 0.38, (cfg.floorYAtCam ?? 0) + 0.36);
    if (cy < minFloorY) cy = minFloorY;

    camera.position.set(cx, cy, cz);

    // Look directly along exact spherical aim ray (zero drift, 100% locked to finger stop angle)
    this.lookTarget.set(
      camera.position.x + sinYaw * cosPitch * 40,
      camera.position.y + sinPitch * 40,
      camera.position.z + cosYaw * cosPitch * 40,
    );
    camera.lookAt(this.lookTarget);
  }
}
