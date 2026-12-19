import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCharacterRigInstance, RigInstance } from '../characters/rigController';
import { CharacterCustomization, CharacterDef, GraphicsTier } from '../types/lobby';

export type ModelLoadStatus = 'loading' | 'loaded' | 'error';
export type CameraPreset = 'lobby' | 'front' | 'back' | 'side' | 'closeup';

export interface LoadStateCallback {
  (status: ModelLoadStatus, errorMessage?: string): void;
}

const _dummyObj = new THREE.Object3D();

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

function createLuxurySkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#040405');
  grad.addColorStop(0.45, '#0b0b0e');
  grad.addColorStop(0.75, '#19150d');
  grad.addColorStop(0.9, '#261e0f');
  grad.addColorStop(1.0, '#050506');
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

  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#111114' : '#0b0b0d';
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
  tex.anisotropy = Math.min(8, maxAnisotropy);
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
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private characterHolder = new THREE.Group();
  private activeRig: RigInstance | null = null;
  private activeDefId: string | null = null;
  private loadRequestId = 0;
  private onLoadState?: LoadStateCallback;

  private outerRingMat!: THREE.MeshStandardMaterial;
  private innerRingMat!: THREE.MeshStandardMaterial;
  private dustPoints!: THREE.Points;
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
  private targetCamPos = new THREE.Vector3(0, 1.28, 3.9);
  private targetLookAt = new THREE.Vector3(0, 0.96, 0);
  private currentLookAt = new THREE.Vector3(0, 0.96, 0);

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
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && tier !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyPixelRatio(tier);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyTex = createLuxurySkyTexture();
    this.disposableTextures.push(skyTex);
    this.scene.background = skyTex;
    this.scene.fog = new THREE.FogExp2('#0b0b0d', 0.03);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 140);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.setupLighting();
    this.buildObsidianArena();

    this.characterHolder.position.set(0, 0.07, 0);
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
    // Luxury warm-white key + brushed gold rim + crisp ivory fill
    const hemi = new THREE.HemisphereLight('#f5f5f5', '#17140d', 1.1);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 2.45);
    keyLight.position.set(3.2, 6.4, 4.5);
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

    const goldRimL = new THREE.SpotLight('#d4af37', 42, 18, Math.PI / 4, 0.55, 1.4);
    goldRimL.position.set(-3.8, 3.5, -2.5);
    goldRimL.target.position.set(0, 1.0, 0);
    this.scene.add(goldRimL, goldRimL.target);

    const whiteRimR = new THREE.SpotLight('#ffffff', 28, 18, Math.PI / 4, 0.55, 1.4);
    whiteRimR.position.set(3.8, 3.4, -2.4);
    whiteRimR.target.position.set(0, 1.0, 0);
    this.scene.add(whiteRimR, whiteRimR.target);

    const floorBounce = new THREE.PointLight('#d4af37', 1.9, 5.5, 2);
    floorBounce.position.set(0, 0.35, 1.1);
    this.scene.add(floorBounce);
  }

  private buildObsidianArena(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const floorTex = createObsidianFloorTexture(maxAniso);
    this.disposableTextures.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(38, 28);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.22,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -3;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);

    // Circular black-and-gold luxury pedestal
    const baseGeo = new THREE.CylinderGeometry(1.06, 1.18, 0.07, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#111114',
      roughness: 0.26,
      metalness: 0.85,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = 0.035;
    baseMesh.receiveShadow = true;
    this.scene.add(baseMesh);
    this.disposableGeometries.push(baseGeo);
    this.disposableMaterials.push(baseMat);

    const outerGeo = new THREE.RingGeometry(0.98, 1.07, 48);
    this.outerRingMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      emissive: '#d4af37',
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.9,
      side: THREE.DoubleSide,
    });
    const outerMesh = new THREE.Mesh(outerGeo, this.outerRingMat);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.y = 0.072;
    this.scene.add(outerMesh);

    const innerGeo = new THREE.RingGeometry(0.7, 0.74, 48);
    this.innerRingMat = new THREE.MeshStandardMaterial({
      color: '#f2cf66',
      emissive: '#8c6d1f',
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.85,
      side: THREE.DoubleSide,
    });
    const innerMesh = new THREE.Mesh(innerGeo, this.innerRingMat);
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.position.y = 0.073;
    this.scene.add(innerMesh);
    this.disposableGeometries.push(outerGeo, innerGeo);
    this.disposableMaterials.push(this.outerRingMat, this.innerRingMat);

    // Contact shadow plane beneath character feet
    const shadowTex = createSoftRadialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0.22)');
    this.disposableTextures.push(shadowTex);
    const contactGeo = new THREE.PlaneGeometry(1.4, 1.4);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    });
    const contact = new THREE.Mesh(contactGeo, contactMat);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.074;
    this.scene.add(contact);
    this.disposableGeometries.push(contactGeo);
    this.disposableMaterials.push(contactMat);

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
      this.scene.add(p, s);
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
    const towerCount = 34;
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
    this.scene.add(towers);
    this.disposableGeometries.push(towerGeo);
    this.disposableMaterials.push(towerMat);

    // Subtle floating gold dust motes
    const pCount = 72;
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
      size: 0.11,
      map: pTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.65,
    });
    this.dustPoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.dustPoints);
    this.disposableGeometries.push(pGeo);
    this.disposableMaterials.push(pMat);
    this.disposableTextures.push(pTex);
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
    const baseZ = aspect < 0.85 ? 5.1 : aspect < 1.2 ? 4.3 : 3.9;
    const z = (this.cameraPreset === 'closeup' ? 2.55 : baseZ) * this.zoomFactor;
    const lookY =
      this.cameraPreset === 'closeup'
        ? 1.42
        : aspect < 0.85
          ? 0.45
          : 0.96;
    const camY = this.cameraPreset === 'closeup' ? 1.48 : aspect < 0.85 ? 1.22 : 1.28;
    this.camera.fov = aspect < 0.85 ? 46 : 40;
    this.targetCamPos.set(0, camY, z);
    this.targetLookAt.set(0, lookY, 0);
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
        this.targetYaw += delta * 0.32;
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

      if (this.activeRig) {
        this.activeRig.update(delta, elapsed);
      }

      if (this.dustPoints) {
        this.dustPoints.rotation.y = elapsed * 0.025;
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
    if (this.activeRig) {
      this.activeRig.dispose();
      this.activeRig = null;
    }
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
