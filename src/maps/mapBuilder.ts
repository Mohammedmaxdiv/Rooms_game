import * as THREE from 'three';
import { MapId } from '../types/lobby';
import { AabbCollider, MAP_DEFS, MapDefinition } from './mapDefs';

export interface BuiltMap {
  def: MapDefinition;
  group: THREE.Group;
  colliders: AabbCollider[];
  bulletMeshes: THREE.Object3D[];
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

function createSkyTex(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
    // Pure white minimalist room tiles so 3D depth/distance read crisply while keeping the entire arena pure white
    const whiteFloorTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#f2f2f4';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(180,182,188,0.42)';
          ctx.lineWidth = 3;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        22,
        8,
        maxAniso,
      ),
    );
    const whiteWallTex = trackTex(
      createCanvasTexture(
        (ctx, s) => {
          ctx.fillStyle = '#f7f7f8';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(195,197,204,0.38)';
          ctx.lineWidth = 3;
          ctx.strokeRect(3, 3, s - 6, s - 6);
          ctx.beginPath();
          ctx.moveTo(0, s / 2);
          ctx.lineTo(s, s / 2);
          ctx.stroke();
        },
        8,
        3,
        maxAniso,
      ),
    );

    const whiteFloorMat = trackMat(
      new THREE.MeshStandardMaterial({ map: whiteFloorTex, roughness: 0.62, metalness: 0.04 }),
    );
    const whiteWallMat = trackMat(
      new THREE.MeshStandardMaterial({ map: whiteWallTex, roughness: 0.55, metalness: 0.05 }),
    );
    const whitePlatformMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ebebef', roughness: 0.5, metalness: 0.06 }),
    );
    const edgeLineMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d4d4dc', roughness: 0.45, metalness: 0.1 }),
    );

    // Flat pure white arena floor inside the open-sky sealed rectangular room (88m x 32m, NO ROOF!)
    const floor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(92, 36)),
      whiteFloorMat,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Tall sealed white perimeter walls — 18m HIGH with open sky above (NO ceiling/roof!)
    const wallH = 18;
    const wallT = 1.6;
    addBox('wr_outer_n', 0, 0, -16.8, 91.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: false });
    addBox('wr_outer_s', 0, 0, 16.8, 91.2, wallH, wallT, whiteWallMat, { walkableTop: false, castShadow: false });
    addBox('wr_outer_w', -44.8, 0, 0, wallT, wallH, 35.2, whiteWallMat, { walkableTop: false, castShadow: false });
    addBox('wr_outer_e', 44.8, 0, 0, wallT, wallH, 35.2, whiteWallMat, { walkableTop: false, castShadow: false });

    // Alpha High Open Base (West short end: raised 4.2m high, NO roof, NO doors!)
    const roomY = 4.2;
    addBox('wr_a_floor', -38.75, 0, 0, 10.5, roomY, 14.0, whitePlatformMat, { walkableTop: true, castShadow: false });
    addBox('wr_a_lip', -33.55, roomY - 0.18, 0, 0.25, 0.18, 14.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_a_side_n', -38.75, roomY, -7.4, 10.5, 4.0, 0.8, whiteWallMat, { castShadow: false });
    addBox('wr_a_side_s', -38.75, roomY, 7.4, 10.5, 4.0, 0.8, whiteWallMat, { castShadow: false });

    // Difficult narrow flank jump ledges (1.05m jump delta > 0.76m auto-climb -> MUST jump carefully to re-enter!)
    addBox('wr_a_ldg_1', -32.4, 0, -10.6, 1.35, 1.05, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });
    addBox('wr_a_ldg_2', -32.4, 0, -8.3, 1.35, 2.1, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });
    addBox('wr_a_ldg_3', -32.4, 0, -5.9, 1.35, 3.15, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });

    // Bravo High Open Base (East short end: raised 4.2m high, NO roof, NO doors, ~74m away!)
    addBox('wr_b_floor', 38.75, 0, 0, 10.5, roomY, 14.0, whitePlatformMat, { walkableTop: true, castShadow: false });
    addBox('wr_b_lip', 33.55, roomY - 0.18, 0, 0.25, 0.18, 14.0, edgeLineMat, { walkableTop: false, blocksBullets: false, castShadow: false });
    addBox('wr_b_side_n', 38.75, roomY, -7.4, 10.5, 4.0, 0.8, whiteWallMat, { castShadow: false });
    addBox('wr_b_side_s', 38.75, roomY, 7.4, 10.5, 4.0, 0.8, whiteWallMat, { castShadow: false });

    // Difficult narrow flank jump ledges for Bravo side
    addBox('wr_b_ldg_1', 32.4, 0, 10.6, 1.35, 1.05, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });
    addBox('wr_b_ldg_2', 32.4, 0, 8.3, 1.35, 2.1, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });
    addBox('wr_b_ldg_3', 32.4, 0, 5.9, 1.35, 3.15, 1.35, edgeLineMat, { walkableTop: true, castShadow: false });

    // Faint flat floor center stripe (no obstacle, zero height collision) for spatial orientation
    const centerLine = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.45, 32)),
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

  // Sky texture & fog matched to map horizon
  const skyTex = trackTex(createSkyTex(def.skyTopHex, def.skyHorizonHex));
  group.userData.skyTexture = skyTex;

  return {
    def,
    group,
    colliders,
    bulletMeshes,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
