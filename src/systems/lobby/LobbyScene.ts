import * as THREE from 'three';
import { createCharacterRigInstance, RigInstance } from '../player/rigController';
import {
  CharacterCustomization,
  CharacterDef,
  EmoteId,
  GraphicsTier,
  MapId,
} from '../../shared/types/lobby';
import { getGpuProfile, getTargetPixelRatio, tryBuildSafeRoomEnv } from '../../shared/utils/webglUtils';

export type ModelLoadStatus = 'loading' | 'loaded' | 'error';
export type CameraPreset = 'lobby' | 'front' | 'back' | 'side' | 'closeup';

export interface LoadStateCallback {
  (status: ModelLoadStatus, errorMessage?: string): void;
}

const _dummyObj = new THREE.Object3D();

function createLuxurySkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#070916');
  grad.addColorStop(0.42, '#0d132c');
  grad.addColorStop(0.74, '#1b1640');
  grad.addColorStop(0.9, '#231c35');
  grad.addColorStop(1.0, '#070916');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createObsidianFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#0c0c0f' : '#070709';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
  ctx.lineWidth = 2;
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
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createSkylineFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0a0a0c';
  ctx.fillRect(0, 0, w, h);

  for (let y = 12; y < h - 10; y += 16) {
    for (let x = 10; x < w - 10; x += 20) {
      const pick = (x * 7 + y * 13) % 11;
      if (pick < 3) {
        ctx.fillStyle = 'rgba(212, 175, 55, 0.58)';
      } else if (pick === 5) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      } else {
        ctx.fillStyle = 'rgba(25, 25, 30, 0.45)';
      }
      ctx.fillRect(x, y, 10, 5);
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

export class LobbySceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private lastFrameMs = performance.now();
  private elapsedSec = 0;
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private startLoopFn: (() => void) | null = null;

  private characterHolder = new THREE.Group();
  private fallbackArenaGroup = new THREE.Group();
  private shadowCatcherFloor: THREE.Mesh | null = null;
  private roomBackdropTexCache = new Map<MapId, THREE.Texture>();
  private roomBackdropRequestId = 0;
  private currentBackdropMapId: MapId | null = null;
  private hasActiveRoomBackdrop = false;
  private textureLoader = new THREE.TextureLoader();

  private activeRig: RigInstance | null = null;
  private activeDefId: string | null = null;
  private loadRequestId = 0;
  private onLoadState?: LoadStateCallback;

  private skyFallbackTex!: THREE.CanvasTexture;
  private dustPoints!: THREE.Points;
  private levelUpGroup = new THREE.Group();
  private levelUpRingInner: THREE.Mesh | null = null;
  private levelUpRingOuter: THREE.Mesh | null = null;
  private levelUpAuraMesh: THREE.Mesh | null = null;
  private levelUpParticles: THREE.Points | null = null;
  private levelUpParticlePositions: Float32Array | null = null;
  private levelUpParticleSpeeds: Float32Array | null = null;
  private levelUpLight: THREE.PointLight | null = null;
  private levelUpFxRemaining = 0;
  private readonly levelUpFxDuration = 3.4;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private disposableTextures: THREE.Texture[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];

  private targetYaw = 0.08;
  private currentYaw = 0.08;
  private swapSpring = 1;
  private autoRotate = false;
  private zoomFactor = 1.0;
  private cameraPreset: CameraPreset = 'lobby';
  private customizeOffset = false;
  private targetCamPos = new THREE.Vector3(0, 1.28, 3.9);
  private targetLookAt = new THREE.Vector3(0, 0.96, 0);
  private currentLookAt = new THREE.Vector3(0, 0.96, 0);

  constructor(container: HTMLElement, tier: GraphicsTier, onLoadState?: LoadStateCallback) {
    this.container = container;
    this.onLoadState = onLoadState;
    const gpu = getGpuProfile();
    this.isSoftwareGl = gpu.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && tier !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.applyPixelRatio(tier);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.skyFallbackTex = createLuxurySkyTexture();
    this.disposableTextures.push(this.skyFallbackTex);
    this.scene.background = this.skyFallbackTex;
    this.scene.fog = new THREE.FogExp2('#090d20', 0.022);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 140);

    this.envRenderTarget = tryBuildSafeRoomEnv(this.renderer);
    if (this.envRenderTarget) {
      this.scene.environment = this.envRenderTarget.texture;
    }

    this.setupLighting(tier);
    this.buildObsidianArena();
    this.scene.add(this.fallbackArenaGroup);

    // Subtle grounded contact shadow catcher visible only over full-room backdrops
    const scGeo = new THREE.PlaneGeometry(6, 6);
    const scMat = new THREE.ShadowMaterial({ opacity: 0.42 });
    const scMesh = new THREE.Mesh(scGeo, scMat);
    scMesh.rotation.x = -Math.PI / 2;
    scMesh.position.y = 0.005;
    scMesh.receiveShadow = true;
    scMesh.visible = false;
    this.shadowCatcherFloor = scMesh;
    this.scene.add(scMesh);
    this.disposableGeometries.push(scGeo);
    this.disposableMaterials.push(scMat);

    this.characterHolder.position.set(0, 0, 0);
    this.scene.add(this.characterHolder);

    this.buildLevelUpFxGroup(tier);
    this.scene.add(this.levelUpGroup);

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
    this.renderer.setPixelRatio(getTargetPixelRatio(tier));
  }

  private setupLighting(tier: GraphicsTier): void {
    const gpu = getGpuProfile();
    // Guaranteed diffuse AmbientLight + Hemisphere fill so PBR textures/colors stay vivid even without IBL envMap
    const ambient = new THREE.AmbientLight('#ffffff', this.envRenderTarget ? 0.38 : 0.78);
    const hemi = new THREE.HemisphereLight('#f5f7ff', '#1b1915', 0.98);
    this.scene.add(ambient, hemi);

    // Single shadow-casting directional light for crisp hero shadows & smooth 60 FPS mobile performance
    const keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
    keyLight.position.set(2.8, 6.2, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = gpu.isMobile || tier === 'low' ? 512 : 1024;
    keyLight.shadow.mapSize.height = gpu.isMobile || tier === 'low' ? 512 : 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    const d = 2.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.015;
    this.scene.add(keyLight);

    // Soft front face & eye fill so facial features and hair depth read naturally (no shadow cost)
    const faceFill = new THREE.DirectionalLight('#fff0dc', 0.7);
    faceFill.position.set(-1.6, 2.0, 3.8);
    this.scene.add(faceFill);

    // Desktop high-tier rim highlights only; skipped on mobile/low/medium to cut fragment shader cost
    if (!gpu.isMobile && tier === 'high' && !gpu.isSoftwareGl) {
      const goldRimL = new THREE.SpotLight('#d4af37', 28, 16, Math.PI / 4, 0.55, 1.4);
      goldRimL.position.set(-3.8, 3.5, -2.5);
      goldRimL.target.position.set(0, 1.0, 0);
      this.scene.add(goldRimL, goldRimL.target);

      const whiteRimR = new THREE.SpotLight('#ffffff', 18, 16, Math.PI / 4, 0.55, 1.4);
      whiteRimR.position.set(3.8, 3.4, -2.4);
      whiteRimR.target.position.set(0, 1.0, 0);
      this.scene.add(whiteRimR, whiteRimR.target);
    }
  }

  private buildObsidianArena(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const floorTex = createObsidianFloorTexture(maxAniso);
    this.disposableTextures.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(38, 28);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#343438',
      map: floorTex,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -3;
    floor.receiveShadow = true;
    this.fallbackArenaGroup.add(floor);
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);

    // Back architectural pillars with gold edge trim
    const pillarGeo = new THREE.BoxGeometry(0.42, 4.4, 0.42);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.38, metalness: 0.65 });
    const stripGeo = new THREE.BoxGeometry(0.05, 4.2, 0.05);
    const stripMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      emissive: '#d4af37',
      emissiveIntensity: 1.4,
    });
    this.disposableGeometries.push(pillarGeo, stripGeo);
    this.disposableMaterials.push(pillarMat, stripMat);

    for (const x of [-5.2, -2.8, 2.8, 5.2]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x, 2.2, -5.6);
      const s = new THREE.Mesh(stripGeo, stripMat);
      s.position.set(x, 2.2, -5.38);
      this.fallbackArenaGroup.add(p, s);
    }

    // Distant minimal dark-gold skyline silhouette
    const facadeTex = createSkylineFacadeTexture(maxAniso);
    this.disposableTextures.push(facadeTex);
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissiveMap: facadeTex,
      emissive: new THREE.Color('#d4af37'),
      emissiveIntensity: 0.65,
      roughness: 0.55,
      metalness: 0.5,
    });
    const towerCount = 26;
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    for (let i = 0; i < towerCount; i++) {
      const arc = -Math.PI * 0.88 + (i / (towerCount - 1)) * Math.PI * 0.76;
      const radius = 16 + (i % 4) * 5.2;
      const tx = Math.cos(arc) * radius;
      const tz = Math.sin(arc) * radius - 5;
      const th = 7 + ((i * 19) % 14);
      const tw = 1.6 + (i % 3) * 0.9;
      _dummyObj.position.set(tx, th / 2 - 2.2, tz);
      _dummyObj.scale.set(tw, th, tw);
      _dummyObj.rotation.set(0, -arc + Math.PI / 2, 0);
      _dummyObj.updateMatrix();
      towers.setMatrixAt(i, _dummyObj.matrix);
    }
    towers.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    this.fallbackArenaGroup.add(towers);
    this.disposableGeometries.push(towerGeo);
    this.disposableMaterials.push(towerMat);

    // Subtle floating gold dust motes
    const pCount = 48;
    const posArray = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      posArray[i * 3] = (Math.random() - 0.5) * 12;
      posArray[i * 3 + 1] = 0.4 + Math.random() * 4.5;
      posArray[i * 3 + 2] = -0.5 - Math.random() * 9;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const pTex = createSoftRadialTexture('rgba(242, 207, 102, 0.95)', 'rgba(212, 175, 55, 0.25)');
    const pMat = new THREE.PointsMaterial({
      size: 0.1,
      map: pTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.55,
    });
    this.dustPoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.dustPoints);
    this.disposableGeometries.push(pGeo);
    this.disposableMaterials.push(pMat);
    this.disposableTextures.push(pTex);
  }

  private buildLevelUpFxGroup(tier: GraphicsTier): void {
    this.levelUpGroup.visible = false;

    const ringInnerGeo = new THREE.TorusGeometry(0.78, 0.025, 10, 48);
    const ringInnerMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = 0.06;
    this.levelUpRingInner = ringInner;

    const ringOuterGeo = new THREE.TorusGeometry(1.06, 0.022, 10, 48);
    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.1;
    this.levelUpRingOuter = ringOuter;

    const auraGeo = new THREE.CylinderGeometry(0.72, 1.05, 2.55, 28, 1, true);
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.position.y = 1.28;
    this.levelUpAuraMesh = auraMesh;

    const count = 120;
    const pos = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.4;
      const rad = 0.42 + (i % 7) * 0.12;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = 0.05 + (i % 10) * 0.12;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      speeds[i] = 0.85 + (i % 6) * 0.24;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sparkTex = createSoftRadialTexture('rgba(255, 248, 196, 1)', 'rgba(245, 158, 11, 0.35)');
    const sparkMat = new THREE.PointsMaterial({
      size: 0.14,
      map: sparkTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    this.levelUpParticles = sparks;
    this.levelUpParticlePositions = pos;
    this.levelUpParticleSpeeds = speeds;

    this.levelUpGroup.add(ringInner, ringOuter, auraMesh, sparks);

    if (!this.isSoftwareGl && tier !== 'low') {
      const goldPulse = new THREE.PointLight('#fbbf24', 0, 7.5, 1.5);
      goldPulse.position.set(0, 1.15, 0.9);
      this.levelUpLight = goldPulse;
      this.levelUpGroup.add(goldPulse);
    }

    this.disposableGeometries.push(ringInnerGeo, ringOuterGeo, auraGeo, sparkGeo);
    this.disposableMaterials.push(ringInnerMat, ringOuterMat, auraMat, sparkMat);
    this.disposableTextures.push(sparkTex);
  }

  public triggerLevelUpFx(): void {
    if (this.disposed) return;
    this.levelUpFxRemaining = this.levelUpFxDuration;
    this.levelUpGroup.visible = true;
    if (this.levelUpParticlePositions) {
      const pos = this.levelUpParticlePositions;
      const count = pos.length / 3;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.4;
        const rad = 0.42 + (i % 7) * 0.12;
        pos[i * 3] = Math.cos(ang) * rad;
        pos[i * 3 + 1] = 0.04 + (i % 8) * 0.11;
        pos[i * 3 + 2] = Math.sin(ang) * rad;
      }
      const attr = this.levelUpParticles?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (attr) attr.needsUpdate = true;
    }
    this.playEmote('emote_victory', false);
  }

  /**
   * Displays the full real interior photograph of the selected room behind the hero inside the Lobby
   * (zero extra geometry draw calls, instant cache switching, clean fallback if asset missing).
   */
  public setRoomBackdrop(mapId: MapId | null): void {
    if (this.disposed || this.currentBackdropMapId === mapId) return;
    this.currentBackdropMapId = mapId;
    const reqId = ++this.roomBackdropRequestId;

    if (!mapId) {
      this.hasActiveRoomBackdrop = false;
      this.scene.background = this.skyFallbackTex;
      this.scene.fog = new THREE.FogExp2('#090d20', 0.022);
      this.fallbackArenaGroup.visible = true;
      if (this.shadowCatcherFloor) this.shadowCatcherFloor.visible = false;
      return;
    }

    const applyRoomTex = (tex: THREE.Texture) => {
      if (this.disposed || reqId !== this.roomBackdropRequestId) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.hasActiveRoomBackdrop = true;
      this.scene.background = tex;
      this.scene.fog = null;
      this.fallbackArenaGroup.visible = false;
      if (this.shadowCatcherFloor) this.shadowCatcherFloor.visible = true;
    };

    const cached = this.roomBackdropTexCache.get(mapId);
    if (cached) {
      applyRoomTex(cached);
      return;
    }

    this.textureLoader.load(
      `/assets/maps/${mapId}.jpg`,
      (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        this.roomBackdropTexCache.set(mapId, tex);
        applyRoomTex(tex);
      },
      undefined,
      () => {
        if (this.disposed || reqId !== this.roomBackdropRequestId) return;
        this.hasActiveRoomBackdrop = false;
        this.scene.background = this.skyFallbackTex;
        this.scene.fog = new THREE.FogExp2('#090d20', 0.022);
        this.fallbackArenaGroup.visible = true;
        if (this.shadowCatcherFloor) this.shadowCatcherFloor.visible = false;
      },
    );
  }

  public async setCharacter(
    def: CharacterDef,
    custom: CharacterCustomization,
    forceReload = false,
  ): Promise<void> {
    if (this.disposed) return;

    if (!forceReload && this.activeDefId === def.id && this.activeRig) {
      this.activeRig.applyCustomization(custom);
      this.onLoadState?.('loaded');
      return;
    }

    const reqId = ++this.loadRequestId;
    this.onLoadState?.('loading');

    try {
      const rig = await createCharacterRigInstance(def.id, custom);
      if (this.disposed || reqId !== this.loadRequestId) {
        rig.dispose();
        return;
      }
      if (this.activeRig) {
        this.characterHolder.remove(this.activeRig.root);
        this.activeRig.dispose();
      }
      this.activeRig = rig;
      this.activeDefId = def.id;
      this.characterHolder.add(rig.root);
      this.swapSpring = 0.9;
      this.characterHolder.scale.setScalar(this.swapSpring);
      this.renderer.shadowMap.needsUpdate = true;
      this.onLoadState?.('loaded');
    } catch (err) {
      if (this.disposed || reqId !== this.loadRequestId) return;
      this.onLoadState?.('error', err instanceof Error ? err.message : 'Model load error');
    }
  }

  public setGraphicsTier(tier: GraphicsTier, shadowsEnabled = true): void {
    this.applyPixelRatio(tier);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'low' && shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public playEmote(emoteId: EmoteId, loop = false): void {
    this.activeRig?.playEmote(emoteId, loop);
  }

  public stopEmote(): void {
    this.activeRig?.stopEmote();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    if (preset === 'front') this.targetYaw = 0;
    else if (preset === 'back') this.targetYaw = Math.PI;
    else if (preset === 'side') this.targetYaw = Math.PI * 0.5;
    else if (preset === 'lobby') this.targetYaw = 0.08;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.updateCameraFraming(width, height);
  }

  public setZoom(factor: number): void {
    this.zoomFactor = Math.min(1.55, Math.max(0.62, factor));
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.updateCameraFraming(width, height);
  }

  public setCustomizeOffset(enabled: boolean): void {
    if (this.customizeOffset === enabled) return;
    this.customizeOffset = enabled;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.updateCameraFraming(width, height);
  }

  public resetView(): void {
    this.zoomFactor = 1.0;
    this.setCameraPreset('lobby');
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
    const baseZ = aspect < 0.85 ? 5.1 : aspect < 1.2 ? 4.35 : 4.05;
    const z = (this.cameraPreset === 'closeup' ? 1.62 : baseZ) * this.zoomFactor;
    const lookY =
      this.cameraPreset === 'closeup'
        ? 1.54
        : aspect < 0.85
          ? 0.45
          : 0.94;
    const camY = this.cameraPreset === 'closeup' ? 1.57 : aspect < 0.85 ? 1.22 : 1.24;
    const offsetX =
      this.customizeOffset && aspect >= 1.1
        ? this.cameraPreset === 'closeup'
          ? 0.25
          : 0.72
        : 0;
    this.camera.fov = aspect < 0.85 ? 46 : 40;
    this.targetCamPos.set(offsetX, camY, z);
    this.targetLookAt.set(offsetX, lookY, 0);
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
      if (this.disposed || this.paused) return;
      const nowMs = performance.now();
      const delta = Math.min(Math.max(0.0001, (nowMs - this.lastFrameMs) / 1000), 0.08);
      this.lastFrameMs = nowMs;
      this.elapsedSec += delta;
      const elapsed = this.elapsedSec;

      if (this.autoRotate) {
        this.targetYaw += delta * 0.32;
      }

      this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 15, delta);
      this.characterHolder.rotation.y = this.currentYaw;

      if (this.swapSpring < 0.999) {
        this.swapSpring = THREE.MathUtils.damp(this.swapSpring, 1, 14, delta);
        this.characterHolder.scale.setScalar(this.swapSpring);
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, 14, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, 14, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, 14, delta);

      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, this.targetLookAt.x, 14, delta);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, this.targetLookAt.y, 14, delta);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, this.targetLookAt.z, 14, delta);
      this.camera.lookAt(this.currentLookAt);

      if (this.activeRig) {
        this.activeRig.update(delta, elapsed);
      }

      if (this.dustPoints) {
        this.dustPoints.visible = !this.hasActiveRoomBackdrop;
        if (this.dustPoints.visible) {
          this.dustPoints.rotation.y = elapsed * 0.025;
        }
      }

      if (this.levelUpFxRemaining > 0) {
        this.levelUpFxRemaining = Math.max(0, this.levelUpFxRemaining - delta);
        const progress = 1 - this.levelUpFxRemaining / this.levelUpFxDuration;
        const envelope = Math.sin(Math.min(1, progress) * Math.PI);

        if (this.levelUpRingInner) {
          this.levelUpRingInner.rotation.z += delta * 2.8;
          this.levelUpRingInner.scale.setScalar(0.85 + progress * 0.55);
          (this.levelUpRingInner.material as THREE.MeshBasicMaterial).opacity = 0.92 * envelope;
        }
        if (this.levelUpRingOuter) {
          this.levelUpRingOuter.rotation.z -= delta * 2.1;
          this.levelUpRingOuter.scale.setScalar(0.9 + progress * 0.72);
          (this.levelUpRingOuter.material as THREE.MeshBasicMaterial).opacity = 0.8 * envelope;
        }
        if (this.levelUpAuraMesh) {
          this.levelUpAuraMesh.rotation.y += delta * 1.4;
          (this.levelUpAuraMesh.material as THREE.MeshBasicMaterial).opacity = 0.28 * envelope;
        }
        if (this.levelUpLight) {
          this.levelUpLight.intensity = 6.5 * envelope;
        }
        if (this.levelUpParticles && this.levelUpParticlePositions && this.levelUpParticleSpeeds) {
          const pos = this.levelUpParticlePositions;
          const spd = this.levelUpParticleSpeeds;
          const count = spd.length;
          for (let i = 0; i < count; i++) {
            const idx = i * 3;
            pos[idx + 1] += spd[i] * delta;
            const x = pos[idx];
            const z = pos[idx + 2];
            const swirl = delta * 1.5;
            const cs = Math.cos(swirl);
            const sn = Math.sin(swirl);
            pos[idx] = x * cs - z * sn;
            pos[idx + 2] = x * sn + z * cs;
            if (pos[idx + 1] > 2.8) {
              pos[idx + 1] = 0.05;
            }
          }
          const attr = this.levelUpParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
          attr.needsUpdate = true;
          (this.levelUpParticles.material as THREE.PointsMaterial).opacity = 0.98 * envelope;
        }
        if (this.levelUpFxRemaining === 0) {
          this.levelUpGroup.visible = false;
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (this.paused || this.disposed) return;

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.startLoopFn = () => {
      if (this.disposed || this.paused) return;
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.lastFrameMs = performance.now();
      if (this.isSoftwareGl) {
        this.frameId = window.setTimeout(tick, 16);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.startLoopFn();
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    } else if (!this.disposed) {
      this.startLoopFn?.();
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.activeRig) {
      this.activeRig.dispose();
      this.activeRig = null;
    }
    this.roomBackdropTexCache.forEach((t) => t.dispose());
    this.roomBackdropTexCache.clear();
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
