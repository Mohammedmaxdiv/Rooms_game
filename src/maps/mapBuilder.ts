import * as THREE from 'three';
import { MapId } from '../types/lobby';
import { AabbCollider, MAP_DEFS, MapDefinition } from './mapDefs';

export interface BuiltMap {
  def: MapDefinition;
  group: THREE.Group;
  colliders: AabbCollider[];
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

  const addBox = (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    options?: { walkableTop?: boolean; blocksBullets?: boolean; castShadow?: boolean },
  ) => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = options?.castShadow !== false;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (options?.blocksBullets !== false) {
      bulletMeshes.push(mesh);
    }
    colliders.push({
      id,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y,
      maxY: y + h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      isWalkableTop: options?.walkableTop ?? true,
      blocksBullets: options?.blocksBullets !== false,
    });
    return mesh;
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

    // Open-sky 7.2m perimeter walls with dark cap trim so bright blue sky & clouds surround the horizon!
    const wallH = 7.2;
    const wallT = 1.8;
    addBox('wr_outer_n', 0, 0, -24.1, 133.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_s', 0, 0, 24.1, 133.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_w', -65.7, 0, 0, wallT, wallH, 50.0, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_e', 65.7, 0, 0, wallT, wallH, 50.0, whiteWallMat, { walkableTop: false, castShadow: true });
    addBox('wr_outer_cap_n', 0, wallH, -24.1, 133.4, 0.38, 2.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_outer_cap_s', 0, wallH, 24.1, 133.4, 0.38, 2.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });

    // Alpha High Open Base (West end: raised 4.4m high, open sky, team blue stripe)
    const roomY = 4.4;
    addBox('wr_a_floor', -58.05, 0, 0, 13.5, roomY, 21.0, whitePlatformMat, { walkableTop: true, castShadow: true });
    addBox('wr_a_lip', -51.35, roomY - 0.24, 0, 0.36, 0.24, 21.0, alphaAccentMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_a_side_n', -58.05, roomY, -11.0, 13.5, 3.2, 0.9, whiteWallMat, { castShadow: true });
    addBox('wr_a_side_s', -58.05, roomY, 11.0, 13.5, 3.2, 0.9, whiteWallMat, { castShadow: true });

    // Flank jump ledges for Alpha side
    addBox('wr_a_ldg_1', -50.2, 0, -15.5, 1.55, 1.1, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });
    addBox('wr_a_ldg_2', -50.2, 0, -12.6, 1.55, 2.2, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });
    addBox('wr_a_ldg_3', -50.2, 0, -9.5, 1.55, 3.3, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });

