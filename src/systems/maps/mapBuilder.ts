import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MapId } from '../../shared/types/lobby';
import { AabbCollider, InteractiveDoorDef, MAP_DEFS, MapDefinition, WindowOpening } from './mapDefs';
import {
  getBuildingFootprintTerrainStats,
  getTerrainHeight,
  getTerrainSlopeInfo,
  TerrainSlopeInfo,
} from './terrainHeightMap';

export interface BuiltMap {
  def: MapDefinition;
  group: THREE.Group;
  colliders: AabbCollider[];
  windows: WindowOpening[];
  doors: InteractiveDoorDef[];
  bulletMeshes: THREE.Object3D[];
  update?: (elapsed: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

function createCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  size = 256,
): THREE.CanvasTexture {
  const safeSize = Math.min(1024, Math.max(64, size));
  const canvas = document.createElement('canvas');
  canvas.width = safeSize;
  canvas.height = safeSize;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, safeSize);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  return tex;
}

function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmCloud2D(x: number, y: number): number {
  let v = 0;
  let amp = 0.52;
  let freq = 1;
  for (let o = 0; o < 4; o++) {
    v += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.05;
    amp *= 0.48;
  }
  return v;
}

function createProceduralCloudSkyTex(topHex: string, horizonHex: string, isDarkMood: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.54, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Paint soft multi-octave cumulus cloud wisps onto upper hemisphere (v < 0.55)
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const cloudR = isDarkMood ? 205 : 252;
  const cloudG = isDarkMood ? 214 : 253;
  const cloudB = isDarkMood ? 228 : 255;

  for (let py = 0; py < h * 0.58; py++) {
    const vNorm = py / h;
    // Fade clouds cleanly toward zenith and horizon band
    const bandMask = Math.sin(Math.min(1, vNorm / 0.56) * Math.PI);
    const elevationWeight = Math.pow(Math.max(0, bandMask), 0.72);
    for (let px = 0; px < w; px++) {
      // Tile seamlessly horizontally using periodic cos/sin coords
      const theta = (px / w) * Math.PI * 2;
      const nx = Math.cos(theta) * 2.4 + 4.0;
      const nz = Math.sin(theta) * 2.4 + 4.0;
      const n = fbmCloud2D(nx * 1.45 + vNorm * 2.2, nz * 1.45 + vNorm * 3.8);
      const density = Math.max(0, (n - 0.44) / 0.38) * elevationWeight;
      if (density > 0.01) {
        const idx = (py * w + px) * 4;
        const alpha = Math.min(0.84, density * (isDarkMood ? 0.52 : 0.88));
        data[idx] = Math.round(data[idx] * (1 - alpha) + cloudR * alpha);
        data[idx + 1] = Math.round(data[idx + 1] * (1 - alpha) + cloudG * alpha);
        data[idx + 2] = Math.round(data[idx + 2] * (1 - alpha) + cloudB * alpha);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function buildArenaMap(mapId: MapId, renderer: THREE.WebGLRenderer): BuiltMap {
  const def = MAP_DEFS[mapId];
  const group = new THREE.Group();
  const colliders: AabbCollider[] = [];
  const windows: WindowOpening[] = [];
  const doors: InteractiveDoorDef[] = [];
  const bulletMeshes: THREE.Object3D[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  const staticBatches: {
    geo: THREE.BufferGeometry;
    matrix: THREE.Matrix4;
    mat: THREE.Material;
    blocksBullets: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
  }[] = [];
  const tempSourceGeos = new Set<THREE.BufferGeometry>();
  const _batchMat = new THREE.Matrix4();
  const _batchPos = new THREE.Vector3();
  const _batchQuat = new THREE.Quaternion();
  const _batchEuler = new THREE.Euler();
  const _batchScale = new THREE.Vector3(1, 1, 1);

  const enqueueStaticGeo = (
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    mat: THREE.Material,
    blocksBullets: boolean,
    castShadow: boolean,
    receiveShadow: boolean,
  ) => {
    tempSourceGeos.add(geo);
    _batchPos.set(x, y, z);
    _batchEuler.set(rx, ry, rz);
    _batchQuat.setFromEuler(_batchEuler);
    const matrix = new THREE.Matrix4().compose(_batchPos, _batchQuat, _batchScale);
    staticBatches.push({ geo, matrix, mat, blocksBullets, castShadow, receiveShadow });
  };

  const addBox = (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    options?: {
      walkableTop?: boolean;
      stepClimbable?: boolean;
      blocksBullets?: boolean;
      castShadow?: boolean;
      receiveShadow?: boolean;
      noCollider?: boolean;
    },
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const blocksBullets = options?.blocksBullets !== false;
    const castShadow = options?.castShadow !== false;
    const receiveShadow = options?.receiveShadow !== false;
    enqueueStaticGeo(geo, x, y + h / 2, z, 0, 0, 0, mat, blocksBullets, castShadow, receiveShadow);
    if (!options?.noCollider) {
      colliders.push({
        id,
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        isWalkableTop: options?.walkableTop ?? true,
        stepClimbable: options?.stepClimbable,
        blocksBullets,
      });
    }
    return _batchMat;
  };

  const makeTreeShadowTex = () => {
    const tex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.06, s / 2, s / 2, s * 0.48);
          g.addColorStop(0, 'rgba(10, 14, 18, 0.52)');
          g.addColorStop(0.55, 'rgba(12, 16, 20, 0.28)');
          g.addColorStop(1, 'rgba(12, 16, 20, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
        },
        1,
        1,
        maxAniso,
        128,
      ),
    );
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const makeBarkTex = () =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#533b28';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 48; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(38,24,14,0.45)' : 'rgba(108,82,58,0.3)';
            ctx.fillRect((i * 11) % s, 0, 3 + (i % 4), s);
          }
        },
        1,
        1,
        maxAniso,
        128,
      ),
    );

  const buildOrganicTreeInstanced = (
    positions: Array<{ x: number; y: number; z: number; scale: number; rot: number }>,
    tint: string,
  ) => {
    const count = positions.length;
    if (count === 0) return;

    const rootGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.62, 0.65, 6));
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.34, 3.6, 6));
    const canopyLowerGeo = trackGeo(new THREE.DodecahedronGeometry(1.75, 1));
    canopyLowerGeo.scale(1.18, 0.68, 1.12);
    const canopyMidGeo = trackGeo(new THREE.DodecahedronGeometry(1.42, 1));
    canopyMidGeo.scale(1.06, 0.78, 1.02);
    const canopyTopGeo = trackGeo(new THREE.DodecahedronGeometry(0.95, 1));
    canopyTopGeo.scale(0.95, 0.85, 0.95);
    // Low-poly LOD1 silhouette geometries for trees >= 48m from origin/camera
    const lodTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.32, 3.4, 5));
    const lodCrownGeo = trackGeo(new THREE.DodecahedronGeometry(2.05, 0));
    lodCrownGeo.scale(1.08, 0.88, 1.08);
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(5.6, 5.6));
    shadowGeo.rotateX(-Math.PI / 2);

    const barkTex = makeBarkTex();
    const shadowTex = makeTreeShadowTex();

    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#c4b19e', map: barkTex, roughness: 0.94, metalness: 0.02 }),
    );
    const leafMatA = trackMat(new THREE.MeshStandardMaterial({ color: tint, roughness: 0.84, metalness: 0.0 }));
    const leafMatB = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(tint).offsetHSL(0.015, 0.04, 0.05),
        roughness: 0.8,
        metalness: 0.0,
      }),
    );
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );

    // Split trees into near high-detail instanced batch vs far low-poly LOD1 instanced batch
    const nearPts = positions.filter((p) => Math.hypot(p.x, p.z) < 48);
    const farPts = positions.filter((p) => Math.hypot(p.x, p.z) >= 48);

    if (nearPts.length > 0) {
      const nCount = nearPts.length;
      const roots = new THREE.InstancedMesh(rootGeo, trunkMat, nCount);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nCount);
      const cLow = new THREE.InstancedMesh(canopyLowerGeo, leafMatA, nCount);
      const cMid = new THREE.InstancedMesh(canopyMidGeo, leafMatB, nCount);
      const cTop = new THREE.InstancedMesh(canopyTopGeo, leafMatB, nCount);
      const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, nCount);

      for (const im of [roots, trunks, cLow, cMid, cTop, shadows]) {
        im.castShadow = false;
        im.receiveShadow = false;
      }

      for (let i = 0; i < nCount; i++) {
        const p = nearPts[i];
        const sc = p.scale;

        _dummy.position.set(p.x, p.y + 0.3 * sc, p.z);
        _dummy.scale.set(sc, sc, sc);
        _dummy.rotation.set(0, p.rot, 0);
        _dummy.updateMatrix();
        roots.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, p.y + 1.85 * sc, p.z);
        _dummy.rotation.set(Math.sin(p.rot * 2) * 0.03, p.rot, Math.cos(p.rot * 2) * 0.03);
        _dummy.updateMatrix();
        trunks.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x + Math.cos(p.rot) * 0.2 * sc, p.y + 3.65 * sc, p.z + Math.sin(p.rot) * 0.2 * sc);
        _dummy.scale.set(sc, sc, sc);
        _dummy.rotation.set(0.08, p.rot * 1.4, -0.05);
        _dummy.updateMatrix();
        cLow.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x - Math.sin(p.rot) * 0.28 * sc, p.y + 4.45 * sc, p.z + Math.cos(p.rot) * 0.22 * sc);
        _dummy.scale.set(sc * 0.96, sc, sc * 0.94);
        _dummy.rotation.set(-0.06, p.rot * 2.1, 0.07);
        _dummy.updateMatrix();
        cMid.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x + Math.sin(p.rot * 3) * 0.14 * sc, p.y + 5.25 * sc, p.z - Math.cos(p.rot) * 0.12 * sc);
        _dummy.scale.set(sc * 0.92, sc * 0.9, sc * 0.92);
        _dummy.rotation.set(0.04, p.rot * 0.7, 0.04);
        _dummy.updateMatrix();
        cTop.setMatrixAt(i, _dummy.matrix);

        // Static baked ground contact shadow offset slightly along sun direction
        _dummy.position.set(p.x + 1.15 * sc, p.y + 0.06, p.z - 0.8 * sc);
        _dummy.scale.set(sc * 1.15, 1, sc * 1.05);
        _dummy.rotation.set(0, p.rot, 0);
        _dummy.updateMatrix();
        shadows.setMatrixAt(i, _dummy.matrix);

        const hueShift = ((i % 7) - 3) * 0.008;
        const lightShift = ((i % 5) - 2) * 0.024;
        _tmpCol.set(tint).offsetHSL(hueShift, 0.02, lightShift - 0.03);
        cLow.setColorAt(i, _tmpCol);
        _tmpCol.set(tint).offsetHSL(hueShift + 0.01, 0.04, lightShift + 0.03);
        cMid.setColorAt(i, _tmpCol);
        _tmpCol.set(tint).offsetHSL(hueShift + 0.018, 0.05, lightShift + 0.07);
        cTop.setColorAt(i, _tmpCol);
      }

      for (const im of [roots, trunks, cLow, cMid, cTop, shadows]) {
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
      }
      if (cLow.instanceColor) cLow.instanceColor.needsUpdate = true;
      if (cMid.instanceColor) cMid.instanceColor.needsUpdate = true;
      if (cTop.instanceColor) cTop.instanceColor.needsUpdate = true;

      group.add(shadows, roots, trunks, cLow, cMid, cTop);
    }

    if (farPts.length > 0) {
      const fCount = farPts.length;
      const fTrunks = new THREE.InstancedMesh(lodTrunkGeo, trunkMat, fCount);
      const fCrowns = new THREE.InstancedMesh(lodCrownGeo, leafMatA, fCount);
      fTrunks.castShadow = false;
      fTrunks.receiveShadow = false;
      fCrowns.castShadow = false;
      fCrowns.receiveShadow = false;

      for (let i = 0; i < fCount; i++) {
        const p = farPts[i];
        const sc = p.scale;
        _dummy.position.set(p.x, p.y + 1.7 * sc, p.z);
        _dummy.scale.set(sc, sc, sc);
        _dummy.rotation.set(0, p.rot, 0);
        _dummy.updateMatrix();
        fTrunks.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, p.y + 4.15 * sc, p.z);
        _dummy.scale.set(sc, sc, sc);
        _dummy.rotation.set(0.04, p.rot, -0.04);
        _dummy.updateMatrix();
        fCrowns.setMatrixAt(i, _dummy.matrix);

        const lightShift = ((i % 5) - 2) * 0.02;
        _tmpCol.set(tint).offsetHSL(((i % 5) - 2) * 0.008, 0.02, lightShift);
        fCrowns.setColorAt(i, _tmpCol);
      }

      fTrunks.instanceMatrix.needsUpdate = true;
      fTrunks.computeBoundingSphere();
      fCrowns.instanceMatrix.needsUpdate = true;
      fCrowns.computeBoundingSphere();
      if (fCrowns.instanceColor) fCrowns.instanceColor.needsUpdate = true;

      const lodGroup = new THREE.LOD();
      const nearDummy = new THREE.Group();
      nearDummy.add(fTrunks, fCrowns);
      lodGroup.addLevel(nearDummy, 0);
      // Culled past 240m to keep distant horizon silky smooth
      lodGroup.addLevel(new THREE.Object3D(), 240);
      group.add(lodGroup);
    }
  };

  const addPerimeterTrees = (count: number, radiusMin: number, radiusMax: number, tint: string) => {
    const pts: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = radiusMin + (((i * 19) % 100) / 100) * (radiusMax - radiusMin);
      const scale = 0.85 + ((i * 13) % 36) / 100;
      pts.push({
        x: Math.cos(ang) * dist,
        y: 0,
        z: Math.sin(ang) * dist,
        scale,
        rot: ang,
      });
    }
    buildOrganicTreeInstanced(pts, tint);
  };

  if (mapId === 'white_room') {
    // Crisp matte architectural tiles with clear grout lines + directional shading so zero glare/washout
    const whiteFloorTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#c9d1dc';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#d8dfe8';
          ctx.fillRect(4, 4, s / 2 - 6, s / 2 - 6);
          ctx.fillRect(s / 2 + 2, s / 2 + 2, s / 2 - 6, s / 2 - 6);
          ctx.strokeStyle = 'rgba(72, 86, 108, 0.42)';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        34,
        14,
        maxAniso,
      ),
    );
    const whiteWallTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#dfe4ec';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#cdd5e0';
          ctx.fillRect(0, 0, s, 26);
          ctx.strokeStyle = 'rgba(92, 104, 124, 0.35)';
          ctx.lineWidth = 3;
          ctx.strokeRect(3, 3, s - 6, s - 6);
          ctx.beginPath();
          ctx.moveTo(0, s / 2);
          ctx.lineTo(s, s / 2);
          ctx.stroke();
        },
        16,
        3,
        maxAniso,
      ),
    );
    const crateTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#7b5b3c';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#47321d';
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, s - 10, s - 10);
          ctx.beginPath();
          ctx.moveTo(12, 12);
          ctx.lineTo(s - 12, s - 12);
          ctx.stroke();
        },
        1,
        1,
        maxAniso,
      ),
    );

    const whiteFloorMat = trackMat(
      new THREE.MeshStandardMaterial({ map: whiteFloorTex, roughness: 0.88, metalness: 0.04 }),
    );
    const whiteWallMat = trackMat(
      new THREE.MeshStandardMaterial({ map: whiteWallTex, roughness: 0.84, metalness: 0.05 }),
    );
    const whitePlatformMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#cfd6e1', roughness: 0.8, metalness: 0.06 }),
    );
    const edgeLineMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.65, metalness: 0.16 }),
    );
    const alphaAccentMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45, metalness: 0.2 }),
    );
    const bravoAccentMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45, metalness: 0.2 }),
    );
    const woodCrateMat = trackMat(
      new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.82, metalness: 0.06 }),
    );
    const concreteCoverMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78, metalness: 0.08 }),
    );

    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(134, 52)),
      whiteFloorMat,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Open-sky 7.2m perimeter walls with dark cap trim — zero interior obstacles, completely open flat combat ground
    const wallH = 7.2;
    const wallT = 1.8;
    addBox('wr_outer_n', 0, 0, -24.1, 133.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_s', 0, 0, 24.1, 133.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_w', -65.7, 0, 0, wallT, wallH, 50.0, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_e', 65.7, 0, 0, wallT, wallH, 50.0, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_cap_n', 0, wallH, -24.1, 133.4, 0.38, 2.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_outer_cap_s', 0, wallH, 24.1, 133.4, 0.38, 2.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });

    // Team spawn ground pads (flat painted bands flush on floor) + center orientation stripe
    const alphaPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.5, 18)), alphaAccentMat);
    alphaPad.rotation.x = -Math.PI / 2;
    alphaPad.position.set(-55.5, 0.015, 0);
    const bravoPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.5, 18)), bravoAccentMat);
    bravoPad.rotation.x = -Math.PI / 2;
    bravoPad.position.set(55.5, 0.015, 0);
    const centerLine = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.65, 46)),
      edgeLineMat,
    );
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.015;
    group.add(alphaPad, bravoPad, centerLine);
  } else if (mapId === 'small_island') {
    const sandTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#c8b083';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 650; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(220,198,150,0.42)' : 'rgba(165,138,94,0.42)';
            ctx.fillRect((i * 53) % s, (i * 89) % s, 6, 4);
          }
        },
        36,
        36,
        maxAniso,
      ),
    );
    const stuccoTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#dfd8cc';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#d3cabd';
          for (let y = 0; y < s; y += 32) {
            ctx.fillRect(0, y, s, 2);
          }
          for (let i = 0; i < 220; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,50,38,0.06)';
            ctx.fillRect((i * 41) % s, (i * 73) % s, 5, 5);
          }
        },
        4,
        2,
        maxAniso,
      ),
    );
    const roofTileTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#8b432b';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(54, 22, 12, 0.45)';
          ctx.lineWidth = 4;
          for (let y = 0; y < s; y += 28) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(s, y);
            ctx.stroke();
          }
        },
        6,
        4,
        maxAniso,
      ),
    );
    const woodFloorTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#8a6845';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(46, 31, 17, 0.45)';
          ctx.lineWidth = 3;
          for (let y = 0; y < s; y += 32) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(s, y);
            ctx.stroke();
          }
        },
        4,
        4,
        maxAniso,
      ),
    );

    const ocean = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(620, 620)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1b5f7a', roughness: 0.25, metalness: 0.3 })),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.36;
    group.add(ocean);

    const island = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(96, 108, 0.72, 40)),
      trackMat(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.9 })),
    );
    island.position.y = -0.36;
    island.receiveShadow = true;
    group.add(island);

    // Grassy interior plateau pads for natural Battle Royale visual landmarks
    const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5b7644', roughness: 0.92 }));
    const grassPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(64, 69, 0.06, 36)), grassMat);
    grassPad.position.y = 0.02;
    grassPad.receiveShadow = true;
    group.add(grassPad);

    const containerMatA = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.4 }));
    const containerMatB = trackMat(new THREE.MeshStandardMaterial({ color: '#7c5329', roughness: 0.65, metalness: 0.25 }));
    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#e5dfd3', roughness: 0.78 }));
    const stuccoUpperMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#d7cfc2', roughness: 0.78 }));
    const stoneTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64707d', roughness: 0.76 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ map: roofTileTex, roughness: 0.68 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.76 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7d6245', roughness: 0.72 }));
    const frameWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a3322', roughness: 0.7 }));

    /**
     * Sculpted enterable coastal house builder:
     * - Clean step-up plinth (`0.22m`, `stepClimbable`)
     * - Open doorways (`2.2m` wide × `2.45m` tall, zero blocking doors)
     * - Double-wide open windows (`2.8m` wide >= 2 characters side-by-side, zero glass, registered in `windows[]`)
     * - Optional full 2nd floor with stairwell cutout + smooth walkable stairs (`12 × 0.26m` steps, `stepClimbable: true`), balcony, and pitched gabled roof!
     */
    const addSegmentedWall = (
      baseId: string,
      cx: number,
      cz: number,
      spanLen: number,
      alongAxis: 'x' | 'z',
      floorY: number,
      storyH: number,
      thickness: number,
      mat: THREE.Material,
      openings: {
        offset: number;
        width: number;
        sillH: number;
        topH: number;
        isWindow?: boolean;
      }[],
    ) => {
      const halfSpan = spanLen / 2;
      const sorted = openings.slice().sort((a, b) => a.offset - b.offset);
      let cursor = -halfSpan;
      let segIdx = 0;

      const placeRect = (localCenter: number, segLen: number, baseY: number, segH: number, tag: string, walkable = false) => {
        if (segLen <= 0.04 || segH <= 0.04) return;
        const wx = alongAxis === 'x' ? cx + localCenter : cx;
        const wz = alongAxis === 'x' ? cz : cz + localCenter;
        const w = alongAxis === 'x' ? segLen : thickness;
        const d = alongAxis === 'x' ? thickness : segLen;
        addBox(`${baseId}_${tag}_${segIdx++}`, wx, baseY, wz, w, segH, d, mat, { walkableTop: walkable });
      };

      for (const op of sorted) {
        const opStart = op.offset - op.width / 2;
        const opEnd = op.offset + op.width / 2;
        if (opStart > cursor + 0.04) {
          const solidLen = opStart - cursor;
          placeRect(cursor + solidLen / 2, solidLen, floorY, storyH, 's');
        }
        if (op.sillH > 0.04) {
          placeRect(op.offset, op.width, floorY, op.sillH, 'sill', false);
        }
        const headerH = storyH - op.topH;
        if (headerH > 0.04) {
          placeRect(op.offset, op.width, floorY + op.topH, headerH, 'hdr', false);
        }

        // Architectural trim sill & lintel frame (non-blocking decorative molding)
        const wx = alongAxis === 'x' ? cx + op.offset : cx;
        const wz = alongAxis === 'x' ? cz : cz + op.offset;
        const fw = alongAxis === 'x' ? op.width + 0.14 : thickness + 0.12;
        const fd = alongAxis === 'x' ? thickness + 0.12 : op.width + 0.14;
        if (op.sillH > 0.04) {
          addBox(`${baseId}_trimS_${segIdx}`, wx, floorY + op.sillH - 0.06, wz, fw, 0.08, fd, frameWoodMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }
        addBox(`${baseId}_trimT_${segIdx}`, wx, floorY + op.topH, wz, fw, 0.09, fd, frameWoodMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });

        if (op.isWindow) {
          windows.push({
            id: `${baseId}_win_${windows.length}`,
            x: wx,
            z: wz,
            crossAxis: alongAxis === 'x' ? 'z' : 'x',
            width: op.width,
            wallHalfThickness: thickness * 0.5,
            floorY,
            sillY: floorY + op.sillH,
            topY: floorY + op.topH,
          });
        }
        cursor = Math.max(cursor, opEnd);
      }

      if (halfSpan - cursor > 0.04) {
        const remLen = halfSpan - cursor;
        placeRect(cursor + remLen / 2, remLen, floorY, storyH, 's');
      }
    };

    const addEnterableHouse = (
      id: string,
      cx: number,
      cz: number,
      twoStory: boolean,
      doorFace: 'south' | 'north' = 'south',
    ) => {
      const W = 12.0; // X width
      const D = 8.6;  // Z depth
      const wallT = 0.42;
      const floorY = 0.22;
      const storyH = 3.12;
      const floor2Y = floorY + storyH;

      // Ground plinth (stepClimbable so walking through any door steps cleanly onto floorY)
      addBox(`${id}_plinth`, cx, 0, cz, W + 0.4, floorY, D + 0.4, stoneTrimMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });

      // Decorative exterior corner stone pilasters
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(
            `${id}_pil_${sx}_${sz}`,
            cx + sx * (W / 2),
            floorY,
            cz + sz * (D / 2),
            0.54,
            twoStory ? storyH * 2 : storyH,
            0.54,
            stoneTrimMat,
            { noCollider: true, blocksBullets: false, castShadow: false },
          );
        }
      }

      // Open entrance porch & wide open doors (2.2m wide) + double-wide open windows (2.8m wide >= 2 players!)
      const frontIsSouth = doorFace === 'south';
      const frontZ = cz + (frontIsSouth ? D / 2 : -D / 2);
      const backZ = cz + (frontIsSouth ? -D / 2 : D / 2);
      const porchZ = cz + (frontIsSouth ? D / 2 + 1.1 : -D / 2 - 1.1);
      addBox(`${id}_porch`, cx + 1.6, 0, porchZ, 3.8, floorY * 0.72, 1.8, stoneTrimMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });

      // Front wall (open wide door at +1.8m, double-wide open window at -2.7m)
      addSegmentedWall(`${id}_f1`, cx, frontZ, W, 'x', floorY, storyH, wallT, stuccoMat, [
        { offset: -2.7, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        { offset: 1.8, width: 2.2, sillH: 0, topH: 2.48, isWindow: false },
      ]);
      // Back wall (wide open door at east bay +2.8m clear of stairwell; double window only on 1-story houses)
      addSegmentedWall(
        `${id}_b1`,
        cx,
        backZ,
        W,
        'x',
        floorY,
        storyH,
        wallT,
        stuccoMat,
        twoStory
          ? [{ offset: 2.8, width: 2.2, sillH: 0, topH: 2.48, isWindow: false }]
          : [
              { offset: -2.5, width: 2.2, sillH: 0, topH: 2.48, isWindow: false },
              { offset: 2.4, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
            ],
      );
      // West wall (double-wide open window, clear of stairwell opening)
      addSegmentedWall(`${id}_w1`, cx - W / 2, cz, D, 'z', floorY, storyH, wallT, stuccoMat, [
        { offset: frontIsSouth ? 0.8 : -0.8, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      // East wall (double-wide open window)
      addSegmentedWall(`${id}_e1`, cx + W / 2, cz, D, 'z', floorY, storyH, wallT, stuccoMat, [
        { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);

      if (twoStory) {
        // 2nd Floor Slab (leaving stairwell cutout clear on back-west side for smooth walkable stairs)
        const stairWidthZ = 2.25;
        const stairZCenter = cz + (frontIsSouth ? -D / 2 + stairWidthZ * 0.5 + 0.28 : D / 2 - stairWidthZ * 0.5 - 0.28);
        const mainSlabZ = cz + (frontIsSouth ? stairWidthZ * 0.5 + 0.14 : -stairWidthZ * 0.5 - 0.14);
        const mainSlabD = D - stairWidthZ - 0.28;

        // East half full floor (x from cx + 0.8 to cx + 6.0 -> width 5.2m, full D)
        addBox(`${id}_f2_east`, cx + 3.4, floor2Y - 0.24, cz, 5.2, 0.24, D - 0.2, woodMat, {
          walkableTop: true,
        });
        // West half beside stairwell (x from cx - 6.0 to cx + 0.8 -> width 6.8m, depth mainSlabD)
        addBox(`${id}_f2_west`, cx - 2.6, floor2Y - 0.24, mainSlabZ, 6.8, 0.24, mainSlabD, woodMat, {
          walkableTop: true,
        });

        // Walkable Interior Staircase: 12 smooth steps rising along X from cx + 0.6 toward west upper landing
        const steps = 12;
        const totalStairRun = 4.6;
        const stepRun = totalStairRun / steps;
        const stepRise = (floor2Y - floorY) / steps;
        const stairStartX = cx + 0.6;
        for (let s = 0; s < steps; s++) {
          const sx = stairStartX - (s + 0.5) * stepRun;
          const topY = floorY + (s + 1) * stepRise;
          addBox(`${id}_st_${s}`, sx, floorY, stairZCenter, stepRun + 0.06, topY - floorY, stairWidthZ - 0.12, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
        // Top landing pad connecting step 12 cleanly to f2_west
        addBox(`${id}_st_land`, cx - 4.9, floor2Y - 0.24, stairZCenter, 1.85, 0.24, stairWidthZ + 0.1, woodMat, {
          walkableTop: true,
          castShadow: false,
        });
        // Stairwell safety balustrade along open stairwell edge (on 2nd floor, leaving west landing exit open)
        const railZ = stairZCenter + (frontIsSouth ? stairWidthZ * 0.5 + 0.12 : -stairWidthZ * 0.5 - 0.12);
        addBox(`${id}_st_rail`, cx - 1.5, floor2Y, railZ, 4.6, 0.92, 0.16, frameWoodMat, {
          walkableTop: false,
          castShadow: false,
        });

        // 2nd Floor Exterior Walls with open doorway onto front balcony + 2-player wide windows!
        addSegmentedWall(`${id}_f2`, cx, frontZ, W, 'x', floor2Y, storyH, wallT, stuccoUpperMat, [
          { offset: -2.7, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 2.2, width: 2.2, sillH: 0, topH: 2.45, isWindow: false },
        ]);
        addSegmentedWall(`${id}_b2`, cx, backZ, W, 'x', floor2Y, storyH, wallT, stuccoUpperMat, [
          { offset: -2.2, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 2.6, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWall(`${id}_w2`, cx - W / 2, cz, D, 'z', floor2Y, storyH, wallT, stuccoUpperMat, [
          { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWall(`${id}_e2`, cx + W / 2, cz, D, 'z', floor2Y, storyH, wallT, stuccoUpperMat, [
          { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);

        // 2nd Floor Front Overlooking Balcony Terrace + Low Waist Parapet
        const balcZ = cz + (frontIsSouth ? D / 2 + 1.15 : -D / 2 - 1.15);
        addBox(`${id}_balc_floor`, cx + 1.8, floor2Y - 0.22, balcZ, 5.2, 0.22, 2.2, woodMat, {
          walkableTop: true,
        });
        const balcOuterZ = balcZ + (frontIsSouth ? 1.02 : -1.02);
        addBox(`${id}_balc_rail_f`, cx + 1.8, floor2Y, balcOuterZ, 5.2, 0.96, 0.18, stoneTrimMat, {
          walkableTop: false,
        });
        addBox(`${id}_balc_rail_l`, cx - 0.72, floor2Y, balcZ, 0.18, 0.96, 2.2, stoneTrimMat, {
          walkableTop: false,
        });
        addBox(`${id}_balc_rail_r`, cx + 4.32, floor2Y, balcZ, 0.18, 0.96, 2.2, stoneTrimMat, {
          walkableTop: false,
        });
      }

      // Sculpted Pitched Gabled Overhanging Roof (never a flat plain cube!)
      const roofBaseY = twoStory ? floor2Y + storyH : floorY + storyH;
      const roofPeakH = 2.05;
      const roofOverhangX = W + 1.4;
      const roofSlopeRun = D / 2 + 0.85;
      const slopeLen = Math.hypot(roofSlopeRun, roofPeakH);
      const slopeAng = Math.atan2(roofPeakH, roofSlopeRun);

      for (const side of [-1, 1]) {
        const slopeGeo = new THREE.BoxGeometry(roofOverhangX, 0.22, slopeLen);
        enqueueStaticGeo(
          slopeGeo,
          cx,
          roofBaseY + roofPeakH * 0.5 + 0.04,
          cz + side * (roofSlopeRun * 0.5 - 0.15),
          side * slopeAng,
          0,
          0,
          roofMat,
          true,
          true,
          true,
        );
      }

      // Decorative gable triangle end caps + ridge beam + chimney stack
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-D / 2, 0);
      gableShape.lineTo(D / 2, 0);
      gableShape.lineTo(0, roofPeakH);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.34, bevelEnabled: false });
      gableGeo.rotateY(Math.PI / 2);
      for (const sx of [-1, 1]) {
        enqueueStaticGeo(
          gableGeo,
          cx + sx * (W / 2) - 0.17,
          roofBaseY,
          cz,
          0,
          0,
          0,
          stuccoUpperMat,
          true,
          true,
          true,
        );
      }
      addBox(`${id}_ridge`, cx, roofBaseY + roofPeakH - 0.06, cz, roofOverhangX + 0.16, 0.24, 0.38, frameWoodMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
      addBox(`${id}_chimney`, cx - W * 0.28, roofBaseY + 0.7, cz - D * 0.15, 0.85, 2.2, 0.85, stoneTrimMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
    };

    // 3 Main 2-Story Enterable Houses across the expanded 180m×180m island + 3 1-story coastal compounds
    addEnterableHouse('si_h2w', -24, -20, true, 'south');
    addEnterableHouse('si_h2e', 24, 20, true, 'north');
    addEnterableHouse('si_h2n', 0, -38, true, 'south');
    addEnterableHouse('si_h1s', 0, 36, false, 'north');
    addEnterableHouse('si_h1w', -44, 22, false, 'south');
    addEnterableHouse('si_h1e', 44, -22, false, 'north');

    // Tactical shipping containers & coastal cargo lanes spread cleanly across the 3x island
    addBox('si_c1', -12, 0, 4, 2.8, 2.6, 7.2, containerMatA);
    addBox('si_c2', 12, 0, -4, 2.8, 2.6, 7.2, containerMatB);
    addBox('si_c3', 0, 0, 0, 6.2, 2.1, 2.6, containerMatA);
    addBox('si_c4', -36, 0, -36, 6.4, 2.5, 2.7, containerMatB);
    addBox('si_c5', 36, 0, 36, 6.4, 2.5, 2.7, containerMatA);
    addBox('si_c6', -50, 0, -4, 2.7, 2.5, 6.8, containerMatA);
    addBox('si_c7', 50, 0, 4, 2.7, 2.5, 6.8, containerMatB);

    // Coastal boulders & low rock cover
    const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b6f6a', roughness: 0.9 }));
    addBox('si_rk1', -18, 0, 16, 2.8, 1.5, 3.8, rockMat);
    addBox('si_rk2', 18, 0, -16, 2.8, 1.5, 3.8, rockMat);
    addBox('si_rk3', -48, 0, 38, 3.4, 1.7, 3.2, rockMat);
    addBox('si_rk4', 48, 0, -38, 3.4, 1.7, 3.2, rockMat);

    addPerimeterTrees(54, 83, 93, '#3d6f3d');
  } else if (mapId === 'battle_island') {
    // 1. Multi-Zone 300×300m Terrain Base Layer (Flat City, Rolling Hills 5–15°, Mountains 15–45°, Sandy Coast)
    const detailGrainTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          const img = ctx.createImageData(s, s);
          const data = img.data;
          const twoPi = Math.PI * 2;
          for (let py = 0; py < s; py++) {
            const ty = (py / s) * twoPi;
            for (let px = 0; px < s; px++) {
              const tx = (px / s) * twoPi;
              const n1 = fbmCloud2D(Math.cos(tx) * 2.2 + 7.1, Math.sin(ty) * 2.2 + 3.4);
              const n2 = valueNoise2D(Math.sin(tx * 2) * 3.8 + 11.2, Math.cos(ty * 2) * 3.8 + 5.7);
              const grain = hash2(px * 3.17, py * 5.43);
              const shade = Math.round(212 + (n1 - 0.5) * 42 + (n2 - 0.5) * 26 + (grain - 0.5) * 18);
              const clamped = Math.max(165, Math.min(255, shade));
              const idx = (py * s + px) * 4;
              data[idx] = clamped;
              data[idx + 1] = Math.max(160, Math.min(255, Math.round(clamped * 0.99)));
              data[idx + 2] = Math.max(152, Math.min(255, Math.round(clamped * 0.95)));
              data[idx + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        },
        36,
        36,
        maxAniso,
        128,
      ),
    );

    const terrainGeo = trackGeo(new THREE.PlaneGeometry(340, 340, 92, 92));
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vColors = new Float32Array(posAttr.count * 3);
    const tmpSlope: TerrainSlopeInfo = {
      height: 0,
      nx: 0,
      ny: 1,
      nz: 0,
      gradX: 0,
      gradZ: 0,
      slopeDeg: 0,
      zone: 'city',
      surface: 'dirt',
    };

    const cSand = new THREE.Color('#d2b982');
    const cGrass = new THREE.Color('#51733b');
    const cDirt = new THREE.Color('#7a5f42');
    const cRock = new THREE.Color('#666b73');
    const cAsphalt = new THREE.Color('#414752');
    const cCityLot = new THREE.Color('#6d6b62');
    const cBlend = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      getTerrainSlopeInfo('battle_island', vx, vz, tmpSlope);
      posAttr.setY(i, tmpSlope.height);

      if (tmpSlope.zone === 'water' || tmpSlope.zone === 'coast') {
        const sandMix = Math.max(0, Math.min(1, (1.8 - tmpSlope.height) / 1.4));
        cBlend.copy(cGrass).lerp(cSand, Math.max(0.45, sandMix));
      } else if (tmpSlope.zone === 'city') {
        if (tmpSlope.surface === 'asphalt') {
          cBlend.copy(cAsphalt);
        } else {
          cBlend.copy(cCityLot).lerp(cGrass, 0.22);
        }
      } else if (tmpSlope.zone === 'mountain') {
        const rockT = Math.max(0, Math.min(1, (tmpSlope.slopeDeg - 15) / 16));
        cBlend.copy(cDirt).lerp(cRock, Math.max(rockT, tmpSlope.height > 14 ? 0.8 : 0.2));
      } else {
        const dirtT = Math.max(0, Math.min(1, (tmpSlope.slopeDeg - 9) / 10));
        cBlend.copy(cGrass).lerp(cDirt, dirtT * 0.72);
      }
      vColors[i * 3] = cBlend.r;
      vColors[i * 3 + 1] = cBlend.g;
      vColors[i * 3 + 2] = cBlend.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(vColors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: detailGrainTex,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.03,
      }),
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
    bulletMeshes.push(terrainMesh);

    const ocean = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(760, 760)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#175a78', roughness: 0.22, metalness: 0.32 })),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.45;
    group.add(ocean);

    // Urban road surface ribbons & center lane markings inside Flat City Basin (y = 2.02m)
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ color: '#39414d', roughness: 0.88 }));
    const roadStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 }));
    addBox('bi_road_ns', 0, 1.98, 6, 8.8, 0.05, 86, roadMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
      walkableTop: false,
    });
    addBox('bi_road_ew', 0, 1.985, 6, 88, 0.05, 8.8, roadMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
      walkableTop: false,
    });
    for (let z = -30; z <= 42; z += 7.5) {
      if (Math.abs(z - 6) < 6) continue;
      addBox(`bi_rstripe_ns_${z}`, 0, 2.02, z, 0.28, 0.025, 3.6, roadStripeMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
        walkableTop: false,
      });
    }
    for (let x = -38; x <= 38; x += 7.5) {
      if (Math.abs(x) < 6) continue;
      addBox(`bi_rstripe_ew_${x}`, x, 2.02, 6, 3.6, 0.025, 0.28, roadStripeMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
        walkableTop: false,
      });
    }

    // Building & Prop Materials
    const stuccoTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#dfd8cb';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#cfc7b9';
          for (let y = 0; y < s; y += 32) ctx.fillRect(0, y, s, 2);
        },
        4,
        2,
        maxAniso,
      ),
    );
    const woodRoofTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#7c4c2c';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(42,22,10,0.45)';
          ctx.lineWidth = 4;
          for (let y = 0; y < s; y += 22) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(s, y);
            ctx.stroke();
          }
        },
        6,
        4,
        maxAniso,
      ),
    );
    const metalWallTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#475569';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#334155';
          for (let x = 0; x < s; x += 16) ctx.fillRect(x, 0, 5, s);
          ctx.fillStyle = 'rgba(203,213,225,0.14)';
          for (let x = 5; x < s; x += 16) ctx.fillRect(x, 0, 2, s);
        },
        8,
        3,
        maxAniso,
      ),
    );
    const crateTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#7b5b3c';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#3f2c18';
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, s - 10, s - 10);
          ctx.beginPath();
          ctx.moveTo(12, 12);
          ctx.lineTo(s - 12, s - 12);
          ctx.stroke();
        },
        1,
        1,
        maxAniso,
      ),
    );

    const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.85 }));
    const retainingMat = trackMat(new THREE.MeshStandardMaterial({ color: '#525866', roughness: 0.88 }));
    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#e4ddd0', roughness: 0.8 }));
    const stuccoMidMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#d0d7df', roughness: 0.78 }));
    const woodRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: woodRoofTex, roughness: 0.76 }));
    const trimWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#47301e', roughness: 0.74 }));
    const doorWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.64 }));
    const doorHandleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.85 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a6348', roughness: 0.76 }));
    const warehouseWallMat = trackMat(new THREE.MeshStandardMaterial({ map: metalWallTex, roughness: 0.58, metalness: 0.42 }));
    const warehouseRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: metalWallTex, color: '#64748b', roughness: 0.5, metalness: 0.52 }));
    const steelBeamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 }));
    const warehouseDoorMat = trackMat(new THREE.MeshStandardMaterial({ map: metalWallTex, color: '#94a3b8', roughness: 0.42, metalness: 0.55 }));
    const storageCrateMat = trackMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.82 }));
    const cargoCrateAltMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b5249', roughness: 0.68, metalness: 0.2 }));

    const addSegmentedWallWithTrim = (
      baseId: string,
      cx: number,
      cz: number,
      spanLen: number,
      alongAxis: 'x' | 'z',
      floorY: number,
      storyH: number,
      thickness: number,
      mat: THREE.Material,
      trimMat: THREE.Material,
      openings: {
        offset: number;
        width: number;
        sillH: number;
        topH: number;
        isWindow?: boolean;
      }[],
    ) => {
      const halfSpan = spanLen / 2;
      const sorted = openings.slice().sort((a, b) => a.offset - b.offset);
      let cursor = -halfSpan;
      let segIdx = 0;

      const placeRect = (
        localCenter: number,
        segLen: number,
        baseY: number,
        segH: number,
        tag: string,
      ) => {
        if (segLen <= 0.04 || segH <= 0.04) return;
        const wx = alongAxis === 'x' ? cx + localCenter : cx;
        const wz = alongAxis === 'x' ? cz : cz + localCenter;
        const w = alongAxis === 'x' ? segLen : thickness;
        const d = alongAxis === 'x' ? thickness : segLen;
        addBox(`${baseId}_${tag}_${segIdx++}`, wx, baseY, wz, w, segH, d, mat);
      };

      for (const op of sorted) {
        const opStart = op.offset - op.width / 2;
        const opEnd = op.offset + op.width / 2;
        if (opStart > cursor + 0.04) {
          const solidLen = opStart - cursor;
          placeRect(cursor + solidLen / 2, solidLen, floorY, storyH, 's');
        }
        if (op.sillH > 0.04) {
          placeRect(op.offset, op.width, floorY, op.sillH, 'sill');
        }
        const headerH = storyH - op.topH;
        if (headerH > 0.04) {
          placeRect(op.offset, op.width, floorY + op.topH, headerH, 'hdr');
        }

        const wx = alongAxis === 'x' ? cx + op.offset : cx;
        const wz = alongAxis === 'x' ? cz : cz + op.offset;
        const fw = alongAxis === 'x' ? op.width + 0.14 : thickness + 0.12;
        const fd = alongAxis === 'x' ? thickness + 0.12 : op.width + 0.14;
        if (op.sillH > 0.04) {
          addBox(`${baseId}_trimS_${segIdx}`, wx, floorY + op.sillH - 0.06, wz, fw, 0.08, fd, trimMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }
        addBox(`${baseId}_trimT_${segIdx}`, wx, floorY + op.topH, wz, fw, 0.09, fd, trimMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });

        if (op.isWindow) {
          windows.push({
            id: `${baseId}_win_${windows.length}`,
            x: wx,
            z: wz,
            crossAxis: alongAxis === 'x' ? 'z' : 'x',
            width: op.width,
            wallHalfThickness: thickness * 0.5,
            floorY,
            sillY: floorY + op.sillH,
            topY: floorY + op.topH,
          });
        }
        cursor = Math.max(cursor, opEnd);
      }
      if (cursor < halfSpan - 0.04) {
        const solidLen = halfSpan - cursor;
        placeRect(cursor + solidLen / 2, solidLen, floorY, storyH, 'e');
      }
    };

    const addInteractiveHingedDoor = (
      id: string,
      cx: number,
      floorY: number,
      cz: number,
      doorW: number,
      doorH: number,
      alongAxis: 'x' | 'z',
    ) => {
      const hingeGroup = new THREE.Group();
      const panelThick = 0.1;
      const hingeOffset = -doorW / 2 + 0.04;
      hingeGroup.position.set(
        alongAxis === 'x' ? cx + hingeOffset : cx,
        floorY,
        alongAxis === 'x' ? cz : cz + hingeOffset,
      );

      const leafGeo = trackGeo(
        alongAxis === 'x'
          ? new THREE.BoxGeometry(doorW - 0.06, doorH - 0.06, panelThick)
          : new THREE.BoxGeometry(panelThick, doorH - 0.06, doorW - 0.06),
      );
      const leafMesh = new THREE.Mesh(leafGeo, doorWoodMat);
      leafMesh.position.set(
        alongAxis === 'x' ? (doorW - 0.06) / 2 : 0,
        doorH / 2,
        alongAxis === 'x' ? 0 : (doorW - 0.06) / 2,
      );
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      hingeGroup.add(leafMesh);

      const handleGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.06, 0.18));
      const handle = new THREE.Mesh(handleGeo, doorHandleMat);
      handle.position.set(
        alongAxis === 'x' ? doorW - 0.24 : 0,
        1.05,
        alongAxis === 'x' ? 0 : doorW - 0.24,
      );
      hingeGroup.add(handle);

      group.add(hingeGroup);
      bulletMeshes.push(leafMesh);

      const col: AabbCollider = {
        id: `${id}_col`,
        minX: cx - (alongAxis === 'x' ? doorW / 2 : 0.16),
        maxX: cx + (alongAxis === 'x' ? doorW / 2 : 0.16),
        minY: floorY,
        maxY: floorY + doorH,
        minZ: cz - (alongAxis === 'x' ? 0.16 : doorW / 2),
        maxZ: cz + (alongAxis === 'x' ? 0.16 : doorW / 2),
        isWalkableTop: false,
        blocksBullets: true,
        disabled: false,
      };
      colliders.push(col);

      doors.push({
        id,
        x: cx,
        y: floorY,
        z: cz,
        kind: 'hinged',
        crossAxis: alongAxis === 'x' ? 'z' : 'x',
        width: doorW,
        isOpen: false,
        openProgress01: 0,
        collider: col,
        pivot: hingeGroup,
      });
    };

    const addInteractiveDoubleBayDoor = (
      id: string,
      cx: number,
      floorY: number,
      cz: number,
      totalW: number,
      doorH: number,
      alongAxis: 'x' | 'z',
    ) => {
      const halfW = totalW / 2;
      const thick = 0.14;
      const geo = trackGeo(
        alongAxis === 'x'
          ? new THREE.BoxGeometry(halfW - 0.03, doorH - 0.05, thick)
          : new THREE.BoxGeometry(thick, doorH - 0.05, halfW - 0.03),
      );
      const panelA = new THREE.Mesh(geo, warehouseDoorMat);
      const panelB = new THREE.Mesh(geo, warehouseDoorMat);
      panelA.castShadow = true;
      panelB.castShadow = true;

      const offsetClose = halfW / 2;
      panelA.position.set(
        alongAxis === 'x' ? cx - offsetClose : cx,
        floorY + doorH / 2,
        alongAxis === 'x' ? cz : cz - offsetClose,
      );
      panelB.position.set(
        alongAxis === 'x' ? cx + offsetClose : cx,
        floorY + doorH / 2,
        alongAxis === 'x' ? cz : cz + offsetClose,
      );
      group.add(panelA, panelB);
      bulletMeshes.push(panelA, panelB);

      const col: AabbCollider = {
        id: `${id}_col`,
        minX: cx - (alongAxis === 'x' ? halfW : 0.22),
        maxX: cx + (alongAxis === 'x' ? halfW : 0.22),
        minY: floorY,
        maxY: floorY + doorH,
        minZ: cz - (alongAxis === 'x' ? 0.22 : halfW),
        maxZ: cz + (alongAxis === 'x' ? 0.22 : halfW),
        isWalkableTop: false,
        blocksBullets: true,
        disabled: false,
      };
      colliders.push(col);

      doors.push({
        id,
        x: cx,
        y: floorY,
        z: cz,
        kind: 'sliding_double',
        crossAxis: alongAxis === 'x' ? 'z' : 'x',
        width: totalW,
        isOpen: false,
        openProgress01: 0,
        collider: col,
        pivot: panelA,
        secondaryPanel: panelB,
        closedOffsetA: alongAxis === 'x' ? cx : cz,
        openOffsetA: halfW * 0.94,
        slideAxis: alongAxis,
      });
    };

    const addSlopeAdaptiveFoundation = (
      id: string,
      cx: number,
      cz: number,
      W: number,
      D: number,
      doorDirZ: 1 | -1,
    ): {
      floorY: number;
      slopeMode: 'flush' | 'pillars' | 'retaining';
      lowerDeckY: number;
    } => {
      const stats = getBuildingFootprintTerrainStats('battle_island', cx, cz, W * 0.5, D * 0.5);
      const baseDepth = stats.minH - 1.6;

      if (stats.avgSlopeDeg < 15) {
        const floorY = stats.centerH + 0.22;
        const plinthH = floorY - baseDepth;
        addBox(`${id}_plinth`, cx, baseDepth, cz, W + 0.5, plinthH, D + 0.5, concreteMat, {
          walkableTop: true,
          stepClimbable: true,
          castShadow: false,
        });
        return { floorY, slopeMode: 'flush', lowerDeckY: floorY };
      }

      if (stats.avgSlopeDeg <= 30) {
        // Medium slope (15°–30°): Elevated Structural Concrete Pillars + Downhill Entry Steps
        const floorY = stats.maxH + 0.22;
        addBox(`${id}_deck`, cx, floorY - 0.36, cz, W + 0.4, 0.36, D + 0.4, concreteMat, {
          walkableTop: true,
          stepClimbable: true,
        });
        for (const sx of [-1, 0, 1]) {
          for (const sz of [-1, 1]) {
            const px = cx + sx * (W * 0.44);
            const pz = cz + sz * (D * 0.44);
            const pilH = floorY - 0.36 - baseDepth;
            addBox(`${id}_pil_${sx}_${sz}`, px, baseDepth, pz, 0.72, pilH, 0.72, retainingMat, {
              walkableTop: false,
              castShadow: false,
            });
          }
        }
        const entryZ = cz + doorDirZ * (D * 0.5 + 0.4);
        const groundAtEntry = getTerrainHeight('battle_island', cx, entryZ + doorDirZ * 2.2);
        const rise = Math.max(0.25, floorY - groundAtEntry);
        const stepCount = Math.min(12, Math.max(3, Math.ceil(rise / 0.35)));
        for (let s = 0; s < stepCount; s++) {
          const frac = (stepCount - s) / stepCount;
          const sz = entryZ + doorDirZ * (s * 0.62 + 0.35);
          const sy = groundAtEntry + rise * frac;
          addBox(`${id}_ent_st_${s}`, cx, baseDepth, sz, 2.8, sy - baseDepth, 0.66, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
        return { floorY, slopeMode: 'pillars', lowerDeckY: floorY };
      }

      // Steep slope (> 30°): Multi-level stepped foundation + deep downhill Retaining Walls
      const upperY = stats.maxH + 0.16;
      const lowerY = Math.max(stats.minH + 0.75, upperY - 1.15);
      addBox(`${id}_ret_wall`, cx, baseDepth, cz, W + 0.7, lowerY - baseDepth, D + 0.7, retainingMat, {
        walkableTop: true,
        stepClimbable: true,
      });
      const porchZ = cz + doorDirZ * (D * 0.5 + 1.45);
      addBox(`${id}_low_terrace`, cx, baseDepth, porchZ, W + 0.5, lowerY - baseDepth, 2.6, concreteMat, {
        walkableTop: true,
        stepClimbable: true,
      });
      addBox(`${id}_up_terrace`, cx, lowerY - 0.1, cz - doorDirZ * 0.4, W + 0.3, upperY - lowerY + 0.1, D - 0.8, concreteMat, {
        walkableTop: true,
        stepClimbable: true,
      });
      for (let s = 0; s < 4; s++) {
        const stepTop = lowerY + ((upperY - lowerY) * (4 - s)) / 4;
        addBox(
          `${id}_ml_st_${s}`,
          cx + 1.2,
          baseDepth,
          porchZ + doorDirZ * (s * 0.58 + 0.4),
          2.6,
          stepTop - baseDepth,
          0.62,
          stairMat,
          { walkableTop: true, stepClimbable: true, castShadow: false },
        );
      }
      return { floorY: upperY, slopeMode: 'retaining', lowerDeckY: lowerY };
    };

    // Archetype 1: Small House (6×8m, 3m height, triangular pitched wood roof, 3 open vaultable windows, 1 interactive hinged door)
    const addSmallHouse = (id: string, cx: number, cz: number, doorFace: 'south' | 'north' = 'south') => {
      const W = 6.0;
      const D = 8.0;
      const storyH = 3.0;
      const wallT = 0.36;
      const doorDirZ: 1 | -1 = doorFace === 'south' ? 1 : -1;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, doorDirZ);

      const frontZ = cz + doorDirZ * (D * 0.5);
      const backZ = cz - doorDirZ * (D * 0.5);

      addSegmentedWallWithTrim(`${id}_f`, cx, frontZ, W, 'x', floorY, storyH, wallT, stuccoMat, trimWoodMat, [
        { offset: 0, width: 1.7, sillH: 0, topH: 2.38, isWindow: false },
      ]);
      addInteractiveHingedDoor(`${id}_door`, cx, floorY, frontZ, 1.7, 2.38, 'x');

      addSegmentedWallWithTrim(`${id}_b`, cx, backZ, W, 'x', floorY, storyH, wallT, stuccoMat, trimWoodMat, [
        { offset: 0, width: 2.2, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);
      addSegmentedWallWithTrim(`${id}_w`, cx - W * 0.5, cz, D, 'z', floorY, storyH, wallT, stuccoMat, trimWoodMat, [
        { offset: 0, width: 2.4, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);
      addSegmentedWallWithTrim(`${id}_e`, cx + W * 0.5, cz, D, 'z', floorY, storyH, wallT, stuccoMat, trimWoodMat, [
        { offset: 0, width: 2.4, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);

      const roofBaseY = floorY + storyH;
      const roofPeakH = 1.65;
      const halfSpanX = W * 0.5 + 0.55;
      const slopeLen = Math.hypot(halfSpanX, roofPeakH);
      const slopeAng = Math.atan2(roofPeakH, halfSpanX);
      for (const side of [-1, 1]) {
        const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.18, D + 1.0);
        enqueueStaticGeo(
          slopeGeo,
          cx + side * (halfSpanX * 0.5 - 0.12),
          roofBaseY + roofPeakH * 0.5 + 0.04,
          cz,
          0,
          0,
          -side * slopeAng,
          woodRoofMat,
          true,
          true,
          true,
        );
      }
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-W * 0.5, 0);
      gableShape.lineTo(W * 0.5, 0);
      gableShape.lineTo(0, roofPeakH);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.3, bevelEnabled: false });
      for (const sz of [-1, 1]) {
        enqueueStaticGeo(gableGeo, cx, roofBaseY, cz + sz * (D * 0.5) - 0.15, 0, 0, 0, stuccoMat, true, true, true);
      }
    };

    // Archetype 2: Medium Residential Building (12×20m, 3 stories = 9.6m tall, flat sniper rooftop + parapet, windows & switchback stairs)
    const addResidentialBlock = (id: string, cx: number, cz: number, doorFace: 'south' | 'north' = 'south') => {
      const W = 12.0;
      const D = 20.0;
      const stories = 3;
      const storyH = 3.2;
      const wallT = 0.42;
      const doorDirZ: 1 | -1 = doorFace === 'south' ? 1 : -1;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, doorDirZ);

      const stairW = 2.6;
      const stairZMin = cz - 4.0;
      const stairZMax = cz + 4.0;
      const stairRun = 5.4;

      for (let st = 0; st < stories; st++) {
        const sy = floorY + st * storyH;
        const frontZ = cz + doorDirZ * (D * 0.5);
        const backZ = cz - doorDirZ * (D * 0.5);

        addSegmentedWallWithTrim(
          `${id}_s${st}_f`,
          cx,
          frontZ,
          W,
          'x',
          sy,
          storyH,
          wallT,
          stuccoMidMat,
          steelBeamMat,
          st === 0
            ? [
                { offset: -2.9, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.0, sillH: 0, topH: 2.45, isWindow: false },
                { offset: 2.9, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ]
            : [
                { offset: -3.2, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 3.2, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ],
        );
        addSegmentedWallWithTrim(
          `${id}_s${st}_b`,
          cx,
          backZ,
          W,
          'x',
          sy,
          storyH,
          wallT,
          stuccoMidMat,
          steelBeamMat,
          st === 0
            ? [
                { offset: -2.8, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.0, sillH: 0, topH: 2.45, isWindow: false },
                { offset: 2.8, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ]
            : [
                { offset: -3.2, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 3.2, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ],
        );
        if (st === 0) {
          addInteractiveHingedDoor(`${id}_door_f`, cx, sy, frontZ, 2.0, 2.45, 'x');
          addInteractiveHingedDoor(`${id}_door_b`, cx, sy, backZ, 2.0, 2.45, 'x');
        }

        addSegmentedWallWithTrim(`${id}_s${st}_w`, cx - W * 0.5, cz, D, 'z', sy, storyH, wallT, stuccoMidMat, steelBeamMat, [
          { offset: -5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 0, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWallWithTrim(`${id}_s${st}_e`, cx + W * 0.5, cz, D, 'z', sy, storyH, wallT, stuccoMidMat, steelBeamMat, [
          { offset: -5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 0, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);

        const nextY = sy + storyH;
        addBox(`${id}_slab_${st}_n`, cx, nextY - 0.24, cz - 7.0, W - 0.2, 0.24, 6.0, concreteMat, { walkableTop: true });
        addBox(`${id}_slab_${st}_s`, cx, nextY - 0.24, cz + 7.0, W - 0.2, 0.24, 6.0, concreteMat, { walkableTop: true });
        addBox(`${id}_slab_${st}_w`, cx - 1.8, nextY - 0.24, cz, W - 3.8, 0.24, 8.0, concreteMat, { walkableTop: true });

        const steps = 11;
        const dirSign = st % 2 === 0 ? -1 : 1;
        const startZ = dirSign < 0 ? stairZMax - 0.9 : stairZMin + 0.9;
        const stepRun = stairRun / steps;
        const stepRise = storyH / steps;
        for (let s = 0; s < steps; s++) {
          const sz = startZ + dirSign * (s + 0.5) * stepRun;
          const topY = sy + (s + 1) * stepRise;
          addBox(`${id}_st_${st}_${s}`, cx + 4.3, sy, sz, stairW, topY - sy, stepRun + 0.08, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
      }

      const roofY = floorY + stories * storyH;
      addBox(`${id}_rp_n`, cx, roofY, cz - D * 0.5 + 0.18, W, 0.98, 0.36, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_s`, cx, roofY, cz + D * 0.5 - 0.18, W, 0.98, 0.36, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_w`, cx - W * 0.5 + 0.18, roofY, cz, 0.36, 0.98, D, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_e`, cx + W * 0.5 - 0.18, roofY, cz, 0.36, 0.98, D, concreteMat, { walkableTop: false });
    };

    // Archetype 3: Industrial Warehouse (30×40m, 15m tall, sloped metal roof, double-bay sliding doors, interior cover crates)
    const addIndustrialWarehouse = (id: string, cx: number, cz: number) => {
      const W = 30.0;
      const D = 40.0;
      const eaveH = 11.4;
      const ridgeH = 15.0;
      const wallT = 0.52;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, 1);

      addSegmentedWallWithTrim(`${id}_s`, cx, cz + D * 0.5, W, 'x', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, [
        { offset: -9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.8, isWindow: false },
        { offset: 9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addSegmentedWallWithTrim(`${id}_n`, cx, cz - D * 0.5, W, 'x', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, [
        { offset: -9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.8, isWindow: false },
        { offset: 9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addInteractiveDoubleBayDoor(`${id}_bay_s`, cx, floorY, cz + D * 0.5, 4.4, 3.8, 'x');
      addInteractiveDoubleBayDoor(`${id}_bay_n`, cx, floorY, cz - D * 0.5, 4.4, 3.8, 'x');

      addSegmentedWallWithTrim(`${id}_w`, cx - W * 0.5, cz, D, 'z', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, [
        { offset: -12, width: 2.2, sillH: 0, topH: 2.55, isWindow: false },
        { offset: 0, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 12, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addSegmentedWallWithTrim(`${id}_e`, cx + W * 0.5, cz, D, 'z', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, [
        { offset: -12, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 12, width: 2.2, sillH: 0, topH: 2.55, isWindow: false },
      ]);
      addInteractiveHingedDoor(`${id}_side_w`, cx - W * 0.5, floorY, cz - 12, 2.2, 2.55, 'z');
      addInteractiveHingedDoor(`${id}_side_e`, cx + W * 0.5, floorY, cz + 12, 2.2, 2.55, 'z');

      const roofPeakAdd = ridgeH - eaveH;
      const halfSpanX = W * 0.5 + 0.9;
      const slopeLen = Math.hypot(halfSpanX, roofPeakAdd);
      const slopeAng = Math.atan2(roofPeakAdd, halfSpanX);
      for (const side of [-1, 1]) {
        const roofGeo = new THREE.BoxGeometry(slopeLen, 0.28, D + 1.2);
        enqueueStaticGeo(
          roofGeo,
          cx + side * (halfSpanX * 0.5 - 0.15),
          floorY + eaveH + roofPeakAdd * 0.5,
          cz,
          0,
          0,
          -side * slopeAng,
          warehouseRoofMat,
          true,
          true,
          true,
        );
      }
      const whGableShape = new THREE.Shape();
      whGableShape.moveTo(-W * 0.5, 0);
      whGableShape.lineTo(W * 0.5, 0);
      whGableShape.lineTo(0, roofPeakAdd);
      whGableShape.closePath();
      const whGableGeo = new THREE.ExtrudeGeometry(whGableShape, { depth: 0.42, bevelEnabled: false });
      for (const sz of [-1, 1]) {
        enqueueStaticGeo(whGableGeo, cx, floorY + eaveH, cz + sz * (D * 0.5) - 0.21, 0, 0, 0, warehouseWallMat, true, true, true);
      }

      for (const rz of [-12, 0, 12]) {
        addBox(`${id}_col_w_${rz}`, cx - 9.5, floorY, cz + rz, 0.58, eaveH, 0.58, steelBeamMat);
        addBox(`${id}_col_e_${rz}`, cx + 9.5, floorY, cz + rz, 0.58, eaveH, 0.58, steelBeamMat);
      }

      addBox(`${id}_cr1`, cx - 5.5, floorY, cz - 8.5, 3.8, 1.55, 2.4, storageCrateMat);
      addBox(`${id}_cr2`, cx + 5.5, floorY, cz - 8.5, 3.8, 1.55, 2.4, cargoCrateAltMat);
      addBox(`${id}_cr3`, cx - 5.5, floorY, cz + 8.5, 3.8, 1.55, 2.4, cargoCrateAltMat);
      addBox(`${id}_cr4`, cx + 5.5, floorY, cz + 8.5, 3.8, 1.55, 2.4, storageCrateMat);
      addBox(`${id}_cr5`, cx - 10.5, floorY, cz + 2.0, 2.8, 2.5, 6.2, cargoCrateAltMat);
      addBox(`${id}_cr6`, cx + 10.5, floorY, cz - 2.0, 2.8, 2.5, 6.2, storageCrateMat);
      addBox(`${id}_cr7`, cx - 2.5, floorY, cz, 1.8, 1.35, 2.2, storageCrateMat);
      addBox(`${id}_cr8`, cx + 2.5, floorY, cz, 1.8, 1.35, 2.2, storageCrateMat);
    };

    // Archetype 4: Watch Tower (6×6m, 14–18m tall, internal switchback stairs, upper sniper platform)
    const addWatchTower = (id: string, cx: number, cz: number, towerHeight = 14.4) => {
      const W = 6.0;
      const D = 6.0;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, 1);

      const colH = towerHeight;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(`${id}_col_${sx}_${sz}`, cx + sx * 2.75, floorY, cz + sz * 2.75, 0.5, colH, 0.5, steelBeamMat);
        }
      }

      const deckY = floorY + (colH - 2.4);
      const flights = Math.max(4, Math.round((deckY - floorY) / 3.0));
      const flightRise = (deckY - floorY) / flights;
      const stepsPerFlight = 9;

      for (let f = 0; f < flights; f++) {
        const fBaseY = floorY + f * flightRise;
        const fTopY = floorY + (f + 1) * flightRise;
        const side = f % 2 === 0 ? -1 : 1;
        const stairX = cx + side * 1.1;
        const dirZ = f % 2 === 0 ? -1 : 1;
        const landingZ = cz + dirZ * 1.85;

        for (let s = 0; s < stepsPerFlight; s++) {
          const t = (s + 0.5) / stepsPerFlight;
          const sz = cz - dirZ * 1.35 + dirZ * (t * 2.7);
          const stepY = fBaseY + ((s + 1) / stepsPerFlight) * flightRise;
          addBox(`${id}_f${f}_s${s}`, stairX, fBaseY, sz, 2.0, stepY - fBaseY, 0.38, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
        if (f < flights - 1) {
          addBox(`${id}_f${f}_land`, cx, fTopY - 0.22, landingZ, 4.4, 0.22, 1.45, concreteMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
      }

      addBox(`${id}_deck_w`, cx - 1.1, deckY - 0.24, cz, 2.6, 0.24, 5.4, concreteMat, { walkableTop: true });
      addBox(`${id}_deck_n`, cx + 1.1, deckY - 0.24, cz - 1.85, 2.0, 0.24, 1.7, concreteMat, { walkableTop: true });
      addBox(`${id}_deck_s`, cx + 1.1, deckY - 0.24, cz + 1.85, 2.0, 0.24, 1.7, concreteMat, { walkableTop: true });

      addBox(`${id}_rail_n`, cx, deckY, cz - 2.8, 5.6, 0.96, 0.22, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_s`, cx, deckY, cz + 2.8, 5.6, 0.96, 0.22, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_w`, cx - 2.8, deckY, cz, 0.22, 0.96, 5.6, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_e`, cx + 2.8, deckY, cz, 0.22, 0.96, 5.6, steelBeamMat, { walkableTop: false });

      addBox(`${id}_roof`, cx, floorY + colH, cz, 6.4, 0.24, 6.4, woodRoofMat, { walkableTop: true });
    };

    // A) Flat City Zone (0°–4° slope)
    addResidentialBlock('bi_res_1', 18, 22, 'north');
    addResidentialBlock('bi_res_2', -18, -18, 'south');
    addSmallHouse('bi_sh_city1', -20, 22, 'south');
    addSmallHouse('bi_sh_city2', 18, -18, 'south');
    addSmallHouse('bi_sh_city3', -38, -16, 'south');

    // B) East Industrial Zone (30×40m Warehouse with sliding double doors & interior cover crates)
    addIndustrialWarehouse('bi_wh_east', 88, -4);

    // C) Gentle Hills Zone (5°–15°)
    addWatchTower('bi_wt_west_hill', -96, 4, 14.4);
    addSmallHouse('bi_sh_hill_nw', -80, -34, 'south');

    // D) Medium & Steep Mountain Zone (15°–30° Pillars + >30° Multi-Level Retaining Walls)
    addSmallHouse('bi_sh_med_slope', -52, -88, 'south');
    addWatchTower('bi_wt_mtn_nw', -68, -98, 16.4);
    addSmallHouse('bi_sh_steep_slope', 66, -88, 'south');
    addWatchTower('bi_wt_mtn_ne', 84, -96, 17.6);

    // E) Coastal Beach Zone
    addSmallHouse('bi_sh_coast_w', -36, 90, 'north');
    addSmallHouse('bi_sh_coast_e', 36, 90, 'north');
    addWatchTower('bi_wt_coast', 0, 98, 13.6);

    // Terrain-hugging organic multi-layered trees with static baked ground shadows
    const treeCount = 72;
    const biTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < 240 && biTrees.length < treeCount; i++) {
      const ang = (i * 137.5 * Math.PI) / 180;
      const rad = 52 + ((i * 29) % 88);
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      if (Math.abs(px) < 48 && Math.abs(pz) < 44) continue;
      if (px > 68 && px < 110 && pz > -28 && pz < 22) continue;
      if (Math.hypot(px - -96, pz - 4) < 8 || Math.hypot(px - -68, pz - -98) < 8 || Math.hypot(px - 84, pz - -96) < 8) continue;
      const gy = getTerrainHeight('battle_island', px, pz);
      if (gy < 1.2 || gy > 16.0) continue;
      const scale = 0.85 + ((i * 13) % 36) / 100;
      biTrees.push({ x: px, y: gy, z: pz, scale, rot: ang });
    }
    buildOrganicTreeInstanced(biTrees, '#3f6e39');
  } else if (mapId === 'tower_room') {
    const floorTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#2a2d33';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(212,175,55,0.22)';
          ctx.lineWidth = 3;
          for (let i = 0; i <= s; i += 64) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, s);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(s, i);
            ctx.stroke();
          }
        },
        14,
        14,
        maxAniso,
      ),
    );
    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(180, 180)),
      trackMat(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.3 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const towerPanelTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#4e5563';
          ctx.fillRect(0, 0, s, s);
          // Subtle concrete speckle noise
          for (let i = 0; i < 650; i++) {
            const px = (hash2(i, 3) * s) | 0;
            const py = (hash2(i, 11) * s) | 0;
            const r = 4 + ((hash2(i, 23) * 14) | 0);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(110,120,138,0.09)' : 'rgba(28,32,40,0.12)';
            ctx.fillRect(px, py, r, r);
          }
          // Architectural poured-concrete panel seams & bevel highlights
          const step = s / 2;
          for (let y = 0; y < s; y += step) {
            for (let x = 0; x < s; x += step) {
              ctx.strokeStyle = 'rgba(22, 26, 34, 0.55)';
              ctx.lineWidth = 5;
              ctx.strokeRect(x + 2.5, y + 2.5, step - 5, step - 5);
              ctx.strokeStyle = 'rgba(165, 178, 198, 0.22)';
              ctx.lineWidth = 2;
              ctx.strokeRect(x + 6, y + 6, step - 12, step - 12);
              // Form-tie bolt holes (separate beginPath per circle to prevent connecting wedge fill)
              ctx.fillStyle = 'rgba(24, 28, 36, 0.55)';
              for (const [bx, by] of [
                [x + 24, y + 24],
                [x + step - 24, y + 24],
                [x + 24, y + step - 24],
                [x + step - 24, y + step - 24],
              ]) {
                ctx.beginPath();
                ctx.arc(bx, by, 4, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        },
        1.5,
        1.5,
        maxAniso,
        512,
      ),
    );
    const stoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: towerPanelTex,
        color: '#b8c0ce',
        roughness: 0.68,
        metalness: 0.14,
      }),
    );
    const goldTrim = trackMat(new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.28, metalness: 0.78 }));

    // 3 elevated towers + connecting bridges
    addBox('tr_t_c', 0, 0, 0, 6.2, 3.6, 6.2, stoneMat, { walkableTop: true });
    addBox('tr_t_c_trim', 0, 3.6, 0, 6.4, 0.2, 6.4, goldTrim, { blocksBullets: false });
    addBox('tr_t_l', -12, 0, 0, 5.4, 3.6, 5.4, stoneMat, { walkableTop: true });
    addBox('tr_t_r', 12, 0, 0, 5.4, 3.6, 5.4, stoneMat, { walkableTop: true });

    // Bridges connecting towers
    addBox('tr_br_l', -6.2, 3.3, 0, 6.4, 0.35, 2.6, stoneMat, { walkableTop: true });
    addBox('tr_br_r', 6.2, 3.3, 0, 6.4, 0.35, 2.6, stoneMat, { walkableTop: true });

    // Smooth stepped stair blocks to climb left/right towers (0.60m per step <= 0.76m auto-climb limit!)
    for (let i = 0; i < 6; i++) {
      addBox(`tr_st_l_${i}`, -12, 0, 3.4 + i * 1.25, 2.6, (6 - i) * 0.6, 1.25, stoneMat, { walkableTop: true });
      addBox(`tr_st_r_${i}`, 12, 0, -3.4 - i * 1.25, 2.6, (6 - i) * 0.6, 1.25, stoneMat, { walkableTop: true });
    }

    // Tactical ground cover walls
    addBox('tr_cov_n', 0, 0, -11.5, 9, 1.6, 1.2, stoneMat);
    addBox('tr_cov_s', 0, 0, 11.5, 9, 1.6, 1.2, stoneMat);
    addBox('tr_cov_ln', -12, 0, -11, 4.5, 1.6, 1.2, stoneMat);
    addBox('tr_cov_rs', 12, 0, 11, 4.5, 1.6, 1.2, stoneMat);
    addBox('tr_p_1', -18, 0, -12, 2.2, 5.5, 2.2, stoneMat);
    addBox('tr_p_2', 18, 0, 12, 2.2, 5.5, 2.2, stoneMat);
    addPerimeterTrees(24, 34, 52, '#2d3748');
  } else {
    // JUNGLE RUINS
    const jungleTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          // Smooth seamless organic grass/moss noise (eliminates striped moiré aliasing)
          const img = ctx.createImageData(s, s);
          const data = img.data;
          for (let y = 0; y < s; y++) {
            const ny = (y / s) * Math.PI * 2;
            const cy = Math.cos(ny) * 2.1;
            const sy = Math.sin(ny) * 2.1;
            for (let x = 0; x < s; x++) {
              const nx = (x / s) * Math.PI * 2;
              const n1 = fbmCloud2D(Math.cos(nx) * 2.1 + 4.3, Math.sin(nx) * 2.1 + cy + 1.7);
              const n2 = valueNoise2D(Math.sin(nx) * 5.0 + 11.2, sy * 3.2 + 7.4);
              const n3 = hash2(x, y) * 0.14;
              const mix = n1 * 0.58 + n2 * 0.28 + n3;
              const idx = (y * s + x) * 4;
              // Rich natural jungle turf & mossy earth blend
              data[idx] = Math.round(48 + mix * 38);
              data[idx + 1] = Math.round(74 + mix * 52);
              data[idx + 2] = Math.round(40 + mix * 24);
              data[idx + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
          // Soft organic darker/lighter moss patches
          for (let i = 0; i < 42; i++) {
            const px = hash2(i, 7) * s;
            const py = hash2(i, 19) * s;
            const rad = 18 + hash2(i, 31) * 42;
            const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
            if (i % 3 === 0) {
              grad.addColorStop(0, 'rgba(92, 82, 56, 0.24)');
            } else if (i % 2 === 0) {
              grad.addColorStop(0, 'rgba(42, 68, 32, 0.28)');
            } else {
              grad.addColorStop(0, 'rgba(104, 134, 68, 0.22)');
            }
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        14,
        14,
        maxAniso,
        512,
      ),
    );
    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(180, 180)),
      trackMat(new THREE.MeshStandardMaterial({ map: jungleTex, roughness: 0.94 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const ruinMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a7568', roughness: 0.86 }));
    const mossMat = trackMat(new THREE.MeshStandardMaterial({ color: '#556647', roughness: 0.9 }));

    // Central temple ruins
    addBox('jr_c1', 0, 0, -3.5, 6.2, 2.2, 1.3, ruinMat);
    addBox('jr_c2', 0, 0, 3.5, 6.2, 2.2, 1.3, ruinMat);
    addBox('jr_p1', -5, 0, -5, 1.6, 5.2, 1.6, ruinMat);
    addBox('jr_p2', 5, 0, -5, 1.6, 5.2, 1.6, ruinMat);
    addBox('jr_p3', -5, 0, 5, 1.6, 5.2, 1.6, ruinMat);
    addBox('jr_p4', 5, 0, 5, 1.6, 5.2, 1.6, ruinMat);
    addBox('jr_arch_n', 0, 4.7, -5, 11.4, 0.9, 1.7, mossMat, { blocksBullets: false });

    // Flanking mossy boulders & ruined walls
    addBox('jr_r1', -12, 0, -8, 3.2, 1.8, 2.8, mossMat);
    addBox('jr_r2', 12, 0, 8, 3.2, 1.8, 2.8, mossMat);
    addBox('jr_r3', -12, 0, 9, 1.4, 1.7, 5.2, ruinMat);
    addBox('jr_r4', 12, 0, -9, 1.4, 1.7, 5.2, ruinMat);
    addBox('jr_r5', 0, 0, -13, 5.8, 1.6, 1.5, ruinMat);
    addBox('jr_r6', 0, 0, 13, 5.8, 1.6, 1.5, ruinMat);

    addPerimeterTrees(52, 29, 54, '#2f542d');
  }

  // Merge all static map structures into one draw call per (material, blocksBullets, castShadow, receiveShadow) bucket
  if (staticBatches.length > 0) {
    const matIds = new Map<THREE.Material, number>();
    const buckets = new Map<
      string,
      {
        mat: THREE.Material;
        blocksBullets: boolean;
        castShadow: boolean;
        receiveShadow: boolean;
        geos: THREE.BufferGeometry[];
      }
    >();

    for (const item of staticBatches) {
      let mid = matIds.get(item.mat);
      if (mid === undefined) {
        mid = matIds.size;
        matIds.set(item.mat, mid);
      }
      const key = `${mid}|${item.blocksBullets ? 1 : 0}|${item.castShadow ? 1 : 0}|${item.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          mat: item.mat,
          blocksBullets: item.blocksBullets,
          castShadow: item.castShadow,
          receiveShadow: item.receiveShadow,
          geos: [],
        };
        buckets.set(key, bucket);
      }

      const baked = item.geo.index ? item.geo.toNonIndexed() : item.geo.clone();
      for (const attr of Object.keys(baked.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          baked.deleteAttribute(attr);
        }
      }
      if (!baked.attributes.normal) baked.computeVertexNormals();
      if (!baked.attributes.uv) {
        baked.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(baked.attributes.position.count * 2), 2));
      }
      baked.applyMatrix4(item.matrix);
      bucket.geos.push(baked);
    }

    for (const bucket of buckets.values()) {
      const merged = mergeGeometries(bucket.geos, false);
      for (const g of bucket.geos) g.dispose();
      if (!merged) continue;
      trackGeo(merged);
      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      group.add(mesh);
      if (bucket.blocksBullets) {
        bulletMeshes.push(mesh);
      }
    }

    for (const srcGeo of tempSourceGeos) {
      srcGeo.dispose();
    }
  }

  // Sky dome with realistic multi-octave cumulus clouds + single-draw InstancedMesh 3D drifting clouds
  const isDarkSky = mapId === 'tower_room';
  const skyTex = trackTex(createProceduralCloudSkyTex(def.skyTopHex, def.skyHorizonHex, isDarkSky));
  const skyRadius = def.arenaHalfSize >= 80 ? 480 : 275;
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(skyRadius, 28, 16));
  const skyDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);
  group.userData.skyTexture = skyTex;

  // Volumetric cumulus cloud cluster puffs optimized for low-end mobile GPUs (detail 1 + 10Hz transform cadence)
  const isLowSpec =
    typeof navigator !== 'undefined' &&
    (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4) <= 4 ||
      (navigator.hardwareConcurrency ?? 4) <= 4);
  const cloudCount = isLowSpec ? 24 : 36;
  const cloudPuffGeo = trackGeo(new THREE.IcosahedronGeometry(1, 1));
  const cloudPuffMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: isDarkSky ? '#cfd7e6' : '#ffffff',
      emissive: isDarkSky ? '#67748d' : '#eef4fc',
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: isDarkSky ? 0.56 : 0.86,
      depthWrite: false,
      fog: false,
    }),
  );
  const cloudDeck = new THREE.InstancedMesh(cloudPuffGeo, cloudPuffMat, cloudCount);
  cloudDeck.castShadow = false;
  cloudDeck.receiveShadow = false;
  cloudDeck.frustumCulled = false;

  const cloudSeeds: {
    baseX: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    speed: number;
    yaw: number;
  }[] = [];

  const puffOffsets: [number, number, number, number][] = [
    [0, 1.8, 0, 1.3],
    [-4.8, -0.4, 0.8, 1.0],
    [4.9, -0.3, -0.7, 0.98],
    [0.6, 0.4, 3.1, 0.92],
  ];

  const cloudSpan = def.arenaHalfSize >= 80 ? 480 : 300;
  const cloudHalf = cloudSpan * 0.5;

  for (let i = 0; i < cloudCount; i++) {
    const cluster = Math.floor(i / 4);
    const sub = i % 4;
    const [ox, oy, oz, scaleMul] = puffOffsets[sub];
    const ang = ((cluster * 137.5) % 360) * (Math.PI / 180);
    const rad = (def.arenaHalfSize >= 80 ? 64 : 36) + ((cluster * 31) % (def.arenaHalfSize >= 80 ? 150 : 108));
    const cx = Math.cos(ang) * rad + ox;
    const cz = Math.sin(ang) * rad + oz;
    const cy = (def.arenaHalfSize >= 80 ? 52 : 42) + ((cluster * 7) % 24) + oy;
    const sx = (5.8 + (cluster % 4) * 1.45) * scaleMul;
    const sy = (2.9 + (cluster % 3) * 0.72) * scaleMul;
    const sz = (4.8 + (cluster % 3) * 1.15) * scaleMul;
    cloudSeeds.push({
      baseX: cx,
      y: cy,
      z: cz,
      sx,
      sy,
      sz,
      speed: 1.15 + (cluster % 4) * 0.32,
      yaw: (cluster * 0.6) % (Math.PI * 2),
    });

    _dummy.position.set(cx, cy, cz);
    _dummy.scale.set(sx, sy, sz);
    _dummy.rotation.set(0, (cluster * 0.6) % (Math.PI * 2), 0);
    _dummy.updateMatrix();
    cloudDeck.setMatrixAt(i, _dummy.matrix);
  }
  cloudDeck.instanceMatrix.needsUpdate = true;
  group.add(cloudDeck);

  let lastCloudUpdate = -1;
  const update = (elapsed: number) => {
    skyTex.offset.x = (elapsed * 0.0022) % 1;
    if (lastCloudUpdate >= 0 && elapsed - lastCloudUpdate < 0.095) return;
    lastCloudUpdate = elapsed;
    const span = cloudSpan;
    const half = cloudHalf;
    for (let i = 0; i < cloudCount; i++) {
      const s = cloudSeeds[i];
      const wrappedX = ((((s.baseX + elapsed * s.speed) % span) + span) % span) - half;
      _dummy.position.set(wrappedX, s.y, s.z);
      _dummy.scale.set(s.sx, s.sy, s.sz);
      _dummy.rotation.set(0, s.yaw, 0);
      _dummy.updateMatrix();
      cloudDeck.setMatrixAt(i, _dummy.matrix);
    }
    cloudDeck.instanceMatrix.needsUpdate = true;
  };

  return {
    def,
    group,
    colliders,
    windows,
    doors,
    bulletMeshes,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
