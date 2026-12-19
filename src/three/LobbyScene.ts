import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WEAPON_RIFLE_MODEL_URL } from '../data/characters';
import { CharacterCustomization, CharacterDef, GraphicsTier } from '../types/lobby';

const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

export type ModelLoadStatus = 'loading' | 'loaded' | 'error';

export interface LoadStateCallback {
  (status: ModelLoadStatus, errorMessage?: string): void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSkyGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#07092b');
  grad.addColorStop(0.32, '#17155e');
  grad.addColorStop(0.62, '#4c1d95');
  grad.addColorStop(0.84, '#2e1a6b');
  grad.addColorStop(1.0, '#0b0820');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlazaTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151232';
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = ((x + y) / step) % 2 === 0 ? '#1b1640' : '#141030';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
    }
  }

  ctx.strokeStyle = 'rgba(139, 92, 246, 0.28)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createCityFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#100c2b';
  ctx.fillRect(0, 0, w, h);

  for (let y = 10; y < h - 10; y += 14) {
    for (let x = 8; x < w - 8; x += 18) {
      const pick = (x * 5 + y * 11) % 13;
      if (pick < 4) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      } else if (pick < 8) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.65)';
      } else if (pick === 9) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
      } else {
        ctx.fillStyle = 'rgba(30, 27, 75, 0.45)';
      }
      ctx.fillRect(x, y, 11, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createSoftRadialTexture(innerColor: string, outerColor: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.5, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface OriginalMaterialMeta {
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.MeshPhongMaterial;
  baseColor: THREE.Color;
  baseEmissive?: THREE.Color;
  baseEmissiveIntensity?: number;
  kind: 'hair' | 'visor' | 'skin' | 'eye' | 'body';
}

function classifyMaterial(name: string): OriginalMaterialMeta['kind'] {
  const lower = name.toLowerCase();
  if (lower.includes('visor')) return 'visor';
  if (lower.includes('hair')) return 'hair';
  if (lower.includes('skin') || lower.includes('face') || lower.includes('pupil') || lower.includes('iris') || lower.includes('white')) {
    return 'skin';
  }
  if (lower.includes('eye')) return 'eye';
  return 'body';
}

export class LobbySceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private loader = new GLTFLoader();
  private gltfCache = new Map<string, Promise<GLTF>>();

  private characterHolder = new THREE.Group();
  private activeModelRoot: THREE.Group | null = null;
  private activeMixer: THREE.AnimationMixer | null = null;
  private activeHasBakedIdle = false;
  private activeMaterialMeta: OriginalMaterialMeta[] = [];
  private activeDefId: string | null = null;
  private activeRifleGroup: THREE.Group | null = null;
  private loadRequestId = 0;
  private onLoadState?: LoadStateCallback;

  private pedestalRingMat!: THREE.MeshStandardMaterial;
  private pedestalInnerMat!: THREE.MeshStandardMaterial;
  private particlesPoints!: THREE.Points;
  private palmCanopies: THREE.Group[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private disposableTextures: THREE.Texture[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];

  private targetYaw = 0.08;
  private currentYaw = 0.08;
  private swapSpring = 1;
  private autoRotate = false;
  private targetCamPos = new THREE.Vector3(0, 1.28, 3.85);
  private targetLookAt = new THREE.Vector3(0, 0.96, 0);
  private currentLookAt = new THREE.Vector3(0, 0.96, 0);
  private isCustomizingFocus = false;

  constructor(container: HTMLElement, tier: GraphicsTier, onLoadState?: LoadStateCallback) {
    this.container = container;
    this.onLoadState = onLoadState;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && tier !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyPixelRatio(tier);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyTex = createSkyGradientTexture();
    this.disposableTextures.push(skyTex);
    this.scene.background = skyTex;
    this.scene.fog = new THREE.FogExp2('#1d1348', 0.024);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(41, width / height, 0.1, 150);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.setupLighting();
    this.buildRooftopPlaza();

    this.characterHolder.position.set(0, 0.06, 0);
    this.scene.add(this.characterHolder);

    this.updateCameraFraming(width, height);
    this.camera.position.copy(this.targetCamPos);
    this.currentLookAt.copy(this.targetLookAt);
    this.camera.lookAt(this.currentLookAt);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private applyPixelRatio(tier: GraphicsTier): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr = tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#7dd3fc', '#2e1065', 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.45);
    keyLight.position.set(3.2, 6.2, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const cyanRim = new THREE.SpotLight('#38bdf8', 36, 18, Math.PI / 4, 0.55, 1.4);
    cyanRim.position.set(-3.8, 3.6, -2.5);
    cyanRim.target.position.set(0, 1.0, 0);
    this.scene.add(cyanRim, cyanRim.target);

    const purpleRim = new THREE.SpotLight('#c084fc', 38, 18, Math.PI / 4, 0.55, 1.4);
    purpleRim.position.set(3.8, 3.4, -2.4);
    purpleRim.target.position.set(0, 1.0, 0);
    this.scene.add(purpleRim, purpleRim.target);

    const floorBounce = new THREE.PointLight('#fbbf24', 1.8, 5, 2);
    floorBounce.position.set(0, 0.35, 1.1);
    this.scene.add(floorBounce);
  }

  private buildPalmTree(x: number, z: number, height: number, lean: number): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#2d1e3e',
      roughness: 0.85,
      metalness: 0.05,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      emissive: '#3b0764',
      emissiveIntensity: 0.25,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    this.disposableMaterials.push(trunkMat, frondMat);

    const segments = 6;
    const segH = height / segments;
    let curX = 0;
    let curY = 0;
    for (let i = 0; i < segments; i++) {
      const segGeo = new THREE.CylinderGeometry(
        0.13 - i * 0.012,
        0.16 - i * 0.012,
        segH + 0.05,
        7,
      );
      this.disposableGeometries.push(segGeo);
      const seg = new THREE.Mesh(segGeo, trunkMat);
      curX += lean * (i * 0.045);
      curY += segH;
      seg.position.set(curX, curY - segH * 0.5, 0);
      seg.rotation.z = -lean * (i * 0.05);
      tree.add(seg);
    }

    const canopy = new THREE.Group();
    canopy.position.set(curX, curY, 0);
    const frondGeo = new THREE.ConeGeometry(0.32, 1.85, 4);
    frondGeo.scale(1, 1, 0.2);
    this.disposableGeometries.push(frondGeo);

    for (let i = 0; i < 7; i++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      const ang = (i / 7) * Math.PI * 2;
      frond.position.set(Math.cos(ang) * 0.72, -0.15, Math.sin(ang) * 0.72);
      frond.rotation.y = -ang + Math.PI / 2;
      frond.rotation.x = 1.15;
      canopy.add(frond);
    }
    tree.add(canopy);
    this.palmCanopies.push(canopy);
    this.scene.add(tree);
  }

  private buildRooftopPlaza(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const floorTex = createPlazaTileTexture(maxAniso);
    this.disposableTextures.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(34, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.24,
      metalness: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -3;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Metallic elevated circular pedestal matching reference
    const baseGeo = new THREE.CylinderGeometry(1.02, 1.12, 0.06, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1f193d',
      roughness: 0.28,
      metalness: 0.78,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = 0.03;
    baseMesh.receiveShadow = true;
    this.scene.add(baseMesh);
    this.disposableGeometries.push(baseGeo);
    this.disposableMaterials.push(baseMat);

    // Outer gold/neon ring
    const ringGeo = new THREE.RingGeometry(0.94, 1.03, 48);
    this.pedestalRingMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.7,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, this.pedestalRingMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.062;
    this.scene.add(ringMesh);
    this.disposableGeometries.push(ringGeo);
    this.disposableMaterials.push(this.pedestalRingMat);

    // Inner visor-accent ring
    const innerRingGeo = new THREE.RingGeometry(0.68, 0.72, 48);
    this.pedestalInnerMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.6,
      side: THREE.DoubleSide,
    });
    const innerRingMesh = new THREE.Mesh(innerRingGeo, this.pedestalInnerMat);
    innerRingMesh.rotation.x = -Math.PI / 2;
    innerRingMesh.position.y = 0.063;
    this.scene.add(innerRingMesh);
    this.disposableGeometries.push(innerRingGeo);
    this.disposableMaterials.push(this.pedestalInnerMat);

    const shadowTex = createSoftRadialTexture('rgba(0,0,0,0.72)', 'rgba(0,0,0,0.2)');
    this.disposableTextures.push(shadowTex);
    const contactGeo = new THREE.PlaneGeometry(1.35, 1.35);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const contactPlane = new THREE.Mesh(contactGeo, contactMat);
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.064;
    this.scene.add(contactPlane);
    this.disposableGeometries.push(contactGeo);
    this.disposableMaterials.push(contactMat);

    // Rooftop perimeter railing & neon rim bar
    const railMat = new THREE.MeshStandardMaterial({
      color: '#251e49',
      roughness: 0.35,
      metalness: 0.75,
    });
    const railGlowMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.5,
    });
    const railBarGeo = new THREE.BoxGeometry(26, 0.06, 0.08);
    const railGlowGeo = new THREE.BoxGeometry(26, 0.035, 0.04);
    const postGeo = new THREE.BoxGeometry(0.1, 0.95, 0.1);
    this.disposableMaterials.push(railMat, railGlowMat);
    this.disposableGeometries.push(railBarGeo, railGlowGeo, postGeo);

    const topRail = new THREE.Mesh(railBarGeo, railMat);
    topRail.position.set(0, 0.95, -7.2);
    const midRailGlow = new THREE.Mesh(railGlowGeo, railGlowMat);
    midRailGlow.position.set(0, 0.45, -7.2);
    this.scene.add(topRail, midRailGlow);

    for (let x = -12; x <= 12; x += 2.4) {
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(x, 0.48, -7.2);
      this.scene.add(post);
    }

    // Palm Trees framing the plaza
    this.buildPalmTree(-5.2, -6.2, 4.4, -0.8);
    this.buildPalmTree(-7.6, -9.0, 5.2, -0.5);
    this.buildPalmTree(5.4, -6.4, 4.6, 0.8);
    this.buildPalmTree(7.8, -8.8, 5.1, 0.5);

    // Futuristic City Skyline
    const facadeTex = createCityFacadeTexture(maxAniso);
    this.disposableTextures.push(facadeTex);
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissiveMap: facadeTex,
      emissive: new THREE.Color('#9333ea'),
      emissiveIntensity: 0.95,
      roughness: 0.5,
      metalness: 0.4,
    });
    this.disposableGeometries.push(towerGeo);
    this.disposableMaterials.push(towerMat);

    const towerCount = 46;
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    for (let i = 0; i < towerCount; i++) {
      const arc = -Math.PI * 0.88 + (i / (towerCount - 1)) * Math.PI * 0.76;
      const radius = 17 + (i % 4) * 5.5;
      const tx = Math.cos(arc) * radius;
      const tz = Math.sin(arc) * radius - 6;
      const th = 7 + ((i * 17) % 15);
      const tw = 1.7 + (i % 3) * 0.9;
      const td = 1.7 + ((i + 1) % 3) * 0.85;

      _dummyObj.position.set(tx, th / 2 - 2.5, tz);
      _dummyObj.scale.set(tw, th, td);
      _dummyObj.rotation.set(0, -arc + Math.PI / 2, 0);
      _dummyObj.updateMatrix();
      towers.setMatrixAt(i, _dummyObj.matrix);

      if (i % 2 === 0) {
        _tmpColor.set('#a855f7');
      } else {
        _tmpColor.set('#38bdf8');
      }
      towers.setColorAt(i, _tmpColor);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    towers.computeBoundingSphere();
    this.scene.add(towers);

    // Floating atmospheric light motes
    const particleCount = 85;
    const posArray = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      posArray[i * 3] = (Math.random() - 0.5) * 14;
      posArray[i * 3 + 1] = 0.35 + Math.random() * 5.2;
      posArray[i * 3 + 2] = -1 - Math.random() * 10;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const pTex = createSoftRadialTexture('rgba(216, 180, 254, 0.95)', 'rgba(56, 189, 248, 0.45)');
    const pMat = new THREE.PointsMaterial({
      size: 0.13,
      map: pTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.72,
    });
    this.particlesPoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.particlesPoints);
    this.disposableGeometries.push(pGeo);
    this.disposableMaterials.push(pMat);
    this.disposableTextures.push(pTex);
  }

  private loadGltfCached(url: string): Promise<GLTF> {
    const existing = this.gltfCache.get(url);
    if (existing) return existing;
    const promise = new Promise<GLTF>((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          this.gltfCache.delete(url);
          reject(err);
        },
      );
    });
    this.gltfCache.set(url, promise);
    return promise;
  }

  private clearActiveModel(): void {
    if (this.activeMixer) {
      this.activeMixer.stopAllAction();
      this.activeMixer = null;
    }
    if (this.activeModelRoot) {
      this.characterHolder.remove(this.activeModelRoot);
      this.activeModelRoot = null;
    }
    if (this.activeRifleGroup) {
      this.characterHolder.remove(this.activeRifleGroup);
      this.activeRifleGroup = null;
    }
    this.activeMaterialMeta = [];
    this.activeHasBakedIdle = false;
  }

  private applyCustomizationToActive(def: CharacterDef, custom: CharacterCustomization): void {
    const outfitTint = new THREE.Color(custom.outfitTintHex || '#ffffff');
    const hairColor = new THREE.Color(custom.hairColorHex || '#ffffff');
    const visorColor = new THREE.Color(custom.visorHex || '#38bdf8');

    for (const meta of this.activeMaterialMeta) {
      const m = meta.mat;
      if (meta.kind === 'visor') {
        m.color.copy(visorColor);
        if ('emissive' in m && m.emissive) {
          m.emissive.copy(visorColor);
          if ('emissiveIntensity' in m) {
            m.emissiveIntensity = 1.45;
          }
        }
      } else if (meta.kind === 'hair') {
        if (custom.hairColorHex.toLowerCase() === '#ffffff') {
          m.color.copy(meta.baseColor);
        } else {
          m.color.copy(hairColor);
        }
      } else if (meta.kind === 'body') {
        if (custom.outfitTintHex.toLowerCase() === '#ffffff') {
          m.color.copy(meta.baseColor);
        } else {
          m.color.copy(meta.baseColor).lerp(outfitTint, 0.58);
        }
      } else {
        m.color.copy(meta.baseColor);
      }
      m.needsUpdate = true;
    }

    if (this.pedestalInnerMat) {
      this.pedestalInnerMat.color.set(custom.visorHex || def.badgeColor);
      this.pedestalInnerMat.emissive.set(custom.visorHex || def.badgeColor);
    }

    if (this.activeRifleGroup) {
      this.activeRifleGroup.visible = custom.equipRifle;
    } else if (custom.equipRifle) {
      void this.ensureRifleLoaded(true);
    }
  }

  private async ensureRifleLoaded(visible: boolean): Promise<void> {
    if (this.disposed) return;
    if (this.activeRifleGroup) {
      this.activeRifleGroup.visible = visible;
      return;
    }
    try {
      const gltf = await this.loadGltfCached(WEAPON_RIFLE_MODEL_URL);
      if (this.disposed || this.activeRifleGroup) return;
      const wrapper = new THREE.Group();
      const rifleScene = gltf.scene.clone(true);

      const box = new THREE.Box3().setFromObject(rifleScene);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const targetLen = 0.88;
      const s = targetLen / maxDim;
      rifleScene.scale.setScalar(s);

      const center = box.getCenter(new THREE.Vector3());
      rifleScene.position.sub(center.multiplyScalar(s));

      rifleScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      wrapper.add(rifleScene);
      // Display rifle mounted stylishly floating/holstered at character's right side
      wrapper.position.set(0.58, 0.94, 0.05);
      wrapper.rotation.set(0.18, Math.PI * 0.48, -0.62);
      wrapper.visible = visible;
      this.activeRifleGroup = wrapper;
      this.characterHolder.add(wrapper);
    } catch {
      // Weapon prop is optional; never block character display
    }
  }

  public async setCharacter(def: CharacterDef, custom: CharacterCustomization, forceReload = false): Promise<void> {
    if (this.disposed) return;

    // Fast path: only customization changed for the same loaded character
    if (!forceReload && this.activeDefId === def.id && this.activeModelRoot) {
      this.applyCustomizationToActive(def, custom);
      this.onLoadState?.('loaded');
      return;
    }

    const reqId = ++this.loadRequestId;
    this.onLoadState?.('loading');

    try {
      const gltf = await this.loadGltfCached(def.modelUrl);
      if (this.disposed || reqId !== this.loadRequestId) return;

      this.clearActiveModel();

      const wrapper = new THREE.Group();
      const sceneRoot = gltf.scene;

      // Reset transforms on cached scene root before measuring
      sceneRoot.position.set(0, 0, 0);
      sceneRoot.rotation.set(0, 0, 0);
      sceneRoot.scale.set(1, 1, 1);
      sceneRoot.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(sceneRoot);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const rawHeight = Math.max(size.y, 0.001);
      const scale = def.targetHeight / rawHeight;

      sceneRoot.scale.setScalar(scale);
      sceneRoot.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      sceneRoot.rotation.y = def.facingOffsetRad;

      const metas: OriginalMaterialMeta[] = [];
      sceneRoot.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const clonedMats = mats.map((m) => {
            const clone = m.clone();
            if (
              clone instanceof THREE.MeshStandardMaterial ||
              clone instanceof THREE.MeshBasicMaterial ||
              clone instanceof THREE.MeshPhongMaterial
            ) {
              metas.push({
                mat: clone,
                baseColor: clone.color.clone(),
                baseEmissive: 'emissive' in clone && clone.emissive ? clone.emissive.clone() : undefined,
                baseEmissiveIntensity: 'emissiveIntensity' in clone ? clone.emissiveIntensity : undefined,
                kind: classifyMaterial(clone.name || node.name || ''),
              });
            }
            return clone;
          });
          node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
        }
      });

      wrapper.add(sceneRoot);
      this.activeModelRoot = wrapper;
      this.activeMaterialMeta = metas;
      this.activeDefId = def.id;
      this.characterHolder.add(wrapper);

      // Play real baked Idle animation clip if available
      if (gltf.animations && gltf.animations.length > 0) {
        let idleClip: THREE.AnimationClip | undefined;
        for (const name of def.idleClipNames) {
          idleClip = gltf.animations.find((c) => c.name.toLowerCase() === name.toLowerCase());
          if (idleClip) break;
        }
        if (idleClip) {
          const mixer = new THREE.AnimationMixer(sceneRoot);
          const action = mixer.clipAction(idleClip);
          action.reset().play();
          this.activeMixer = mixer;
          this.activeHasBakedIdle = true;
        }
      }

      if (custom.equipRifle) {
        await this.ensureRifleLoaded(true);
      }

      this.applyCustomizationToActive(def, custom);
      this.swapSpring = 0.9;
      this.characterHolder.scale.setScalar(this.swapSpring);
      this.onLoadState?.('loaded');
    } catch (err) {
      if (this.disposed || reqId !== this.loadRequestId) return;
      const message = err instanceof Error ? err.message : 'Model load error';
      this.onLoadState?.('error', message);
    }
  }

  public setGraphicsTier(tier: GraphicsTier): void {
    this.applyPixelRatio(tier);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'low';
    this.renderer.shadowMap.needsUpdate = true;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public resetView(): void {
    this.targetYaw = 0.08;
  }

  public setCustomizeFocus(active: boolean): void {
    this.isCustomizingFocus = active;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.updateCameraFraming(width, height);
  }

  public addDragDelta(deltaX: number): void {
    this.targetYaw += deltaX * 0.011;
  }

  public updateSize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.updateCameraFraming(width, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private updateCameraFraming(width: number, height: number): void {
    const aspect = width / height;
    if (aspect < 0.85) {
      this.camera.fov = 46;
      if (this.isCustomizingFocus) {
        this.targetCamPos.set(0, 1.15, 4.35);
        this.targetLookAt.set(0, 0.45, 0);
      } else {
        this.targetCamPos.set(0, 1.18, 5.15);
        this.targetLookAt.set(0, 0.42, 0);
      }
    } else if (aspect < 1.2) {
      this.camera.fov = 43;
      this.targetCamPos.set(0, 1.28, 4.35);
      this.targetLookAt.set(0, 0.92, 0);
    } else {
      this.camera.fov = 40;
      if (this.isCustomizingFocus) {
        this.targetCamPos.set(0, 1.26, 3.6);
        this.targetLookAt.set(0, 1.0, 0);
      } else {
        this.targetCamPos.set(0, 1.28, 3.95);
        this.targetLookAt.set(0, 0.98, 0);
      }
    }
    this.camera.updateProjectionMatrix();
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;

      const delta = Math.min(this.clock.getDelta(), 0.08);
      const elapsed = this.clock.getElapsedTime();

      if (this.autoRotate) {
        this.targetYaw += delta * 0.34;
      }

      this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 9, delta);
      this.characterHolder.rotation.y = this.currentYaw;

      if (this.swapSpring < 0.999) {
        this.swapSpring = THREE.MathUtils.damp(this.swapSpring, 1, 14, delta);
        this.characterHolder.scale.setScalar(this.swapSpring);
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, 7, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, 7, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, 7, delta);

      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, this.targetLookAt.x, 7, delta);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, this.targetLookAt.y, 7, delta);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, this.targetLookAt.z, 7, delta);
      this.camera.lookAt(this.currentLookAt);

      if (this.activeMixer) {
        this.activeMixer.update(delta);
      } else if (this.activeModelRoot && !this.activeHasBakedIdle) {
        // Gentle natural idle breathing/sway for GLB/VRM rigs without baked idle clips
        this.activeModelRoot.position.y = Math.sin(elapsed * 2.1) * 0.014;
        this.activeModelRoot.rotation.z = Math.sin(elapsed * 1.15) * 0.01;
      }

      if (this.activeRifleGroup && this.activeRifleGroup.visible) {
        this.activeRifleGroup.position.y = 0.94 + Math.sin(elapsed * 2.2) * 0.028;
      }

      for (let i = 0; i < this.palmCanopies.length; i++) {
        this.palmCanopies[i].rotation.z = Math.sin(elapsed * 0.9 + i) * 0.035;
      }

      if (this.particlesPoints) {
        this.particlesPoints.rotation.y = elapsed * 0.025;
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.clearActiveModel();

    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    for (const tex of this.disposableTextures) tex.dispose();
    this.envRenderTarget?.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
