import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MapId } from '../types/lobby';
import { AabbCollider, MAP_DEFS, MapDefinition, WindowOpening } from './mapDefs';

export interface BuiltMap {
  def: MapDefinition;
  group: THREE.Group;
  colliders: AabbCollider[];
  windows: WindowOpening[];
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
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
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

  const addPerimeterTrees = (count: number, radiusMin: number, radiusMax: number, tint: string) => {
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 6));
    const crownGeo = trackGeo(new THREE.ConeGeometry(1.9, 4.2, 7));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9 }));
    const crownMat = trackMat(new THREE.MeshStandardMaterial({ color: tint, roughness: 0.8 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
    trunks.castShadow = false;
    crowns.castShadow = false;

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = radiusMin + ((i * 19) % 100) / 100 * (radiusMax - radiusMin);
      const scale = 0.85 + ((i * 13) % 30) / 100;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;

      _dummy.position.set(px, 1.6 * scale, pz);
      _dummy.scale.set(scale, scale, scale);
      _dummy.rotation.set(0, ang, 0);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(px, 4.4 * scale, pz);
      _dummy.scale.set(scale * 1.1, scale, scale * 1.1);
      _dummy.updateMatrix();
      crowns.setMatrixAt(i, _dummy.matrix);
      _tmpCol.set(tint).offsetHSL(0, 0, ((i % 5) - 2) * 0.025);
      crowns.setColorAt(i, _tmpCol);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks, crowns);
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

    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#454952', roughness: 0.55, metalness: 0.25 }));
    const goldTrim = trackMat(new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.25, metalness: 0.8 }));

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
          ctx.fillStyle = '#3f5a36';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 420; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(82,110,60,0.4)' : 'rgba(42,60,34,0.45)';
            ctx.fillRect((i * 61) % s, (i * 37) % s, 7, 7);
          }
        },
        16,
        16,
        maxAniso,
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
    bulletMeshes,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
