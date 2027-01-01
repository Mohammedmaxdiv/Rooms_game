import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getGpuProfile, getTargetPixelRatio, tryBuildSafeRoomEnv } from '../../shared/utils/webglUtils';
import { GlooSkinDef } from './weaponCatalog';
import { prepareWeaponHierarchy } from './weaponMaterials';
import { buildLuxuryWeaponPrepared, isProceduralWeaponUrl } from './luxuryWeaponBuilder';
import { buildGlooWallGroup } from './glooWallBuilder';

interface WeaponPreview3DProps {
  /** URL to verified weapon .glb model */
  modelUrl?: string | null;
  /** Weapon ID for custom 3D attachments (e.g. M249 drum box) */
  weaponId?: string;
  /** Optional curved Gloo Wall skin preview */
  glooSkin?: GlooSkinDef | null;
  /** Optional outfit color swatch preview (when no modelUrl/glooSkin) */
  accentHex?: string;
}

interface StageRefs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  holder: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  envTarget: THREE.WebGLRenderTarget | null;
  extraGeos: THREE.BufferGeometry[];
  extraMats: THREE.Material[];
}

const loader = new GLTFLoader();

function clearStageItem(stage: StageRefs): void {
  while (stage.holder.children.length > 0) {
    stage.holder.remove(stage.holder.children[0]);
  }
  stage.extraGeos.forEach((g) => g.dispose());
  stage.extraMats.forEach((m) => m.dispose());
  stage.extraGeos.length = 0;
  stage.extraMats.length = 0;
}

/**
 * Interactive 3D spotlight stage for the Store/Vault right showcase panel.
 * Reuses a single persistent WebGLRenderer + PMREM environment across weapon/skin switches
 * to prevent mobile WebGL context churn and GPU memory spikes.
 */
