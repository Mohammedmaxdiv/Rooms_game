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

function createLinearBumpTex(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  size = 256,
): THREE.CanvasTexture {
  const safeSize = Math.min(512, Math.max(64, size));
  const canvas = document.createElement('canvas');
  canvas.width = safeSize;
  canvas.height = safeSize;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, safeSize);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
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

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const cloudR = isDarkMood ? 205 : 252;
  const cloudG = isDarkMood ? 214 : 253;
  const cloudB = isDarkMood ? 228 : 255;

  for (let py = 0; py < h * 0.58; py++) {
    const vNorm = py / h;
    const bandMask = Math.sin(Math.min(1, vNorm / 0.56) * Math.PI);
    const elevationWeight = Math.pow(Math.max(0, bandMask), 0.72);
    for (let px = 0; px < w; px++) {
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

  // ==================== SHARED REALISTIC TEXTURE & COMPOSITE HELPERS ====================

  const makeCorrugatedContainerTex = (baseHex: string, darkRibHex: string, lightRibHex: string) =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, s, s);
          const step = 24;
          for (let x = 0; x < s; x += step) {
            // Soft trapezoidal corrugation gradient
            ctx.fillStyle = darkRibHex;
            ctx.fillRect(x, 0, 8, s);
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(x + 8, 0, 2, s);
            ctx.fillStyle = lightRibHex;
            ctx.fillRect(x + 12, 0, 6, s);
          }
          // Subtle top/bottom weather grime & rain streak shading
          const topG = ctx.createLinearGradient(0, 0, 0, s * 0.22);
          topG.addColorStop(0, 'rgba(12,16,22,0.34)');
          topG.addColorStop(1, 'rgba(12,16,22,0)');
          ctx.fillStyle = topG;
          ctx.fillRect(0, 0, s, s * 0.22);
          const botG = ctx.createLinearGradient(0, s * 0.72, 0, s);
          botG.addColorStop(0, 'rgba(28,18,10,0)');
          botG.addColorStop(1, 'rgba(32,20,12,0.38)');
          ctx.fillStyle = botG;
          ctx.fillRect(0, s * 0.72, s, s * 0.28);
          // Rust chips & weathered steel flecks
          for (let i = 0; i < 420; i++) {
            const rx = (hash2(i, 5) * s) | 0;
            const ry = (hash2(i, 13) * s) | 0;
            ctx.fillStyle =
              i % 7 === 0
                ? 'rgba(118,52,24,0.24)'
                : i % 2 === 0
                  ? 'rgba(0,0,0,0.1)'
                  : 'rgba(255,255,255,0.06)';
            ctx.fillRect(rx, ry, 4 + (i % 6), 2 + (i % 5));
          }
          // Crisp shipping code stencil plate
          ctx.fillStyle = 'rgba(248,250,252,0.72)';
          ctx.fillRect(28, 36, 86, 16);
          ctx.fillRect(28, 60, 52, 8);
          ctx.fillRect(28, 76, 68, 6);
          ctx.fillStyle = 'rgba(250,204,21,0.55)';
          ctx.fillRect(s - 66, 36, 38, 12);
        },
        3,
        1,
        maxAniso,
        512,
      ),
    );

  const makeCorrugatedBumpTex = () =>
    trackTex(
      createLinearBumpTex(
        (ctx, s) => {
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, s, s);
          const step = 24;
          for (let x = 0; x < s; x += step) {
            ctx.fillStyle = '#2c2c2c';
            ctx.fillRect(x, 0, 8, s);
            ctx.fillStyle = '#e4e4e4';
            ctx.fillRect(x + 11, 0, 9, s);
          }
        },
        3,
        1,
        maxAniso,
        256,
      ),
    );

  const makeWoodCrateTex = () =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#8e653a';
          ctx.fillRect(0, 0, s, s);
          // Rich horizontal timber planks with grain fibers & bevel edges
          const plankH = s / 8;
          for (let i = 0; i < 8; i++) {
            const y = i * plankH;
            const shade = (hash2(i, 31) - 0.5) * 16;
            _tmpCol.set('#966c41').offsetHSL(0, 0, shade / 255);
            ctx.fillStyle = `#${_tmpCol.getHexString()}`;
            ctx.fillRect(0, y, s, plankH - 3);
            ctx.fillStyle = 'rgba(255,232,195,0.12)';
            ctx.fillRect(0, y + 1, s, 3);
            ctx.fillStyle = 'rgba(38,22,10,0.68)';
            ctx.fillRect(0, y + plankH - 3, s, 3);
            // Wood grain streaks
            for (let g = 0; g < 16; g++) {
              ctx.fillStyle = g % 2 === 0 ? 'rgba(62,38,18,0.14)' : 'rgba(186,144,96,0.1)';
              ctx.fillRect(0, y + hash2(i * 19 + g, 7) * (plankH - 6), s, 2);
            }
          }
          // Outer batten border & diagonal cross-brace with drop shadow
          ctx.fillStyle = 'rgba(24,14,6,0.34)';
          ctx.fillRect(28, 28, s - 56, s - 56);
          ctx.strokeStyle = '#5c3c1e';
          ctx.lineWidth = 34;
          ctx.strokeRect(17, 17, s - 34, s - 34);
          ctx.strokeStyle = 'rgba(195,152,100,0.22)';
          ctx.lineWidth = 3;
          ctx.strokeRect(34, 34, s - 68, s - 68);
          ctx.strokeStyle = '#54361b';
          ctx.lineWidth = 26;
          ctx.beginPath();
          ctx.moveTo(28, 28);
          ctx.lineTo(s - 28, s - 28);
          ctx.stroke();
          // Steel corner brackets + nail heads
          ctx.fillStyle = '#2c3645';
          for (const [bx, by] of [
            [4, 4],
            [s - 34, 4],
            [4, s - 34],
            [s - 34, s - 34],
          ]) {
            ctx.fillRect(bx, by, 30, 30);
            ctx.fillStyle = '#64748b';
            ctx.fillRect(bx + 5, by + 5, 5, 5);
            ctx.fillRect(bx + 20, by + 20, 5, 5);
            ctx.fillStyle = '#2c3645';
          }
        },
        1,
        1,
        maxAniso,
        512,
      ),
    );

  const makeWoodCrateBumpTex = () =>
    trackTex(
      createLinearBumpTex(
        (ctx, s) => {
          ctx.fillStyle = '#9c9c9c';
          ctx.fillRect(0, 0, s, s);
          const plankH = s / 8;
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = '#222222';
            ctx.fillRect(0, (i + 1) * plankH - 3, s, 3);
          }
          ctx.strokeStyle = '#e8e8e8';
          ctx.lineWidth = 22;
          ctx.strokeRect(11, 11, s - 22, s - 22);
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(16, 16);
          ctx.lineTo(s - 16, s - 16);
          ctx.stroke();
        },
        1,
        1,
        maxAniso,
        256,
      ),
    );

  const makeStoneBrickTex = (baseHex: string, mortarHex: string) =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = mortarHex;
          ctx.fillRect(0, 0, s, s);
          const rows = 10;
          const cols = 5;
          const rowH = s / rows;
          const colW = s / cols;
          for (let r = 0; r < rows; r++) {
            const offset = r % 2 === 0 ? 0 : colW * 0.5;
            for (let c = -1; c <= cols; c++) {
              const bx = c * colW + offset + 3;
              const by = r * rowH + 3;
              const bw = colW - 6;
              const bh = rowH - 6;
              const shade = (hash2(r * 13 + c, 19) - 0.5) * 26;
              _tmpCol.set(baseHex).offsetHSL((hash2(r, c + 5) - 0.5) * 0.015, 0, shade / 255);
              ctx.fillStyle = `#${_tmpCol.getHexString()}`;
              ctx.fillRect(bx, by, bw, bh);
              // Subtle top bevel catchlight + bottom shadow edge
              ctx.fillStyle = 'rgba(255,250,240,0.14)';
              ctx.fillRect(bx, by, bw, 3);
              ctx.fillStyle = 'rgba(0,0,0,0.18)';
              ctx.fillRect(bx, by + bh - 3, bw, 3);
            }
          }
          // Fine mineral speckle grain
          for (let i = 0; i < 650; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.07)';
            ctx.fillRect((hash2(i, 41) * s) | 0, (hash2(i, 53) * s) | 0, 3, 3);
          }
        },
        3,
        2,
        maxAniso,
        512,
      ),
    );

  const makeBrickBumpTex = () =>
    trackTex(
      createLinearBumpTex(
        (ctx, s) => {
          ctx.fillStyle = '#202020';
          ctx.fillRect(0, 0, s, s);
          const rows = 10;
          const cols = 5;
          const rowH = s / rows;
          const colW = s / cols;
          ctx.fillStyle = '#dedede';
          for (let r = 0; r < rows; r++) {
            const offset = r % 2 === 0 ? 0 : colW * 0.5;
            for (let c = -1; c <= cols; c++) {
              ctx.fillRect(c * colW + offset + 3, r * rowH + 3, colW - 6, rowH - 6);
            }
          }
        },
        3,
        2,
        maxAniso,
        256,
      ),
    );

  const makeStuccoTex = (baseHex: string, streakRgba: string) =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, s, s);
          // Soft mottled plaster variation
          for (let i = 0; i < 620; i++) {
            const px = hash2(i, 3) * s;
            const py = hash2(i, 11) * s;
            const sz = 6 + hash2(i, 23) * 18;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,242,0.09)' : 'rgba(55,48,38,0.07)';
            ctx.fillRect(px, py, sz, sz * 0.7);
          }
          // Subtle architectural plaster course lines
          ctx.fillStyle = 'rgba(60,52,44,0.12)';
          for (let y = 0; y < s; y += 64) {
            ctx.fillRect(0, y, s, 2);
          }
          // Vertical weathered rain streaks
          for (let i = 0; i < 18; i++) {
            const sx = hash2(i, 71) * s;
            const sh = 60 + hash2(i, 89) * 180;
            const g = ctx.createLinearGradient(0, 0, 0, sh);
            g.addColorStop(0, streakRgba);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.fillRect(sx, 0, 4 + (i % 6), sh);
          }
          // Damp contact gradient along wall bottom
          const botG = ctx.createLinearGradient(0, s * 0.76, 0, s);
          botG.addColorStop(0, 'rgba(38,34,28,0)');
          botG.addColorStop(1, 'rgba(38,34,28,0.3)');
          ctx.fillStyle = botG;
          ctx.fillRect(0, s * 0.76, s, s * 0.24);
        },
        4,
        2,
        maxAniso,
        512,
      ),
    );

  const makeStuccoBumpTex = () =>
    trackTex(
      createLinearBumpTex(
        (ctx, s) => {
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 900; i++) {
            const v = 96 + Math.floor(hash2(i, 17) * 68);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(hash2(i, 29) * s, hash2(i, 43) * s, 4 + (i % 5), 4 + (i % 4));
          }
        },
        4,
        2,
        maxAniso,
        256,
      ),
    );

  const makeRoofShingleTex = (baseHex: string, darkEdgeHex: string, rx = 6, ry = 4) =>
    trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, s, s);
          const rows = 12;
          const cols = 8;
          const rh = s / rows;
          const cw = s / cols;
          for (let r = 0; r < rows; r++) {
            const off = r % 2 === 0 ? 0 : cw * 0.5;
            for (let c = -1; c <= cols; c++) {
              const x = c * cw + off;
              const y = r * rh;
              const shade = (hash2(r * 11 + c, 67) - 0.5) * 24;
              _tmpCol.set(baseHex).offsetHSL(0, 0, shade / 255);
              ctx.fillStyle = `#${_tmpCol.getHexString()}`;
              ctx.fillRect(x + 1, y, cw - 2, rh - 3);
              // Overlapping shadow lip & sunlit tile ridge
              ctx.fillStyle = 'rgba(255,220,190,0.12)';
              ctx.fillRect(x + 2, y + 1, cw - 4, 3);
              ctx.fillStyle = darkEdgeHex;
              ctx.fillRect(x, y + rh - 5, cw, 5);
            }
          }
        },
        rx,
        ry,
        maxAniso,
        512,
      ),
    );

  const makeRoofBumpTex = (rx = 6, ry = 4) =>
    trackTex(
      createLinearBumpTex(
        (ctx, s) => {
          ctx.fillStyle = '#909090';
          ctx.fillRect(0, 0, s, s);
          const rows = 12;
          const cols = 8;
          const rh = s / rows;
          const cw = s / cols;
          for (let r = 0; r < rows; r++) {
            const off = r % 2 === 0 ? 0 : cw * 0.5;
            for (let c = -1; c <= cols; c++) {
              const x = c * cw + off;
              const y = r * rh;
              ctx.fillStyle = '#dcdcdc';
              ctx.fillRect(x + 1, y + 2, cw - 2, rh - 6);
              ctx.fillStyle = '#252525';
              ctx.fillRect(x, y + rh - 4, cw, 4);
            }
          }
        },
        rx,
        ry,
        maxAniso,
        256,
      ),
    );

  const makeSharedPropsKit = () => {
    const corrBump = makeCorrugatedBumpTex();
    const crateBump = makeWoodCrateBumpTex();
    const brickBump = makeBrickBumpTex();
    const stuccoBump = makeStuccoBumpTex();
    const cBlueMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCorrugatedContainerTex('#214b75', 'rgba(10,24,44,0.52)', 'rgba(142,192,240,0.22)'),
        bumpMap: corrBump,
        bumpScale: 0.045,
        roughness: 0.46,
        metalness: 0.52,
      }),
    );
    const cRedMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCorrugatedContainerTex('#852f24', 'rgba(46,14,10,0.52)', 'rgba(235,142,126,0.22)'),
        bumpMap: corrBump,
        bumpScale: 0.045,
        roughness: 0.5,
        metalness: 0.46,
      }),
    );
    const cOliveMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCorrugatedContainerTex('#3f5537', 'rgba(20,30,16,0.52)', 'rgba(165,192,148,0.2)'),
        bumpMap: corrBump,
        bumpScale: 0.045,
        roughness: 0.54,
        metalness: 0.4,
      }),
    );
    const cMustardMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCorrugatedContainerTex('#946824', 'rgba(50,34,8,0.5)', 'rgba(242,208,132,0.22)'),
        bumpMap: corrBump,
        bumpScale: 0.045,
        roughness: 0.5,
        metalness: 0.42,
      }),
    );
    const cFrameDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1a2332', roughness: 0.42, metalness: 0.72 }),
    );
    const cLockBarMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.85 }),
    );
    const crateWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeWoodCrateTex(),
        bumpMap: crateBump,
        bumpScale: 0.04,
        roughness: 0.82,
        metalness: 0.05,
      }),
    );
    const crateBattenMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#54361b', roughness: 0.86, metalness: 0.04 }),
    );
    const shutterDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#332215', roughness: 0.72, metalness: 0.08 }),
    );
    const windowGlassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1a2736', roughness: 0.18, metalness: 0.68 }),
    );
    const plinthStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: makeStoneBrickTex('#5b564e', '#36332e'),
        bumpMap: brickBump,
        bumpScale: 0.035,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    const acUnitMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#bfc7d1', roughness: 0.52, metalness: 0.3 }),
    );
    return {
      containerMats: [cBlueMat, cRedMat, cOliveMat, cMustardMat],
      cFrameDarkMat,
      cLockBarMat,
      crateWoodMat,
      crateBattenMat,
      shutterDarkMat,
      windowGlassMat,
      plinthStoneMat,
      acUnitMat,
      brickBump,
      stuccoBump,
    };
  };

  type PropsKit = ReturnType<typeof makeSharedPropsKit>;

  /**
   * Realistic multi-part shipping container:
   * - Single clean AABB collider for exact bullet/player physics
   * - Corrugated steel body + top/bottom steel C-rails + 8 corner castings + end double cargo doors & locking rods
   */
  const addShippingContainer = (
    id: string,
    cx: number,
    baseY: number,
    cz: number,
    alongAxis: 'x' | 'z',
    colorIdx: number,
    kit: PropsKit,
    length = 6.8,
    width = 2.68,
    height = 2.75,
    walkableTop = true,
  ) => {
    const w = alongAxis === 'x' ? length : width;
    const d = alongAxis === 'x' ? width : length;
    const bodyMat = kit.containerMats[((colorIdx % kit.containerMats.length) + kit.containerMats.length) % kit.containerMats.length];

    // Core corrugated steel box (registered collider)
    addBox(id, cx, baseY, cz, w, height, d, bodyMat, { walkableTop });

    // Top & bottom longitudinal structural steel frame rails
    const railH = 0.14;
    const railOver = 0.05;
    addBox(`${id}_botR`, cx, baseY, cz, w + railOver, railH, d + railOver, kit.cFrameDarkMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });
    addBox(`${id}_topR`, cx, baseY + height - railH, cz, w + railOver, railH, d + railOver, kit.cFrameDarkMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });

    // 8 Steel corner castings & 4 vertical corner posts
    const postW = 0.22;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(
          `${id}_cp_${sx}_${sz}`,
          cx + sx * (w * 0.5 - 0.04),
          baseY,
          cz + sz * (d * 0.5 - 0.04),
          postW,
          height,
          postW,
          kit.cFrameDarkMat,
          { noCollider: true, blocksBullets: false, castShadow: false },
        );
      }
    }

    // Double cargo doors & vertical steel locking bars on both ends
    for (const endSign of [-1, 1]) {
      const ex = alongAxis === 'x' ? cx + endSign * (w * 0.5 + 0.02) : cx;
      const ez = alongAxis === 'x' ? cz : cz + endSign * (d * 0.5 + 0.02);
      for (const barOff of [-0.36, -0.14, 0.14, 0.36]) {
        const bx = alongAxis === 'x' ? ex : ex + barOff;
        const bz = alongAxis === 'x' ? ez + barOff : ez;
        addBox(
          `${id}_lb_${endSign}_${barOff}`,
          bx,
          baseY + 0.16,
          bz,
          alongAxis === 'x' ? 0.06 : 0.07,
          height - 0.32,
          alongAxis === 'x' ? 0.07 : 0.06,
          kit.cLockBarMat,
          { noCollider: true, blocksBullets: false, castShadow: false },
        );
      }
    }
  };

  /**
   * Realistic banded wooden cargo crate with raised frame rails & crisp collider.
   */
  const addWoodCrate = (
    id: string,
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    kit: PropsKit,
    walkableTop = true,
  ) => {
    addBox(id, cx, baseY, cz, w, h, d, kit.crateWoodMat, { walkableTop });
    // Raised top & bottom timber skid rims
    addBox(`${id}_rimB`, cx, baseY, cz, w + 0.06, 0.1, d + 0.06, kit.crateBattenMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });
    addBox(`${id}_rimT`, cx, baseY + h - 0.1, cz, w + 0.06, 0.1, d + 0.06, kit.crateBattenMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });
  };

  const addWoodCrateStack = (
    id: string,
    cx: number,
    baseY: number,
    cz: number,
    kit: PropsKit,
    doubleStack = true,
  ) => {
    addWoodCrate(`${id}_a`, cx - 0.82, baseY, cz, 1.5, 1.4, 1.5, kit);
    addWoodCrate(`${id}_b`, cx + 0.78, baseY, cz + 0.12, 1.45, 1.25, 1.45, kit);
    if (doubleStack) {
      addWoodCrate(`${id}_c`, cx - 0.75, baseY + 1.4, cz, 1.22, 1.15, 1.22, kit);
    }
  };

  const addConcreteJerseyBarrier = (
    id: string,
    cx: number,
    baseY: number,
    cz: number,
    alongAxis: 'x' | 'z',
    length: number,
    matConcrete: THREE.Material,
    matTrim: THREE.Material,
  ) => {
    const bw = alongAxis === 'x' ? length : 0.78;
    const bd = alongAxis === 'x' ? 0.78 : length;
    const tw = alongAxis === 'x' ? length : 0.36;
    const td = alongAxis === 'x' ? 0.36 : length;
    addBox(`${id}_foot`, cx, baseY, cz, bw, 0.45, bd, matConcrete, { walkableTop: false });
    addBox(`${id}_top`, cx, baseY + 0.45, cz, tw, 0.82, td, matConcrete, { walkableTop: false });
    addBox(`${id}_cap`, cx, baseY + 1.22, cz, tw + 0.04, 0.09, td + 0.04, matTrim, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });
  };

  /**
   * Shared segmented wall builder with architectural sills, lintels, flanking wooden shutters & vaultable window registration.
   */
  const addSegmentedWallDetailed = (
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
    shutterMat: THREE.Material | null,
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

    const placeRect = (localCenter: number, segLen: number, baseY: number, segH: number, tag: string) => {
      if (segLen <= 0.04 || segH <= 0.04) return;
      const wx = alongAxis === 'x' ? cx + localCenter : cx;
      const wz = alongAxis === 'x' ? cz : cz + localCenter;
      const w = alongAxis === 'x' ? segLen : thickness;
      const d = alongAxis === 'x' ? thickness : segLen;
      addBox(`${baseId}_${tag}_${segIdx++}`, wx, baseY, wz, w, segH, d, mat, { walkableTop: false });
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
      const fw = alongAxis === 'x' ? op.width + 0.26 : thickness + 0.2;
      const fd = alongAxis === 'x' ? thickness + 0.2 : op.width + 0.26;
      if (op.sillH > 0.04) {
        // Projecting weathered sill with subtle drip lip underneath
        addBox(`${baseId}_trimS_${segIdx}`, wx, floorY + op.sillH - 0.08, wz, fw, 0.12, fd, trimMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
        addBox(
          `${baseId}_trimSU_${segIdx}`,
          wx,
          floorY + op.sillH - 0.14,
          wz,
          alongAxis === 'x' ? op.width + 0.12 : thickness + 0.08,
          0.06,
          alongAxis === 'x' ? thickness + 0.08 : op.width + 0.12,
          trimMat,
          { noCollider: true, blocksBullets: false, castShadow: false },
        );
      }
      // Stepped architectural lintel header above opening
      addBox(`${baseId}_trimT_${segIdx}`, wx, floorY + op.topH, wz, fw + 0.12, 0.14, fd + 0.06, trimMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
      addBox(
        `${baseId}_trimTU_${segIdx}`,
        wx,
        floorY + op.topH + 0.14,
        wz,
        fw + 0.22,
        0.07,
        fd + 0.12,
        trimMat,
        { noCollider: true, blocksBullets: false, castShadow: false },
      );
      // Side recessed jamb casings framing every window & doorway
      const jambH = op.topH - op.sillH;
      if (jambH > 0.2) {
        const jambW = 0.11;
        for (const side of [-1, 1]) {
          const jx = alongAxis === 'x' ? wx + side * (op.width * 0.5 + jambW * 0.35) : wx;
          const jz = alongAxis === 'x' ? wz : wz + side * (op.width * 0.5 + jambW * 0.35);
          addBox(
            `${baseId}_jamb_${segIdx}_${side}`,
            jx,
            floorY + op.sillH,
            jz,
            alongAxis === 'x' ? jambW : thickness + 0.12,
            jambH,
            alongAxis === 'x' ? thickness + 0.12 : jambW,
            trimMat,
            { noCollider: true, blocksBullets: false, castShadow: false },
          );
        }
      }

      // Decorative exterior open window shutters flanking wide windows
      if (op.isWindow && shutterMat) {
        const shutW = 0.44;
        const shutH = op.topH - op.sillH - 0.04;
        for (const side of [-1, 1]) {
          const sx = alongAxis === 'x' ? wx + side * (op.width * 0.5 + shutW * 0.5 + 0.08) : wx;
          const sz = alongAxis === 'x' ? wz : wz + side * (op.width * 0.5 + shutW * 0.5 + 0.08);
          addBox(
            `${baseId}_shut_${segIdx}_${side}`,
            sx,
            floorY + op.sillH + 0.02,
            sz,
            alongAxis === 'x' ? shutW : thickness + 0.12,
            shutH,
            alongAxis === 'x' ? thickness + 0.12 : shutW,
            shutterMat,
            { noCollider: true, blocksBullets: false, castShadow: false },
          );
        }
      }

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
      placeRect(cursor + remLen / 2, remLen, floorY, storyH, 'e');
    }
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

    const nearPts = positions.filter((p) => Math.hypot(p.x, p.z) < 58);
    const farPts = positions.filter((p) => Math.hypot(p.x, p.z) >= 58);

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
      lodGroup.addLevel(new THREE.Object3D(), 260);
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

  // ==================== INTERACTIVE DOOR HELPERS ====================
  const doorWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.64 }));
  const doorDarkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.68 }));
  const doorHandleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.85 }));
  const warehouseDoorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.58 }));

  const addInteractiveHingedDoor = (
    id: string,
    cx: number,
    floorY: number,
    cz: number,
    doorW: number,
    doorH: number,
    alongAxis: 'x' | 'z',
    darkStyle = false,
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
    const leafMesh = new THREE.Mesh(leafGeo, darkStyle ? doorDarkWoodMat : doorWoodMat);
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

  // ==================== MAP BUILDERS ====================

  if (mapId === 'white_room') {
    // ESCAPE GROUNDS ("أرض الهروب") — Expanded 176×84m tactical escape arena with realistic perimeter bunker gates & towers
    const whiteFloorTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#8b95a5';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#9aa4b4';
          ctx.fillRect(4, 4, s / 2 - 6, s / 2 - 6);
          ctx.fillRect(s / 2 + 2, s / 2 + 2, s / 2 - 6, s / 2 - 6);
          ctx.fillStyle = 'rgba(42, 52, 68, 0.14)';
          ctx.fillRect(s / 2 + 2, 4, s / 2 - 6, s / 2 - 6);
          ctx.fillRect(4, s / 2 + 2, s / 2 - 6, s / 2 - 6);
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        44,
        22,
        maxAniso,
      ),
    );
    const whiteWallTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#536073';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#364152';
          ctx.fillRect(0, 0, s, 32);
          ctx.fillRect(0, s - 36, s, 36);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(0, s * 0.48, s, 14);
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.48)';
          ctx.lineWidth = 3;
          ctx.strokeRect(3, 3, s - 6, s - 6);
          ctx.beginPath();
          ctx.moveTo(0, s / 2);
          ctx.lineTo(s, s / 2);
          ctx.stroke();
        },
        22,
        4,
        maxAniso,
      ),
    );

    const whiteFloorMat = trackMat(new THREE.MeshStandardMaterial({ map: whiteFloorTex, roughness: 0.9, metalness: 0.04 }));
    const whiteWallMat = trackMat(new THREE.MeshStandardMaterial({ map: whiteWallTex, roughness: 0.84, metalness: 0.08 }));
    const trimSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.52, metalness: 0.42 }));
    const darkGateMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.65 }));
    const hazardMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.48, metalness: 0.22 }));
    const alphaAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45, metalness: 0.2 }));
    const bravoAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45, metalness: 0.2 }));

    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(184, 92)), whiteFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Reinforced 8.2m Escape Compound Perimeter Walls with exterior buttresses & upper cornice
    const halfX = 88.0;
    const halfZ = 42.0;
    const wallH = 8.2;
    const wallT = 2.0;
    addBox('eg_outer_n', 0, 0, -(halfZ + wallT / 2), halfX * 2 + wallT * 2, wallH, wallT, whiteWallMat, { walkableTop: false });
    addBox('eg_outer_s', 0, 0, halfZ + wallT / 2, halfX * 2 + wallT * 2, wallH, wallT, whiteWallMat, { walkableTop: false });
    addBox('eg_outer_w', -(halfX + wallT / 2), 0, 0, wallT, wallH, halfZ * 2, whiteWallMat, { walkableTop: false });
    addBox('eg_outer_e', halfX + wallT / 2, 0, 0, wallT, wallH, halfZ * 2, whiteWallMat, { walkableTop: false });

    addBox('eg_cap_n', 0, wallH, -(halfZ + wallT / 2), halfX * 2 + wallT * 2 + 0.4, 0.48, wallT + 0.4, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('eg_cap_s', 0, wallH, halfZ + wallT / 2, halfX * 2 + wallT * 2 + 0.4, 0.48, wallT + 0.4, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('eg_cap_w', -(halfX + wallT / 2), wallH, 0, wallT + 0.4, 0.48, halfZ * 2 + 0.4, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('eg_cap_e', halfX + wallT / 2, wallH, 0, wallT + 0.4, 0.48, halfZ * 2 + 0.4, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });

    // Sealed Escape Blast Gates on West & East ends + vertical structural pilasters along North & South walls
    for (const sx of [-1, 1]) {
      const gx = sx * halfX;
      addBox(`eg_gate_${sx}`, gx, 0, 0, 0.65, 6.4, 14.0, darkGateMat, { noCollider: true, blocksBullets: false });
      addBox(`eg_gate_hdr_${sx}`, gx, 6.4, 0, 0.95, 0.7, 15.6, hazardMat, { noCollider: true, blocksBullets: false, castShadow: false });
    }
    for (let px = -72; px <= 72; px += 18) {
      addBox(`eg_pil_n_${px}`, px, 0, -halfZ + 0.15, 1.1, wallH, 0.55, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });
      addBox(`eg_pil_s_${px}`, px, 0, halfZ - 0.15, 1.1, wallH, 0.55, trimSteelMat, { noCollider: true, blocksBullets: false, castShadow: false });
    }

    // 4 Corner Perimeter Watchtowers visible just outside the arena rim (adds awesome architectural depth without blocking open floor)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tx = sx * (halfX + 4.5);
        const tz = sz * (halfZ + 4.5);
        addBox(`eg_twr_${sx}_${sz}`, tx, 0, tz, 6.2, 13.5, 6.2, whiteWallMat, { noCollider: true, blocksBullets: false });
        addBox(`eg_twr_cab_${sx}_${sz}`, tx, 13.5, tz, 7.4, 2.8, 7.4, trimSteelMat, { noCollider: true, blocksBullets: false });
        addBox(`eg_twr_rf_${sx}_${sz}`, tx, 16.3, tz, 8.2, 0.45, 8.2, darkGateMat, { noCollider: true, blocksBullets: false });
      }
    }

    // Team spawn pads & Escape Zone ground stripes (zero vertical obstruction)
    const alphaPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.0, 26)), alphaAccentMat);
    alphaPad.rotation.x = -Math.PI / 2;
    alphaPad.position.set(-76.0, 0.015, 0);
    const bravoPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.0, 26)), bravoAccentMat);
    bravoPad.rotation.x = -Math.PI / 2;
    bravoPad.position.set(76.0, 0.015, 0);
    const centerLine = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.8, 84)), trimSteelMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.015;
    group.add(alphaPad, bravoPad, centerLine);
  } else if (mapId === 'small_island') {
    // STORM HARBOR ("ميناء العاصفة") — Expanded 240×240m coastal town, shipping containers, crates & harbor lighthouse
    const kit = makeSharedPropsKit();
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
        44,
        44,
        maxAniso,
      ),
    );
    const stuccoTex = makeStuccoTex('#ded5c6', 'rgba(66,56,42,0.16)');
    const roofTileTex = makeRoofShingleTex('#8a3f28', 'rgba(42,16,8,0.58)', 6, 4);
    const roofBumpTex = makeRoofBumpTex(6, 4);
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
      trackGeo(new THREE.PlaneGeometry(760, 760)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1b5f7a', roughness: 0.25, metalness: 0.3 })),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.36;
    group.add(ocean);

    const island = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(126, 140, 0.72, 42)),
      trackMat(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.9 })),
    );
    island.position.y = -0.36;
    island.receiveShadow = true;
    group.add(island);

    const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5b7644', roughness: 0.92 }));
    const grassPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(86, 92, 0.06, 38)), grassMat);
    grassPad.position.y = 0.02;
    grassPad.receiveShadow = true;
    group.add(grassPad);

    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.025, color: '#e5dfd3', roughness: 0.8 }));
    const stuccoUpperMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.025, color: '#d7cfc2', roughness: 0.8 }));
    const stoneTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64707d', bumpMap: kit.brickBump, bumpScale: 0.03, roughness: 0.8 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ map: roofTileTex, bumpMap: roofBumpTex, bumpScale: 0.05, roughness: 0.68 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.76 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7d6245', roughness: 0.72 }));
    const frameWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a3322', roughness: 0.7 }));

    const addEnterableHouse = (id: string, cx: number, cz: number, twoStory: boolean, doorFace: 'south' | 'north' = 'south') => {
      const W = 12.6;
      const D = 9.0;
      const wallT = 0.42;
      const floorY = 0.22;
      const storyH = 3.16;
      const floor2Y = floorY + storyH;

      addBox(`${id}_plinth`, cx, 0, cz, W + 0.5, floorY, D + 0.5, stoneTrimMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(
            `${id}_pil_${sx}_${sz}`,
            cx + sx * (W / 2),
            floorY,
            cz + sz * (D / 2),
            0.56,
            twoStory ? storyH * 2 : storyH,
            0.56,
            stoneTrimMat,
            { noCollider: true, blocksBullets: false, castShadow: false },
          );
        }
      }

      const frontIsSouth = doorFace === 'south';
      const frontZ = cz + (frontIsSouth ? D / 2 : -D / 2);
      const backZ = cz + (frontIsSouth ? -D / 2 : D / 2);
      const porchZ = cz + (frontIsSouth ? D / 2 + 1.15 : -D / 2 - 1.15);
      addBox(`${id}_porch`, cx + 1.8, 0, porchZ, 4.0, floorY * 0.72, 2.0, stoneTrimMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });
      // Porch canopy & columns
      addBox(`${id}_porch_rf`, cx + 1.8, floorY + 2.58, porchZ, 3.8, 0.16, 1.9, roofMat, {
        noCollider: true,
        blocksBullets: false,
      });
      for (const px of [-0.1, 3.5]) {
        addBox(`${id}_porch_col_${px}`, cx + px, floorY, porchZ + (frontIsSouth ? 0.8 : -0.8), 0.24, 2.58, 0.24, stoneTrimMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
      }

      addSegmentedWallDetailed(`${id}_f1`, cx, frontZ, W, 'x', floorY, storyH, wallT, stuccoMat, frameWoodMat, kit.shutterDarkMat, [
        { offset: -2.9, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        { offset: 1.8, width: 2.2, sillH: 0, topH: 2.5, isWindow: false },
      ]);
      addSegmentedWallDetailed(
        `${id}_b1`,
        cx,
        backZ,
        W,
        'x',
        floorY,
        storyH,
        wallT,
        stuccoMat,
        frameWoodMat,
        kit.shutterDarkMat,
        twoStory
          ? [{ offset: 2.9, width: 2.2, sillH: 0, topH: 2.5, isWindow: false }]
          : [
              { offset: -2.6, width: 2.2, sillH: 0, topH: 2.5, isWindow: false },
              { offset: 2.5, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
            ],
      );
      addSegmentedWallDetailed(`${id}_w1`, cx - W / 2, cz, D, 'z', floorY, storyH, wallT, stuccoMat, frameWoodMat, kit.shutterDarkMat, [
        { offset: frontIsSouth ? 0.8 : -0.8, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_e1`, cx + W / 2, cz, D, 'z', floorY, storyH, wallT, stuccoMat, frameWoodMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);

      if (twoStory) {
        // Horizontal story belt cornice
        addBox(`${id}_belt`, cx, floor2Y - 0.14, cz, W + 0.34, 0.18, D + 0.34, stoneTrimMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });

        const stairWidthZ = 2.3;
        const stairZCenter = cz + (frontIsSouth ? -D / 2 + stairWidthZ * 0.5 + 0.28 : D / 2 - stairWidthZ * 0.5 - 0.28);
        const mainSlabZ = cz + (frontIsSouth ? stairWidthZ * 0.5 + 0.14 : -stairWidthZ * 0.5 - 0.14);
        const mainSlabD = D - stairWidthZ - 0.28;

        addBox(`${id}_f2_east`, cx + 3.5, floor2Y - 0.24, cz, 5.4, 0.24, D - 0.2, woodMat, { walkableTop: true });
        addBox(`${id}_f2_west`, cx - 2.7, floor2Y - 0.24, mainSlabZ, 7.0, 0.24, mainSlabD, woodMat, { walkableTop: true });

        const steps = 12;
        const totalStairRun = 4.8;
        const stepRun = totalStairRun / steps;
        const stepRise = (floor2Y - floorY) / steps;
        const stairStartX = cx + 0.7;
        for (let s = 0; s < steps; s++) {
          const sx = stairStartX - (s + 0.5) * stepRun;
          const topY = floorY + (s + 1) * stepRise;
          addBox(`${id}_st_${s}`, sx, floorY, stairZCenter, stepRun + 0.06, topY - floorY, stairWidthZ - 0.12, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
        addBox(`${id}_st_land`, cx - 5.1, floor2Y - 0.24, stairZCenter, 1.95, 0.24, stairWidthZ + 0.1, woodMat, {
          walkableTop: true,
          castShadow: false,
        });
        const railZ = stairZCenter + (frontIsSouth ? stairWidthZ * 0.5 + 0.12 : -stairWidthZ * 0.5 - 0.12);
        addBox(`${id}_st_rail`, cx - 1.5, floor2Y, railZ, 4.8, 0.92, 0.16, frameWoodMat, {
          walkableTop: false,
          castShadow: false,
        });

        addSegmentedWallDetailed(`${id}_f2`, cx, frontZ, W, 'x', floor2Y, storyH, wallT, stuccoUpperMat, frameWoodMat, kit.shutterDarkMat, [
          { offset: -2.9, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 2.2, width: 2.2, sillH: 0, topH: 2.45, isWindow: false },
        ]);
        addSegmentedWallDetailed(`${id}_b2`, cx, backZ, W, 'x', floor2Y, storyH, wallT, stuccoUpperMat, frameWoodMat, kit.shutterDarkMat, [
          { offset: -2.3, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 2.7, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWallDetailed(`${id}_w2`, cx - W / 2, cz, D, 'z', floor2Y, storyH, wallT, stuccoUpperMat, frameWoodMat, kit.shutterDarkMat, [
          { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWallDetailed(`${id}_e2`, cx + W / 2, cz, D, 'z', floor2Y, storyH, wallT, stuccoUpperMat, frameWoodMat, kit.shutterDarkMat, [
          { offset: 0, width: 2.8, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);

        const balcZ = cz + (frontIsSouth ? D / 2 + 1.2 : -D / 2 - 1.2);
        addBox(`${id}_balc_floor`, cx + 1.8, floor2Y - 0.22, balcZ, 5.4, 0.22, 2.3, woodMat, { walkableTop: true });
        const balcOuterZ = balcZ + (frontIsSouth ? 1.06 : -1.06);
        addBox(`${id}_balc_rail_f`, cx + 1.8, floor2Y + 0.82, balcOuterZ, 5.4, 0.14, 0.2, stoneTrimMat, { walkableTop: false });
        for (let bx = -0.6; bx <= 4.2; bx += 0.65) {
          addBox(`${id}_balc_b_${bx}`, cx + bx, floor2Y, balcOuterZ, 0.12, 0.82, 0.12, frameWoodMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }
        addBox(`${id}_balc_rail_l`, cx - 0.82, floor2Y, balcZ, 0.18, 0.96, 2.3, stoneTrimMat, { walkableTop: false });
        addBox(`${id}_balc_rail_r`, cx + 4.42, floor2Y, balcZ, 0.18, 0.96, 2.3, stoneTrimMat, { walkableTop: false });
      }

      const roofBaseY = twoStory ? floor2Y + storyH : floorY + storyH;
      const roofPeakH = 2.15;
      const roofOverhangX = W + 1.5;
      const roofSlopeRun = D / 2 + 0.92;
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
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-D / 2, 0);
      gableShape.lineTo(D / 2, 0);
      gableShape.lineTo(0, roofPeakH);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.34, bevelEnabled: false });
      gableGeo.rotateY(Math.PI / 2);
      for (const sx of [-1, 1]) {
        enqueueStaticGeo(gableGeo, cx + sx * (W / 2) - 0.17, roofBaseY, cz, 0, 0, 0, stuccoUpperMat, true, true, true);
      }
      addBox(`${id}_ridge`, cx, roofBaseY + roofPeakH - 0.06, cz, roofOverhangX + 0.18, 0.24, 0.38, frameWoodMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
      addBox(`${id}_chimney`, cx - W * 0.28, roofBaseY + 0.7, cz - D * 0.15, 0.9, 2.3, 0.9, stoneTrimMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
    };

    // Expanded layout across 240×240m Storm Harbor
    addEnterableHouse('si_h2w', -30, -26, true, 'south');
    addEnterableHouse('si_h2e', 30, 26, true, 'north');
    addEnterableHouse('si_h2n', 0, -48, true, 'south');
    addEnterableHouse('si_h1s', 0, 46, false, 'north');
    addEnterableHouse('si_h1w', -54, 26, false, 'south');
    addEnterableHouse('si_h1e', 54, -26, false, 'north');

    // Realistic ribbed shipping containers & wooden crates across harbor lanes
    addShippingContainer('si_c1', -15, 0, 6, 'z', 0, kit);
    addShippingContainer('si_c2', 15, 0, -6, 'z', 1, kit);
    addShippingContainer('si_c3', 0, 0, 0, 'x', 2, kit);
    addShippingContainer('si_c4', -42, 0, -44, 'x', 3, kit);
    addShippingContainer('si_c5', 42, 0, 44, 'x', 0, kit);
    addShippingContainer('si_c6', -62, 0, -6, 'z', 1, kit);
    addShippingContainer('si_c7', 62, 0, 6, 'z', 2, kit);

    addWoodCrateStack('si_wc1', -8, 0, 14, kit, true);
    addWoodCrateStack('si_wc2', 8, 0, -14, kit, true);
    addWoodCrateStack('si_wc3', -38, 0, 8, kit, false);
    addWoodCrateStack('si_wc4', 38, 0, -8, kit, false);

    // Harbor wooden dock pier on South shore
    addBox('si_pier', 0, 0, 108, 10, 0.55, 30, woodMat, { walkableTop: true, stepClimbable: true });
    addShippingContainer('si_pier_c', -2.5, 0.55, 105, 'z', 0, kit);
    addWoodCrateStack('si_pier_wc', 2.6, 0.55, 110, kit, false);

    const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b6f6a', roughness: 0.9 }));
    addBox('si_rk1', -22, 0, 20, 3.0, 1.5, 4.0, rockMat);
    addBox('si_rk2', 22, 0, -20, 3.0, 1.5, 4.0, rockMat);
    addBox('si_rk3', -58, 0, 48, 3.6, 1.7, 3.4, rockMat);
    addBox('si_rk4', 58, 0, -48, 3.6, 1.7, 3.4, rockMat);

    addPerimeterTrees(68, 102, 118, '#3d6f3d');
  } else if (mapId === 'battle_island') {
    // DEATH ISLAND ("جزيرة الموت") — Expanded 350×350m Battleground with realistic multi-part buildings, shipping containers, wooden crates & simple indoor loot
    const kit = makeSharedPropsKit();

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
        42,
        42,
        maxAniso,
        128,
      ),
    );

    const terrainGeo = trackGeo(new THREE.PlaneGeometry(400, 400, 96, 96));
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
        cBlend.copy(tmpSlope.surface === 'asphalt' ? cAsphalt : cCityLot).lerp(cGrass, tmpSlope.surface === 'asphalt' ? 0 : 0.2);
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
      trackGeo(new THREE.PlaneGeometry(880, 880)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#175a78', roughness: 0.22, metalness: 0.32 })),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.45;
    group.add(ocean);

    // Urban road network + East Port apron
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ color: '#39414d', roughness: 0.88 }));
    const roadStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 }));
    addBox('bi_road_ns', 0, 1.98, 6, 9.2, 0.05, 102, roadMat, { noCollider: true, blocksBullets: false, castShadow: false, walkableTop: false });
    addBox('bi_road_ew', 12, 1.985, 6, 132, 0.05, 9.2, roadMat, { noCollider: true, blocksBullets: false, castShadow: false, walkableTop: false });
    addBox('bi_port_apron', 98, 1.99, -2, 54, 0.05, 58, roadMat, { noCollider: true, blocksBullets: false, castShadow: false, walkableTop: false });

    for (let z = -38; z <= 50; z += 7.5) {
      if (Math.abs(z - 6) < 6) continue;
      addBox(`bi_rstripe_ns_${z}`, 0, 2.02, z, 0.28, 0.025, 3.6, roadStripeMat, { noCollider: true, blocksBullets: false, castShadow: false, walkableTop: false });
    }
    for (let x = -48; x <= 68; x += 7.5) {
      if (Math.abs(x) < 6) continue;
      addBox(`bi_rstripe_ew_${x}`, x, 2.02, 6, 3.6, 0.025, 0.28, roadStripeMat, { noCollider: true, blocksBullets: false, castShadow: false, walkableTop: false });
    }

    // Building Textures & Materials (512px weathered PBR with bump relief)
    const stuccoTex = makeStuccoTex('#ded6c7', 'rgba(58,50,38,0.18)');
    const brickBaseTex = makeStoneBrickTex('#7b6c5e', '#4d443b');
    const woodRoofTex = makeRoofShingleTex('#764526', 'rgba(34,18,8,0.56)', 6, 4);
    const biRoofBump = makeRoofBumpTex(6, 4);
    const metalWallTex = makeCorrugatedContainerTex('#465468', 'rgba(24,34,50,0.55)', 'rgba(186,204,225,0.2)');
    const biCorrBump = makeCorrugatedBumpTex();

    const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b7280', bumpMap: kit.stuccoBump, bumpScale: 0.02, roughness: 0.86 }));
    const retainingMat = trackMat(new THREE.MeshStandardMaterial({ color: '#505663', bumpMap: kit.stuccoBump, bumpScale: 0.03, roughness: 0.9 }));
    const brickBaseMat = trackMat(new THREE.MeshStandardMaterial({ map: brickBaseTex, bumpMap: kit.brickBump, bumpScale: 0.04, roughness: 0.85 }));
    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.025, color: '#e4ddd0', roughness: 0.82 }));
    const stuccoMidMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.025, color: '#ccd4dc', roughness: 0.8 }));
    const woodRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: woodRoofTex, bumpMap: biRoofBump, bumpScale: 0.045, roughness: 0.76 }));
    const trimWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#422c1b', roughness: 0.74 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a6348', roughness: 0.76 }));
    const warehouseWallMat = trackMat(new THREE.MeshStandardMaterial({ map: metalWallTex, bumpMap: biCorrBump, bumpScale: 0.045, roughness: 0.5, metalness: 0.48 }));
    const warehouseRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: metalWallTex, color: '#64748b', roughness: 0.48, metalness: 0.52 }));
    const steelBeamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 }));

    const addSlopeAdaptiveFoundation = (
      id: string,
      cx: number,
      cz: number,
      W: number,
      D: number,
      doorDirZ: 1 | -1,
    ) => {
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
        return { floorY };
      }

      if (stats.avgSlopeDeg <= 30) {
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
        return { floorY };
      }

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
      return { floorY: upperY };
    };

    // Realistic Cottage House with brick pilasters, porch awning, window shutters, overhanging pitched roof & brick chimney
    const addSmallHouse = (id: string, cx: number, cz: number, doorFace: 'south' | 'north' = 'south') => {
      const W = 6.6;
      const D = 8.4;
      const storyH = 3.1;
      const wallT = 0.38;
      const doorDirZ: 1 | -1 = doorFace === 'south' ? 1 : -1;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, doorDirZ);

      const frontZ = cz + doorDirZ * (D * 0.5);
      const backZ = cz - doorDirZ * (D * 0.5);

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(`${id}_pil_${sx}_${sz}`, cx + sx * (W * 0.5), floorY, cz + sz * (D * 0.5), 0.44, storyH, 0.44, brickBaseMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }
      }
      // Entrance porch awning
      addBox(`${id}_awning`, cx, floorY + 2.48, frontZ + doorDirZ * 0.65, 2.4, 0.16, 1.15, woodRoofMat, {
        noCollider: true,
        blocksBullets: false,
      });

      addSegmentedWallDetailed(`${id}_f`, cx, frontZ, W, 'x', floorY, storyH, wallT, stuccoMat, trimWoodMat, kit.shutterDarkMat, [
        { offset: 0, width: 1.8, sillH: 0, topH: 2.4, isWindow: false },
      ]);
      addInteractiveHingedDoor(`${id}_door`, cx, floorY, frontZ, 1.8, 2.4, 'x');

      addSegmentedWallDetailed(`${id}_b`, cx, backZ, W, 'x', floorY, storyH, wallT, stuccoMat, trimWoodMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.2, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_w`, cx - W * 0.5, cz, D, 'z', floorY, storyH, wallT, stuccoMat, trimWoodMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.4, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_e`, cx + W * 0.5, cz, D, 'z', floorY, storyH, wallT, stuccoMat, trimWoodMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.4, sillH: 0.9, topH: 2.32, isWindow: true },
      ]);

      const roofBaseY = floorY + storyH;
      const roofPeakH = 1.75;
      const halfSpanX = W * 0.5 + 0.65;
      const slopeLen = Math.hypot(halfSpanX, roofPeakH);
      const slopeAng = Math.atan2(roofPeakH, halfSpanX);
      for (const side of [-1, 1]) {
        const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.18, D + 1.2);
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
      addBox(`${id}_ridge`, cx, roofBaseY + roofPeakH - 0.06, cz, 0.34, 0.2, D + 1.28, trimWoodMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
      addBox(`${id}_chim`, cx - W * 0.26, roofBaseY + 0.6, cz - D * 0.18, 0.78, 1.9, 0.78, brickBaseMat, {
        noCollider: true,
        blocksBullets: false,
        castShadow: false,
      });
    };

    // Realistic 3-Story Residential Apartment Building with story cornices, window shutters, external upper balconies, rooftop stairwell & AC units
    const addResidentialBlock = (id: string, cx: number, cz: number, doorFace: 'south' | 'north' = 'south') => {
      const W = 12.6;
      const D = 20.6;
      const stories = 3;
      const storyH = 3.2;
      const wallT = 0.42;
      const doorDirZ: 1 | -1 = doorFace === 'south' ? 1 : -1;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, doorDirZ);

      const stairW = 2.6;
      const stairZMin = cz - 4.0;
      const stairZMax = cz + 4.0;
      const stairRun = 5.4;

      // Exterior corner concrete pilasters full height
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(`${id}_pil_${sx}_${sz}`, cx + sx * (W * 0.5), floorY, cz + sz * (D * 0.5), 0.58, stories * storyH, 0.58, concreteMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }
      }

      for (let st = 0; st < stories; st++) {
        const sy = floorY + st * storyH;
        const frontZ = cz + doorDirZ * (D * 0.5);
        const backZ = cz - doorDirZ * (D * 0.5);

        // Horizontal cornice ledge separating floors
        if (st > 0) {
          addBox(`${id}_belt_${st}`, cx, sy - 0.14, cz, W + 0.42, 0.18, D + 0.42, concreteMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }

        addSegmentedWallDetailed(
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
          kit.shutterDarkMat,
          st === 0
            ? [
                { offset: -3.0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.1, sillH: 0, topH: 2.45, isWindow: false },
                { offset: 3.0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ]
            : [
                { offset: -3.3, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 3.3, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ],
        );
        addSegmentedWallDetailed(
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
          kit.shutterDarkMat,
          st === 0
            ? [
                { offset: -3.0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 0, width: 2.1, sillH: 0, topH: 2.45, isWindow: false },
                { offset: 3.0, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ]
            : [
                { offset: -3.3, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
                { offset: 3.3, width: 2.4, sillH: 0.92, topH: 2.38, isWindow: true },
              ],
        );
        if (st === 0) {
          addInteractiveHingedDoor(`${id}_door_f`, cx, sy, frontZ, 2.1, 2.45, 'x');
          addInteractiveHingedDoor(`${id}_door_b`, cx, sy, backZ, 2.1, 2.45, 'x');
          // Ground front awning canopy
          addBox(`${id}_f_awn`, cx, sy + 2.52, frontZ + doorDirZ * 0.72, 2.8, 0.16, 1.3, concreteMat, {
            noCollider: true,
            blocksBullets: false,
          });
        } else {
          // Decorative exterior balcony ledges on floors 2 & 3 overlooking street
          const balcZ = frontZ + doorDirZ * 0.95;
          addBox(`${id}_balc_${st}`, cx, sy - 0.08, balcZ, 5.2, 0.16, 1.75, concreteMat, { walkableTop: true });
          addBox(`${id}_balc_r_${st}`, cx, sy + 0.85, balcZ + doorDirZ * 0.8, 5.2, 0.1, 0.12, steelBeamMat, {
            noCollider: true,
            blocksBullets: false,
            castShadow: false,
          });
        }

        addSegmentedWallDetailed(`${id}_s${st}_w`, cx - W * 0.5, cz, D, 'z', sy, storyH, wallT, stuccoMidMat, steelBeamMat, kit.shutterDarkMat, [
          { offset: -5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 0, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);
        addSegmentedWallDetailed(`${id}_s${st}_e`, cx + W * 0.5, cz, D, 'z', sy, storyH, wallT, stuccoMidMat, steelBeamMat, kit.shutterDarkMat, [
          { offset: -5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 0, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
          { offset: 5.8, width: 2.5, sillH: 0.92, topH: 2.38, isWindow: true },
        ]);

        const nextY = sy + storyH;
        addBox(`${id}_slab_${st}_n`, cx, nextY - 0.24, cz - 7.1, W - 0.2, 0.24, 6.2, concreteMat, { walkableTop: true });
        addBox(`${id}_slab_${st}_s`, cx, nextY - 0.24, cz + 7.1, W - 0.2, 0.24, 6.2, concreteMat, { walkableTop: true });
        addBox(`${id}_slab_${st}_w`, cx - 1.8, nextY - 0.24, cz, W - 3.8, 0.24, 8.0, concreteMat, { walkableTop: true });

        const steps = 11;
        const dirSign = st % 2 === 0 ? -1 : 1;
        const startZ = dirSign < 0 ? stairZMax - 0.9 : stairZMin + 0.9;
        const stepRun = stairRun / steps;
        const stepRise = storyH / steps;
        for (let s = 0; s < steps; s++) {
          const sz = startZ + dirSign * (s + 0.5) * stepRun;
          const topY = sy + (s + 1) * stepRise;
          addBox(`${id}_st_${st}_${s}`, cx + 4.4, sy, sz, stairW, topY - sy, stepRun + 0.08, stairMat, {
            walkableTop: true,
            stepClimbable: true,
            castShadow: false,
          });
        }
      }

      // Rooftop parapet + AC condenser units + rooftop water tank cover
      const roofY = floorY + stories * storyH;
      addBox(`${id}_rp_n`, cx, roofY, cz - D * 0.5 + 0.18, W, 1.0, 0.36, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_s`, cx, roofY, cz + D * 0.5 - 0.18, W, 1.0, 0.36, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_w`, cx - W * 0.5 + 0.18, roofY, cz, 0.36, 1.0, D, concreteMat, { walkableTop: false });
      addBox(`${id}_rp_e`, cx + W * 0.5 - 0.18, roofY, cz, 0.36, 1.0, D, concreteMat, { walkableTop: false });
      addBox(`${id}_ac1`, cx - 2.4, roofY, cz - 4.8, 2.2, 1.25, 1.5, kit.acUnitMat, { walkableTop: true });
      addBox(`${id}_ac2`, cx + 2.2, roofY, cz + 4.5, 2.4, 1.45, 2.0, kit.acUnitMat, { walkableTop: true });
    };

    // Industrial Warehouse with exterior steel I-beams, roof vents, shipping containers & wooden crates inside
    const addIndustrialWarehouse = (id: string, cx: number, cz: number) => {
      const W = 30.0;
      const D = 40.0;
      const eaveH = 11.4;
      const ridgeH = 15.0;
      const wallT = 0.52;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, 1);

      addSegmentedWallDetailed(`${id}_s`, cx, cz + D * 0.5, W, 'x', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, null, [
        { offset: -9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.8, isWindow: false },
        { offset: 9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_n`, cx, cz - D * 0.5, W, 'x', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, null, [
        { offset: -9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.8, isWindow: false },
        { offset: 9.5, width: 2.6, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addInteractiveDoubleBayDoor(`${id}_bay_s`, cx, floorY, cz + D * 0.5, 4.4, 3.8, 'x');
      addInteractiveDoubleBayDoor(`${id}_bay_n`, cx, floorY, cz - D * 0.5, 4.4, 3.8, 'x');

      addSegmentedWallDetailed(`${id}_w`, cx - W * 0.5, cz, D, 'z', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, null, [
        { offset: -12, width: 2.2, sillH: 0, topH: 2.55, isWindow: false },
        { offset: 0, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 12, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_e`, cx + W * 0.5, cz, D, 'z', floorY, eaveH, wallT, warehouseWallMat, steelBeamMat, null, [
        { offset: -12, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 0, width: 3.0, sillH: 1.0, topH: 2.5, isWindow: true },
        { offset: 12, width: 2.2, sillH: 0, topH: 2.55, isWindow: false },
      ]);
      addInteractiveHingedDoor(`${id}_side_w`, cx - W * 0.5, floorY, cz - 12, 2.2, 2.55, 'z');
      addInteractiveHingedDoor(`${id}_side_e`, cx + W * 0.5, floorY, cz + 12, 2.2, 2.55, 'z');

      // Exterior steel structural buttresses along long walls
      for (const bz of [-15, -5, 5, 15]) {
        addBox(`${id}_ex_w_${bz}`, cx - W * 0.5 - 0.25, floorY, cz + bz, 0.42, eaveH, 0.48, steelBeamMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
        addBox(`${id}_ex_e_${bz}`, cx + W * 0.5 + 0.25, floorY, cz + bz, 0.42, eaveH, 0.48, steelBeamMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
      }

      const roofPeakAdd = ridgeH - eaveH;
      const halfSpanX = W * 0.5 + 0.9;
      const slopeLen = Math.hypot(halfSpanX, roofPeakAdd);
      const slopeAng = Math.atan2(roofPeakAdd, halfSpanX);
      for (const side of [-1, 1]) {
        const roofGeo = new THREE.BoxGeometry(slopeLen, 0.28, D + 1.2);
        enqueueStaticGeo(roofGeo, cx + side * (halfSpanX * 0.5 - 0.15), floorY + eaveH + roofPeakAdd * 0.5, cz, 0, 0, -side * slopeAng, warehouseRoofMat, true, true, true);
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
      // Roof ventilator ridge monitors
      for (const vz of [-10, 0, 10]) {
        addBox(`${id}_rvent_${vz}`, cx, floorY + ridgeH - 0.1, cz + vz, 2.2, 0.95, 2.8, steelBeamMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
      }

      for (const rz of [-12, 0, 12]) {
        addBox(`${id}_col_w_${rz}`, cx - 9.5, floorY, cz + rz, 0.58, eaveH, 0.58, steelBeamMat);
        addBox(`${id}_col_e_${rz}`, cx + 9.5, floorY, cz + rz, 0.58, eaveH, 0.58, steelBeamMat);
      }

      // Realistic indoor Shipping Containers & Wooden Crates inside Warehouse!
      addShippingContainer(`${id}_in_c1`, cx - 9.8, floorY, cz + 4.0, 'z', 2, kit);
      addShippingContainer(`${id}_in_c2`, cx + 9.8, floorY, cz - 4.0, 'z', 0, kit);
      addWoodCrateStack(`${id}_in_wc1`, cx - 5.2, floorY, cz - 8.5, kit, true);
      addWoodCrateStack(`${id}_in_wc2`, cx + 5.2, floorY, cz - 8.5, kit, false);
      addWoodCrateStack(`${id}_in_wc3`, cx - 5.2, floorY, cz + 8.5, kit, false);
      addWoodCrateStack(`${id}_in_wc4`, cx + 5.2, floorY, cz + 8.5, kit, true);
    };

    const addWatchTower = (id: string, cx: number, cz: number, towerHeight = 14.4) => {
      const W = 6.2;
      const D = 6.2;
      const { floorY } = addSlopeAdaptiveFoundation(id, cx, cz, W, D, 1);

      const colH = towerHeight;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(`${id}_col_${sx}_${sz}`, cx + sx * 2.8, floorY, cz + sz * 2.8, 0.52, colH, 0.52, steelBeamMat);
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

      addBox(`${id}_rail_n`, cx, deckY, cz - 2.85, 5.7, 0.98, 0.22, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_s`, cx, deckY, cz + 2.85, 5.7, 0.98, 0.22, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_w`, cx - 2.85, deckY, cz, 0.22, 0.98, 5.7, steelBeamMat, { walkableTop: false });
      addBox(`${id}_rail_e`, cx + 2.85, deckY, cz, 0.22, 0.98, 5.7, steelBeamMat, { walkableTop: false });

      addBox(`${id}_roof`, cx, floorY + colH, cz, 6.8, 0.26, 6.8, woodRoofMat, { walkableTop: true });
      addBox(`${id}_roof_cap`, cx, floorY + colH + 0.26, cz, 4.2, 0.55, 4.2, steelBeamMat, { noCollider: true, blocksBullets: false, castShadow: false });
    };

    // A) Flat City Zone (0°–4° slope)
    addResidentialBlock('bi_res_1', 20, 24, 'north');
    addResidentialBlock('bi_res_2', -20, -20, 'south');
    addSmallHouse('bi_sh_city1', -22, 24, 'south');
    addSmallHouse('bi_sh_city2', 20, -20, 'south');
    addSmallHouse('bi_sh_city3', -42, -18, 'south');

    // Urban Shipping Containers, Wooden Crates & Jersey Road Barriers along City avenues
    addShippingContainer('bi_city_c1', -8.5, 2.0, 14, 'z', 0, kit);
    addShippingContainer('bi_city_c2', 8.5, 2.0, -3, 'x', 1, kit);
    addWoodCrateStack('bi_city_wc1', -11, 2.0, -4, kit, true);
    addWoodCrateStack('bi_city_wc2', 11, 2.0, 15, kit, false);
    addConcreteJerseyBarrier('bi_jb1', -14, 2.0, 6, 'z', 4.4, concreteMat, steelBeamMat);
    addConcreteJerseyBarrier('bi_jb2', 14, 2.0, 6, 'z', 4.4, concreteMat, steelBeamMat);

    // B) East Industrial Container Port & Warehouse Zone (flat apron y=2.0m)
    addIndustrialWarehouse('bi_wh_east', 96, -4);
    addShippingContainer('bi_port_c1', 74, 2.0, -18, 'z', 0, kit);
    addShippingContainer('bi_port_c2', 74, 2.0, -8, 'z', 1, kit);
    addShippingContainer('bi_port_c3', 74, 4.75, -13, 'z', 3, kit); // upper stacked container!
    addShippingContainer('bi_port_c4', 74, 2.0, 14, 'x', 2, kit);
    addShippingContainer('bi_port_c5', 118, 2.0, -18, 'z', 1, kit);
    addShippingContainer('bi_port_c6', 118, 2.0, 14, 'z', 0, kit);
    addWoodCrateStack('bi_port_wc1', 80, 2.0, 20, kit, true);
    addWoodCrateStack('bi_port_wc2', 112, 2.0, 20, kit, true);
    addWoodCrateStack('bi_port_wc3', 68, 2.0, 2, kit, false);

    // C) Gentle Hills Zone (5°–15°)
    addWatchTower('bi_wt_west_hill', -112, 6, 14.4);
    addSmallHouse('bi_sh_hill_nw', -92, -40, 'south');
    addWoodCrateStack('bi_hill_wc', -104, getTerrainHeight('battle_island', -104, 12), 12, kit, false);

    // D) Medium & Steep Mountain Zone
    addSmallHouse('bi_sh_med_slope', -60, -100, 'south');
    addWatchTower('bi_wt_mtn_nw', -78, -114, 16.4);
    addSmallHouse('bi_sh_steep_slope', 74, -100, 'south');
    addWatchTower('bi_wt_mtn_ne', 96, -112, 17.6);

    // E) Coastal Beach & South Container Pier
    addSmallHouse('bi_sh_coast_w', -38, 100, 'north');
    addSmallHouse('bi_sh_coast_e', 38, 100, 'north');
    addWatchTower('bi_wt_coast', 0, 108, 13.6);
    addShippingContainer('bi_beach_c1', -18, getTerrainHeight('battle_island', -18, 96), 96, 'x', 2, kit);
    addWoodCrateStack('bi_beach_wc', 18, getTerrainHeight('battle_island', 18, 96), 96, kit, true);

    const treeCount = 86;
    const biTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < 280 && biTrees.length < treeCount; i++) {
      const ang = (i * 137.5 * Math.PI) / 180;
      const rad = 58 + ((i * 29) % 102);
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      if (Math.abs(px) < 56 && Math.abs(pz) < 52) continue;
      if (px > 66 && px < 134 && pz > -34 && pz < 32) continue;
      if (Math.hypot(px - -112, pz - 6) < 9 || Math.hypot(px - -78, pz - -114) < 9 || Math.hypot(px - 96, pz - -112) < 9) continue;
      const gy = getTerrainHeight('battle_island', px, pz);
      if (gy < 1.2 || gy > 16.5) continue;
      const scale = 0.85 + ((i * 13) % 36) / 100;
      biTrees.push({ x: px, y: gy, z: pz, scale, rot: ang });
    }
    buildOrganicTreeInstanced(biTrees, '#3f6e39');
  } else if (mapId === 'abandoned_mansion') {
    // THE ABANDONED MANSION ("المنزل المهجور") — Grand semi-luxurious 2-story mansion with TWO doors on BOTH sides (Alpha West & Bravo East), multiple interior rooms, crates & hiding alcoves
    const kit = makeSharedPropsKit();

    const courtyardTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#737065';
          ctx.fillRect(0, 0, s, s);
          const step = s / 4;
          for (let y = 0; y < s; y += step) {
            for (let x = 0; x < s; x += step) {
              ctx.fillStyle = ((x / step + y / step) | 0) % 2 === 0 ? '#7c786d' : '#69665c';
              ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
            }
          }
          for (let i = 0; i < 360; i++) {
            ctx.fillStyle = i % 3 === 0 ? 'rgba(60,92,48,0.16)' : 'rgba(20,20,18,0.14)';
            ctx.fillRect((hash2(i, 7) * s) | 0, (hash2(i, 19) * s) | 0, 7, 5);
          }
        },
        24,
        20,
        maxAniso,
        256,
      ),
    );
    const marbleTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#dcd5c7';
          ctx.fillRect(0, 0, s, s);
          const tile = s / 4;
          for (let y = 0; y < 4; y++) {
            for (let x = 0; x < 4; x++) {
              ctx.fillStyle = (x + y) % 2 === 0 ? '#e6dfd2' : '#4a4742';
              ctx.fillRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4);
            }
          }
        },
        6,
        7,
        maxAniso,
        256,
      ),
    );
    const mansionStuccoTex = makeStuccoTex('#ded3be', 'rgba(62,54,42,0.2)');
    const mansionRoofTex = makeRoofShingleTex('#7a3723', 'rgba(36,14,8,0.6)', 8, 5);
    const mansionRoofBump = makeRoofBumpTex(8, 5);

    const yardMat = trackMat(new THREE.MeshStandardMaterial({ map: courtyardTex, bumpMap: kit.stuccoBump, bumpScale: 0.02, roughness: 0.9 }));
    const marbleMat = trackMat(new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.42, metalness: 0.1 }));
    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: mansionStuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.03, roughness: 0.82 }));
    const stoneTrimMat = trackMat(new THREE.MeshStandardMaterial({ map: makeStoneBrickTex('#999080', '#60594d'), bumpMap: kit.brickBump, bumpScale: 0.04, roughness: 0.84 }));
    const darkWalnutMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3f2718', roughness: 0.7 }));
    const velvetMat = trackMat(new THREE.MeshStandardMaterial({ color: '#581a20', roughness: 0.86 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ map: mansionRoofTex, bumpMap: mansionRoofBump, bumpScale: 0.05, roughness: 0.68 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f7d66', roughness: 0.68 }));
    const wroughtIronMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1a2330', roughness: 0.44, metalness: 0.68 }));

    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(175, 145)), yardMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Estate perimeter stone-and-iron walls (132×104m compound: X in [-66, +66], Z in [-52, +52])
    const boundX = 66;
    const boundZ = 52;
    addBox('am_wall_n', 0, 0, -boundZ, boundX * 2 + 1.5, 4.4, 1.2, stoneTrimMat, { walkableTop: false });
    addBox('am_wall_s', 0, 0, boundZ, boundX * 2 + 1.5, 4.4, 1.2, stoneTrimMat, { walkableTop: false });
    addBox('am_wall_w', -boundX, 0, 0, 1.2, 4.4, boundZ * 2, stoneTrimMat, { walkableTop: false });
    addBox('am_wall_e', boundX, 0, 0, 1.2, 4.4, boundZ * 2, stoneTrimMat, { walkableTop: false });

    // Central Grand Abandoned Mansion: W = 28m (x in [-14, +14]), D = 34m (z in [-17, +17])
    const W = 28.0;
    const D = 34.0;
    const floor1Y = 0.3;
    const storyH = 3.7;
    const floor2Y = floor1Y + storyH;
    const wallT = 0.48;

    // Marble Foundation Plinth + Checkered Foyer Floor
    addBox('am_plinth', 0, 0, 0, W + 0.8, floor1Y, D + 0.8, marbleMat, {
      walkableTop: true,
      stepClimbable: true,
      castShadow: false,
    });

    // Corner Stone Quoins & Pilasters
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(`am_quoin_${sx}_${sz}`, sx * (W * 0.5), floor1Y, sz * (D * 0.5), 0.72, storyH * 2, 0.72, stoneTrimMat, {
          noCollider: true,
          blocksBullets: false,
          castShadow: false,
        });
      }
    }

    // Horizontal Belting Cornice between 1st & 2nd floor
    addBox('am_belt', 0, floor2Y - 0.16, 0, W + 0.56, 0.24, D + 0.56, stoneTrimMat, {
      noCollider: true,
      blocksBullets: false,
      castShadow: false,
    });

    // === TWO GRAND DOORS ON BOTH SIDES (West facing Alpha, East facing Bravo) ===
    // West Wall (x = -14): 2 Wide Hinged Doors at z = -8.0 & z = +8.0 + central & flanking windows
    addSegmentedWallDetailed('am_w1', -W * 0.5, 0, D, 'z', floor1Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -13.2, width: 2.4, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: -8.0, width: 2.4, sillH: 0, topH: 2.7, isWindow: false },
      { offset: 0, width: 3.0, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.4, sillH: 0, topH: 2.7, isWindow: false },
      { offset: 13.2, width: 2.4, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addInteractiveHingedDoor('am_door_w_n', -W * 0.5, floor1Y, -8.0, 2.4, 2.7, 'z', true);
    addInteractiveHingedDoor('am_door_w_s', -W * 0.5, floor1Y, 8.0, 2.4, 2.7, 'z', true);

    // East Wall (x = +14): 2 Matching Grand Hinged Doors at z = -8.0 & z = +8.0
    addSegmentedWallDetailed('am_e1', W * 0.5, 0, D, 'z', floor1Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -13.2, width: 2.4, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: -8.0, width: 2.4, sillH: 0, topH: 2.7, isWindow: false },
      { offset: 0, width: 3.0, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.4, sillH: 0, topH: 2.7, isWindow: false },
      { offset: 13.2, width: 2.4, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addInteractiveHingedDoor('am_door_e_n', W * 0.5, floor1Y, -8.0, 2.4, 2.7, 'z', true);
    addInteractiveHingedDoor('am_door_e_s', W * 0.5, floor1Y, 8.0, 2.4, 2.7, 'z', true);

    // Columned Grand Portico Porches & Walkable Steps in front of all 4 Main Doors (2 on West, 2 on East)
    for (const sideX of [-1, 1]) {
      for (const doorZ of [-8.0, 8.0]) {
        const px = sideX * (W * 0.5 + 1.45);
        addBox(`am_porch_${sideX}_${doorZ}`, px, 0, doorZ, 2.6, floor1Y, 4.4, marbleMat, {
          walkableTop: true,
          stepClimbable: true,
        });
        addBox(`am_porch_rf_${sideX}_${doorZ}`, px, floor2Y - 0.14, doorZ, 2.8, 0.24, 4.8, stoneTrimMat, {
          walkableTop: true,
        });
        for (const czOff of [-1.8, 1.8]) {
          addBox(
            `am_pcol_${sideX}_${doorZ}_${czOff}`,
            sideX * (W * 0.5 + 2.45),
            floor1Y,
            doorZ + czOff,
            0.38,
            storyH - 0.14,
            0.38,
            stoneTrimMat,
            { walkableTop: false },
          );
        }
      }
    }

    // North & South Side Flank Doors & Windows (allowing flank entries from courtyard side lanes!)
    addSegmentedWallDetailed('am_n1', 0, -D * 0.5, W, 'x', floor1Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -8.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 0, width: 2.4, sillH: 0, topH: 2.65, isWindow: false },
      { offset: 8.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addSegmentedWallDetailed('am_s1', 0, D * 0.5, W, 'x', floor1Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -8.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 0, width: 2.4, sillH: 0, topH: 2.65, isWindow: false },
      { offset: 8.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);

    // === MANSION INTERIOR ROOMS, PARTITIONS, HIDING SPOTS & CRATES (Ground Floor) ===
    // Partition walls separating Grand Foyer (z in [-5.8, +5.8]) from North Library/Parlor & South Dining/Kitchen
    addSegmentedWallDetailed('am_part_n', 0, -5.8, W - 0.6, 'x', floor1Y, storyH, 0.36, stuccoMat, darkWalnutMat, null, [
      { offset: -7.5, width: 2.8, sillH: 0, topH: 2.75, isWindow: false },
      { offset: 0, width: 3.4, sillH: 0, topH: 2.85, isWindow: false },
      { offset: 7.5, width: 2.8, sillH: 0, topH: 2.75, isWindow: false },
    ]);
    addSegmentedWallDetailed('am_part_s', 0, 5.8, W - 0.6, 'x', floor1Y, storyH, 0.36, stuccoMat, darkWalnutMat, null, [
      { offset: -7.5, width: 2.8, sillH: 0, topH: 2.75, isWindow: false },
      { offset: 0, width: 3.4, sillH: 0, topH: 2.85, isWindow: false },
      { offset: 7.5, width: 2.8, sillH: 0, topH: 2.75, isWindow: false },
    ]);
    // Sub-room dividers in North & South wings (creating 4 distinct interior side rooms + central hall = 5 rooms!)
    addSegmentedWallDetailed('am_div_nw', 0, -11.4, 11.2, 'z', floor1Y, storyH, 0.34, stuccoMat, darkWalnutMat, null, [
      { offset: 0, width: 3.0, sillH: 0, topH: 2.75, isWindow: false },
    ]);
    addSegmentedWallDetailed('am_div_sw', 0, 11.4, 11.2, 'z', floor1Y, storyH, 0.34, stuccoMat, darkWalnutMat, null, [
      { offset: 0, width: 3.0, sillH: 0, topH: 2.75, isWindow: false },
    ]);

    // 4 Grand Foyer Marble Columns (tactical pillar peek cover!)
    for (const cx of [-4.2, 4.2]) {
      for (const cz of [-2.8, 2.8]) {
        addBox(`am_fcol_${cx}_${cz}`, cx, floor1Y, cz, 0.85, storyH * 2, 0.85, stoneTrimMat, { walkableTop: false });
      }
    }

    // Interior Furniture, Hiding Spots & Stacked Crates inside the Mansion Rooms:
    // North-West Study Room: Tall bookshelves (hiding alcove) + wooden crates
    addBox('am_shelf_nw1', -9.8, floor1Y, -14.8, 3.6, 2.45, 0.72, darkWalnutMat, { walkableTop: false });
    addBox('am_shelf_nw2', -5.2, floor1Y, -11.5, 0.72, 2.45, 3.2, darkWalnutMat, { walkableTop: false });
    addWoodCrateStack('am_in_cr_nw', -10.8, floor1Y, -10.5, kit, true);

    // North-East Parlor Room: Overturned velvet divans + wooden crate cover
    addBox('am_sofa_ne1', 7.5, floor1Y, -11.5, 2.8, 1.08, 1.25, velvetMat, { walkableTop: true, stepClimbable: false });
    addBox('am_sofa_ne2', 11.2, floor1Y, -14.2, 1.25, 1.08, 2.8, velvetMat, { walkableTop: true, stepClimbable: false });
    addWoodCrate('am_in_cr_ne', 5.0, floor1Y, -14.5, 1.6, 1.35, 1.6, kit);

    // South-West Banquet Dining Room: Long mahogany dining table + corner crates
    addBox('am_table_sw', -7.2, floor1Y, 11.4, 4.2, 1.05, 1.65, darkWalnutMat, { walkableTop: true });
    addWoodCrateStack('am_in_cr_sw', -11.2, floor1Y, 14.5, kit, false);

    // South-East Kitchen & Storage Pantry: Stone kitchen island + stacked crates (great hiding nook!)
    addBox('am_island_se', 7.4, floor1Y, 11.4, 3.8, 1.15, 1.45, stoneTrimMat, { walkableTop: true });
    addWoodCrateStack('am_in_cr_se', 11.0, floor1Y, 14.2, kit, true);

    // Central Foyer Cover Crates
    addWoodCrate('am_foyer_cr1', -2.0, floor1Y, 0, 1.45, 1.25, 1.45, kit);
    addWoodCrate('am_foyer_cr2', 2.0, floor1Y, 0, 1.45, 1.25, 1.45, kit);

    // === SECOND FLOOR GALLERY, STAIRCASES & UPPER ROOMS ===
    // 2nd Floor slabs leaving a grand central atrium stairwell opening (x in [-4.5, +4.5], z in [-5.5, +5.5])
    addBox('am_f2_n', 0, floor2Y - 0.24, -11.4, W - 0.3, 0.24, 11.0, darkWalnutMat, { walkableTop: true });
    addBox('am_f2_s', 0, floor2Y - 0.24, 11.4, W - 0.3, 0.24, 11.0, darkWalnutMat, { walkableTop: true });
    addBox('am_f2_w', -9.4, floor2Y - 0.24, 0, 9.0, 0.24, 11.8, darkWalnutMat, { walkableTop: true });
    addBox('am_f2_e', 9.4, floor2Y - 0.24, 0, 9.0, 0.24, 11.8, darkWalnutMat, { walkableTop: true });

    // Dual Walkable Grand Staircases rising from Foyer center toward West & East 2nd Floor landings!
    const mSteps = 14;
    const mStepRise = (floor2Y - floor1Y) / mSteps;
    const mRun = 4.6;
    const mStepLen = mRun / mSteps;
    for (let s = 0; s < mSteps; s++) {
      const topY = floor1Y + (s + 1) * mStepRise;
      // West-ascending flight (north side of foyer x from -0.4 to -5.0)
      addBox(`am_st_w_${s}`, -0.5 - (s + 0.5) * mStepLen, floor1Y, -2.1, mStepLen + 0.06, topY - floor1Y, 2.3, stairMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });
      // East-ascending flight (south side of foyer x from +0.4 to +5.0)
      addBox(`am_st_e_${s}`, 0.5 + (s + 0.5) * mStepLen, floor1Y, 2.1, mStepLen + 0.06, topY - floor1Y, 2.3, stairMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });
    }
    // Mezzanine guardrails around atrium opening
    addBox('am_gal_rail_n', 0, floor2Y, -5.75, 9.2, 0.95, 0.18, darkWalnutMat, { walkableTop: false });
    addBox('am_gal_rail_s', 0, floor2Y, 5.75, 9.2, 0.95, 0.18, darkWalnutMat, { walkableTop: false });

    // 2nd Floor Exterior Walls with open balcony doors & wide windows
    addSegmentedWallDetailed('am_w2', -W * 0.5, 0, D, 'z', floor2Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -13.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: -8.0, width: 2.3, sillH: 0, topH: 2.6, isWindow: false },
      { offset: 0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.3, sillH: 0, topH: 2.6, isWindow: false },
      { offset: 13.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addSegmentedWallDetailed('am_e2', W * 0.5, 0, D, 'z', floor2Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -13.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: -8.0, width: 2.3, sillH: 0, topH: 2.6, isWindow: false },
      { offset: 0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.3, sillH: 0, topH: 2.6, isWindow: false },
      { offset: 13.0, width: 2.6, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addSegmentedWallDetailed('am_n2', 0, -D * 0.5, W, 'x', floor2Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -8.0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);
    addSegmentedWallDetailed('am_s2', 0, D * 0.5, W, 'x', floor2Y, storyH, wallT, stuccoMat, stoneTrimMat, kit.shutterDarkMat, [
      { offset: -8.0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
      { offset: 8.0, width: 2.8, sillH: 0.9, topH: 2.55, isWindow: true },
    ]);

    // Upper Porch Balcony Railings above all 4 Porticos
    for (const sideX of [-1, 1]) {
      for (const doorZ of [-8.0, 8.0]) {
        const bx = sideX * (W * 0.5 + 1.45);
        addBox(`am_ubalc_out_${sideX}_${doorZ}`, sideX * (W * 0.5 + 2.75), floor2Y, doorZ, 0.2, 0.96, 4.8, stoneTrimMat, { walkableTop: false });
        addBox(`am_ubalc_n_${sideX}_${doorZ}`, bx, floor2Y, doorZ - 2.3, 2.8, 0.96, 0.2, stoneTrimMat, { walkableTop: false });
        addBox(`am_ubalc_s_${sideX}_${doorZ}`, bx, floor2Y, doorZ + 2.3, 2.8, 0.96, 0.2, stoneTrimMat, { walkableTop: false });
      }
    }
    // 2nd Floor Cover Crates
    addWoodCrate('am_f2_cr1', -9.2, floor2Y, -11.0, 1.5, 1.25, 1.5, kit);
    addWoodCrate('am_f2_cr2', 9.2, floor2Y, 11.0, 1.5, 1.25, 1.5, kit);

    // Mansion Sloped Gabled Terracotta Roof + Dual Brick Chimneys
    const roofBaseY = floor2Y + storyH;
    const roofPeakH = 3.2;
    const halfSpanX = W * 0.5 + 1.1;
    const slopeLen = Math.hypot(halfSpanX, roofPeakH);
    const slopeAng = Math.atan2(roofPeakH, halfSpanX);
    for (const side of [-1, 1]) {
      const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.26, D + 1.8);
      enqueueStaticGeo(slopeGeo, side * (halfSpanX * 0.5 - 0.14), roofBaseY + roofPeakH * 0.5 + 0.04, 0, 0, 0, -side * slopeAng, roofMat, true, true, true);
    }
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-W * 0.5, 0);
    gableShape.lineTo(W * 0.5, 0);
    gableShape.lineTo(0, roofPeakH);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.42, bevelEnabled: false });
    for (const sz of [-1, 1]) {
      enqueueStaticGeo(gableGeo, 0, roofBaseY, sz * (D * 0.5) - 0.21, 0, 0, 0, stuccoMat, true, true, true);
    }
    addBox('am_chim_n', -4.5, roofBaseY + 1.1, -10.5, 1.2, 3.2, 1.2, stoneTrimMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('am_chim_s', 4.5, roofBaseY + 1.1, 10.5, 1.2, 3.2, 1.2, stoneTrimMat, { noCollider: true, blocksBullets: false, castShadow: false });

    // === ESTATE COURTYARD COVER: Stone Garden Walls, Broken Fountains, Gazebos & Wooden Crates ===
    // Low stone courtyard walls in front of Alpha (-28) and Bravo (+28) approaches
    addBox('am_yw_w1', -27, 0, -13, 1.1, 1.45, 7.5, stoneTrimMat);
    addBox('am_yw_w2', -27, 0, 13, 1.1, 1.45, 7.5, stoneTrimMat);
    addBox('am_yw_e1', 27, 0, -13, 1.1, 1.45, 7.5, stoneTrimMat);
    addBox('am_yw_e2', 27, 0, 13, 1.1, 1.45, 7.5, stoneTrimMat);
    // Dry Courtyard Stone Fountains along X = ±33, Z = 0
    for (const fx of [-33, 33]) {
      addBox(`am_fnt_b_${fx}`, fx, 0, 0, 5.2, 0.72, 5.2, stoneTrimMat, { walkableTop: true, stepClimbable: true });
      addBox(`am_fnt_p_${fx}`, fx, 0.72, 0, 1.4, 1.65, 1.4, stoneTrimMat, { walkableTop: false });
    }
    // North & South Exterior Courtyard Flank Lanes (with wooden crates & iron-fenced garden pavilions)
    addWoodCrateStack('am_yard_wc1', -22, 0, -28, kit, true);
    addWoodCrateStack('am_yard_wc2', 22, 0, -28, kit, true);
    addWoodCrateStack('am_yard_wc3', -22, 0, 28, kit, true);
    addWoodCrateStack('am_yard_wc4', 22, 0, 28, kit, true);
    addWoodCrateStack('am_yard_wc5', -35, 0, -20, kit, false);
    addWoodCrateStack('am_yard_wc6', 35, 0, 20, kit, false);

    // North & South Garden Gazebos (tactical flank cover)
    for (const gz of [-30, 30]) {
      addBox(`am_gaz_f_${gz}`, 0, 0, gz, 7.2, 0.25, 7.2, marbleMat, { walkableTop: true, stepClimbable: true });
      addBox(`am_gaz_rf_${gz}`, 0, 3.2, gz, 7.8, 0.26, 7.8, roofMat, { walkableTop: true });
      for (const sx of [-3.1, 3.1]) {
        for (const sz of [-3.1, 3.1]) {
          addBox(`am_gaz_c_${gz}_${sx}_${sz}`, sx, 0.25, gz + sz, 0.42, 2.95, 0.42, wroughtIronMat);
        }
      }
    }

    addPerimeterTrees(54, 48, 64, '#365e33');
  } else if (mapId === 'clock_tower') {
    // CLOCK TOWER CS ("برج الساعة - كلاش سكواد") — Iconic Clash Squad Plaza: Central 3-story Clock Tower + Flanking 2-Story Townhouses & Cobblestone Courtyard
    const kit = makeSharedPropsKit();

    const cobbleTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#5e6268';
          ctx.fillRect(0, 0, s, s);
          const rows = 8;
          const cols = 6;
          const rh = s / rows;
          const cw = s / cols;
          for (let r = 0; r < rows; r++) {
            const off = r % 2 === 0 ? 0 : cw * 0.5;
            for (let c = -1; c <= cols; c++) {
              const v = 86 + ((hash2(r * 13 + c, 9) * 28) | 0);
              ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
              ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
            }
          }
        },
        24,
        20,
        maxAniso,
        256,
      ),
    );
    const townStuccoTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#dfd7c8';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#cbbca5';
          for (let y = 0; y < s; y += 32) ctx.fillRect(0, y, s, 2);
        },
        4,
        2,
        maxAniso,
      ),
    );
    const clockFaceTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 10;
          ctx.stroke();
          // Clock hands
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(s / 2, s / 2);
          ctx.lineTo(s / 2, s * 0.18);
          ctx.moveTo(s / 2, s / 2);
          ctx.lineTo(s * 0.74, s / 2);
          ctx.stroke();
        },
        1,
        1,
        maxAniso,
        256,
      ),
    );

    const cobbleMat = trackMat(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.88 }));
    const brickMat = trackMat(new THREE.MeshStandardMaterial({ map: makeStoneBrickTex('#8f4c39', '#645952'), roughness: 0.84 }));
    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: makeStoneBrickTex('#9ea4ae', '#676d77'), bumpMap: kit.brickBump, bumpScale: 0.04, roughness: 0.82 }));
    const townStuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: townStuccoTex, bumpMap: kit.stuccoBump, bumpScale: 0.03, roughness: 0.8 }));
    const slateRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: makeRoofShingleTex('#364152', 'rgba(15,20,28,0.65)', 5, 4), bumpMap: makeRoofBumpTex(5, 4), bumpScale: 0.045, roughness: 0.62, metalness: 0.16 }));
    const terraRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: makeRoofShingleTex('#944329', 'rgba(42,16,8,0.58)', 6, 4), bumpMap: makeRoofBumpTex(6, 4), bumpScale: 0.048, roughness: 0.7 }));
    const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#786855', roughness: 0.75 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c4128', roughness: 0.75 }));
    const clockMat = trackMat(new THREE.MeshStandardMaterial({ map: clockFaceTex, emissive: '#926c1d', emissiveIntensity: 0.22, roughness: 0.4 }));

    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(170, 145)), cobbleMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // CS Perimeter Stone Courtyard Walls (X in [-64, +64], Z in [-54, +54])
    addBox('ct_wall_n', 0, 0, -54, 129, 4.6, 1.2, stoneMat, { walkableTop: false });
    addBox('ct_wall_s', 0, 0, 54, 129, 4.6, 1.2, stoneMat, { walkableTop: false });
    addBox('ct_wall_w', -64, 0, 0, 1.2, 4.6, 108, stoneMat, { walkableTop: false });
    addBox('ct_wall_e', 64, 0, 0, 1.2, 4.6, 108, stoneMat, { walkableTop: false });

    // === 1. CENTRAL 3-STORY CLOCK TOWER (10.4 × 10.4m base, 17.5m spire) ===
    const tW = 10.4;
    const tFloor1 = 0.25;
    const tStory = 3.6;
    const tFloor2 = tFloor1 + tStory;
    addBox('ct_t_plinth', 0, 0, 0, tW + 0.6, tFloor1, tW + 0.6, stoneMat, { walkableTop: true, stepClimbable: true });

    // Ground Floor Arched Pass-Throughs on ALL 4 sides (North, South, East, West)
    addSegmentedWallDetailed('ct_t1_n', 0, -tW * 0.5, tW, 'x', tFloor1, tStory, 0.5, brickMat, stoneMat, null, [{ offset: 0, width: 3.2, sillH: 0, topH: 2.8, isWindow: false }]);
    addSegmentedWallDetailed('ct_t1_s', 0, tW * 0.5, tW, 'x', tFloor1, tStory, 0.5, brickMat, stoneMat, null, [{ offset: 0, width: 3.2, sillH: 0, topH: 2.8, isWindow: false }]);
    addSegmentedWallDetailed('ct_t1_w', -tW * 0.5, 0, tW, 'z', tFloor1, tStory, 0.5, brickMat, stoneMat, null, [{ offset: 0, width: 3.2, sillH: 0, topH: 2.8, isWindow: false }]);
    addSegmentedWallDetailed('ct_t1_e', tW * 0.5, 0, tW, 'z', tFloor1, tStory, 0.5, brickMat, stoneMat, null, [{ offset: 0, width: 3.2, sillH: 0, topH: 2.8, isWindow: false }]);

    // 2nd Floor Walkable Observation Gallery + Interior Staircase inside Clock Tower
    addBox('ct_t2_slab_w', -2.6, tFloor2 - 0.24, 0, 4.8, 0.24, tW - 0.3, woodMat, { walkableTop: true });
    addBox('ct_t2_slab_n', 1.8, tFloor2 - 0.24, -2.8, 4.4, 0.24, 4.4, woodMat, { walkableTop: true });
    addBox('ct_t2_slab_s', 1.8, tFloor2 - 0.24, 2.8, 4.4, 0.24, 4.4, woodMat, { walkableTop: true });
    const ctSteps = 12;
    const ctRise = tStory / ctSteps;
    for (let s = 0; s < ctSteps; s++) {
      const sz = -2.2 + ((s + 0.5) / ctSteps) * 4.4;
      addBox(`ct_t_st_${s}`, 2.5, tFloor1, sz, 2.2, (s + 1) * ctRise, 0.4, stairMat, {
        walkableTop: true,
        stepClimbable: true,
        castShadow: false,
      });
    }

    addSegmentedWallDetailed('ct_t2_n', 0, -tW * 0.5, tW, 'x', tFloor2, tStory, 0.48, brickMat, stoneMat, null, [{ offset: 0, width: 3.0, sillH: 0.9, topH: 2.6, isWindow: true }]);
    addSegmentedWallDetailed('ct_t2_s', 0, tW * 0.5, tW, 'x', tFloor2, tStory, 0.48, brickMat, stoneMat, null, [{ offset: 0, width: 3.0, sillH: 0.9, topH: 2.6, isWindow: true }]);
    addSegmentedWallDetailed('ct_t2_w', -tW * 0.5, 0, tW, 'z', tFloor2, tStory, 0.48, brickMat, stoneMat, null, [{ offset: 0, width: 3.0, sillH: 0.9, topH: 2.6, isWindow: true }]);
    addSegmentedWallDetailed('ct_t2_e', tW * 0.5, 0, tW, 'z', tFloor2, tStory, 0.48, brickMat, stoneMat, null, [{ offset: 0, width: 3.0, sillH: 0.9, topH: 2.6, isWindow: true }]);

    // 3rd Tier Belfry + 4 Glowing Golden Clock Dials + Steep Slate Pyramid Spire
    const belfryY = tFloor2 + tStory;
    addBox('ct_belfry', 0, belfryY, 0, 7.6, 5.2, 7.6, brickMat, { walkableTop: false });
    addBox('ct_belfry_trim', 0, belfryY - 0.12, 0, 11.0, 0.28, 11.0, stoneMat, { noCollider: true, blocksBullets: false, castShadow: false });
    // 4 Clock Dials (North, South, East, West faces)
    addBox('ct_clk_n', 0, belfryY + 1.4, -3.86, 2.8, 2.8, 0.12, clockMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('ct_clk_s', 0, belfryY + 1.4, 3.86, 2.8, 2.8, 0.12, clockMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('ct_clk_w', -3.86, belfryY + 1.4, 0, 0.12, 2.8, 2.8, clockMat, { noCollider: true, blocksBullets: false, castShadow: false });
    addBox('ct_clk_e', 3.86, belfryY + 1.4, 0, 0.12, 2.8, 2.8, clockMat, { noCollider: true, blocksBullets: false, castShadow: false });
    // Steep Pyramid Roof Spire
    const spireGeo = new THREE.ConeGeometry(5.8, 6.6, 4);
    spireGeo.rotateY(Math.PI * 0.25);
    enqueueStaticGeo(spireGeo, 0, belfryY + 5.2 + 3.3, 0, 0, 0, 0, slateRoofMat, true, true, true);

    // === 2. FLANKING 2-STORY CLASH SQUAD TOWNHOUSES (North Lane z = -25, South Lane z = +25) ===
    const addTownhouse = (id: string, cx: number, cz: number, faceDir: 1 | -1) => {
      const W = 18.0;
      const D = 10.0;
      const fy = 0.24;
      const sh = 3.2;
      const f2y = fy + sh;
      addBox(`${id}_pl`, cx, 0, cz, W + 0.5, fy, D + 0.5, stoneMat, { walkableTop: true, stepClimbable: true });

      const frontZ = cz + faceDir * (D * 0.5);
      const backZ = cz - faceDir * (D * 0.5);
      addSegmentedWallDetailed(`${id}_f1`, cx, frontZ, W, 'x', fy, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: -5.2, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
        { offset: 0, width: 2.4, sillH: 0, topH: 2.55, isWindow: false },
        { offset: 5.2, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_b1`, cx, backZ, W, 'x', fy, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: -4.8, width: 2.4, sillH: 0, topH: 2.55, isWindow: false },
        { offset: 4.8, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_w1`, cx - W * 0.5, cz, D, 'z', fy, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_e1`, cx + W * 0.5, cz, D, 'z', fy, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);

      // 2nd Floor Slab & Interior Staircase
      addBox(`${id}_f2_l`, cx - 3.6, f2y - 0.24, cz, 10.6, 0.24, D - 0.2, woodMat, { walkableTop: true });
      addBox(`${id}_f2_r`, cx + 5.2, f2y - 0.24, cz + faceDir * 1.4, 7.2, 0.24, D - 3.0, woodMat, { walkableTop: true });
      for (let s = 0; s < 11; s++) {
        const sx = cx + 2.2 + (s + 0.5) * 0.44;
        addBox(`${id}_st_${s}`, sx, fy, cz - faceDir * 3.2, 0.48, ((s + 1) / 11) * sh, 2.2, stairMat, {
          walkableTop: true,
          stepClimbable: true,
          castShadow: false,
        });
      }

      addSegmentedWallDetailed(`${id}_f2`, cx, frontZ, W, 'x', f2y, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: -5.0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
        { offset: 0, width: 2.4, sillH: 0, topH: 2.5, isWindow: false },
        { offset: 5.0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_b2`, cx, backZ, W, 'x', f2y, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: -4.5, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
        { offset: 4.5, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_w2`, cx - W * 0.5, cz, D, 'z', f2y, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_e2`, cx + W * 0.5, cz, D, 'z', f2y, sh, 0.42, townStuccoMat, stoneMat, kit.shutterDarkMat, [
        { offset: 0, width: 2.6, sillH: 0.92, topH: 2.38, isWindow: true },
      ]);

      // Front Sniper Balcony
      const bz = frontZ + faceDir * 1.15;
      addBox(`${id}_bal`, cx, f2y - 0.2, bz, 6.4, 0.2, 2.2, woodMat, { walkableTop: true });
      addBox(`${id}_bal_r`, cx, f2y, bz + faceDir * 1.0, 6.4, 0.95, 0.18, stoneMat, { walkableTop: false });

      // Pitched Terracotta Roof
      const rY = f2y + sh;
      const rPeak = 2.2;
      const halfD = D * 0.5 + 0.85;
      const slLen = Math.hypot(halfD, rPeak);
      const slAng = Math.atan2(rPeak, halfD);
      for (const sd of [-1, 1]) {
        enqueueStaticGeo(new THREE.BoxGeometry(W + 1.4, 0.22, slLen), cx, rY + rPeak * 0.5, cz + sd * (halfD * 0.5 - 0.12), sd * slAng, 0, 0, terraRoofMat, true, true, true);
      }
    };

    addTownhouse('ct_th_n', 0, -25, 1);
    addTownhouse('ct_th_s', 0, 25, -1);

    // Courtyard Cover: Cobblestone Fountain Walls, Wooden Crate Stacks, Jersey Barriers & Flanking Containers
    addWoodCrateStack('ct_wc_1', -18, 0, -10, kit, true);
    addWoodCrateStack('ct_wc_2', 18, 0, 10, kit, true);
    addWoodCrateStack('ct_wc_3', -18, 0, 10, kit, false);
    addWoodCrateStack('ct_wc_4', 18, 0, -10, kit, false);
    addShippingContainer('ct_c_w', -32, 0, 0, 'z', 1, kit);
    addShippingContainer('ct_c_e', 32, 0, 0, 'z', 0, kit);
    addConcreteJerseyBarrier('ct_jb_w1', -26, 0, -18, 'x', 5.2, stoneMat, brickMat);
    addConcreteJerseyBarrier('ct_jb_e1', 26, 0, 18, 'x', 5.2, stoneMat, brickMat);
    addConcreteJerseyBarrier('ct_jb_w2', -26, 0, 18, 'x', 5.2, stoneMat, brickMat);
    addConcreteJerseyBarrier('ct_jb_e2', 26, 0, -18, 'x', 5.2, stoneMat, brickMat);

    addPerimeterTrees(38, 56, 68, '#3d6338');
  } else if (mapId === 'cs_mill') {
    // INDUSTRIAL MILL CS ("طاحونة الحاويات - كلاش سكواد") — Twin Steel Mill Warehouses, Suspended Catwalk Bridges, Shipping Container Maze & Wooden Crates
    const kit = makeSharedPropsKit();

    const concreteYardTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#505864';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(30,36,46,0.45)';
          ctx.lineWidth = 4;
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
          // Yellow industrial safety hazard line stripe
          ctx.fillStyle = 'rgba(234,179,8,0.32)';
          ctx.fillRect(0, s - 10, s, 8);
        },
        18,
        14,
        maxAniso,
        256,
      ),
    );
    const steelWallTex = makeCorrugatedContainerTex('#526071', 'rgba(26,34,46,0.5)', 'rgba(195,212,232,0.18)');
    const yardMat = trackMat(new THREE.MeshStandardMaterial({ map: concreteYardTex, roughness: 0.82 }));
    const millWallMat = trackMat(new THREE.MeshStandardMaterial({ map: steelWallTex, roughness: 0.52, metalness: 0.46 }));
    const millRoofMat = trackMat(new THREE.MeshStandardMaterial({ map: steelWallTex, color: '#334155', roughness: 0.45, metalness: 0.55 }));
    const steelDeckMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 0.56, metalness: 0.5 }));
    const steelBeamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.68 }));
    const yellowTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.48, metalness: 0.25 }));

    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(180, 145)), yardMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Industrial Yard Perimeter Walls (X in [-68, +68], Z in [-54, +54])
    addBox('cm_wall_n', 0, 0, -54, 137, 5.2, 1.2, millWallMat, { walkableTop: false });
    addBox('cm_wall_s', 0, 0, 54, 137, 5.2, 1.2, millWallMat, { walkableTop: false });
    addBox('cm_wall_w', -68, 0, 0, 1.2, 5.2, 108, millWallMat, { walkableTop: false });
    addBox('cm_wall_e', 68, 0, 0, 1.2, 5.2, 108, millWallMat, { walkableTop: false });

    // Twin Steel Mill Warehouses on North (z = -24) and South (z = +24)
    const addMillWarehouse = (id: string, cx: number, cz: number, catwalkFace: 1 | -1) => {
      const W = 32.0;
      const D = 14.0;
      const fy = 0.3;
      const eaveH = 7.4;
      addBox(`${id}_dock`, cx, 0, cz, W + 0.8, fy, D + 0.8, steelDeckMat, { walkableTop: true, stepClimbable: true });

      const frontZ = cz + catwalkFace * (D * 0.5);
      const backZ = cz - catwalkFace * (D * 0.5);
      addSegmentedWallDetailed(`${id}_f`, cx, frontZ, W, 'x', fy, eaveH, 0.44, millWallMat, steelBeamMat, null, [
        { offset: -9.5, width: 3.4, sillH: 0, topH: 3.3, isWindow: false },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.6, isWindow: false },
        { offset: 9.5, width: 3.4, sillH: 0, topH: 3.3, isWindow: false },
      ]);
      addSegmentedWallDetailed(`${id}_b`, cx, backZ, W, 'x', fy, eaveH, 0.44, millWallMat, steelBeamMat, null, [
        { offset: -9.5, width: 3.2, sillH: 1.0, topH: 2.6, isWindow: true },
        { offset: 0, width: 4.4, sillH: 0, topH: 3.6, isWindow: false },
        { offset: 9.5, width: 3.2, sillH: 1.0, topH: 2.6, isWindow: true },
      ]);
      addSegmentedWallDetailed(`${id}_w`, cx - W * 0.5, cz, D, 'z', fy, eaveH, 0.44, millWallMat, steelBeamMat, null, [
        { offset: 0, width: 3.4, sillH: 0, topH: 3.4, isWindow: false },
      ]);
      addSegmentedWallDetailed(`${id}_e`, cx + W * 0.5, cz, D, 'z', fy, eaveH, 0.44, millWallMat, steelBeamMat, null, [
        { offset: 0, width: 3.4, sillH: 0, topH: 3.4, isWindow: false },
      ]);

      // Exterior Elevated Catwalk Balcony (y = 4.2m) & Walkable Steel Ramps on West & East ends
      const catY = 4.2;
      const catZ = frontZ + catwalkFace * 1.9;
      addBox(`${id}_cat`, cx, catY - 0.24, catZ, W + 2.4, 0.24, 3.4, steelDeckMat, { walkableTop: true });
      addBox(`${id}_cat_rail`, cx, catY, catZ + catwalkFace * 1.6, W + 2.4, 0.96, 0.16, yellowTrimMat, { walkableTop: false });

      // Walkable Steel Stairs up to the Catwalk at West & East ends
      const mSteps = 12;
      const mRise = (catY - fy) / mSteps;
      for (let s = 0; s < mSteps; s++) {
        const stepH = (s + 1) * mRise;
        const sxW = cx - W * 0.5 - 6.0 + (s + 0.5) * 0.5;
        const sxE = cx + W * 0.5 + 6.0 - (s + 0.5) * 0.5;
        addBox(`${id}_sw_${s}`, sxW, fy, catZ, 0.54, stepH, 2.8, steelDeckMat, { walkableTop: true, stepClimbable: true, castShadow: false });
        addBox(`${id}_se_${s}`, sxE, fy, catZ, 0.54, stepH, 2.8, steelDeckMat, { walkableTop: true, stepClimbable: true, castShadow: false });
      }

      // Pitched Steel Mill Roof
      const rY = fy + eaveH;
      const rPeak = 2.6;
      const halfD = D * 0.5 + 0.9;
      const slLen = Math.hypot(halfD, rPeak);
      const slAng = Math.atan2(rPeak, halfD);
      for (const sd of [-1, 1]) {
        enqueueStaticGeo(new THREE.BoxGeometry(W + 1.4, 0.26, slLen), cx, rY + rPeak * 0.5, cz + sd * (halfD * 0.5 - 0.12), sd * slAng, 0, 0, millRoofMat, true, true, true);
      }
      // Interior crate cover
      addWoodCrateStack(`${id}_in_wc1`, cx - 6.5, fy, cz, kit, false);
      addWoodCrateStack(`${id}_in_wc2`, cx + 6.5, fy, cz, kit, false);
    };

    addMillWarehouse('cm_wh_n', 0, -25, 1);
    addMillWarehouse('cm_wh_s', 0, 25, -1);

    // Suspended Overhead Cross-Catwalk Bridge connecting North & South Mill Catwalks!
    addBox('cm_cross_bridge', 0, 4.2 - 0.24, 0, 3.8, 0.24, 30.8, steelDeckMat, { walkableTop: true });
    addBox('cm_cb_rail_w', -1.8, 4.2, 0, 0.16, 0.92, 30.8, yellowTrimMat, { walkableTop: false });
    addBox('cm_cb_rail_e', 1.8, 4.2, 0, 0.16, 0.92, 30.8, yellowTrimMat, { walkableTop: false });

    // Multi-Color Shipping Container Maze & Banded Wooden Cargo Crates across Central Mill Yard
    addShippingContainer('cm_c1', -24, 0, -4, 'z', 0, kit);
    addShippingContainer('cm_c2', -24, 0, 7, 'z', 1, kit);
    addShippingContainer('cm_c3', -12, 0, 0, 'x', 2, kit);
    addShippingContainer('cm_c4', -12, 2.75, 0, 'x', 3, kit); // double stack!
    addShippingContainer('cm_c5', 12, 0, 0, 'x', 0, kit);
    addShippingContainer('cm_c6', 12, 2.75, 0, 'x', 1, kit); // double stack!
    addShippingContainer('cm_c7', 24, 0, -7, 'z', 2, kit);
    addShippingContainer('cm_c8', 24, 0, 4, 'z', 0, kit);
    addShippingContainer('cm_c9', -36, 0, -14, 'x', 1, kit);
    addShippingContainer('cm_c10', 36, 0, 14, 'x', 3, kit);
    addShippingContainer('cm_c11', -36, 0, 14, 'x', 2, kit);
    addShippingContainer('cm_c12', 36, 0, -14, 'x', 0, kit);

    addWoodCrateStack('cm_wc1', -5, 0, -9, kit, true);
    addWoodCrateStack('cm_wc2', 5, 0, 9, kit, true);
    addWoodCrateStack('cm_wc3', -32, 0, 0, kit, false);
    addWoodCrateStack('cm_wc4', 32, 0, 0, kit, false);
    addConcreteJerseyBarrier('cm_jb1', -44, 0, -8, 'z', 5.2, steelDeckMat, yellowTrimMat);
    addConcreteJerseyBarrier('cm_jb2', 44, 0, 8, 'z', 5.2, steelDeckMat, yellowTrimMat);

    addPerimeterTrees(34, 62, 74, '#364f40');
  } else if (mapId === 'tower_room') {
    // SNIPER CITADEL ("قلعة القناصة") — Expanded 116×116m Multi-Story Concrete/Steel Bastions, Suspended Catwalk Bridges, Shipping Containers & Ramparts
    const kit = makeSharedPropsKit();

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
        22,
        22,
        maxAniso,
      ),
    );
    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(240, 240)),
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
          for (let i = 0; i < 650; i++) {
            const px = (hash2(i, 3) * s) | 0;
            const py = (hash2(i, 11) * s) | 0;
            const r = 4 + ((hash2(i, 23) * 14) | 0);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(110,120,138,0.09)' : 'rgba(28,32,40,0.12)';
            ctx.fillRect(px, py, r, r);
          }
          const step = s / 2;
          for (let y = 0; y < s; y += step) {
            for (let x = 0; x < s; x += step) {
              ctx.strokeStyle = 'rgba(22, 26, 34, 0.55)';
              ctx.lineWidth = 5;
              ctx.strokeRect(x + 2.5, y + 2.5, step - 5, step - 5);
              ctx.strokeStyle = 'rgba(165, 178, 198, 0.22)';
              ctx.lineWidth = 2;
              ctx.strokeRect(x + 6, y + 6, step - 12, step - 12);
            }
          }
        },
        2,
        2,
        maxAniso,
        512,
      ),
    );
    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: towerPanelTex, color: '#b8c0ce', roughness: 0.68, metalness: 0.14 }));
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.44, metalness: 0.66 }));
    const goldTrim = trackMat(new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.28, metalness: 0.78 }));

    // Perimeter Fortress Rampart Walls (X,Z in [-58, +58])
    addBox('tr_pw_n', 0, 0, -58, 117, 4.5, 1.4, stoneMat, { walkableTop: false });
    addBox('tr_pw_s', 0, 0, 58, 117, 4.5, 1.4, stoneMat, { walkableTop: false });
    addBox('tr_pw_w', -58, 0, 0, 1.4, 4.5, 116, stoneMat, { walkableTop: false });
    addBox('tr_pw_e', 58, 0, 0, 1.4, 4.5, 116, stoneMat, { walkableTop: false });

    // 3 Massive Multi-Tier Bastion Towers (x = -20, 0, +20)
    const addBastionTower = (id: string, cx: number, cz: number, towerW: number, deckY: number, upperCrownH: number) => {
      addBox(`${id}_base`, cx, 0, cz, towerW, deckY, towerW, stoneMat, { walkableTop: true });
      addBox(`${id}_trim`, cx, deckY, cz, towerW + 0.4, 0.24, towerW + 0.4, goldTrim, { noCollider: true, blocksBullets: false, castShadow: false });
      // Corner steel sniper observation posts + overhead canopy roof
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(`${id}_p_${sx}_${sz}`, cx + sx * (towerW * 0.5 - 0.3), deckY, cz + sz * (towerW * 0.5 - 0.3), 0.56, upperCrownH, 0.56, steelMat);
        }
      }
      addBox(`${id}_canopy`, cx, deckY + upperCrownH, cz, towerW + 0.9, 0.32, towerW + 0.9, steelMat, { walkableTop: true });
      // Waist crenellated parapet around top deck (leaving bridge sides clear)
      addBox(`${id}_par_n`, cx, deckY, cz - towerW * 0.5 + 0.16, towerW - 1.2, 0.95, 0.28, stoneMat, { walkableTop: false });
      addBox(`${id}_par_s`, cx, deckY, cz + towerW * 0.5 - 0.16, towerW - 1.2, 0.95, 0.28, stoneMat, { walkableTop: false });
    };

    addBastionTower('tr_t_c', 0, 0, 9.2, 4.2, 4.4);
    addBastionTower('tr_t_l', -20, 0, 7.6, 4.2, 3.8);
    addBastionTower('tr_t_r', 20, 0, 7.6, 4.2, 3.8);

    // Suspended Catwalk Bridges with Steel Guardrails connecting all 3 Bastion Towers
    addBox('tr_br_l', -10.4, 3.85, 0, 11.6, 0.35, 3.4, steelMat, { walkableTop: true });
    addBox('tr_br_r', 10.4, 3.85, 0, 11.6, 0.35, 3.4, steelMat, { walkableTop: true });
    for (const bx of [-10.4, 10.4]) {
      addBox(`tr_br_rn_${bx}`, bx, 4.2, -1.62, 11.6, 0.88, 0.16, goldTrim, { walkableTop: false });
      addBox(`tr_br_rs_${bx}`, bx, 4.2, 1.62, 11.6, 0.88, 0.16, goldTrim, { walkableTop: false });
    }

    // Smooth Stepped Staircases ascending Left & Right Bastions
    for (let i = 0; i < 8; i++) {
      addBox(`tr_st_l_${i}`, -20, 0, 4.6 + i * 1.35, 3.4, (8 - i) * 0.525, 1.35, stoneMat, { walkableTop: true, stepClimbable: true });
      addBox(`tr_st_r_${i}`, 20, 0, -4.6 - i * 1.35, 3.4, (8 - i) * 0.525, 1.35, stoneMat, { walkableTop: true, stepClimbable: true });
    }

    // Tactical Courtyard Cover: Stone Ramparts, Military Shipping Containers & Wooden Crates
    addBox('tr_cov_n', 0, 0, -20, 14, 1.85, 1.4, stoneMat);
    addBox('tr_cov_s', 0, 0, 20, 14, 1.85, 1.4, stoneMat);
    addShippingContainer('tr_c_nw', -26, 0, -20, 'x', 2, kit);
    addShippingContainer('tr_c_se', 26, 0, 20, 'x', 2, kit);
    addShippingContainer('tr_c_sw', -26, 0, 20, 'x', 0, kit);
    addShippingContainer('tr_c_ne', 26, 0, -20, 'x', 0, kit);
    addWoodCrateStack('tr_wc1', -10, 0, -14, kit, true);
    addWoodCrateStack('tr_wc2', 10, 0, 14, kit, true);
    addWoodCrateStack('tr_wc3', -10, 0, 14, kit, false);
    addWoodCrateStack('tr_wc4', 10, 0, -14, kit, false);

    addPerimeterTrees(34, 60, 74, '#2d3748');
  } else {
    // TEMPLE RUINS ("معبد الأدغال") — Expanded 120×120m Stepped Stone Pyramid Temple, Carved Arch Pavilions, Columns & Supply Crates
    const kit = makeSharedPropsKit();

    const jungleTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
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
              data[idx] = Math.round(48 + mix * 38);
              data[idx + 1] = Math.round(74 + mix * 52);
              data[idx + 2] = Math.round(40 + mix * 24);
              data[idx + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
          for (let i = 0; i < 42; i++) {
            const px = hash2(i, 7) * s;
            const py = hash2(i, 19) * s;
            const rad = 18 + hash2(i, 31) * 42;
            const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
            if (i % 3 === 0) grad.addColorStop(0, 'rgba(92, 82, 56, 0.24)');
            else if (i % 2 === 0) grad.addColorStop(0, 'rgba(42, 68, 32, 0.28)');
            else grad.addColorStop(0, 'rgba(104, 134, 68, 0.22)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        24,
        24,
        maxAniso,
        512,
      ),
    );
    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(240, 240)),
      trackMat(new THREE.MeshStandardMaterial({ map: jungleTex, roughness: 0.94 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const templeStoneTex = makeStoneBrickTex('#847f71', '#514e45');
    const ruinMat = trackMat(new THREE.MeshStandardMaterial({ map: templeStoneTex, roughness: 0.86 }));
    const mossMat = trackMat(new THREE.MeshStandardMaterial({ map: templeStoneTex, color: '#6b7d5b', roughness: 0.9 }));

    // Central Stepped Temple Pyramid Platform (3 walkable stone tiers up to y = 2.4m with wide stone staircases on all 4 sides)
    addBox('jr_tier1', 0, 0, 0, 22.0, 0.8, 22.0, ruinMat, { walkableTop: true, stepClimbable: true });
    addBox('jr_tier2', 0, 0.8, 0, 15.6, 0.8, 15.6, ruinMat, { walkableTop: true, stepClimbable: true });
    addBox('jr_tier3', 0, 1.6, 0, 9.6, 0.8, 9.6, mossMat, { walkableTop: true, stepClimbable: true });
    // Central Altar & 4 Temple Sanctuary Pillars + Carved Canopy Lintel
    addBox('jr_altar', 0, 2.4, 0, 2.2, 1.05, 2.2, ruinMat, { walkableTop: true });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * 4.2;
        const pz = sz * 4.2;
        addBox(`jr_col_b_${sx}_${sz}`, px, 2.4, pz, 1.45, 0.6, 1.45, ruinMat);
        addBox(`jr_col_s_${sx}_${sz}`, px, 3.0, pz, 1.05, 3.6, 1.05, ruinMat);
        addBox(`jr_col_c_${sx}_${sz}`, px, 6.6, pz, 1.45, 0.5, 1.45, mossMat);
      }
    }
    addBox('jr_arch_n', 0, 7.1, -4.2, 10.2, 0.95, 1.5, mossMat, { blocksBullets: false });
    addBox('jr_arch_s', 0, 7.1, 4.2, 10.2, 0.95, 1.5, mossMat, { blocksBullets: false });

    // Flanking Carved Stone Ruined Arch Pavilions & Supply Crates across the 120×120m Jungle Arena
    const addStoneArch = (id: string, cx: number, cz: number, alongX: boolean) => {
      const off = 3.2;
      addBox(`${id}_p1`, cx - (alongX ? off : 0), 0, cz - (alongX ? 0 : off), 1.4, 4.6, 1.4, ruinMat);
      addBox(`${id}_p2`, cx + (alongX ? off : 0), 0, cz + (alongX ? 0 : off), 1.4, 4.6, 1.4, ruinMat);
      addBox(`${id}_lint`, cx, 4.6, cz, alongX ? 8.2 : 1.7, 0.95, alongX ? 1.7 : 8.2, mossMat, { blocksBullets: false });
    };

    addStoneArch('jr_arch_nw', -20, -16, true);
    addStoneArch('jr_arch_ne', 20, -16, true);
    addStoneArch('jr_arch_sw', -20, 16, true);
    addStoneArch('jr_arch_se', 20, 16, true);

    // Mossy stone ruins cover walls & wooden expedition crates
    addBox('jr_rw1', -26, 0, 0, 1.6, 2.1, 9.5, ruinMat);
    addBox('jr_rw2', 26, 0, 0, 1.6, 2.1, 9.5, ruinMat);
    addBox('jr_rw3', 0, 0, -26, 11.0, 2.0, 1.6, mossMat);
    addBox('jr_rw4', 0, 0, 26, 11.0, 2.0, 1.6, mossMat);
    addWoodCrateStack('jr_wc1', -15, 0, -7, kit, true);
    addWoodCrateStack('jr_wc2', 15, 0, 7, kit, true);
    addWoodCrateStack('jr_wc3', -15, 0, 7, kit, false);
    addWoodCrateStack('jr_wc4', 15, 0, -7, kit, false);

    // Perimeter Temple Jungle Boundary Walls (soft low stone ruin rim at ±58m) + 68 Tropical Jungle Trees
    addBox('jr_rim_n', 0, 0, -58, 116, 2.4, 1.2, mossMat, { walkableTop: false });
    addBox('jr_rim_s', 0, 0, 58, 116, 2.4, 1.2, mossMat, { walkableTop: false });
    addBox('jr_rim_w', -58, 0, 0, 1.2, 2.4, 116, mossMat, { walkableTop: false });
    addBox('jr_rim_e', 58, 0, 0, 1.2, 2.4, 116, mossMat, { walkableTop: false });

    addPerimeterTrees(68, 46, 72, '#2f542d');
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
  const skyRadius = def.arenaHalfSize >= 80 ? 520 : 320;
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

  const cloudSpan = def.arenaHalfSize >= 80 ? 520 : 340;
  const cloudHalf = cloudSpan * 0.5;

  for (let i = 0; i < cloudCount; i++) {
    const cluster = Math.floor(i / 4);
    const sub = i % 4;
    const [ox, oy, oz, scaleMul] = puffOffsets[sub];
    const ang = ((cluster * 137.5) % 360) * (Math.PI / 180);
    const rad = (def.arenaHalfSize >= 80 ? 74 : 42) + ((cluster * 31) % (def.arenaHalfSize >= 80 ? 165 : 118));
    const cx = Math.cos(ang) * rad + ox;
    const cz = Math.sin(ang) * rad + oz;
    const cy = (def.arenaHalfSize >= 80 ? 54 : 44) + ((cluster * 7) % 24) + oy;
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