    // Bravo High Open Base (East end: raised 4.4m high, open sky, team amber/gold stripe)
    addBox('wr_b_floor', 58.05, 0, 0, 13.5, roomY, 21.0, whitePlatformMat, { walkableTop: true, castShadow: true });
    addBox('wr_b_lip', 51.35, roomY - 0.24, 0, 0.36, 0.24, 21.0, bravoAccentMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_b_side_n', 58.05, roomY, -11.0, 13.5, 3.2, 0.9, whiteWallMat, { castShadow: true });
    addBox('wr_b_side_s', 58.05, roomY, 11.0, 13.5, 3.2, 0.9, whiteWallMat, { castShadow: true });

    // Flank jump ledges for Bravo side
    addBox('wr_b_ldg_1', 50.2, 0, 15.5, 1.55, 1.1, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });
    addBox('wr_b_ldg_2', 50.2, 0, 12.6, 1.55, 2.2, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });
    addBox('wr_b_ldg_3', 50.2, 0, 9.5, 1.55, 3.3, 1.55, edgeLineMat, { walkableTop: true, castShadow: true });

    // Midfield tactical cover walls + wooden crates creating crisp cast shadows & tactical gunfight lanes
    addBox('wr_mid_blk_c', 0, 0, 0, 2.6, 2.1, 5.4, concreteCoverMat, { walkableTop: true, castShadow: true });
    addBox('wr_mid_crate_n', 0, 0, -9.5, 2.0, 1.65, 2.0, woodCrateMat, { walkableTop: true, castShadow: true });
    addBox('wr_mid_crate_s', 0, 0, 9.5, 2.0, 1.65, 2.0, woodCrateMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_w1', -20, 0, -6.5, 1.8, 1.75, 4.4, concreteCoverMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_w2', -20, 0, 7.5, 1.9, 1.55, 2.2, woodCrateMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_e1', 20, 0, 6.5, 1.8, 1.75, 4.4, concreteCoverMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_e2', 20, 0, -7.5, 1.9, 1.55, 2.2, woodCrateMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_w3', -35, 0, 0, 1.7, 1.6, 3.6, concreteCoverMat, { walkableTop: true, castShadow: true });
    addBox('wr_cov_e3', 35, 0, 0, 1.7, 1.6, 3.6, concreteCoverMat, { walkableTop: true, castShadow: true });

    // Faint flat floor center stripe for spatial orientation
    const centerLine = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.65, 46)),
      edgeLineMat,
    );
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.015;
    group.add(centerLine);
  } else if (mapId === 'small_island') {
    const sandTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#c8b083';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 500; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(220,198,150,0.4)' : 'rgba(165,138,94,0.4)';
            ctx.fillRect((i * 53) % s, (i * 89) % s, 6, 4);
          }
        },
        12,
        12,
        maxAniso,
      ),
    );
    const ocean = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(240, 240)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1b5f7a', roughness: 0.25, metalness: 0.3 })),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.35;
    group.add(ocean);

    const island = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(33, 38, 0.7, 28)),
      trackMat(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.9 })),
    );
    island.position.y = -0.35;
    island.receiveShadow = true;
    group.add(island);

    const containerMatA = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.4 }));
    const containerMatB = trackMat(new THREE.MeshStandardMaterial({ color: '#7c5329', roughness: 0.65, metalness: 0.25 }));
    const houseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d8d2c7', roughness: 0.72 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f4c32', roughness: 0.7 }));

    // Shipping containers
    addBox('si_c1', -9, 0, -5, 2.8, 2.7, 7.2, containerMatA);
    addBox('si_c2', 9, 0, 5, 2.8, 2.7, 7.2, containerMatB);
    addBox('si_c3', 0, 0, 0, 6.2, 2.2, 2.6, containerMatA);
    addBox('si_c4', -8, 0, 10, 6.0, 2.4, 2.6, containerMatB);
    addBox('si_c5', 8, 0, -10, 6.0, 2.4, 2.6, containerMatA);

    // Houses / elevated platforms with smooth climbable stairs (0.60m per step)
    addBox('si_h1', 0, 0, -12, 8.5, 2.7, 5.5, houseMat);
    addBox('si_h1_r', 0, 2.7, -12, 9.0, 0.3, 6.0, roofMat, { walkableTop: true });
    addBox('si_h2', 0, 0, 12, 8.5, 2.7, 5.5, houseMat);
    addBox('si_h2_r', 0, 2.7, 12, 9.0, 0.3, 6.0, roofMat, { walkableTop: true });

    for (let i = 0; i < 5; i++) {
      // Steps climbing west side of house 1 (-12)
      addBox(`si_st_1_${i}`, -5.0 - i * 1.15, 0, -12, 1.15, (5 - i) * 0.6, 2.4, houseMat, { walkableTop: true });
      // Steps climbing east side of house 2 (+12)
      addBox(`si_st_2_${i}`, 5.0 + i * 1.15, 0, 12, 1.15, (5 - i) * 0.6, 2.4, houseMat, { walkableTop: true });
    }

    // Low rock cover
    const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b6f6a', roughness: 0.9 }));
    addBox('si_rk1', -15, 0, 0, 2.4, 1.5, 3.6, rockMat);
    addBox('si_rk2', 15, 0, 0, 2.4, 1.5, 3.6, rockMat);
    addPerimeterTrees(22, 28, 32, '#3d6f3d');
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

  // Sky dome with realistic multi-octave cumulus clouds + single-draw InstancedMesh 3D drifting clouds
  const isDarkSky = mapId === 'tower_room';
  const skyTex = trackTex(createProceduralCloudSkyTex(def.skyTopHex, def.skyHorizonHex, isDarkSky));
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(275, 28, 16));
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

  for (let i = 0; i < cloudCount; i++) {
    const cluster = Math.floor(i / 4);
    const sub = i % 4;
    const [ox, oy, oz, scaleMul] = puffOffsets[sub];
    const ang = ((cluster * 137.5) % 360) * (Math.PI / 180);
    const rad = 36 + ((cluster * 31) % 108);
    const cx = Math.cos(ang) * rad + ox;
    const cz = Math.sin(ang) * rad + oz;
    const cy = 42 + ((cluster * 7) % 24) + oy;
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
    const span = 300;
    const half = 150;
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
    bulletMeshes,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