export function WeaponPreview3D({
  modelUrl,
  weaponId,
  glooSkin,
  accentHex = '#f2cf66',
}: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<StageRefs | null>(null);
  const loadSeqRef = useRef(0);
  const [loading, setLoading] = useState(Boolean(modelUrl));
  const [loadError, setLoadError] = useState(false);

  const yawRef = useRef(0.35);
  const pitchRef = useRef(0.08);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const autoSpinRef = useRef(true);

  // Mount persistent WebGL context, lighting, PMREM env, and pedestal once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 120);

    const gpu = getGpuProfile();
    const renderer = new THREE.WebGLRenderer({ antialias: !gpu.isSoftwareGl, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(getTargetPixelRatio(gpu.isMobile ? 'medium' : 'high'));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const envTarget = tryBuildSafeRoomEnv(renderer);
    if (envTarget) {
      scene.environment = envTarget.texture;
    }

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 50);
    camera.position.set(0, 0.28, 2.85);
    camera.lookAt(0, 0.02, 0);

    // Three-point studio lighting + AmbientLight + crisp front fill & Gold rim
    scene.add(new THREE.AmbientLight(0xffffff, 0.52));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x42424d, 2.0));
    const keyLight = new THREE.DirectionalLight(0xfff1cc, 2.7);
    keyLight.position.set(3.2, 4.2, 4.2);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xdce6f5, 1.8);
    fillLight.position.set(-3.2, 1.8, 3.5);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xf2cf66, 1.9);
    rimLight.position.set(-1.5, 2.4, -3.5);
    scene.add(rimLight);

    // Octagonal Black & Gold Showcase Pedestal matching reference stage
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = -0.44;
    const baseGeo = new THREE.CylinderGeometry(0.8, 0.92, 0.08, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x16161b,
      metalness: 0.72,
      roughness: 0.32,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    pedestalGroup.add(baseMesh);

    const ringGeo = new THREE.RingGeometry(0.7, 0.76, 8);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f2cf66'),
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.042;
    pedestalGroup.add(ringMesh);
    scene.add(pedestalGroup);

    const holder = new THREE.Group();
    holder.position.y = 0.06;
    scene.add(holder);

    const stage: StageRefs = {
      renderer,
      scene,
      camera,
      holder,
      ringMat,
      envTarget,
      extraGeos: [],
      extraMats: [],
    };
    stageRef.current = stage;

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const rw = Math.max(container.clientWidth, 120);
      const rh = Math.max(container.clientHeight, 100);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    });
    resizeObserver.observe(container);

    let lastTime = performance.now();
    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (autoSpinRef.current && !dragRef.current.active) {
        yawRef.current += dt * 0.55;
      }
      holder.rotation.y = yawRef.current;
      holder.rotation.x = pitchRef.current;
      holder.position.y = 0.06 + Math.sin(now * 0.0022) * 0.025;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      clearStageItem(stage);
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTarget?.dispose();
      renderer.dispose();
      stageRef.current = null;
    };
  }, []);

  // Swap showcased asset cleanly on the existing WebGL context
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const seq = ++loadSeqRef.current;
    clearStageItem(stage);
    stage.ringMat.color.set(accentHex);

    // Reset to crisp broadside 3/4 hero angle on each item selection
    yawRef.current = 0.22;
    pitchRef.current = 0.05;
    autoSpinRef.current = true;

    if (glooSkin) {
      setLoading(false);
      setLoadError(false);
      const builtGloo = buildGlooWallGroup(glooSkin, undefined, true);
      stage.extraMats.push(...builtGloo.materials);
      stage.holder.add(builtGloo.group);
    } else if (modelUrl && isProceduralWeaponUrl(modelUrl)) {
      const isPistol =
        weaponId === 'pistol' ||
        weaponId === 'm1911' ||
        weaponId === 'deagle_imperial_gold';
      const prepared = buildLuxuryWeaponPrepared(
        weaponId ?? 'ak_dragon_gold',
        isPistol ? 1.05 : 1.56,
      );
      stage.extraMats.push(...prepared.materials);
      stage.extraGeos.push(...prepared.extraGeometries);
      prepared.root.updateMatrixWorld(true);
      const center = new THREE.Box3().setFromObject(prepared.root).getCenter(new THREE.Vector3());
      prepared.root.position.sub(center);
      stage.holder.add(prepared.root);
      setLoading(false);
      setLoadError(false);
    } else if (modelUrl) {
      setLoading(true);
      setLoadError(false);
      loader
        .loadAsync(modelUrl)
        .then((gltf) => {
          if (seq !== loadSeqRef.current || !stageRef.current) return;
          const isPistol =
            weaponId === 'pistol' ||
            weaponId === 'm1911' ||
            weaponId === 'deagle_imperial_gold';
          const prepared = prepareWeaponHierarchy(
            gltf.scene,
            weaponId ?? 'ar_heavy',
            isPistol ? 1.05 : 1.52,
          );
          stage.extraMats.push(...prepared.materials);
          stage.extraGeos.push(...prepared.extraGeometries);
          prepared.root.updateMatrixWorld(true);
          const center = new THREE.Box3().setFromObject(prepared.root).getCenter(new THREE.Vector3());
          prepared.root.position.sub(center);
          stage.holder.add(prepared.root);
          setLoading(false);
        })
        .catch(() => {
          if (seq === loadSeqRef.current) {
            setLoading(false);
            setLoadError(true);
          }
        });
    } else {
      setLoading(false);
      setLoadError(false);
    }
  }, [modelUrl, weaponId, glooSkin, accentHex]);

  return (
    <div
      className="relative w-full h-full touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        autoSpinRef.current = false;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        yawRef.current += dx * 0.012;
        pitchRef.current = Math.max(-0.55, Math.min(0.55, pitchRef.current + dy * 0.008));
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
        } catch {
          // noop
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    >
      <div ref={hostRef} className="w-full h-full" />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-7 h-7 border-2 border-[#f2cf66] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#9e9ea6] pointer-events-none">
          3D Preview Unavailable
        </div>
      )}
    </div>
  );
}
